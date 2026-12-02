# 015. K 线周期切换（tab）执行了啥代码、分别有啥作用

> **一句话结论**：点一下 tab **只执行一行** `setTimeframe(value)`，但这一个字段的改变会**同时触发三条独立链路**：历史 K 线重查（React Query）、实时 K 线的 WebSocket 重建、图表全量重绘。Mock 侧则是「**时间轴按新周期重新对齐、形态重新生成、但价格锚点保持不变**」。

---

## 问题背景

- **原始疑问**：K 线的 tab 切换执行了啥代码，分别有啥作用
- **涉及文件**：
  - [`src/components/market/TimeframeSelector.tsx`](../src/components/market/TimeframeSelector.tsx)
  - [`src/store/marketStore.ts`](../src/store/marketStore.ts)
  - [`src/hooks/useKlines.ts`](../src/hooks/useKlines.ts)
  - [`src/hooks/useLiveKline.ts`](../src/hooks/useLiveKline.ts)
  - [`src/components/chart/KlineChart.tsx`](../src/components/chart/KlineChart.tsx)
  - [`src/lib/mock.ts`](../src/lib/mock.ts)
  - [`src/config/constants.ts`](../src/config/constants.ts)
- **关联笔记**：[013](./013-rpc-urls-usage.md)、[014](./014-connect-wallet-flow-and-multi-wallet.md)

---

## 一、点击那一下，只执行了一行

`src/components/market/TimeframeSelector.tsx:10-27`：

```tsx
export default function TimeframeSelector() {
  const timeframe = useMarketStore((s) => s.timeframe)
  const setTimeframe = useMarketStore((s) => s.setTimeframe)

  return (
    <div className="flex items-center gap-1" role="tablist" aria-label="K 线周期">
      {TIMEFRAMES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={timeframe === t.value}
          onClick={() => setTimeframe(t.value)}     // ← 就是这一行
          className={...}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
```

**`onClick={() => setTimeframe(t.value)}`** —— 全部动作就这一行。

注意它是**受控的**：`value` 来自 store，`setTimeframe` 写回 store。store 是唯一真相源。

---

## 二、一次切换触发的 5 个连锁反应

```
点击「1小时」
    ↓
① setTimeframe('1h')          → zustand 写入
    ↓
② marketStore.timeframe = '1h' → localStorage 持久化
    ↓
③ MarketPage 重新渲染
   const timeframe = useMarketStore((s) => s.timeframe)   ← 值变了
    ↓
④ 三条数据链路同时响应：
   ├─ useKlines: queryKey 变了 → React Query 发新请求
   ├─ useLiveKline: useEffect 依赖变了 → 断开旧 WS，连新 WS
   └─ KlineChart: candles 变了 → setData() 全量重绘 + fitContent()
    ↓
⑤ 图表显示新周期
```

**关键：一个点击，牵动 3 条独立的数据链路。**

---

## 三、链路 A：历史 K 线（React Query）

`src/hooks/useKlines.ts:12-25`：

```ts
export function useKlines(symbol: string, timeframe: Timeframe, limit = 300) {
  return useQuery({
    queryKey: ['klines', symbol, timeframe, limit] as const,   // ← timeframe 在 key 里
    queryFn: () => fetchKlines(symbol, timeframe, limit),
    placeholderData: () => ({
      data: generateKlines(symbol, timeframe, limit),
      source: 'mock' as const,
      reason: '正在获取实时行情...',
    }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
}
```

**`timeframe` 在 `queryKey` 里**，所以切换 = 一个全新查询。

| 阶段 | 发生什么 | 界面表现 |
| --- | --- | --- |
| 1 | queryKey 变 → 缓存 miss | 立刻用 `placeholderData` 渲染 |
| 2 | `placeholderData` 是 `generateKlines(symbol, 新周期, limit)` | **图表立刻有新周期的形状，不是空白** |
| 3 | `fetchKlines` 发请求 | 右上角显示「刷新中...」 |
| 4 | 返回真数据 → 覆盖占位 | 或降级为 Mock（`source: 'mock'`） |

> **`placeholderData` 是函数形式，每次都执行**。所以切换周期时，占位数据是**按新周期重新生成的**，不是上一周期的旧数据。
>
> 这与 `keepPreviousData: true` 不同——后者会复用上一周期数据，**切换瞬间显示的是错误周期的 K 线**，反而更糟。

