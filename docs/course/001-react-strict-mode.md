# 001. React StrictMode 是什么，有什么作用

> **一句话结论**：`<StrictMode>` 是 React 的「开发期体检模式」——它故意让副作用跑两遍、渲染算两遍，逼你在开发阶段就把 cleanup（清理函数）写对；生产构建时会被完全剥离，零运行时开销。

---

## 问题背景

- **提问位置**：[`src/main.tsx`](../src/main.tsx) 第 23–24 行
- **原始疑问**：这里写的是啥 / 有什么作用
- **涉及代码**：

```tsx
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WagmiProvider config={wagmiConfig}>
      {/* ... */}
    </WagmiProvider>
  </StrictMode>,
)
```

第 23 行是 `<StrictMode>` 的开标签，第 24 行开始是 Provider 链，两者共同构成「严格模式下的应用根节点」。

---

## 原理

### StrictMode 到底做了什么

StrictMode 只在**开发模式**下生效，它会故意做几件「反常」的事：

#### 1. 渲染函数双调用

组件的 render 逻辑（函数组件本体）会被调用两次，第二次的结果被丢弃。

```tsx
function MyComponent() {
  console.log('render')   // 开发模式下会打印两次
  return <div>hi</div>
}
```

**目的**：暴露「渲染期副作用」。如果你的组件里有 `fetch()`、`localStorage.setItem()`、甚至修改外部变量的操作，它会在渲染阶段被执行两次——这是 bug 的信号。正确做法是把这类操作挪进 `useEffect`。

#### 2. 副作用双执行（挂载 → 卸载 → 再挂载）

React 19 的执行顺序是：

```
组件挂载
  → 执行 useEffect 的 setup
组件卸载
  → 执行 useEffect 的 cleanup
组件重新挂载
  → 再执行一次 useEffect 的 setup
```

**目的**：暴露「清理不干净」的问题。如果你订阅了一个 WebSocket、注册了一个事件监听器、定时器开了一个 `setInterval`，却没有在 cleanup 里关掉，那么在真实环境中用户切走路由再切回来时，就会累积出多个连接、多个定时器。StrictMode 让你在开发期就看到这个现象。

#### 3. 一系列额外的开发期检查

- 废弃 API 告警（如 `componentWillMount`）
- 字符串 ref 的过时用法检测
- 副作用里的 `setState` 更新警告
- 双 render 检测（v19 中更严格）

### 生产构建会发生什么

`StrictMode` 在**生产构建时会被完全移除**——不是"失效"，而是这段代码根本不会出现在产物里。

所以它是一个**纯粹的开发期工具**，不承担任何运行时职责。这也是为什么官方建议**永远不要从根上删掉它**。

---

## 在本项目中的表现

本项目里有两处副作用会被 StrictMode 的「双挂载」放大，这也是为什么它在这个 Web3 项目里格外有价值。

### 表现一：WebSocket 会短暂建立两次

见 [`src/hooks/useLiveKline.ts`](../src/hooks/useLiveKline.ts)：

```tsx
useEffect(() => {
  // ...
  const disposeStream = connectKlineStream(
    symbol,
    timeframe,
    ({ candle }) => { /* 处理实时 K 线 */ },
    () => { startMock() },
  )

  return () => {
    disposed = true
    stopMock()
    disposeStream()      // ← 卸载时关闭 WS
  }
}, [symbol, timeframe])
```

在开发模式下，实际执行顺序是：

| 步骤 | 发生了什么 |
| --- | --- |
| 1 | 挂载 → 建立 WebSocket 连接 A |
| 2 | 立即卸载 → `disposeStream()` 关闭连接 A |
| 3 | 重新挂载 → 建立 WebSocket 连接 B |

**你在浏览器 DevTools 的 Network 面板会看到短时间内有两条 WS 记录**（一条 failed/closed，一条 active），这是正常现象，**不是 bug**。

生产构建里不会有这个问题，因为 StrictMode 被剥离了，effect 只跑一次。

### 表现二：图表实例会创建两次

见 [`src/components/chart/KlineChart.tsx`](../src/components/chart/KlineChart.tsx)：

```tsx
useEffect(() => {
  const chart = createChart(container, { /* ... */ })
  // ...
  return () => {
    chart.remove()          // ← 必须销毁，否则 canvas 残留
    chartRef.current = null
    candleSeriesRef.current = null
    volumeSeriesRef.current = null
  }
}, [height])
```

