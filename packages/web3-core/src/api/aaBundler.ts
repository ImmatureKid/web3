import {
  createClient,
  custom,
  getAddress,
  hexToBigInt,
  hexToBytes,
  http,
  keccak256,
  numberToHex,
  toHex,
  verifyMessage,
  type Address,
  type Chain,
  type Hex,
  type Transport,
  type UserOperation,
} from 'viem'
import { bundlerActions, getUserOperationHash, paymasterActions } from 'viem/account-abstraction'
import {
  AA_BUNDLER_URL,
  AA_ENTRY_POINT_ADDRESS,
  AA_PAYMASTER_ADDRESS,
  AA_PAYMASTER_GAS_QUOTA,
} from '../config/aa'
import { decodePaymasterAndData, encodePaymasterAndData } from './aaAccount'
import { t } from '../i18n'

/**
 * 本地模拟的 ERC-4337 Bundler + Paymaster。
 *
 * ## 它是真的什么
 *
 * - 请求/响应格式是**真实的 ERC-4337 JSON-RPC**（`eth_estimateUserOperationGas`、
 *   `eth_sendUserOperation`、`eth_getUserOperationReceipt`、`pm_getPaymasterData` …）
 * - UserOperation 字段结构、userOpHash 计算、签名校验、nonce 校验都按协议真实实现
 * - 前端调用的是 **viem 官方 `bundlerActions` / `paymasterActions`**，一行协议代码都不用手写
 *
 * ## 它是假的什么
 *
 * - 不会真的把 `handleOps` 交易发到链上，回执里的区块号 / 交易哈希是本地生成的
 * - Paymaster 的「赞助额度」是内存里的计数器，不是链上 `deposit` 余额
 *
 * 也就是说：**协议语义是真的，链上执行是假的**。
 * 配置 `VITE_BUNDLER_URL` 后 transport 换成真实 HTTP，
 * 同样的代码即可对接 Pimlico / Alchemy 等真实 Bundler。
 */

/** 本地模拟 Bundler 的运行时状态 */
export interface AaBundlerState {
  /** 每个智能账户当前的 nonce（EntryPoint 的 NonceManager 语义） */
  nonces: Map<Address, bigint>
  /** 智能账户 → owner（第一次部署时从 initCode 里解析出来） */
  owners: Map<Address, Address>
  /** 已提交的操作 */
  ops: Map<Hex, AaBundlerOp>
  /** Paymaster 已赞助的 Gas 总量 */
  sponsoredGas: bigint
  /** 模拟区块高度 */
  blockNumber: bigint
}

/** 已提交的一条 UserOperation */
export interface AaBundlerOp {
  hash: Hex
  operation: UserOperation<'0.6'>
  owner: Address
  sponsor?: Address
  actualGasUsed: bigint
  actualGasCost: bigint
  /** 被轮询次数（第 2 次才返回回执，模拟 Bundler 打包延迟） */
  polls: number
}

export interface AaBundlerOptions {
  chainId: number
  entryPointAddress?: Address
  paymaster?: Address
  paymasterQuota?: bigint
}

/**
 * 从 initCode 里解析出 owner。
 *
 * initCode = '0x' + 工厂地址(40) + selector(8) + abi.encode(owner, salt)(128)
 * owner 是 32 字节参数里的低 20 字节。
 */
function parseOwnerFromInitCode(initCode?: Hex): Address | undefined {
  if (!initCode || initCode.length < 2 + 40 + 8 + 64 + 64) return undefined
  const argStart = 2 + 40 + 8
  const ownerArg = initCode.slice(argStart, argStart + 64)
  return `0x${ownerArg.slice(24, 64)}` as Address
}

/** 十六进制字符串的字节长度 */
function byteLength(hex?: Hex): number {
  if (!hex || hex === '0x') return 0
  return hexToBytes(hex).length
}

/**
 * 创建本地模拟 Bundler。
 *
 * 返回的 `request` 就是标准 JSON-RPC 处理函数，
 * 通过 `custom({ request })` 接到 viem client 上。
 */
