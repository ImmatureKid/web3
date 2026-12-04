import SiweLoginCard from '@/components/auth/SiweLoginCard'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import { Chip, Panel } from '@web3/ui'

/** EIP-4361 的标准四步流程（文案走字典） */
const STEPS: { titleKey: TranslateKey; descKey: TranslateKey }[] = [
  { titleKey: 'auth.step1Title', descKey: 'auth.step1Desc' },
  { titleKey: 'auth.step2Title', descKey: 'auth.step2Desc' },
  { titleKey: 'auth.step3Title', descKey: 'auth.step3Desc' },
  { titleKey: 'auth.step4Title', descKey: 'auth.step4Desc' },
]

/** 服务端必须做的安全校验（文案走字典） */
const CHECKS: TranslateKey[] = [
  'auth.check1',
  'auth.check2',
  'auth.check3',
  'auth.check4',
  'auth.check5',
  'auth.check6',
]

/**
 * 登录页：SIWE（EIP-4361）签名登录。
 *
 * 与「钱包连接」的区别：
 *
 * - 连接钱包 = 让 dApp 知道你的地址（只是读权限，任何人都能看）
 * - 签名登录 = 服务端通过一次签名验证「地址确实归你控制」，并据此签发会话
 */
export default function LoginPage() {
  const { t } = useI18n()

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">{t('auth.title')}</h2>
          <Chip tone="mock">EIP-4361</Chip>
          <span className="text-[11px] text-app-muted">{t('auth.tagline')}</span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          {t('auth.intro')}
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <SiweLoginCard />

        <div className="space-y-4">
          <Panel>
            <Panel.Header as="div">{t('auth.standardFlow')}</Panel.Header>
            <ol className="space-y-3 p-4">
              {STEPS.map((step) => (
                <li key={step.titleKey} className="text-[11px] leading-relaxed">
                  <div className="font-medium text-app-text">{t(step.titleKey)}</div>
                  <div className="mt-0.5 text-app-muted">{t(step.descKey)}</div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel>
            <Panel.Header as="div">{t('auth.serverChecks')}</Panel.Header>
            <ul className="space-y-2 p-4">
              {CHECKS.map((item) => (
                <li key={item} className="flex gap-2 text-[11px] leading-relaxed text-app-muted">
                  <span className="text-app-up">✓</span>
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-4 text-[11px] leading-relaxed text-app-muted">
            <div className="mb-1 text-[12px] font-semibold text-app-accent">
              {t('auth.boundaryTitle')}
            </div>
            {t('auth.boundary')}
          </Panel>
        </div>
      </div>
    </div>
  )
}