如果这里漏掉了 `chart.remove()`，开发模式下你会在页面上看到**两个图表叠在一起**，或者 canvas 尺寸错乱。这个问题在生产模式（只挂载一次）下反而不会暴露——正是 StrictMode 想帮你提前抓到的典型 bug。

### 附带影响：Network 面板里的重复请求

React Query 的查询在 StrictMode 下也可能发出两次（首次请求 + 重挂载后的重新请求）。这会让「网络面板看到两条相同请求」的现象更加明显。本项目已经通过 `retry: 1` 和 `placeholderData` 缓解了首屏体验问题。

---

## 注意事项 / 坑

### 坑 1：cleanup 里要同时处理「主动断开」和「被动失败」

本项目的 `useLiveKline` 里有个 `disposed` 标志位：

```tsx
let disposed = false

return () => {
  disposed = true      // ① 标记已卸载
  stopMock()
  disposeStream()      // ② 关闭连接
}
```

`disposed` 的作用是：**当连接关闭事件在卸载后才异步触发时，防止回调继续 `setState`**。

因为 `socket.onclose` 是异步回调，StrictMode 下「卸载 → 重新挂载」之间，旧连接的 onclose 可能在**新连接已经建立之后**才触发。如果不拦截，旧连接的关闭事件会误伤新连接的状态（比如把状态错误地置为 `mock`）。加上 `disposed` 后，回调进来第一件事就是判断「我是不是已经过期了」，是就直接 return。

```tsx
socket.onclose = () => {
  if (!closed) onError?.(new Error('WebSocket 连接已关闭'))
}
```

### 坑 2：不要用 StrictMode 的双调用来「测试副作用是否安全」

有人会用 `console.log` 次数来判断代码对不对，这是误解。StrictMode 的行为**只在开发模式**存在，你的生产环境不会有双调用。判断 cleanup 是否正确的唯一标准是：**功能上有没有累积泄漏**（连接数、监听器数、定时器数是否随时间增长）。

### 坑 3：不要在根上删掉 StrictMode 来「消除噪音」

如果某个第三方库在 StrictMode 下反复报警（比如某个老旧的动画库重复初始化），正确做法是**在局部包裹**：

```tsx
// 只对有问题的子树豁免，其余部分保持严格
<StrictMode>
  <App />
</StrictMode>

// 局部豁免
<React.StrictMode>...</React.StrictMode>  // ← 局部去掉
```

全局删除会让整个项目失去这层保护，得不偿失。

### 坑 4：`createRoot` 的 `!` 断言

顺带提一下第 22 行：

```tsx
createRoot(document.getElementById('root')!)
```

`!` 是 TypeScript 的**非空断言**（Non-null Assertion），意思是"我保证这里不是 null，你不用再检查了"。这对应 [`index.html`](../index.html) 里的 `<div id="root"></div>`。

它**不做任何运行时检查**，如果 HTML 里真的没有这个元素，运行时依然会抛错。更稳妥的写法是：

```tsx
const container = document.getElementById('root')
if (!container) throw new Error('未找到 #root 挂载节点')
createRoot(container).render(...)
```

本项目用了 `!` 是因为根节点由 `index.html` 固定提供，属于可接受的简化。

---

## 小结

| 维度 | 结论 |
| --- | --- |
| 作用 | 开发期故意让渲染和副作用各跑两遍，提前暴露 cleanup 不全、渲染期副作用等问题 |
| 生效范围 | 仅开发模式；生产构建会被完全移除 |
| 对本项目的影响 | WebSocket 与图表实例各会建立两次 → 必须在 cleanup 中正确释放；这是好事，不是 bug |
| 能否删除 | 不建议。正确做法是局部豁免问题子树，而非全局移除 |
| 关键配套 | `useEffect` 的 cleanup 必须完整；异步回调要用 `disposed` 之类的标志位防止过期回调污染新状态 |

**延伸阅读方向**：理解了 StrictMode 的双调用机制后，下一步最值得学的是 `useEffect` 的**依赖数组与闭包陷阱**——那才是 React 里最容易埋 bug 的地方，也是本项目 WebSocket 逻辑的核心难点。