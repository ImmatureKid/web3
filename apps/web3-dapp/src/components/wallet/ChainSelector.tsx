import { useSwitchChain } from 'wagmi'
import { chainMeta, supportedChains } from '@web3/core/config/wagmi'
import { useAccount } from 'wagmi'
import { useI18n } from '@web3/core/i18n'
import { Select } from '@web3/ui'

/** 链切换下拉框 */
export default function ChainSelector() {
  const { t } = useI18n()
  const { chain, isConnected } = useAccount()
  const { switchChain, isPending } = useSwitchChain()

  return (
    <Select className="!w-auto !py-1.5" value={chain?.id ?? ''}
      disabled={!isConnected || isPending}
      onChange={(e) => {
        const id = Number(e.target.value)
        if (id) switchChain({ chainId: id })
      }}
      aria-label={t('wallet.switchNetworkAria')}>
      {!isConnected && <option value="">{t('wallet.notConnectedShort')}</option>}
      {supportedChains.map((c) => (
        <option key={c.id} value={c.id}>
          {chainMeta[c.id]?.label ?? c.name}
        </option>
      ))}
    </Select>
  )
}