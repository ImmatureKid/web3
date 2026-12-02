import { useAccount } from 'wagmi'
import { useTokenEvents } from '@web3/core/hooks/useToken'
import { formatDateTime, formatTokenAmount, shortAddress } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'

/**
 * Transfer 事件流卡片。
 *
 * 对比项目里行情模块的 WebSocket：那里的「实时推送」来自中心化交易所服务器，
 * 这里的「实时推送」来自**区块链本身**（`eth_subscribe` 订阅链上日志）。
 */
export default function TokenEventsCard({
  token,
  chainId,
}: {
  token: TokenConfig
  chainId: number
}) {
  const { chain } = useAccount()
  const explorer = chain?.blockExplorers?.default?.url
  const { events, isLive, isPush, isLoadingHistory, historyError, loadHistory } = useTokenEvents(
    token,
    chainId,
  )

  return (
    <section className="panel p-4">
      <header className="panel-header -mx-4 -mt-4 mb-4 px-4">
        <span>Transfer 事件流</span>
        <div className="flex items-center gap-2">
          {isLive ? (
            <span className="chip chip-live">
              {isPush ? '链上推送订阅' : '链上轮询监听'}
            </span>
          ) : (
            <span className="chip chip-mock">监听未建立</span>
          )}
          <button
            type="button"
            className="btn !py-1 !text-xs"
            disabled={isLoadingHistory}
            onClick={() => loadHistory()}
          >
            {isLoadingHistory ? '拉取中...' : '拉取历史事件'}
          </button>
        </div>
      </header>

      {historyError && (
        <p className="mb-2 rounded bg-app-down/10 p-2 text-[11px] text-app-down">
          拉取历史事件失败：{historyError}
        </p>
      )}

      {events.length === 0 ? (
        <p className="py-6 text-center text-xs text-app-muted">
          暂无事件。可点击「拉取历史事件」回溯最近一段区块的 Transfer 日志。
        </p>
      ) : (
        <ul className="divide-y divide-app-border">
          {events.map((e) => (
            <li key={`${e.hash}-${e.blockNumber}`} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="tnum text-xs text-app-muted">{formatDateTime(e.timestamp)}</span>
                <span
                  className={`chip ${e.origin === 'live' ? 'chip-live' : 'chip-mock'}`}
                >
                  {e.origin === 'live' ? '实时' : '历史'}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <span className="tnum text-app-muted">{shortAddress(e.from, 6)}</span>
                <span className="text-app-muted">→</span>
                <span className="tnum text-app-muted">{shortAddress(e.to, 6)}</span>
                <span className="tnum ml-auto text-app-text">
                  {formatTokenAmount(e.value, token.decimals)} {token.symbol}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-app-muted">
                <span className="tnum">区块 {e.blockNumber.toString()}</span>
                {explorer && (
                  <a
                    className="truncate text-app-accent underline-offset-2 hover:underline"
                    href={`${explorer}/tx/${e.hash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shortAddress(e.hash, 8)}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-app-muted">
        viem 的 <code className="text-app-text">watchContractEvent</code> 会根据 transport 类型选择实现：
        配了 <code className="text-app-text">VITE_WS_RPC_*</code> 时走{' '}
        <code className="text-app-text">eth_subscribe</code>（节点主动推送）；
        未配时用 http transport，**退化为轮询**{' '}
        <code className="text-app-text">eth_getLogs</code>。
        历史事件同样走 <code className="text-app-text">eth_getLogs</code>（按区块范围查询）——
        只订阅不拉历史会漏掉页面打开之前发生的转账。
      </p>
    </section>
  )
}