---

## 四、链路 B：实时 K 线（WebSocket 重建）

`src/hooks/useLiveKline.ts:30-94`：

```ts
useEffect(() => {
  setLiveCandle(null)        // ① 清空旧的实时K线
  setStatus('connecting')    // ② 状态重置

  let disposed = false
  let mockTimer: number | null = null

  const stopMock = () => { ... }

  const startMock = () => { ... }

  const disposeStream = connectKlineStream(   // ③ 建立新连接
    symbol,
    timeframe,                                 // ← 新周期
    ({ candle }) => {
      if (disposed) return
      stopMock()
      setStatus('live')
      seedRef.current = candle
      setLiveCandle(candle)
    },
    () => {
      if (disposed) return
      startMock()
    },
  )

  return () => {              // ④ 清理：effect 重跑前先执行这个
    disposed = true
    stopMock()
    disposeStream()          //    关闭旧的 WebSocket
  }
}, [symbol, timeframe])      // ← 依赖变了 → 整个 effect 重跑
```

### 完整的切换时序

```
timeframe: '1h' → '5m'
    ↓
React 先跑 cleanup（依赖变了）
    ├─ disposed = true          ← 防止旧回调污染
    ├─ stopMock()               ← 清掉旧的 2s 定时器
    └─ disposeStream()          ← close() 旧 WebSocket
    ↓
再跑新的 effect
    ├─ setLiveCandle(null)      ← 旧实时K线清空
    ├─ setStatus('connecting')  ← chip 变成「连接中...」
    └─ connectKlineStream(symbol, '5m', ...)  ← 新 URL
    ↓
新 WS 的 URL（api/stream.ts:28-30）
wss://stream.binance.com:9443/ws/btcusdt@kline_5m
                              ↑ 小写 + 新周期
```

### 三个关键细节

**① cleanup 先于新 effect**

React 的规则：**依赖变化时，先跑上一次的 cleanup，再跑新的 effect**。这保证旧 WebSocket 一定被关闭，不会泄漏。

**② `disposed` 标志防竞态**

旧 WS 的 `onmessage` 可能已经在网络队列里了。`if (disposed) return` 让这些迟到的回调**直接丢弃**，不会污染新周期的数据。

**③ `stopMock()` 的位置**

新 WS 收到第一帧时调 `stopMock()`。这样**真数据一来，Mock 立刻停**，不会出现两个推送源打架。

---

## 五、链路 C：图表重绘

`src/components/chart/KlineChart.tsx:120-146`：

```tsx
// 历史数据 -> setData
useEffect(() => {
  const candleSeries = candleSeriesRef.current
  const volumeSeries = volumeSeriesRef.current
  if (!candleSeries || !volumeSeries || candles.length === 0) return

  const sorted = [...candles].sort((a, b) => a.time - b.time)

  candleSeries.setData(sorted.map((k) => ({ time: k.time as UTCTimestamp, open: k.open, ... })))
  volumeSeries.setData(sorted.map((k) => ({ time: k.time as UTCTimestamp, value: k.volume, color: ... })))

  chartRef.current?.timeScale().fitContent()    // ← 关键
}, [candles])
```

**`fitContent()` 是切换周期后必须调用的**——1 分钟和 1 天的 K 线**时间跨度差 1440 倍**，不重新适配的话图上只会挤成一根线。

### 三个 effect 的分工

| effect | 依赖 | API | 触发时机 |
| --- | --- | --- | --- |
| 初始化 | `[height]` | `createChart()` | 只执行一次 |
| 历史数据 | `[candles]` | `setData()` | 切换周期/交易对 |
| 实时数据 | `[liveCandle]` | `update()` | 每帧 |

**`setData` 是全量替换，`update` 是增量更新。**

---

## 六、mock.ts 里周期怎么起作用

### ① `TIMEFRAMES` 常量（`src/config/constants.ts:28-36`）

