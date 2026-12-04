import { getDefaultConfig, type WalletList } from '@rainbow-me/rainbowkit'
import {
  injectedWallet,
  metaMaskWallet,
  rabbyWallet,
  okxWallet,
  binanceWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets'
import { arbitrum, base, bsc, mainnet, optimism, polygon, sepolia } from 'viem/chains'
import type { Chain } from 'viem'
import { t, useI18nStore, type TranslateKey } from '../i18n'
import { APP_NAME } from './constants'

/**
 * WalletConnect (Reown) Project ID。
 *
 * 这不是随便填的字符串，而是由 Reown Cloud 服务端签发的凭据：
 * 客户端会用它参与 CACAO 签名校验，Relay 服务端也会校验它是否已分配，
 * 无效值一律返回 403。因此必须到 https://dashboard.reown.com/ 免费申请。
 *
 * 未配置时使用占位符：注入式钱包（MetaMask / OKX / Rabby / 币安 等）依然可用，
 * 仅「扫码 / 移动端钱包」这类 WalletConnect 连接不可用。
 *
 * 申请步骤：dashboard.reown.com → Create Project → 填项目名与网站域名 → 复制 Project ID
 * 建议同时把域名加入 Allowlist（官方强烈建议，可防止 projectId 被他人盗用）。
 */
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'

/** 是否配置了真实的 WalletConnect projectId */
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)

/** 允许通过 .env 覆盖任意链的 RPC（走自建节点时填这里） */
const RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_RPC_ETHEREUM,
  [arbitrum.id]: import.meta.env.VITE_RPC_ARBITRUM,
  [optimism.id]: import.meta.env.VITE_RPC_OPTIMISM,
  [base.id]: import.meta.env.VITE_RPC_BASE,
  [bsc.id]: import.meta.env.VITE_RPC_BSC,
  [polygon.id]: import.meta.env.VITE_RPC_POLYGON,
}

/**
 * 各链的 WebSocket RPC（可选）。
 *
 * 为什么要单独配：viem 的 `watchContractEvent` 会根据 transport 类型选择实现——
 *
 * - `webSocket` / `ipc` transport → 走 `eth_subscribe`，节点**主动推送**新日志
 * - `http` transport → **退化为轮询**（反复调 `eth_getLogs` 扫区块）
 *
 * 本项目 wagmi 的 publicClient 用的是 http transport（上面的 `RPC_OVERRIDES`），
 * 所以不配 WS 的话，合约事件监听实际是轮询。填了下面的地址就能拿到真正的推送式订阅。
 */
const WS_RPC_OVERRIDES: Record<number, string | undefined> = {
  [mainnet.id]: import.meta.env.VITE_WS_RPC_ETHEREUM,
  [arbitrum.id]: import.meta.env.VITE_WS_RPC_ARBITRUM,
  [optimism.id]: import.meta.env.VITE_WS_RPC_OPTIMISM,
  [base.id]: import.meta.env.VITE_WS_RPC_BASE,
  [bsc.id]: import.meta.env.VITE_WS_RPC_BSC,
  [polygon.id]: import.meta.env.VITE_WS_RPC_POLYGON,
}

/** 取某条链的 WebSocket RPC 地址，未配置则返回 undefined（走 http 轮询） */
export function getWsRpcUrl(chainId?: number): string | undefined {
  if (chainId === undefined) return undefined
  return WS_RPC_OVERRIDES[chainId]
}

/** 覆盖指定链的 RPC 地址，未配置则沿用 viem 公共 RPC */
function withRpc(chain: Chain): Chain {
  const url = RPC_OVERRIDES[chain.id]
  if (!url) return chain
  return {
    ...chain,
    rpcUrls: {
      ...chain.rpcUrls,
      default: { http: [url] },
      public: { http: [url] },
    },
  }
}

/** 应用支持的链：主网 5 条 + Sepolia 测试网（需为非空元组，RainbowKit 要求） */
export const supportedChains = [
  withRpc(mainnet),
  withRpc(arbitrum),
  withRpc(optimism),
  withRpc(base),
  withRpc(bsc),
  withRpc(polygon),
  sepolia,
] as const satisfies readonly [Chain, ...Chain[]]

