import { useState } from 'react'
import { useAccount } from 'wagmi'
import { sepolia } from 'viem/chains'
import { isAddress } from 'viem'
import AaFlowCard from '@/components/aa/AaFlowCard'
import AaUserOperationCard from '@/components/aa/AaUserOperationCard'
import { useAaFlow, type AaSignerMode } from '@web3/core/hooks/useAaFlow'
import { AA_TARGET_ADDRESS } from '@web3/core/config/aa'
import type { AaFault } from '@web3/core/types/aa'
import { Chip, Panel } from '@web3/ui'

const ROLES = [
  {
    name: 'Smart Account',
    desc: '替用户持币的智能合约（本项目用官方 SimpleAccount）。它只认 EntryPoint 的调用，owner 用签名授权。',
  },
  {
    name: 'EntryPoint',
    desc: '协议规定的链上单例合约，负责验签、扣费、调用账户合约。全网地址固定，是所有 4337 链的公共入口。',
  },
  {
    name: 'Bundler',
    desc: '链下服务：收 UserOperation、估 Gas、批量打包成一笔 handleOps 交易上链。用户永远不用自己发交易。',
  },
  {
    name: 'Paymaster',
    desc: '替用户垫 Gas 的合约，费用改由它承担（可挂广告、做补贴）。EntryPoint 从它的 deposit 里扣款。',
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
          <h2 className="text-sm font-semibold">ERC-4337 账户抽象</h2>
          <Chip tone="mock">v0.6</Chip>
          <Chip tone="live">{activeChain.name}</Chip>
          <span className="text-[11px] text-app-muted">
            UserOperation · EntryPoint · Bundler · Paymaster
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          传统账户里，用户自己发交易、自己付 Gas；账户抽象把「签名」和「发交易」拆开：
          用户只对 UserOperation 签名，Bundler 代为发交易，Paymaster 可以代付 Gas。
          下面这条链路里的字段结构、userOpHash 计算、验签与 nonce 校验都是按协议真实实现的，
          只有「上链」这一步发生在浏览器里（本地模拟 Bundler）。
        </p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((role) => (
            <div key={role.name} className="rounded border border-app-border bg-app-panel-2 p-2">
              <div className="text-[12px] font-semibold">{role.name}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-app-muted">{role.desc}</div>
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