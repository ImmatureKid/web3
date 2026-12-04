import { useState } from 'react'
import { useAccount } from 'wagmi'
import { sepolia } from 'viem/chains'
import { isAddress } from 'viem'
import AaFlowCard from '@/components/aa/AaFlowCard'
import AaUserOperationCard from '@/components/aa/AaUserOperationCard'
import { useAaFlow, type AaSignerMode } from '@web3/core/hooks/useAaFlow'
import { AA_TARGET_ADDRESS } from '@web3/core/config/aa'
import { useI18n, type TranslateKey } from '@web3/core/i18n'
import type { AaFault } from '@web3/core/types/aa'
import { Chip, Panel } from '@web3/ui'

/** 4337 链路上的四个角色（名字是协议名，不翻译；描述走字典） */
const ROLES: { name: string; descKey: TranslateKey }[] = [
  {
    name: 'Smart Account',
    descKey: 'aa.roleSmartAccountDesc',
  },
  {
    name: 'EntryPoint',
    descKey: 'aa.roleEntryPointDesc',
  },
  {
    name: 'Bundler',
    descKey: 'aa.roleBundlerDesc',
  },
  {
    name: 'Paymaster',
    descKey: 'aa.rolePaymasterDesc',
  },
]

/**
 * 账户抽象页：ERC-4337（Account Abstraction）完整链路演示。
 *
 * 与行情页 / 代币页不同，这一页的数据**全部是本地模拟**：
 * Bundler、Paymaster 跑在浏览器里，不会真的上链。
 * 但协议语义（字段结构、userOpHash、验签、nonce、Gas 预估）是真实的，
 * 配置 `VITE_BUNDLER_URL` 就能换成真实 Bundler RPC。
 */
export default function AaPage() {
  const { t } = useI18n()
  const { chain, isConnected } = useAccount()
  const activeChain = chain ?? sepolia

  const [signerMode, setSignerMode] = useState<AaSignerMode>('demo')
  const [paymasterEnabled, setPaymasterEnabled] = useState(true)
  const [fault, setFault] = useState<AaFault>('none')
  const [target, setTarget] = useState<string>(AA_TARGET_ADDRESS)

  const flow = useAaFlow({
    chain: activeChain,
    signerMode,
    paymasterEnabled,
    fault,
    target: isAddress(target) ? target : AA_TARGET_ADDRESS,
  })

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">{t('aa.title')}</h2>
          <Chip tone="mock">v0.6</Chip>
          <Chip tone="live">{activeChain.name}</Chip>
          <span className="text-[11px] text-app-muted">
            UserOperation · EntryPoint · Bundler · Paymaster
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          {t('aa.intro')}
        </p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((role) => (
            <div key={role.name} className="rounded border border-app-border bg-app-panel-2 p-2">
              <div className="text-[12px] font-semibold">{role.name}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-app-muted">
                {t(role.descKey)}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <AaFlowCard
          stage={flow.stage}
          steps={flow.steps}
          error={flow.error}
          signerMode={signerMode}
          onSignerModeChange={setSignerMode}
          paymasterEnabled={paymasterEnabled}
          onPaymasterChange={setPaymasterEnabled}
          fault={fault}
          onFaultChange={setFault}
          target={target}
          onTargetChange={setTarget}
          walletConnected={isConnected}
          onRun={() => void flow.run()}
          onReset={flow.reset}
        />

        <AaUserOperationCard
          operation={flow.operation}
          receipt={flow.receipt}
          userOpHash={flow.userOpHash}
          paymaster={flow.paymaster}
          bundler={flow.bundler}
        />
      </div>
    </div>
  )
}