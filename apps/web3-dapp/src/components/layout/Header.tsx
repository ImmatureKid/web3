import { NavLink } from 'react-router-dom'
import { APP_NAME } from '@web3/core/config/constants'
import { hasRealProjectId } from '@web3/core/config/wagmi'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import { useAuthStore } from '@web3/core/store/authStore'
import { shortAddress } from '@web3/core/lib/format'
import ChainSelector from '@/components/wallet/ChainSelector'
import WalletButton from '@/components/wallet/WalletButton'
import { Chip } from '@web3/ui'

/** 顶部导航（文案走字典） */
const NAV_ITEMS: { to: string; labelKey: TranslateKey }[] = [
  { to: '/', labelKey: 'nav.market' },
  { to: '/wallet', labelKey: 'nav.wallet' },
  { to: '/token', labelKey: 'nav.token' },
  { to: '/login', labelKey: 'nav.login' },
  { to: '/aa', labelKey: 'nav.aa' },
  { to: '/tools', labelKey: 'nav.tools' },
]

export default function Header() {
  const { t, locale, toggleLocale } = useI18n()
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
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
          {session && (
            <Chip
              tone="live"
              className="hidden md:inline-flex"
              title={t('header.siweSessionTitle', { address: session.address })}
            >
              {t('header.siweLoggedIn')} · {shortAddress(session.address)}
            </Chip>
          )}
          {!hasRealProjectId && (
            <Chip
              tone="mock"
              className="max-w-[190px] truncate"
              title={t('header.wcMissingTitle')}
            >
              {t('header.wcMissing')}
            </Chip>
          )}
          {/* 语言切换：按钮上显示的是「切过去」的语言 */}
          <button
            type="button"
            onClick={toggleLocale}
            title={t('header.languageLabel')}
            aria-label={t('header.languageLabel')}
            className="shrink-0 rounded border border-app-border px-2 py-1 text-xs font-medium text-app-muted transition-colors hover:border-app-accent hover:text-app-text"
          >
            {locale === 'zh' ? t('header.languageEn') : t('header.languageZh')}
          </button>
          <ChainSelector />
          <WalletButton />
        </div>
      </div>
    </header>
  )
}
