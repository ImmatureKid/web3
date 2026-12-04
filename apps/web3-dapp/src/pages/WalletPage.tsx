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
import { useI18n } from '@web3/core/i18n'
import { formatAmount, formatPrice, shortAddress } from '@web3/core/lib/format'
import { Button, Label, Panel, Textarea, Tnum } from '@web3/ui'

/** 钱包页：多链余额、签名测试、链切换 */
export default function WalletPage() {
  const { t } = useI18n()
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
      setError(err instanceof Error ? err.message : t('wallet.signFailed'))
    }
  }

  if (!isConnected) {
    return (
      <Panel className="mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">👛</div>
        <h2 className="mt-3 text-lg font-semibold">{t('wallet.notConnected')}</h2>
        <p className="mt-2 text-sm text-app-muted">
          {t('wallet.notConnectedHint')}
        </p>
      </Panel>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* 账户概览 */}
      <Panel as="section" className="p-4 lg:col-span-2">
        <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
          <span>{t('wallet.accountOverview')}</span>
          <Button className="!py-1 !text-xs" type="button" onClick={() => disconnect()}>
            {t('wallet.disconnect')}
          </Button>
        </Panel.Header>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-app-muted">{t('wallet.address')}</dt>
            <Tnum as="dd" className="mt-1 break-all text-sm" title={address}>
              {address}
            </Tnum>
          </div>
          <div>
            <dt className="text-xs text-app-muted">{t('wallet.currentNetwork')}</dt>
            <dd className="mt-1 text-sm">
              {chain ? (chainMeta[chain.id]?.label ?? chain.name) : t('common.unknown')}
              {chain && (
                <span className="ml-2 text-xs text-app-muted">
                  chainId: {chain.id}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-app-muted">{t('wallet.nativeBalance')}</dt>
            <Tnum as="dd" className="mt-1 text-sm">
              {isBalanceLoading
                ? t('common.loading')
                : balance
                  ? `${formatAmount(Number(balance.formatted))} ${balance.symbol}`
                  : '--'}
            </Tnum>
            {balance && (
              <Tnum as="dd" className="mt-0.5 text-xs text-app-muted">
                ≈ ${formatPrice(Number(balance.formatted) * 3000)}
              </Tnum>
            )}
          </div>
          <div>
            <dt className="text-xs text-app-muted">{t('wallet.connector')}</dt>
            <dd className="mt-1 text-sm">{chain?.name ?? '--'}</dd>
          </div>
        </dl>

        {/* 链切换 */}
        <div className="mt-5 border-t border-app-border pt-4">
          <h3 className="mb-2 text-sm font-semibold">{t('wallet.switchNetwork')}</h3>
          <div className="flex flex-wrap gap-2">
            {supportedChains.map((c) => (
              <Button
                key={c.id}
                type="button"
                disabled={isSwitching}
                onClick={() => switchChain({ chainId: c.id })}
                variant={chain?.id === c.id ? 'primary' : 'default'}
                className="!py-1.5 !text-xs"
              >
                {chainMeta[c.id]?.label ?? c.name}
              </Button>
            ))}
          </div>
        </div>
      </Panel>

      {/* 签名测试 */}
      <Panel as="section" className="p-4">
        <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
          <span>{t('wallet.messageSign')}</span>
        </Panel.Header>

        <Label htmlFor="sign-message">
          {t('wallet.signContent')}
        </Label>
        <Textarea className="h-20 resize-none font-mono text-xs" id="sign-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)} />

        <Button variant="primary" className="mt-3 w-full" type="button"
          disabled={isSigning || !message}
          onClick={handleSign}>
          {isSigning ? t('wallet.signing') : t('wallet.signAction')}
        </Button>

        {error && (
          <p className="mt-3 rounded bg-app-down/10 p-2 text-xs text-app-down">{error}</p>
        )}

        {signature && (
          <div className="mt-3">
            <Label as="div">{t('wallet.signResult')}</Label>
            <Tnum as="p" className="max-h-24 overflow-y-auto break-all rounded bg-app-panel-2 p-2 text-[11px] text-app-muted">
              {signature}
            </Tnum>
          </div>
        )}
      </Panel>

      {/* 多链余额概览 */}
      <Panel as="section" className="p-4 lg:col-span-3">
        <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
          <span>{t('wallet.multiChainBalance')}</span>
          <span className="text-[11px] font-normal text-app-muted">
            {t('wallet.multiChainHint')}
          </span>
        </Panel.Header>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {supportedChains.map((c) => (
            <ChainBalanceCard key={c.id} chainId={c.id} address={address} />
          ))}
        </div>
      </Panel>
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
      <Tnum as="div" className="mt-2 text-sm">
        {isPending ? '...' : data ? formatAmount(Number(data.formatted)) : '--'}
        <span className="ml-1 text-xs text-app-muted">{data?.symbol ?? ''}</span>
      </Tnum>
      <Tnum as="div" className="mt-0.5 text-[11px] text-app-muted">
        {data ? `${Number(data.formatted).toFixed(6)} (wei: ${formatEther(data.value).slice(0, 10)}...)` : ''}
      </Tnum>
      <div className="mt-1 text-[11px] text-app-muted">{shortAddress(address, 6)}</div>
    </div>
  )
}