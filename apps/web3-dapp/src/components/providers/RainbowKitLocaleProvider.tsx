import { type ReactNode } from 'react'
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit'

import { RAINBOWKIT_LOCALE, useI18nStore } from '@web3/core/i18n'

/**
 * RainbowKit 的文案本地化。
 *
 * RainbowKit 自带 40+ 语言包，通过 `locale` prop 注入后，
 * 钱包弹窗里的固定文案（Connect Wallet / Install… / WalletConnect）会跟着变。
 *
 * 关键点：RainbowKit 的 `I18nProvider` 内部是
 * `useEffect(() => setLocale(locale), [locale])`，
 * 所以**运行时改这个 prop 是生效的**，不需要重建 RainbowKitProvider。
 *
 * 之所以单独抽一个文件而不是写在 `main.tsx` 里：
 * 入口文件里定义组件会让 Vite 的 React Fast Refresh 失效（eslint 会告警），
 * 改一处文案就要整页刷新。
 */
export default function RainbowKitLocaleProvider({ children }: { children: ReactNode }) {
  const locale = useI18nStore((state) => state.locale)

  return (
    <RainbowKitProvider
      locale={RAINBOWKIT_LOCALE[locale]}
      modalSize="compact"
      coolMode={false}
      theme={darkTheme({
        accentColor: '#f0b90b',
        accentColorForeground: '#0b0e11',
        borderRadius: 'medium',
        fontStack: 'system',
      })}
    >
      {children}
    </RainbowKitProvider>
  )
}