/// <reference types="vite/client" />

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