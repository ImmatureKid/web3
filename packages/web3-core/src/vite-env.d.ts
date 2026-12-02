/// <reference types="vite/client" />

/**
 * 环境变量类型声明。
 *
 * 放在 core 包里而不是 app 里，是因为读取 `import.meta.env.*` 的代码
 * （wagmi RPC 覆盖、WalletConnect projectId、Bundler 地址）都在 core 层。
 *
 * 运行时由 Vite 把 `import.meta.env.VITE_XXX` 替换成构建期读到的字面量，
 * 所以这些变量必须以 `VITE_` 开头才会被注入到客户端产物里。
 */
interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string
  readonly VITE_MARKET_REST_BASE?: string
  readonly VITE_MARKET_WS_BASE?: string
  readonly VITE_RPC_ETHEREUM?: string
  readonly VITE_RPC_ARBITRUM?: string
  readonly VITE_RPC_OPTIMISM?: string
  readonly VITE_RPC_BASE?: string
  readonly VITE_RPC_BSC?: string
  readonly VITE_BUNDLER_URL?: string
  readonly VITE_RPC_POLYGON?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