```ts
export const TIMEFRAMES: { value: Timeframe; label: string; seconds: number }[] = [
  { value: '1m',  label: '1分',   seconds: 60 },
  { value: '5m',  label: '5分',   seconds: 300 },
  { value: '15m', label: '15分',  seconds: 900 },
  { value: '30m', label: '30分',  seconds: 1800 },
  { value: '1h',  label: '1小时', seconds: 3600 },
  { value: '4h',  label: '4小时', seconds: 14400 },
  { value: '1d',  label: '1天',   seconds: 86400 },
]
```

**`seconds` 字段是关键**——它是「周期」与「时间戳步长」之间的桥梁。`value` 拿去发请求，`seconds` 用来算时间。

### ② `timeframeSeconds` 查表（`src/lib/mock.ts:60-62`）

```ts
export function timeframeSeconds(timeframe: Timeframe): number {
  return TIMEFRAMES.find((t) => t.value === timeframe)?.seconds ?? 3600
}
```

实测：

```
1m   → 60 秒
5m   → 300 秒
1h   → 3600 秒
1d   → 86400 秒
未知值 fallback → 3600    ← 找不到就回落 1 小时
```

**`?? 3600` 是防御性写法**：万一传进来不在列表里的值，不会崩，退化成 1 小时。

### ③ 时间轴对齐（`src/lib/mock.ts:74-75`）

```ts
const step = timeframeSeconds(timeframe)
const end = Math.floor(now / 1000 / step) * step
```

这行是**整个 mock 里最精巧的地方**。实测：

```
当前时间(ms) = 1795763357464
1m  step=   60s  end=1795763340  → 2026-11-27 07:09:00  对齐到整点? true
1h  step= 3600s  end=1795762800  → 2026-11-27 07:00:00  对齐到整点? true
1d  step=86400s  end=1795737600  → 2026-11-27 00:00:00  对齐到整点? true
```

**`Math.floor(now / 1000 / step) * step` 把当前时间「向下取整到周期边界」。**

- 1h → 对齐到整点（07:00:00）
- 1d → 对齐到 UTC 零点（00:00:00）

**为什么重要？** 真实的 K 线**必然对齐周期边界**。1 小时的 K 线一定从整点开始，1 天的从零点开始。如果 mock 生成的时间戳是「当前时刻往前推 300 分钟」，那 1 天的 K 线就会从 13:47 开始——**和真实交易所的数据对不上，视觉上很假**。

### ④ K 线间隔验证

```
1m  相邻间隔 = 60, 60, 60  秒
1h  相邻间隔 = 3600, 3600, 3600  秒
```

**间隔严格等于周期秒数**，没有漂移。

### ⑤ 随机种子含 timeframe（`src/lib/mock.ts:76`）

```ts
const rand = mulberry32(hashString(`${symbol}-${timeframe}`))
```

种子是 `symbol-timeframe` 的哈希，所以**同一周期每次刷新结果相同**（稳定），**不同周期形态不同**（真实感）。

实测：

```
=== 同一 symbol 换周期 ===
1m   首根 open=66884.15  末根 close=66598.52  波动幅度=-0.427%
5m   首根 open=66974.75  末根 close=66598.52  波动幅度=-0.562%
1h   首根 open=66328.03  末根 close=66598.52  波动幅度= 0.408%
1d   首根 open=66249.16  末根 close=66598.52  波动幅度= 0.527%
```

**末根价格完全相同，但形态和涨跌幅不同。**

原因：`anchorPrice(symbol)` **只依赖 symbol，不依赖 timeframe**（实测 `anchorPrice(BTCUSDT)` = 66598.52379996 恒定）。

而 `calibrate()` 会把整条序列缩放到这个锚点。所以：

```
换周期 → 新的随机形态 → 但末根仍被拉回同一个锚点价
```

**这正是设计意图**：切周期时**价格基准不变**（用户不会觉得价格跳变了），但**走势形态变了**（不同周期波动幅度不同，真实感更强）。

---

## 七、完整时序图