/** 链的展示元信息 */
export const chainMeta: Record<number, { label: string; short: string; color: string }> = {
  [mainnet.id]: { label: 'Ethereum', short: 'ETH', color: '#627eea' },
  [arbitrum.id]: { label: 'Arbitrum One', short: 'ARB', color: '#28a0f0' },
  [optimism.id]: { label: 'Optimism', short: 'OP', color: '#ff0420' },
  [base.id]: { label: 'Base', short: 'BASE', color: '#0052ff' },
  [bsc.id]: { label: 'BNB Smart Chain', short: 'BSC', color: '#f0b90b' },
  [polygon.id]: { label: 'Polygon', short: 'POL', color: '#8247e5' },
  [sepolia.id]: { label: 'Sepolia', short: 'SEP', color: '#8a92b2' },
}

/**
 * 钱包列表（显式指定，不再使用 RainbowKit 默认列表）。
 *
 * 默认列表只有 `safe / rainbow / base3 / metaMask / walletConnect` 五个，
 * 不包含 OKX、币安等国内常用钱包，因此这里改为显式声明。
 *
 * - 「浏览器钱包」：扩展注入类钱包。浏览器装了对应扩展即可用，走 EIP-1193 注入，
 *   **不经过 WalletConnect，不需要 projectId**。
 * - 「移动端 / 扫码」：走 WalletConnect 协议，必须配置真实的 projectId 才可用，
 *   否则点击会向 Reown 服务端发起无效请求（403/400 噪音）。
 *
 * OKX / 币安 属于 RainbowKit 的「注入优先、WalletConnect 兜底」双模钱包：
 * 浏览器检测到对应扩展时走注入（无需 projectId），未安装时自动回退为扫码连接。
 */
const walletList: WalletList = [
  {
    groupName: t('wallet.groupBrowser'),
    wallets: [metaMaskWallet, rabbyWallet, okxWallet, binanceWallet, injectedWallet],
  },
  ...(hasRealProjectId
    ? [{ groupName: t('wallet.groupMobile'), wallets: [walletConnectWallet] }]
    : []),
]

export const wagmiConfig = getDefaultConfig({
  appName: APP_NAME,
  projectId,
  chains: supportedChains,
  // 启用 SSR 兼容（Next.js / Remix 等场景需要）
  ssr: true,
  /** 显式钱包列表，见上方 walletList 注释 */
  wallets: walletList,
})

/**
 * 钱包分组标题与 i18n key 的对应关系。
 *
 * RainbowKit 钱包工厂的 `id` 就是 connector 的 id，
 * `walletConnectWallet` 的 id 固定为 `walletConnect`。
 */
const GROUP_NAME_KEYS: Record<string, TranslateKey> = {
  walletConnect: 'wallet.groupMobile',
}

/**
 * 把当前语言写回 RainbowKit 的钱包分组标题。
 *
 * ⚠️ 为什么需要这段“魔法”：
 *
 * RainbowKit 的 `groupName` 是在 `getDefaultConfig()` 创建 connector 时**一次性固化**的，
 * 之后切换语言不会自动更新。RainbowKit 内置的可翻译分组名只有
 * Recommended / Other / Popular / More / Others / Installed 这几个，
 * 自定义分组名一律原样显示。
 *
 * 解决办法：connector 上的 `rkDetails` 是普通可变属性，
 * 而 ConnectModal 每次打开都会重新读 `useWalletConnectors()`（它把 `rkDetails` 展开到
 * wallet 对象上）。所以语言切换后直接改写 `rkDetails.groupName` 即可生效。
 *
 * 之所以不「重建 wagmi config」：config 变化会让 wagmi 重建 client，
 * 中断进行中的签名 / 交易，并让钱包连接状态短暂掉线。
 */
function applyWalletGroupNames(): void {
  for (const connector of wagmiConfig.connectors) {
    const rk = (connector as { rkDetails?: { id?: string; groupName?: string } }).rkDetails
    // EIP-6963 注入式钱包没有 rkDetails，跳过
    if (!rk || typeof rk.groupName !== 'string') continue
    rk.groupName = t(GROUP_NAME_KEYS[rk.id ?? ''] ?? 'wallet.groupBrowser')
  }
}

// 初始化时同步一次（persist 的 rehydrate 是同步的，此时 locale 已是持久化后的值）
applyWalletGroupNames()
// 语言切换时自动同步
useI18nStore.subscribe(() => applyWalletGroupNames())

export { projectId, hasRealProjectId }