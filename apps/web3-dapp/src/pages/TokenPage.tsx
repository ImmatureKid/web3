import { useAccount } from 'wagmi'
import { getTokenConfig } from '@web3/core/config/tokens'
import TokenApproveCard from '@/components/token/TokenApproveCard'
import TokenBalanceCard from '@/components/token/TokenBalanceCard'
import TokenEventsCard from '@/components/token/TokenEventsCard'
import TokenTransferCard from '@/components/token/TokenTransferCard'
import { Chip, Panel } from '@web3/ui'

/**
 * 代币页：ERC-20 合约的读 / 写 / 事件三条链路。
 *
 * 与行情页的根本区别：
 *
 * - 行情页的数据来自中心化服务器，接口挂了可以降级成本地 Mock
 * - 代币页的数据来自区块链，**读失败就显示失败**，绝不伪造链上数据
 *
 * 降级策略在这里必须「诚实」——伪造的余额会让人误以为链上真的有钱。
 */
export default function TokenPage() {
  const { address, chain, isConnected } = useAccount()
  const chainId = chain?.id
  const token = getTokenConfig(chainId)

  if (!isConnected) {
    return (
      <Panel className="mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">🪙</div>
        <h2 className="mt-3 text-lg font-semibold">尚未连接钱包</h2>
        <p className="mt-2 text-sm text-app-muted">
          代币余额、授权、转账都依赖钱包地址，请先点击右上角「连接钱包」。
        </p>
      </Panel>
    )
  }

  if (!chainId || !token) {
    return (
      <Panel className="mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">⚙️</div>
        <h2 className="mt-3 text-lg font-semibold">当前链未配置代币</h2>
        <p className="mt-2 text-sm text-app-muted">
          当前网络：{chain?.name ?? '未知'}（chainId: {chainId ?? '--'}）。
          <br />
          请切换到已内置代币的链，或在 <code>.env</code> 中配置
          <code> VITE_TOKEN_ADDRESS</code> 指定任意链上的 ERC-20 合约。
        </p>
      </Panel>
    )
  }

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">ERC-20 合约交互</h2>
          <Chip tone="mock">{chain?.name}</Chip>
          <Chip tone="live">{token.symbol}</Chip>
          <span className="text-[11px] text-app-muted">
            三条链路：读（eth_call）· 写（钱包签名）· 事件（eth_subscribe）
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          读操作走 RPC 节点，不消耗 Gas、不需要签名；写操作由钱包代签并广播，
          拿到交易哈希后轮询回执确认上链结果；事件订阅直接监听链上日志推送。
          链上数据**不做 Mock 降级**——读不到就是读不到。
        </p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <TokenBalanceCard token={token} chainId={chainId} account={address} />
        <TokenApproveCard token={token} chainId={chainId} account={address} />
        <TokenTransferCard token={token} chainId={chainId} account={address} />
        <TokenEventsCard token={token} chainId={chainId} />
      </div>
    </div>
  )
}