```
用户点「1小时」
   │
   │ ① TimeframeSelector.tsx:17
   │    onClick → setTimeframe('1h')
   │
   │ ② marketStore.ts:22
   │    set({ timeframe: '1h' }) → persist 写入 localStorage
   │
   │ ③ MarketPage.tsx:17 重新渲染
   │    const timeframe = useMarketStore((s) => s.timeframe)
   │
   ├─ ④A useKlines.ts:14
   │      queryKey ['klines','BTCUSDT','1h',300] 变了
   │      → placeholderData 立刻渲染新周期 Mock
   │      → fetchKlines('BTCUSDT','1h',300) 发请求
   │
   ├─ ④B useLiveKline.ts:94 依赖 [symbol, timeframe] 变了
   │      cleanup: disposed=true, stopMock(), disposeStream()
   │      新 effect: setLiveCandle(null), setStatus('connecting')
   │                 connectKlineStream(..., '1h', ...)
   │
   └─ ④C KlineChart.tsx:146 依赖 [candles] 变了
          setData(全量) + volumeSeries.setData()
          timeScale().fitContent()

   ▼
图表显示 1 小时 K 线
```

---

## 八、注意事项 / 坑

### 坑 1：切换周期会重开 WebSocket

**每次切周期 = 断开旧 WS + 建立新 WS**。因为 Binance 的 K 线流是**按周期分流的**：

```
wss://.../btcusdt@kline_1m
wss://.../btcusdt@kline_5m     ← 不同 URL，不同连接
```

**快速连点 7 个 tab 会开 7 次连接**。cleanup 保证了旧连接会关，但如果网络慢，可能有短暂的连接风暴。

### 坑 2：`fitContent()` 不能省

切换周期后不调 `fitContent()`，1 分钟（跨度 5 小时）和 1 天（跨度 100 天）的 K 线会用同一套坐标，**图会挤成一根竖线**。

### 坑 3：`placeholderData` 是函数，每次重新生成

```ts
placeholderData: () => ({ data: generateKlines(symbol, timeframe, limit), ... })
```

**每次切周期都会重新跑一遍 `generateKlines`**（300 根 K 线的计算）。这不便宜，但换来的是「占位数据的周期和目标周期一致」。

### 坑 4：切回来会命中缓存

`staleTime: 30_000` 内切走再切回来，**直接用缓存，不发请求**。超过 30 秒才会重新请求。

所以「1h → 5m → 1h」如果 30 秒内完成，**第二次 1h 是瞬时的**。

### 坑 5：Mock 定时器必须清

```ts
const stopMock = () => {
  if (mockTimer !== null) {
    window.clearInterval(mockTimer)
    mockTimer = null
  }
}
```

**不清的话，切 7 次周期会留下 7 个 2 秒定时器**，每个都在 `setLiveCandle`——页面会卡死。

### 坑 6：`Timeframe` 是联合类型

`src/types/market.ts:4`：

```ts
export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d'
```

**加新周期要改两处**：`types/market.ts` 的联合类型 + `constants.ts` 的 `TIMEFRAMES` 数组。漏了会 TS 报错（这是好事）。

### 坑 7：清理函数捕获的变量

`useLiveKline` 的 cleanup 里用的是 `disposeStream`（effect 内创建的局部变量），不是 ref，所以**每次 effect 重跑都会拿到当次正确的清理函数**。这比用 ref 存更安全——如果用 ref，React 19 的 StrictMode 双调用下容易拿到过期的引用。

---

## 九、KlineChart.tsx 的三个 useEffect 与两个 series 实例

> 本节补充说明 [`src/components/chart/KlineChart.tsx`](../src/components/chart/KlineChart.tsx) 的内部结构，与「周期切换」主题直接相关。

### 三个 effect 的分工

```
┌──────────────────────────────────────────────────┐
│ effect 1  依赖 [height]      只跑一次             │
│   → createChart()  创建图表                      │
│   → addSeries()   创建蜡烛图 + 成交量两条 series   │
│   → cleanup: chart.remove()                      │
├──────────────────────────────────────────────────┤
│ effect 2  依赖 [candles]     切周期/切交易对时跑   │
│   → setData() 全量替换历史数据                │
│   → fitContent()   重新适配坐标轴                 │
├──────────────────────────────────────────────────┤
│ effect 3  依赖 [liveCandle]  每来一帧跑          │
│   → update()       增量更新最后一根               │
└──────────────────────────────────────────────────┘
```

### 两条 series 的生命周期

