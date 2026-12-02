import simpleAccountArtifact from '@account-abstraction/contracts/artifacts/SimpleAccount.json'
import simpleAccountFactoryArtifact from '@account-abstraction/contracts/artifacts/SimpleAccountFactory.json'
import {
  encodeDeployData,
  encodeFunctionData,
  getAddress,
  getCreate2Address,
  numberToHex,
  type Abi,
  type Address,
  type Hex,
} from 'viem'
import { AA_ACCOUNT_FACTORY, AA_ENTRY_POINT_ADDRESS } from '../config/aa'

/**
 * ERC-4337 账户抽象的合约编码层。
 *
 * 这里用的是 **eth-infinitism 官方 v0.6 合约产物**
 * （npm 包 `@account-abstraction/contracts`），包含：
 *
 * - `SimpleAccount`：最小智能账户合约（持有资产、由 owner 授权）
 * - `SimpleAccountFactory`：用 CREATE2 批量部署 SimpleAccount 的工厂
 *
 * 之所以直接用官方产物而不是手写 ABI：
 * 手写只能覆盖「调用得到」的部分，而账户抽象最关键的是
 * 「部署字节码 + 构造参数」——它们决定 counterfactual 地址推导是否正确。
 */

/** SimpleAccount 合约 ABI */
export const simpleAccountAbi = (simpleAccountArtifact.abi ?? []) as unknown as Abi

/** SimpleAccountFactory 合约 ABI */
export const simpleAccountFactoryAbi = (simpleAccountFactoryArtifact.abi ?? []) as unknown as Abi

/** SimpleAccount 的部署字节码 */
export const simpleAccountBytecode = simpleAccountArtifact.bytecode as Hex

/**
 * 构造智能账户的 `initCode`。
 *
 * ERC-4337 里 `initCode = 工厂地址 ++ 工厂 calldata`（v0.6 的格式；
 * v0.7 之后拆成 `factory` 与 `factoryData` 两个字段）。
 *
 * EntryPoint 发现 `sender` 还没有字节码时，会拿这段 initCode
 * 去调用工厂，把账户真正部署出来——这就是「counterfactual 地址」能被使用的原因：
 * **地址在部署前就已经确定**。
 *
 * 官方 v0.6 的 `SimpleAccountFactory.createAccount(address owner, uint256 salt)`
 * 把 salt 暴露给调用方，因此地址推导里的 salt 由我们自己指定。
 */
export function buildInitCode(owner: Address, salt: bigint = 0n): Hex {
  const factoryData = encodeFunctionData({
    abi: simpleAccountFactoryAbi,
    functionName: 'createAccount',
    args: [owner, salt],
  })
  return `${AA_ACCOUNT_FACTORY}${factoryData.slice(2)}` as Hex
}

/**
 * 构造 `callData`：让智能账户去执行一次外部调用。
 *
 * SimpleAccount 的 `execute(dest, value, func)` 是账户唯一的通用入口，
 * 它会：
 *
 * 1. 检查 `msg.sender == EntryPoint`（只有 EntryPoint 能驱动这个账户）
 * 2. 把调用转发给 `dest`，并把 ETH value 一起带过去
 *
 * 所以「账户抽象下的转账」= `execute(收款方, 金额, 空 calldata)`，
 * 「账户抽象下的合约调用」= `execute(合约, 0, 合约 calldata)`。
 */
export function encodeExecuteCall(params: {
  to: Address
  value?: bigint
  data?: Hex
}): Hex {
  return encodeFunctionData({
    abi: simpleAccountAbi,
    functionName: 'execute',
    args: [params.to, params.value ?? 0n, params.data ?? '0x'],
  })
}

/**
 * 推导智能账户的 counterfactual 地址（CREATE2）。
 *
 * 原理：`CREATE2` 的地址只由「部署者地址 + salt + initcode 哈希」决定，
 * 与部署顺序无关，因此可以提前算出还没部署的合约地址。
 *
 * 这里用到的三个要素都能与官方 `SimpleAccountFactory` 对齐：
 *
 * - 部署者 = `SimpleAccountFactory` 地址
 * - salt = `createAccount(owner, salt)` 里传入的 salt
 * - initcode = `SimpleAccount` 的 creation code + `abi.encode(entryPoint)`
 *   （SimpleAccount v0.6 的构造函数只接一个 `anEntryPoint` 参数）
 *
 * 所以推导结果与链上 `factory.getAddress(owner, salt)` 的返回值一致——
 * 地址在账户部署之前就已经确定，这就是「counterfactual」。
 *
 * 注意地址只由（工厂, salt, initcode）决定，**与 owner 无关**：
 * owner 是写进 `initCode` 里的初始化参数，不参与 CREATE2 的哈希。
 */
export function deriveCounterfactualAddress(salt: bigint = 0n): Address {
  const creationCode = encodeDeployData({
    abi: simpleAccountAbi,
    bytecode: simpleAccountBytecode,
    args: [AA_ENTRY_POINT_ADDRESS],
  })
  // 统一转成 EIP-55 checksum 格式，与项目里其他地址保持一致
  return getAddress(
    getCreate2Address({
      bytecode: creationCode,
      from: AA_ACCOUNT_FACTORY,
      salt: numberToHex(salt, { size: 32 }),
    }),
  )
}

/**
 * 解析 `paymasterAndData`。
 *
 * v0.6 的 `paymasterAndData` 是一段连续的字节：
 * 前 20 字节是 Paymaster 合约地址，后面是 Paymaster 自己的业务数据。
 */
export function decodePaymasterAndData(paymasterAndData?: Hex): {
  paymaster: Address | undefined
  data: Hex
} {
  if (!paymasterAndData || paymasterAndData === '0x') {
    return { paymaster: undefined, data: '0x' }
  }
  const paymaster = `0x${paymasterAndData.slice(2, 42)}` as Address
  const data = `0x${paymasterAndData.slice(42)}` as Hex
  return { paymaster, data }
}

/**
 * 编码 `paymasterAndData`（Paymaster 地址 + 业务数据）。
 *
 * ⚠️ v0.6 的格式不是 `abi.encode(address, bytes)`，而是
 * **20 字节 Paymaster 地址直接拼接原始数据**：
 *
 * ```
 * paymasterAndData = [paymaster: 20 bytes][data: arbitrary bytes]
 * ```
 *
 * EntryPoint 的实现就是按 `bytes20(paymasterAndData[:20])` 取地址、
 * `paymasterAndData[20:]` 取数据。写成 ABI 编码（32 字节左填充 + offset + length）
 * 会让 EntryPoint 读到一个全零地址。
 *
 * 真实 Paymaster 会在这段数据里放自己的上下文（例如「用户 ID」「额度凭证」），
 * EntryPoint 验签时会把它原样传给 Paymaster 合约的 `validatePaymasterUserOp`。
 */
export function encodePaymasterAndData(paymaster: Address, data: Hex = '0x'): Hex {
  return `${paymaster}${data.slice(2)}` as Hex
}

/** 从 initCode 里拆出工厂地址与工厂 calldata（页面展示用） */
export function splitInitCode(initCode: Hex): { factory: Address; factoryData: Hex } {
  return {
    factory: `0x${initCode.slice(2, 42)}` as Address,
    factoryData: `0x${initCode.slice(42)}` as Hex,
  }
}