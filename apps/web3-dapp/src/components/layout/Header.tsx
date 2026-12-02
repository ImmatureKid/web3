import { NavLink } from 'react-router-dom'
import { APP_NAME } from '@web3/core/config/constants'
import { hasRealProjectId } from '@web3/core/config/wagmi'
import { useAuthStore } from '@web3/core/store/authStore'
import { shortAddress } from '@web3/core/lib/format'
import ChainSelector from '@/components/wallet/ChainSelector'
import WalletButton from '@/components/wallet/WalletButton'
import { Chip } from '@web3/ui'

const NAV_ITEMS = [
  { to: '/', label: '行情' },
  { to: '/wallet', label: '钱包' },
  { to: '/token', label: '代币' },
  { to: '/login', label: '登录' },
  { to: '/aa', label: '账户抽象' },
  { to: '/tools', label: '工具箱' },
]

export default function Header() {
  const session = useAuthStore((state) => state.session)

  return (
    <header className="sticky top-0 z-40 border-b border-app-border bg-app-panel/95 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
        <div className="flex shrink-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-app-accent text-sm font-black text-app-bg">
            W3
          </span>
          <span className="hidden shrink-0 whitespace-nowrap font-semibold sm:inline">{APP_NAME}</span>
        </div>

        <nav className="order-last flex w-full min-w-0 items-center gap-1 overflow-x-auto lg:order-none lg:w-auto">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `shrink-0 whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-app-panel-2 text-app-text'
                    : 'text-app-muted hover:text-app-text'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
          {session && (
            <Chip tone="live" className="hidden md:inline-flex" title={`SIWE 会话地址：${session.address}`}>
              SIWE 已登录 · {shortAddress(session.address)}
            </Chip>
          )}
          {!hasRealProjectId && (
            <Chip
              tone="mock"
              className="max-w-[190px] truncate"
              title="在 .env 中配置 VITE_WALLETCONNECT_PROJECT_ID 可启用扫码 / 移动端钱包连接"
            >
              未配置 WalletConnect ID
            </Chip>
          )}
          <ChainSelector />
          <WalletButton />
        </div>
      </div>
    </header>
  )
}