```
① 首次渲染
   candleSeriesRef.current = null
   ↓
② effect 1 执行（依赖 [height]）
   const s = chart.addSeries(CandlestickSeries, {...})   ← 创建
   candleSeriesRef.current = s                          ← 存进 ref
   ↓
③ effect 2 执行（依赖 [candles]）
   const candleSeries = candleSeriesRef.current   ← 取出来
   candleSeries.setData(...)                      ← 全量写入
   ↓
④ effect 3 执行（依赖 [liveCandle]）
   const candleSeries = candleSeriesRef.current   ← 再取出来
   candleSeries.update(...)                       ← 增量更新
   ↓
⑤ 组件卸载 / effect 1 cleanup
   chart.remove()
   candleSeriesRef.current = null   ← 置空
```

### 为什么要多写 `const xxx = xxxRef.current` 两行

`KlineChart.tsx:150-151`：

```tsx
const candleSeries = candleSeriesRef.current
const volumeSeries = volumeSeriesRef.current
if (!candleSeries || !volumeSeries || !liveCandle) return
```

**目的是让 TypeScript 的控制流分析（Control Flow Analysis）生效。**

`ref.current` 的类型是 `ISeriesApi<'Candlestick'> | null`。虽然上一行做了非空检查，但 **TS 无法确定「检查过之后 `ref.current` 一定非 null」**——因为 `ref.current` 是**可变的属性**，两次读取之间 TS 保守地认为它可能被人改掉。

**只有把值存到 `const` 局部变量，TS 才会帮你窄化（narrowing）。**

三种写法的对比：

```tsx
// 写法 A：局部 const（✅ 本项目采用）
const s = candleSeriesRef.current
if (!s) return
s.update(...)

// 写法 B：直接用 ref.current + 非空断言
if (!candleSeriesRef.current) return
candleSeriesRef.current!.update(...)      // ← 用 ! 压制 TS，很脏

// 写法 C：可选链
candleSeriesRef.current?.update(...)      // ← 可能 null 时静默跳过，会吞掉 bug
```

**写法 A 最好**：既让 TS 满意，又没有 `!` 的隐患，也没有 `?.` 静默失败的隐患。

附带的性能好处：`ref.current` 每次读要走 React 内部字段访问，局部变量读的是栈上的普通变量。**在 60fps 的实时更新循环里，这个差异虽然微小但真实存在。**

### `ISeriesApi` 与泛型约束

从包类型定义抓取：

```ts
export interface ISeriesApi<
  TSeriesType extends SeriesType,
  HorzScaleItem = Time,
  TData = SeriesDataItemTypeMap<HorzScaleItem>[TSeriesType],
  ...
> {
  applyOptions(options: TPartialOptions): void;
  priceScale(): IPriceScaleApi;
  setData(data: TData[]): void;
  update(bar: TData, historicalUpdate?: boolean): void;
}
```

**泛型第一个参数决定「这条序列能接受什么形状的数据」**：

| 变量 | 类型 | 接受的数据 |
| --- | --- | --- |
| `candleSeries` | `ISeriesApi<'Candlestick'>` | `{time, open, high, low, close}` |
| `volumeSeries` | `ISeriesApi<'Histogram'>` | `{time, value, color}` |

**传错形状 TypeScript 直接报错**——比如给 `volumeSeries.update()` 传 `open/high/low/close`，编译就过不了。

### 为什么用 ref 而不是普通变量或 state

| 特性 | 普通变量 | `useState` | **`useRef`** |
| --- | --- | --- | --- |
| 跨渲染持久化 | ❌ 会被重置 | ✅ | ✅ |
| 修改不触发重渲染 | ✅ | ❌ 会触发 | ✅ |

- 普通变量：每次重渲染被重置，而 effect 在渲染后执行，那时已没了
- `useState`：每次 `setChart` 都触发重渲染，而实例只在初始化时创建一次

**`useRef` = 跨渲染持久化 + 不触发渲染**，正好符合「保存命令式图表对象」。

### `!liveCandle` 守卫为什么关键

切周期时 `useLiveKline` 会 `setLiveCandle(null)` 清空旧的 → **`liveCandle` 从有值变成 `null`，effect 3 会多跑一次**。

如果没有 `!liveCandle` 守卫，`liveCandle.time` 就会在 `null` 上取属性 → **运行时崩溃**。

### lightweight-charts v5 的 `addSeries` 是 breaking change

