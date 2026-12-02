import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WagmiProvider } from 'wagmi'
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit'

import { wagmiConfig } from '@web3/core/config/wagmi'
import App from '@/App'
import '@/index.css'

/**
 * 路由基路径要和 Vite 的 `base` 对齐。
 *
 * - `base: '/'`（Vercel / EdgeOne）→ BASE_URL = '/' → basename = ''（根）
 * - `base: '/web3/'`（GitHub Pages）→ BASE_URL = '/web3/' → basename = '/web3'
 *
 * 不对齐的话，Router 会把 `/login` 当成相对路径去找 `/web3/web3/login`，
 * 表现为一进首页就白屏。React Router 的 basename 不带尾部斜杠，所以去掉。
 */
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 10_000,
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          modalSize="compact"
          coolMode={false}
          theme={darkTheme({
            accentColor: '#f0b90b',
            accentColorForeground: '#0b0e11',
            borderRadius: 'medium',
            fontStack: 'system',
          })}
        >
          <BrowserRouter basename={basename}>
            <App />
          </BrowserRouter>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>,
)