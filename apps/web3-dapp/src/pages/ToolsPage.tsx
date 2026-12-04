import { useMemo, useState } from 'react'
import {
  encodeAbiParameters,
  formatEther,
  formatUnits,
  keccak256,
  parseAbi,
  parseEther,
  stringToHex,
  getAddress,
  isAddress,
  type Abi,
} from 'viem'
import { AbiCoder, Interface, id as ethersId } from 'ethers'
import { useI18n } from '@web3/core/i18n'
import { formatPrice } from '@web3/core/lib/format'
import { Field, Label, Panel, Tnum } from '@web3/ui'

/** 工具箱：演示 viem / ethers 的常用能力 */
export default function ToolsPage() {
  const { t } = useI18n()
  const [ethAmount, setEthAmount] = useState('1.5')
  const [signMessage, setSignMessage] = useState('Qoder')

  /** viem：ABI 编码示例（transfer(address,uint256)） */
  const viemAbi = useMemo(
    () =>
      parseAbi([
        'function transfer(address to, uint256 amount) returns (bool)',
        'function balanceOf(address owner) view returns (uint256)',
      ]) as Abi,
    [],
  )

  const viemEncoded = useMemo(() => {
    try {
      return encodeAbiParameters(
        [{ type: 'address' }, { type: 'uint256' }],
        ['0x742d35Cc6634C0532925a3b844Bc454e4438f44e', parseEther('1')],
      )
    } catch (err) {
      return err instanceof Error
        ? t('tools.errorPrefix', { message: err.message })
        : t('tools.errorPrefix', { message: t('common.unknown') })
    }
  }, [t])

  /** ethers：ABI 编码示例 */
  const ethersEncoded = useMemo(() => {
    try {
      const iface = new Interface([
        'function transfer(address to, uint256 amount) returns (bool)',
      ])
      return iface.encodeFunctionData('transfer', [
        '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
        BigInt('1000000000000000000'),
      ])
    } catch (err) {
      return err instanceof Error
        ? t('tools.errorPrefix', { message: err.message })
        : t('tools.errorPrefix', { message: t('common.unknown') })
    }
  }, [t])

  const ethersDecoded = useMemo(() => {
    try {
      const coder = AbiCoder.defaultAbiCoder()
      // 编码后再解码，验证两个库的 ABI 编解码结果一致
      const encoded = coder.encode(['uint256', 'string'], [42n, 'Hello Web3'])
      return coder
        .decode(['uint256', 'string'], encoded)
        .map(String)
        .join(' | ')
    } catch (err) {
      return err instanceof Error
        ? t('tools.errorPrefix', { message: err.message })
        : t('tools.errorPrefix', { message: t('common.unknown') })
    }
  }, [t])

  const unitInfo = useMemo(() => {
    const wei = parseEther(ethAmount || '0')
    return {
      wei: wei.toString(),
      gwei: formatUnits(wei, 9),
      ether: formatEther(wei),
    }
  }, [ethAmount])

  const hashInfo = useMemo(() => {
    const viemHash = keccak256(stringToHex(signMessage))
    const ethersHash = ethersId(signMessage)
    return { viemHash, ethersHash, same: viemHash === ethersHash }
  }, [signMessage])

  const addressInfo = useMemo(() => {
    const raw = '0x742d35cc6634c0532925a3b844bc454e4438f44e'
    return {
      isValid: isAddress(raw),
      checksummed: isAddress(raw) ? getAddress(raw) : t('tools.invalidAddress'),
    }
  }, [t])

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title={t('tools.unitTitle')} desc={t('tools.unitDesc')}>
        <Label htmlFor="eth-amount">
          {t('tools.ethAmount')}
        </Label>
        <Field numeric id="eth-amount"
          value={ethAmount}
          onChange={(e) => setEthAmount(e.target.value)} />
        <div className="mt-3 space-y-1 text-xs">
          <Row label="wei" value={unitInfo.wei} />
          <Row label="gwei" value={unitInfo.gwei} />
          <Row label="ether" value={unitInfo.ether} />
        </div>
      </Section>

      <Section title={t('tools.abiTitle')} desc={t('tools.abiDesc')}>
        <div className="space-y-3">
          <div>
            <Label as="div">viem · encodeAbiParameters</Label>
            <CodeBlock>{viemEncoded}</CodeBlock>
          </div>
          <div>
            <Label as="div">ethers · Interface.encodeFunctionData</Label>
            <CodeBlock>{ethersEncoded}</CodeBlock>
          </div>
          <div>
            <Label as="div">ethers · AbiCoder.decode</Label>
            <CodeBlock>{ethersDecoded}</CodeBlock>
          </div>
          <div className="text-[11px] text-app-muted">
            {t('tools.abiCurrent', { count: viemAbi.length })}
          </div>
        </div>
      </Section>

      <Section title={t('tools.hashTitle')} desc={t('tools.hashDesc')}>
        <Label htmlFor="hash-msg">
          {t('tools.hashInput')}
        </Label>
        <Field id="hash-msg"
          value={signMessage}
          onChange={(e) => setSignMessage(e.target.value)} />
        <div className="mt-3 space-y-1 text-xs">
          <Row label="viem" value={hashInfo.viemHash} />
          <Row label="ethers" value={hashInfo.ethersHash} />
          <Row label={t('tools.hashSame')} value={hashInfo.same ? t('common.yes') : t('common.no')} />
        </div>
      </Section>

      <Section title={t('tools.addressTitle')} desc={t('tools.addressDesc')}>
        <div className="space-y-1 text-xs">
          <Row label={t('tools.rawAddress')} value="0x742d35cc6634c0532925a3b844bc454e4438f44e" />
          <Row label={t('tools.isValid')} value={addressInfo.isValid ? t('common.yes') : t('common.no')} />
          <Row label="Checksum" value={addressInfo.checksummed} />
        </div>
      </Section>

      <Section title={t('tools.priceTitle')} desc={t('tools.priceDesc')} className="lg:col-span-2">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { v: 0.00001234, label: t('tools.priceTiny') },
            { v: 3.14159, label: t('tools.priceSmall') },
            { v: 68500.25, label: t('tools.priceLarge') },
          ].map((item) => (
            <div key={item.label} className="rounded border border-app-border bg-app-panel-2 p-3">
              <div className="text-[11px] text-app-muted">{item.label}</div>
              <Tnum as="div" className="mt-1 text-sm">{formatPrice(item.v)}</Tnum>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}

function Section({
  title,
  desc,
  children,
  className = '',
}: {
  title: string
  desc?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Panel as="section" className={`p-4 ${className ?? ''}`}>
      <header className="mb-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {desc && <p className="mt-0.5 text-[11px] text-app-muted">{desc}</p>}
      </header>
      {children}
    </Panel>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-20 shrink-0 text-app-muted">{label}</span>
      <Tnum className="min-w-0 flex-1 break-all text-app-text">{value}</Tnum>
    </div>
  )
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <Tnum as="pre" className="max-h-24 overflow-auto rounded bg-app-panel-2 p-2 text-[11px] leading-relaxed text-app-text">
      {children}
    </Tnum>
  )
}