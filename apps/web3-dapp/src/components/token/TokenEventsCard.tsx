import { useAccount } from 'wagmi'
import { useTokenEvents } from '@web3/core/hooks/useToken'
import { useI18n } from '@web3/core/i18n'
import { formatDateTime, formatTokenAmount, shortAddress } from '@web3/core/lib/format'
import type { TokenConfig } from '@web3/core/types/token'
import { Button, Chip, Panel, Tnum } from '@web3/ui'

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
  const { t } = useI18n()
  const { chain } = useAccount()
  const explorer = chain?.blockExplorers?.default?.url
  const { events, isLive, isPush, isLoadingHistory, historyError, loadHistory } = useTokenEvents(
    token,
    chainId,
  )

  return (
    <Panel as="section" className="p-4">
      <Panel.Header as="header" className="-mx-4 -mt-4 mb-4 px-4">
        <span>{t('token.eventsTitle')}</span>
        <div className="flex items-center gap-2">
          {isLive ? (
            <Chip tone="live">
              {isPush ? t('token.pushSub') : t('token.pollSub')}
            </Chip>
          ) : (
            <Chip tone="mock">{t('token.listenNotReady')}</Chip>
          )}
          <Button className="!py-1 !text-xs" type="button"
            disabled={isLoadingHistory}
            onClick={() => loadHistory()}>
            {isLoadingHistory ? t('token.loadingEvents') : t('token.fetchHistory')}
          </Button>
        </div>
      </Panel.Header>

      {historyError && (
        <p className="mb-2 rounded bg-app-down/10 p-2 text-[11px] text-app-down">
          {t('token.fetchHistoryFailed', { message: historyError })}
        </p>
      )}

      {events.length === 0 ? (
        <p className="py-6 text-center text-xs text-app-muted">
          {t('token.noEvents')}
        </p>
      ) : (
        <ul className="divide-y divide-app-border">
          {events.map((e) => (
            <li key={`${e.hash}-${e.blockNumber}`} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <Tnum className="text-xs text-app-muted">{formatDateTime(e.timestamp)}</Tnum>
                <Chip tone={e.origin === 'live' ? 'live' : 'mock'}>
                  {e.origin === 'live' ? t('market.live') : t('token.history')}
                </Chip>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <Tnum className="text-app-muted">{shortAddress(e.from, 6)}</Tnum>
                <span className="text-app-muted">→</span>
                <Tnum className="text-app-muted">{shortAddress(e.to, 6)}</Tnum>
                <Tnum className="ml-auto text-app-text">
                  {formatTokenAmount(e.value, token.decimals)} {token.symbol}
                </Tnum>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-app-muted">
                <Tnum>{t('token.block', { number: e.blockNumber.toString() })}</Tnum>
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
        {t('token.eventsNote')}
      </p>
    </Panel>
  )
}