```ts
// typings.d.ts:1640
addSeries<T extends SeriesType>(
  definition: SeriesDefinition<T>,
  options?: SeriesPartialOptionsMap[T],
  paneIndex?: number
): ISeriesApi<T, HorzScaleItem>
```

实际导出（从 `lightweight-charts.development.mjs` 确认）：

```js
export { areaSeries as AreaSeries, barSeries as BarSeries,
         baselineSeries as BaselineSeries, candlestickSeries as CandlestickSeries,
         histogramSeries as HistogramSeries, lineSeries as LineSeries, ... }
```

| v4 | v5 |
| --- | --- |
| `chart.addCandlestickSeries(opts)` | `chart.addSeries(CandlestickSeries, opts)` |
| `chart.addHistogramSeries(opts)` | `chart.addSeries(HistogramSeries, opts)` |
| `chart.addLineSeries(opts)` | `chart.addSeries(LineSeries, opts)` |

**网上大量老教程是 v4 的写法，照抄会报 `addCandlestickSeries is not a function`。**

### effect 1 只「搭台」，effect 2 才「演戏」——以及一个真实隐患

`KlineChart.tsx:38-117`（依赖 `[height]`）**只做三件事**：

```tsx
const chart = createChart(container, {...})                       // ① 创建图表
const candleSeries = chart.addSeries(CandlestickSeries, {...})   // ② 创建蜡烛序列
const volumeSeries = chart.addSeries(HistogramSeries, {...})     // ③ 创建成交量序列

chartRef.current = chart
candleSeriesRef.current = candleSeries
volumeSeriesRef.current = volumeSeries

return () => {
  chart.remove()          // ← 销毁
  candleSeriesRef.current = null
}
```

**没有 `setData`，一个数据都没写。**

#### 职责边界表

| effect | 依赖 | 干什么 | 写数据吗 |
| --- | --- | --- | --- |
| effect 1 | `[height]` | 建图表 + 建两条序列 | ❌ **不写** |
| effect 2 | `[candles]` | `setData` 全量 + `fitContent` | ✅ 写历史 |
| effect 3 | `[liveCandle]` | `update` 增量 | ✅ 写实时 |

#### 隐患：height 变化会导致图表空白

**effect 1 依赖 `[height]`，effect 2 依赖 `[candles]`，两者解耦。**

模拟 React 的 effect 调度（依赖变化 → 先 cleanup 再 effect）实测：

```
【渲染 1】height=520, candles=[300根]
    -> setData(300根) 写入
  effect(effect1)
  effect(effect2)
  状态: chart#1 已有数据 = true

【渲染 2】height=600（变了）, candles 不变
    -> chart.remove() 已调用, ref 置空
  cleanup(effect1)
  effect(effect1)          ← 重建了一个全新的空图表
  skip(effect2)  依赖未变   ← setData 没有再执行！

  >>> 最终状态: chart#2（全新空图） 已有数据 = false
  >>> 结论: ★ 图表是空的！数据丢失
```

**当 `height` 变化时：**

1. effect 1 的 cleanup 执行 → `chart.remove()` 销毁旧图表，ref 置 null
2. effect 1 重跑 → `createChart()` + `addSeries()` → **全新的空图表**
3. effect 2 因为 `candles` 没变 → **被跳过**
4. 结果：**图表空白，直到下一次 `candles` 变化才恢复**

#### 为什么现在没出问题

**① `height` 目前是常量**

`MarketPage.tsx`：

```tsx
<KlineChart candles={candles} liveCandle={liveCandle} height={520} />
```

**硬编码 520，永远不变** → effect 1 只跑一次 → 隐患不触发。

**② `autoSize: true` 才是真正的响应式方案**

lightweight-charts 的 `autoSize` 内部用 `ResizeObserver`，容器尺寸变化时**自动重绘**——**根本不需要重建图表**。

所以 `height` 这个 prop 在这个组件里**几乎是多余的**：

```tsx
// effect 1 第 43 行
height: container.clientHeight || height,
```

容器高度就是 `height`（JSX 里 `style={{ height: `${height}px` }}`），所以 `clientHeight || height` 里 `height` 那个兜底**几乎永远用不到**。

