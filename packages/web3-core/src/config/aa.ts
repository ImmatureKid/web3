import { entryPoint06Address } from 'viem/account-abstraction'
import type { Address, Hex } from 'viem'

/**
 * ERC-4337 账户抽象（Account Abstraction）配置。
 *
 * 本项目实现的是 **ERC-4337 v0.6** 协议：
 *
 * - 用户不再直接部署 EOA，而是用「智能账户」（Smart Account）合约持币
 * - 用户操作被封装成 UserOperation，由 Bundler 打包后交给 EntryPoint 执行
 * - EntryPoint 是链上唯一的入口合约，负责验签、扣费、调用账户合约
 *
 * ⚠️ 重要边界：本项目内置的 Bundler / Paymaster 是**浏览器内的模拟实现**
 * （见 `src/api/aaBundler.ts`），它们不会真的上链、不会真的付 Gas。
 * 配置 `VITE_BUNDLER_URL` 后可切换到真实 Bundler RPC。
 */

/** EntryPoint 版本，决定 UserOperation 的字段结构与哈希算法 */
export const AA_ENTRY_POINT_VERSION = '0.6' as const

/**
 * ERC-4337 v0.6 EntryPoint 合约地址。
 *
 * 这是协议规定的「单例」地址：全网所有 4337 链（Ethereum / Optimism / Arbitrum /
 * Base / Polygon / BSC / Sepolia …）的 EntryPoint 都部署在同一个地址，
 * 用户和 Bundler 都通过它交互，因此这个地址是**硬编码的协议常量**，
 * 不能像普通合约那样随便换。
 */
export const AA_ENTRY_POINT_ADDRESS = entryPoint06Address as Address

/**
 * SimpleAccountFactory 地址（eth-infinitism 官方 v0.6 部署，多链同址）。
 *
 * 智能账户由工厂用 CREATE2 部署：地址由「工厂地址 + salt + initcode 哈希」决定。
 * 官方 v0.6 的 `createAccount(address owner, uint256 salt)` 把 salt 交给调用方，
 * 所以本项目可以**在本地精确推导出**智能账户地址，
 * 无需调用链上 `factory.getAddress(owner, salt)`。
 */
export const AA_ACCOUNT_FACTORY = '0x9406Cc6185a346906296840746125a0E44976454' as Address

/**
 * 创建智能账户时使用的 salt。
 *
 * 官方 v0.6 工厂的 `createAccount(address owner, uint256 salt)` 把 salt 交给调用方，
 * salt 直接参与 CREATE2 的地址推导——同一个 owner 换 salt 就是另一个账户地址。
 */
export const AA_ACCOUNT_SALT = 0n

/**
 * 本项目模拟的 Paymaster 地址（真实环境里是链上合约）。
 *
 * 用全小写写法：viem 在 ABI 编码时会校验 EIP-55 checksum，
 * 大小写混排但 checksum 不对的地址会被直接拒绝。
 */
export const AA_PAYMASTER_ADDRESS = '0x00000000000000000000000000000000000a11ce' as Address

/**
 * 演示用 owner 私钥。
 *
 * 这是 anvil / hardhat 默认的第 0 个测试账户，**私钥全网公开**，
 * 任何人都能拿走它链上的资产，所以只能用于本地演示，绝不能用于真实资金。
 */
export const AA_DEMO_OWNER_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80' as Hex

/** 与上面私钥对应的 owner 地址 */
export const AA_DEMO_OWNER_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as Address

/**
 * 另一个测试私钥（anvil 默认第 1 个账户）。
 *
 * 只用于「故障注入」：用它签名能产出**格式合法但归属错误**的签名，
 * 这样 EntryPoint 的失败原因才是「签名与 owner 不匹配」，
 * 而不是「签名连格式都解析不了」这种更底层的错误。
 */
export const AA_DEMO_OTHER_PRIVATE_KEY =
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d' as Hex

/**
 * 真实 Bundler RPC 地址（可选）。
 *
 * 留空 → 使用 `src/api/aaBundler.ts` 里的本地模拟 Bundler；
 * 填入真实地址（如 Pimlico / Alchemy / Biconomy 的 bundler endpoint）
 * → 走真实 ERC-4337 JSON-RPC，请求格式与本地模拟完全一致。
 */
export const AA_BUNDLER_URL = import.meta.env.VITE_BUNDLER_URL?.trim() || ''

/** 是否已经接入真实 Bundler */
export const AA_HAS_REAL_BUNDLER = Boolean(AA_BUNDLER_URL)

/** UserOperation 的初始 Gas 参数（Bundler 预估后会覆盖） */
export const AA_GAS_LIMITS = {
  /** 验签 + 账户校验的 Gas 上限 */
  verificationGasLimit: 400_000n,
  /** 实际业务调用（execute）的 Gas 上限 */
  callGasLimit: 200_000n,
  /** 给 Bundler 的额外补偿（calldata 成本 + 打包费） */
  preVerificationGas: 50_000n,
} as const

/** EIP-1559 费用参数 */
export const AA_FEES = {
  maxFeePerGas: 30_000_000_000n, // 30 gwei
  maxPriorityFeePerGas: 1_000_000_000n, // 1 gwei
} as const

/**
 * 模拟 Paymaster 的赞助 Gas 额度。
 *
 * 真实 Paymaster 需要在 EntryPoint 里存押金（deposit），
 * 并按「每个用户 / 每笔操作」限额，否则会被刷。
 *
 * 这里的数值只影响本地模拟：按一次演示运行约 570K Gas 估算，
 * 6,000,000 Gas 大致够跑 10 次。页面上会实时展示已用额度、
 * 剩余额度与「约可再跑几次」，点「重置」可复位。
 */
export const AA_PAYMASTER_GAS_QUOTA = 6_000_000n

/** 演示调用的目标地址（默认转 0 ETH，只演示调用链路） */
export const AA_TARGET_ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Address