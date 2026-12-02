import { Route, Routes } from 'react-router-dom'
import Header from '@/components/layout/Header'
import MarketPage from '@/pages/MarketPage'
import AaPage from '@/pages/AaPage'
import LoginPage from '@/pages/LoginPage'
import TokenPage from '@/pages/TokenPage'
import WalletPage from '@/pages/WalletPage'
import ToolsPage from '@/pages/ToolsPage'

export default function App() {
  return (
    <div className="flex min-h-screen flex-col bg-app-bg">
      <Header />
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4">
        <Routes>
          <Route path="/" element={<MarketPage />} />
          <Route path="/wallet" element={<WalletPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/token" element={<TokenPage />} />
          <Route path="/aa" element={<AaPage />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="*" element={<MarketPage />} />
        </Routes>
      </main>
      <footer className="border-t border-app-border px-4 py-3 text-center text-[11px] text-app-muted">
        React 19 · wagmi 2 · viem · RainbowKit · lightweight-charts 5 · Tailwind CSS 4
      </footer>
    </div>
  )
}