**真正的自适应靠的是 `autoSize: true`，不是这个 prop。**

#### 两种写式的对比

**当前写法（创建与数据分离）**

```tsx
useEffect(() => {
  const chart = createChart(...)
  const s = chart.addSeries(...)
  ref.current = s
  return () => chart.remove()
}, [height])                    // ← 只管创建

useEffect(() => {
  ref.current?.setData(...)
}, [candles])                   // ← 只管数据
```

**常见写法（一个 effect 全包）**

```tsx
useEffect(() => {
  const chart = createChart(...)
  const s = chart.addSeries(...)
  s.setData(candles)            // ← 创建完立刻写数据
  chart.timeScale().fitContent()
  ref.current = s
  return () => chart.remove()
}, [])                           // ← 空依赖，只跑一次
```

后者天然没有「重建后空图」的问题，因为创建和数据写入在同一次执行里。

**但当前写法也不是错的**，优势是：`setData` 只在数据真的变了时才跑，避免重复的全量重绘。**代价就是引入了 effect 之间的依赖耦合风险。**

#### 几种修法

| 方案 | 做法 | 评价 |
| --- | --- | --- |
| **A** | 把 `setData` 挪进 effect 1，同时调整 effect 2 只负责后续更新 | 改动中等 |
| **B** | effect 1 依赖改成 `[]`，高度交给 `autoSize` + CSS 容器 | **✅ 已实施（推荐）** |
| **C** | 用 `chartReady` state 标记图表就绪，effect 2 依赖 `[candles, chartReady]` | 可行但多一个 state |
| **D** | 用 `candlesRef` 在 effect 1 里读最新数据 | 比较绕，不推荐 |

**方案 B 的具体形式（已实施）：**

```tsx
// 1) effect 1 依赖改成 []
}, [])

// 2) 高度交给 CSS 容器 + autoSize
<div ref={containerRef} className="w-full" style={{ height: `${height}px` }} />
```

**这样 effect 1 永远只跑一次，effect 2 负责所有数据更新，两个 effect 完全解耦。**

### 修复实施：方案 B（依赖改 `[]` + 高度交给 CSS / autoSize）

**已实施并验证。** 改动三个文件：

#### 1. `src/config/constants.ts` —— 新增共享高度常量

```ts
/** K 线图表高度（px），骨架屏与图表共用，避免切换时布局跳动 */
export const CHART_HEIGHT = 520
```

#### 2. `src/components/chart/KlineChart.tsx` —— 核心改动

```tsx
// 导入
import { CHART_HEIGHT } from '@/config/constants'

// props 默认值用常量
export default function KlineChart({ candles, liveCandle, height = CHART_HEIGHT }: KlineChartProps) {

// effect 1：依赖改为空数组，高度不再参与图表生命周期
  // 初始化图表（只执行一次）
  // 依赖数组固定为空：图表实例的生命周期与数据、高度完全解耦。
  // 若把 height 放进依赖，height 变化会导致「重建空图 + 写数据的 effect 被跳过」，
  // 表现为图表空白。容器尺寸变化交给 autoSize（ResizeObserver）自动处理。
  useEffect(() => {
    ...
    const chart = createChart(container, {
      height: container.clientHeight || CHART_HEIGHT,   // ← 不再引用 prop
      ...
    })
    ...
  }, [])   // ← 关键改动
```

**注意**：`height` prop 保留，但**只用于设置外层容器高度**（JSX 的 `style={{ height: `${height}px` }}`），**不再参与图表实例的生命周期**。

#### 3. `src/pages/MarketPage.tsx` —— 骨架屏与图表共用常量

```tsx
import { baseAsset, quoteAsset, CHART_HEIGHT } from '@/config/constants'

{candles.length === 0 ? (
  <div className="skeleton w-full" style={{ height: CHART_HEIGHT }} />
) : (
  <KlineChart candles={candles} liveCandle={liveCandle} height={CHART_HEIGHT} />
)}
```

**从 Tailwind 硬编码类 `h-[520px]` 改为内联 `style`**，因为 Tailwind 无法引用 TS 常量。

### 修复验证（浏览器实测 + 负向对照）

#### 测试 A：动态改高度

