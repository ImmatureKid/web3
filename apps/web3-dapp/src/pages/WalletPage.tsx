import { useState } from 'react'
import {
  useAccount,
  useBalance,
  useDisconnect,
  useSignMessage,
  useSwitchChain,
} from 'wagmi'
import { formatEther } from 'viem'
import { chainMeta, supportedChains } from '@web3/core/config/wagmi'
import { formatAmount, formatPrice, shortAddress } from '@web3/core/lib/format'

/** 钱包页：多链余额、签名测试、链切换 */
export default function WalletPage() {
  const { address, chain, isConnected } = useAccount()
  const { disconnect } = useDisconnect()
  const { switchChain, isPending: isSwitching } = useSwitchChain()
  const { signMessageAsync, isPending: isSigning } = useSignMessage()

  const [message, setMessage] = useState('Hello Web3 from Qoder')
  const [signature, setSignature] = useState('')
  const [error, setError] = useState('')

  const { data: balance, isPending: isBalanceLoading } = useBalance({
    address,
    chainId: chain?.id,
    query: { enabled: Boolean(address) },
  })

  const handleSign = async () => {
    setError('')
    setSignature('')
    try {
      const sig = await signMessageAsync({ message })
      setSignature(sig)
    } catch (err) {
      setError(err instanceof Error ? err.message : '签名失败')
    }
  }

  if (!isConnected) {
    return (
      <div className="panel mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">👛</div>
        <h2 className="mt-3 text-lg font-semibold">尚未连接钱包</h2>
        <p className="mt-2 text-sm text-app-muted">
          点击右上角「连接钱包」按钮，使用 MetaMask / OKX / Rabby 等浏览器钱包连接。
        </p>
      </div>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* 账户概览 */}
      <section className="panel p-4 lg:col-span-2">
        <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
          <span>账户概览</span>
          <button type="button" className="btn !py-1 !text-xs" onClick={() => disconnect()}>
            断开连接
          </button>
        </header>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-app-muted">地址</dt>
            <dd className="tnum mt-1 break-all text-sm" title={address}>
              {address}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">当前网络</dt>
            <dd className="mt-1 text-sm">
              {chain ? (chainMeta[chain.id]?.label ?? chain.name) : '未知'}
              {chain && (
                <span className="ml-2 text-xs text-app-muted">
                  chainId: {chain.id}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">原生币余额</dt>
            <dd className="tnum mt-1 text-sm">
              {isBalanceLoading
                ? '加载中...'
                : balance
                  ? `${formatAmount(Number(balance.formatted))} ${balance.symbol}`
                  : '--'}
            </dd>
            {balance && (
              <dd className="tnum mt-0.5 text-xs text-app-muted">
                ≈ ${formatPrice(Number(balance.formatted) * 3000)}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-app-muted">连接器</dt>
            <dd className="mt-1 text-sm">{chain?.name ?? '--'}</dd>
          </div>
        </dl>

        {/* 链切换 */}
        <div className="mt-5 border-t border-app-border pt-4">
          <h3 className="mb-2 text-sm font-semibold">切换网络</h3>
          <div className="flex flex-wrap gap-2">
            {supportedChains.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={isSwitching}
                onClick={() => switchChain({ chainId: c.id })}
                className={`btn !py-1.5 !text-xs ${
                  chain?.id === c.id ? 'btn-primary' : ''
                }`}
              >
                {chainMeta[c.id]?.label ?? c.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 签名测试 */}
      <section className="panel p-4">
        <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
          <span>消息签名</span>
        </header>

        <label className="label" htmlFor="sign-message">
          待签名内容
        </label>
        <textarea
          id="sign-message"
          className="field h-20 resize-none font-mono text-xs"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        <button
          type="button"
          className="btn btn-primary mt-3 w-full"
          disabled={isSigning || !message}
          onClick={handleSign}
        >
          {isSigning ? '等待签名中...' : 'personal_sign 签名'}
        </button>

        {error && (
          <p className="mt-3 rounded bg-app-down/10 p-2 text-xs text-app-down">{error}</p>
        )}

        {signature && (
          <div className="mt-3">
            <div className="label">签名结果</div>
            <p className="tnum max-h-24 overflow-y-auto break-all rounded bg-app-panel-2 p-2 text-[11px] text-app-muted">
              {signature}
            </p>
          </div>
        )}
      </section>

      {/* 多链余额概览 */}
      <section className="panel p-4 lg:col-span-3">
        <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
          <span>多链余额</span>
          <span className="text-[11px] font-normal text-app-muted">仅展示当前地址在各链的原生币</span>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {supportedChains.map((c) => (
            <ChainBalanceCard key={c.id} chainId={c.id} address={address} />
          ))}
        </div>
      </section>
    </div>
  )
}

function ChainBalanceCard({
  chainId,
  address,
}: {
  chainId: number
  address?: `0x${string}`
}) {
  const { data, isPending } = useBalance({
    address,
    chainId,
    query: { enabled: Boolean(address) },
  })
  const meta = chainMeta[chainId]

  return (
    <div className="rounded-lg border border-app-border bg-app-panel-2 p-3">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: meta?.color ?? '#848e9c' }}
          aria-hidden
        />
        <span className="text-xs font-medium">{meta?.label ?? `Chain ${chainId}`}</span>
      </div>
      <div className="tnum mt-2 text-sm">
        {isPending ? '...' : data ? formatAmount(Number(data.formatted)) : '--'}
        <span className="ml-1 text-xs text-app-muted">{data?.symbol ?? ''}</span>
      </div>
      <div className="tnum mt-0.5 text-[11px] text-app-muted">
        {data ? `${Number(data.formatted).toFixed(6)} (wei: ${formatEther(data.value).slice(0, 10)}...)` : ''}
      </div>
      <div className="mt-1 text-[11px] text-app-muted">{shortAddress(address, 6)}</div>
    </div>
  )
}