export function createLocalBundler(options: AaBundlerOptions) {
  const entryPointAddress = options.entryPointAddress ?? AA_ENTRY_POINT_ADDRESS
  const allowedPaymaster = options.paymaster ?? AA_PAYMASTER_ADDRESS
  const paymasterQuota = options.paymasterQuota ?? AA_PAYMASTER_GAS_QUOTA

  const state: AaBundlerState = {
    nonces: new Map(),
    owners: new Map(),
    ops: new Map(),
    sponsoredGas: 0n,
    blockNumber: 21_000_000n,
  }

  /** 把 RPC 格式的 UserOperation 转成 viem 的 v0.6 结构 */
  function toUserOperation(rpc: Record<string, any>): UserOperation<'0.6'> {
    return {
      sender: rpc.sender as Address,
      nonce: hexToBigInt(rpc.nonce ?? '0x0'),
      initCode: (rpc.initCode ?? '0x') as Hex,
      callData: (rpc.callData ?? '0x') as Hex,
      callGasLimit: hexToBigInt(rpc.callGasLimit ?? '0x0'),
      verificationGasLimit: hexToBigInt(rpc.verificationGasLimit ?? '0x0'),
      preVerificationGas: hexToBigInt(rpc.preVerificationGas ?? '0x0'),
      maxFeePerGas: hexToBigInt(rpc.maxFeePerGas ?? '0x0'),
      maxPriorityFeePerGas: hexToBigInt(rpc.maxPriorityFeePerGas ?? '0x0'),
      paymasterAndData: (rpc.paymasterAndData ?? '0x') as Hex,
      signature: (rpc.signature ?? '0x') as Hex,
    }
  }

  /** 估算 Gas：模拟 Bundler 的计费逻辑 */
  function estimateGas(rpc: Record<string, any>) {
    const callBytes = byteLength(rpc.callData as Hex)
    const initBytes = byteLength(rpc.initCode as Hex)
    // calldata 每字节 16 Gas（零字节 4 Gas，这里统一按 16 估算）
    const preVerificationGas = 21_000n + BigInt((callBytes + initBytes) * 16)
    // 验签 + 首次部署账户的成本
    const verificationGasLimit = 400_000n
    // 业务调用成本：基础开销 + calldata 长度
    const callGasLimit = 120_000n + BigInt(callBytes * 200)
    return {
      preVerificationGas: numberToHex(preVerificationGas),
      verificationGasLimit: numberToHex(verificationGasLimit),
      callGasLimit: numberToHex(callGasLimit),
    }
  }

  /**
   * 模拟 EntryPoint 的校验流程（v0.6 的 innerHandleOp 语义）：
   *
   * 1. nonce 校验 —— 账户级递增，防重放
   * 2. 验签 —— owner 对 userOpHash 做 EIP-191 personal_sign
   * 3. Paymaster 校验 —— 地址必须在本 Bundler 的白名单内，且额度充足
   */
  async function validateUserOperation(rpc: Record<string, any>) {
    const operation = toUserOperation(rpc)

    const expectedNonce = state.nonces.get(operation.sender) ?? 0n
    if (operation.nonce !== expectedNonce) {
      throw new Error(
        t('error.aaNonceMismatch', {
          expected: expectedNonce.toString(),
          actual: operation.nonce.toString(),
        }),
      )
    }

    const userOpHash = getUserOperationHash({
      chainId: options.chainId,
      entryPointAddress,
      entryPointVersion: '0.6',
      userOperation: operation,
    })

    const rawOwner =
      state.owners.get(operation.sender) ?? parseOwnerFromInitCode(operation.initCode)
    if (!rawOwner) {
      throw new Error(t('error.aaUnknownOwner'))
    }
    // 统一成 checksum 格式，避免同一地址因大小写不同被当成两个账户
    const owner = getAddress(rawOwner)

    // SimpleAccount.validateUserOp 的核心：owner 对 userOpHash 做 personal_sign 验签
    const valid = await verifyMessage({
      address: owner,
      message: { raw: userOpHash },
      signature: operation.signature as Hex,
    })
    if (!valid) {
      throw new Error(t('error.aaBadSignature'))
    }

    const { paymaster } = decodePaymasterAndData(operation.paymasterAndData)
    if (paymaster && paymaster !== allowedPaymaster) {
      throw new Error(t('error.aaUnknownPaymaster', { address: paymaster }))
    }

    const need =
      operation.preVerificationGas + operation.verificationGasLimit + operation.callGasLimit
    if (paymaster && state.sponsoredGas + need > paymasterQuota) {
      throw new Error(
        t('error.aaPaymasterInsufficient', {
          need: need.toString(),
          remaining: (paymasterQuota - state.sponsoredGas).toString(),
        }),
      )
    }
    // 校验通过，扣减赞助额度（真实场景是 EntryPoint 从 Paymaster 的 deposit 里扣）
    if (paymaster) state.sponsoredGas += need

    return { operation, userOpHash, owner, paymaster }
  }

  /** 生成模拟回执（RPC 格式） */
  function buildReceipt(record: AaBundlerOp) {
    const blockNumber = state.blockNumber
    const transactionHash = keccakLike(record.hash)
    const blockHash = keccakLike(blockNumber)
    const gasUsed = record.actualGasUsed
    const effectiveGasPrice = record.operation.maxFeePerGas

    const logs = [
      {
        address: entryPointAddress,
        // EntryPoint 的 UserOperationEvent 事件签名
        topics: [keccak256(toHex('UserOperationEvent(bytes32,address,uint256,uint256,uint256,uint256,uint256,uint256,bytes,bytes)'))],
        data: '0x',
        blockNumber: numberToHex(blockNumber),
        transactionHash,
        transactionIndex: '0x0',
        blockHash,
        logIndex: '0x0',
        removed: false,
      },
    ]

    return {
      userOpHash: record.hash,
      sender: record.operation.sender,
      nonce: numberToHex(record.operation.nonce),
      actualGasCost: numberToHex(record.actualGasCost),
      actualGasUsed: numberToHex(gasUsed),
      success: true,
      paymaster: record.sponsor,
      entryPoint: entryPointAddress,
      logs,
      receipt: {
        transactionHash,
        blockHash,
        blockNumber: numberToHex(blockNumber),
        from: entryPointAddress,
        to: entryPointAddress,
        cumulativeGasUsed: numberToHex(gasUsed),
        gasUsed: numberToHex(gasUsed),
        effectiveGasPrice: numberToHex(effectiveGasPrice),
        contractAddress: null,
        logsBloom: `0x${'0'.repeat(512)}`,
        logs,
        status: '0x1',
        type: '0x2',
        transactionIndex: '0x0',
      },
    }
  }

  /** 本地造一个哈希（模拟交易哈希 / 区块哈希） */
  function keccakLike(seed: Hex | bigint): Hex {
    const hex = typeof seed === 'bigint' ? numberToHex(seed) : seed
    return keccak256(hex)
  }

  /** Paymaster RPC：返回赞助数据（v0.6 形态） */
  function handlePaymasterRequest(params: any[]) {
    const rpc = (params[0] ?? {}) as Record<string, any>
    const context = (params[3] ?? {}) as { quotaMultiplier?: number }
    const need =
      hexToBigInt(rpc.preVerificationGas ?? '0x0') +
      hexToBigInt(rpc.verificationGasLimit ?? '0x0') +
      hexToBigInt(rpc.callGasLimit ?? '0x0')
    const requested = need * BigInt(context.quotaMultiplier ?? 1)

    // 只做「额度校验」，真正的扣减发生在操作被 EntryPoint 接受时
    if (requested + state.sponsoredGas > paymasterQuota) {
      throw new Error(
        t('error.aaPaymasterDenied', {
          need: requested.toString(),
          remaining: (paymasterQuota - state.sponsoredGas).toString(),
        }),
      )
    }

    const paymasterData = encodePaymasterAndData(
      allowedPaymaster,
      `0x${'00'.repeat(32)}` as Hex, // 演示用业务数据（真实场景放用户凭证 / 额度票据）
    )

    return {
      paymaster: allowedPaymaster,
      paymasterAndData: paymasterData,
      paymasterVerificationGasLimit: numberToHex(50_000n),
      paymasterPostOpGasLimit: numberToHex(50_000n),
      sponsor: { name: t('error.aaSponsorName') },
      isFinal: true,
    }
  }

  const request = async ({
    method,
    params,
  }: {
    method: string
    params?: readonly unknown[]
  }): Promise<unknown> => {
    const args = (params ?? []) as any[]

    switch (method) {
      case 'eth_chainId':
        return numberToHex(options.chainId)

      /**
       * 本地模拟扩展方法：查询账户当前期望的 nonce。
       *
       * ⚠️ 这不是 ERC-4337 标准方法。真实环境下 nonce 来自链上
       * `EntryPoint.getNonce(sender, key)`（一个 view 函数），
       * 本地模拟没有链可查，所以由 Bundler 内部状态直接给出。
       */
      case 'aa_getAccountNonce':
        return numberToHex(state.nonces.get(args[0] as Address) ?? 0n)

      case 'eth_supportedEntryPoints':
        return [entryPointAddress]

      case 'eth_estimateUserOperationGas':
        return estimateGas(args[0] ?? {})

      case 'eth_sendUserOperation': {
        const validated = await validateUserOperation(args[0] ?? {})
        const { operation, userOpHash, owner, paymaster: usedPaymaster } = validated

        const actualGasUsed = ((operation.verificationGasLimit + operation.callGasLimit) * 90n) / 100n
        const actualGasCost = (actualGasUsed * operation.maxFeePerGas) / 1_000_000_000n

        state.nonces.set(operation.sender, operation.nonce + 1n)
        state.owners.set(operation.sender, owner)
        state.ops.set(userOpHash, {
          hash: userOpHash,
          operation,
          owner,
          sponsor: usedPaymaster,
          actualGasUsed,
          actualGasCost,
          polls: 0,
        })
        state.blockNumber += 1n

        return userOpHash
      }

      case 'eth_getUserOperationReceipt': {
        const record = state.ops.get(args[0] as Hex)
        if (!record) return null
        record.polls += 1
        // 第一次轮询返回 null，模拟「Bundler 还在打包 / 等待上链」
        if (record.polls < 2) return null
        return buildReceipt(record)
      }

      case 'eth_getUserOperationByHash': {
        const record = state.ops.get(args[0] as Hex)
        if (!record) return null
        return {
          userOperation: record.operation,
          entryPoint: entryPointAddress,
          blockNumber: numberToHex(state.blockNumber),
          blockHash: keccakLike(state.blockNumber),
          transactionHash: keccakLike(record.hash),
        }
      }

      case 'pm_getPaymasterData':
      case 'pm_getPaymasterStubData':
        return handlePaymasterRequest(args)

      default:
        throw new Error(t('error.aaUnsupportedMethod', { method }))
    }
  }

  /**
   * 复位模拟 Bundler 的内部状态（nonce / owner / 已提交操作 / Paymaster 额度）。
   *
   * ⚠️ 只在「本地模拟」模式下有意义。
   *
   * 真实 Bundler 的状态写在链上（EntryPoint 的 NonceManager、Paymaster 的 deposit），
   * 浏览器这边既没有能力、也不应该有能力去重置它——所以接了真实 Bundler 时
   * `local` 是 `undefined`，这个函数根本不会被调用。
   */
  function reset() {
    state.nonces.clear()
    state.owners.clear()
    state.ops.clear()
    state.sponsoredGas = 0n
    state.blockNumber = 21_000_000n
  }

  return { request, state, reset }
}

/**
 * 构造 Bundler transport。
 *
 * - 配置了 `VITE_BUNDLER_URL` → 真实 HTTP transport
 * - 否则 → 本地模拟 transport
 */
export function createAaTransport(options: AaBundlerOptions): {
  transport: Transport
  local: ReturnType<typeof createLocalBundler> | undefined
} {
  if (AA_BUNDLER_URL) {
    return { transport: http(AA_BUNDLER_URL), local: undefined }
  }
  const local = createLocalBundler(options)
  return { transport: custom({ request: local.request }), local }
}

/**
 * 构造带 `bundlerActions` + `paymasterActions` 的 viem client。
 *
 * 这两个 decorator 提供了 ERC-4337 的标准方法：
 * `estimateUserOperationGas` / `sendUserOperation` / `getUserOperationReceipt` /
 * `getSupportedEntryPoints` / `getPaymasterData` / `getPaymasterStubData`。
 */
export function createAaBundlerClient(chain: Chain, options: AaBundlerOptions) {
  const { transport, local } = createAaTransport(options)
  const client = createClient({ chain, transport })
  return {
    client: client.extend(bundlerActions).extend(paymasterActions),
    raw: client,
    local,
  }
}