| 阶段 | 容器高度 | canvas 尺寸 | 非背景像素 | 图表重建? |
| --- | --- | --- | --- | --- |
| 改高度前 | 520px | 1290×738 | 124,957 | — |
| 改高度后 | 300px | 1290×408 | 68,739 | **teardowns = 0** |
| 改回后 | 520px | 1290×738 | 124,946 | **teardowns = 0** |

非背景像素随画布面积等比缩放（≈55%），说明**蜡烛 + 成交量始终在**，只是图表变矮了。

#### 负向对照实验（关键）

为了证明测试**有能力检出这个 bug**，同时在页面里挂载了一份「旧 bug 复刻版」（effect1 依赖 `[height]`）：

| 场景 | 颜色数 | 非背景像素 | 图表重建? |
| --- | --- | --- | --- |
| **修复版** 260→380 | 11 | 56,939 | teardowns = 0 ✅ |
| **旧 bug 复刻版** 260→380 | **1** | **0（全空白）** | teardowns = 2 ❌ |

**旧版精确复现了原 bug，修复版没有出现空白。** 这是比「只看修复版正常」更强的证据。

#### 测试 B：周期切换回归

| 周期 | 非背景像素 | 观察 |
| --- | --- | --- |
| 1分 | 137,661 | 蜡烛密集、成交量正常，不空白 |
| 1小时 | 125,295 | 蜡烛清晰、成交量正常，不空白 |
| 1天 | 124,982 | 与初始一致，不空白 |

三次切换期间**图表创建/销毁次数始终为 0/0**，实例稳定复用，只调用 `setData` 更新。

#### 控制台

**无任何 React error / warning**。仅有报错均为离线沙箱的网络问题（Binance REST 超时 + WS 连不上），触发 Mock 兜底，属预期行为。

### 修复后的效果

| 场景 | 修复前 | 修复后 |
| --- | --- | --- |
| `height` prop 变化 | ★ 图表空白 | ✅ 数据完好，仅尺寸变化 |
| 图表实例生命周期 | 随 height 重建 | **只创建一次，永不重建** |
| 尺寸自适应 | 靠重建 | **靠 `autoSize`（ResizeObserver）** |
| 周期切换 | 正常 | 正常（无回归） |

**核心思路**：
> **图表实例的生命周期不应该和「布局参数」绑定。** 布局变化应该由 `autoSize`（ResizeObserver）处理，**而不是销毁重建**。这样「创建」与「写数据」两个 effect 就彻底解耦，也就不存在「重建了但没重新写数据」的问题。

### 其他易踩的坑

- **容器必须有确定高度**：`autoSize: true` 依赖 `ResizeObserver`，父容器高度为 0 时图表不可见
- **`chart.remove()` 漏写会内存泄漏**：StrictMode 双调用下会创建两个实例
- **`sort()` 会污染原数组**：必须 `[...candles].sort()`，不能 `candles.sort()`
- **`time` 单位无运行时保护**：`as UTCTimestamp` 只是骗过编译器，上游给毫秒图表就显示 1970 年
- **`update()` 不能改比最后一根更早的数据**：会抛 `Cannot update oldest data`

---

## 十、小结

| 层 | 代码 | 切换时的动作 |
| --- | --- | --- |
| **UI** | `TimeframeSelector.tsx:17` | `onClick → setTimeframe(value)` |
| **状态** | `marketStore.ts:22` | 写 zustand + persist 到 localStorage |
| **页面** | `MarketPage.tsx:17` | 重新渲染，拿到新的 `timeframe` |
| **历史数据** | `useKlines.ts:14` | queryKey 变 → 新请求 + placeholderData 先渲染 |
| **实时数据** | `useLiveKline.ts:94` | effect 重跑 → 关旧 WS、开新 WS、清空 liveCandle |
| **图表** | `KlineChart.tsx:146` | `setData()` 全量 + `fitContent()` |
| **Mock 生成** | `mock.ts:74-76` | step 变了 → 时间轴重新对齐；种子变了 → 形态变了；但锚点价不变 |

**一句话记忆**：
> **点一下 tab = 改一个 store 字段 → 触发三条链路（重查历史 / 重建 WS / 全量重绘）。** Mock 那边则是「**时间轴按新周期重新对齐、形态重新生成、但价格锚点保持不变**」。