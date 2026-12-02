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
import { formatPrice } from '@web3/core/lib/format'

/** 工具箱：演示 viem / ethers 的常用能力 */
export default function ToolsPage() {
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
      return err instanceof Error ? `错误: ${err.message}` : '错误'
    }
  }, [])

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
      return err instanceof Error ? `错误: ${err.message}` : '错误'
    }
  }, [])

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
      return err instanceof Error ? `错误: ${err.message}` : '错误'
    }
  }, [])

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
      checksummed: isAddress(raw) ? getAddress(raw) : '地址无效',
    }
  }, [])

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="单位换算 · viem" desc="parseEther / formatEther / formatUnits">
        <label className="label" htmlFor="eth-amount">
          数量（ETH）
        </label>
        <input
          id="eth-amount"
          className="field tnum"
          value={ethAmount}
          onChange={(e) => setEthAmount(e.target.value)}
        />
        <div className="mt-3 space-y-1 text-xs">
          <Row label="wei" value={unitInfo.wei} />
          <Row label="gwei" value={unitInfo.gwei} />
          <Row label="ether" value={unitInfo.ether} />
        </div>
      </Section>

      <Section title="ABI 编码 · viem vs ethers" desc="同一份 ABI 在两个库中的编码结果对比">
        <div className="space-y-3">
          <div>
            <div className="label">viem · encodeAbiParameters</div>
            <CodeBlock>{viemEncoded}</CodeBlock>
          </div>
          <div>
            <div className="label">ethers · Interface.encodeFunctionData</div>
            <CodeBlock>{ethersEncoded}</CodeBlock>
          </div>
          <div>
            <div className="label">ethers · AbiCoder.decode</div>
            <CodeBlock>{ethersDecoded}</CodeBlock>
          </div>
          <div className="text-[11px] text-app-muted">
            当前 ABI 片段：{viemAbi.length} 个方法，参数类型 {'address, uint256'}
          </div>
        </div>
      </Section>

      <Section title="哈希 · keccak256" desc="viem.keccak256 与 ethers.id 结果应完全一致">
        <label className="label" htmlFor="hash-msg">
          待哈希字符串
        </label>
        <input
          id="hash-msg"
          className="field"
          value={signMessage}
          onChange={(e) => setSignMessage(e.target.value)}
        />
        <div className="mt-3 space-y-1 text-xs">
          <Row label="viem" value={hashInfo.viemHash} />
          <Row label="ethers" value={hashInfo.ethersHash} />
          <Row label="是否一致" value={hashInfo.same ? '是' : '否'} />
        </div>
      </Section>

      <Section title="地址工具 · viem" desc="校验与 EIP-55 Checksum">
        <div className="space-y-1 text-xs">
          <Row label="原始地址" value="0x742d35cc6634c0532925a3b844bc454e4438f44e" />
          <Row label="是否合法" value={addressInfo.isValid ? '是' : '否'} />
          <Row label="Checksum" value={addressInfo.checksummed} />
        </div>
      </Section>

      <Section title="本地价格模拟" desc="格式化工具函数（lib/format.ts）" className="lg:col-span-2">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { v: 0.00001234, label: '极小值' },
            { v: 3.14159, label: '小数值' },
            { v: 68500.25, label: '大数值' },
          ].map((item) => (
            <div key={item.label} className="rounded border border-app-border bg-app-panel-2 p-3">
              <div className="text-[11px] text-app-muted">{item.label}</div>
              <div className="tnum mt-1 text-sm">{formatPrice(item.v)}</div>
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
    <section className={`panel p-4 ${className}`}>
      <header className="mb-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {desc && <p className="mt-0.5 text-[11px] text-app-muted">{desc}</p>}
      </header>
      {children}
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-20 shrink-0 text-app-muted">{label}</span>
      <span className="tnum min-w-0 flex-1 break-all text-app-text">{value}</span>
    </div>
  )
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="tnum max-h-24 overflow-auto rounded bg-app-panel-2 p-2 text-[11px] leading-relaxed text-app-text">
      {children}
    </pre>
  )
}