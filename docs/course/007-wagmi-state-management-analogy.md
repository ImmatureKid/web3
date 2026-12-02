# 007. wagmi 像 Redux 吗？——「状态是现实的镜像」

> **一句话结论**：你的类比**方向完全正确**——wagmi 内部用的**就是 zustand**（和 Redux 同一作者写的库），API 也像（`getState` / `setState` / `subscribe`）。但有一个本质区别：**wagmi 的状态是「现实的镜像」，不是「用户的数据」**——你不能随便改，改了就会和钱包的真实状态脱节。

---

## 问题背景

- **原始疑问**：意思 Rainbow 是 UI 库，Wagmi 类似于 Redux 管理状态，只不过用户不能随便改状态
- **涉及范围**：整体概念 + 源码考古

---

## 原理：源码实证——wagmi 内部就是 zustand

这是最硬的证据。看 `node_modules/@wagmi/core/dist/esm/createConfig.js` 的**开头几行**：

```js
import { createStore } from 'zustand/vanilla'
import { persist, subscribeWithSelector } from 'zustand/middleware'
import { createStorage } from './exports/createStorage.js'
import { http } from 'viem'
import { defaultChainId } from './constants.js'
import { createEmitter } from './createEmitter.js'
```

**`zustand/vanilla` + `zustand/middleware`** —— 用的就是 zustand。

再看 `createConfig` 内部怎么建 store：

```js
export function createConfig(parameters) {
  const {
    chains,
    connectors = [],
    storage = createStorage({ storage: getDefaultStorage() }),
    ssr = false,
    syncConnectedChain = true,
    multiInjectedProviderDiscovery = true,
    ...rest
  } = parameters

  const mipd = createMipd({ storage, ... })

  let store = createStore(
    persist(
      subscribeWithSelector((set, get) => ({
        chainId: chains.getState()[0].id,
        connections: new Map(),
        current: null,
        status: 'disconnected',
        // ...
      })),
      {
        partialize: (state) => ({ chainId: state.chainId, connections: state.connections, current: state.current }),
        storage: createStorage({ storage, storageKey: 'store' }).storage,
        version: 1,
      },
    ),
  )
  ...
}
```

注意 `persist` 的用法：

```js
persist(
  subscribeWithSelector((set, get) => ({ ... })),
  { partialize: ..., storage: ..., version: 1 }
)
```

**`partialize`** 决定了哪些状态被持久化到 localStorage —— 这解释了为什么 `status` 字段**故意不持久化**（刷新后不应该直接显示「已连接」，必须重新握手确认）。

---

## Redux vs wagmi 的对照

| 维度 | Redux | wagmi（zustand） |
| --- | --- | --- |
| 库 | Redux | **zustand**（Redux 作者写的「轻量版」） |
| 状态容器 | `createStore(reducer)` | `createStore((set, get) => ({...}))` |
| 读 | `store.getState()` | `store.getState()` |
| 写 | `dispatch(action)` | `store.setState(partial)` |
| 订阅 | `store.subscribe(listener)` | `store.subscribe(listener)` |
| React 绑定 | 需手写 `useSelector`/`connect` | 内置 `useStore`（自动 rerender） |
| 中间件 | 自定义 | `persist` / `subscribeWithSelector` / `devtools` |
| DevTools | Redux DevTools（需装浏览器插件） | zustand devtools 中间件（可选） |
| 初始状态 | 通常手写 action 触发 | 直接在 store 里给默认值 |

**API 层面几乎一样。** zustand 就是「Redux 的 API + 少量代码 + 内置 React 绑定」。

---

## 核心区别：「状态是现实的镜像」

这是你那句话里最关键的一半——「用户不能随便改状态」。我来把它讲透。

### Redux 的状态是「用户的数据」

```jsx
// Redux：状态是我们自己定义的业务数据
const store = createStore(reducer)
store.dispatch({ type: 'cart/ADD_ITEM', payload: { id: 1 } })
```

**这个状态完全由应用自己掌控**。用户点了「加入购物车」→ dispatch → 状态变 → UI 变。**状态是事实的源头**。

### wagmi 的状态是「现实的镜像」

```ts
// wagmi：状态是钱包那边的情况
const { address, chainId, status } = useAccount()
```

**这个状态不是应用决定的，是钱包/链决定的。**

用户可能在**另一个标签页**切换了链、在钱包里删除了账户、或者钱包扩展直接崩溃了。应用不可能「决定」这些事。

所以 wagmi 的状态更新路径是：

```
外部世界发生的变化
  （钱包扩展广播 / RPC 返回 / 链重组）
        ↓
   wagmi 的 watch 机制感知到
        ↓
   store.setState(...)
        ↓
   React 组件通过 useSyncExternalStore 重新渲染
```

**你不能从「状态」这一侧去改**。你只能**发起一个请求**（`connect()` / `switchChain()` / `signMessage()`），让钱包去执行，钱包执行完广播结果，wagmi 再把这个结果同步回状态。

### 一个类比

| | Redux | wagmi |
| --- | --- | --- |
| 状态是什么 | **记事本**（我记什么就是什么） | **镜子**（照的是钱包那边的情况） |
| 谁能改 | **我**（dispatch） | **只能通过让钱包执行操作来间接改** |
| 改了会怎样 | UI 立刻变 | 无效——下次同步时被覆盖 |
| 数据源 | 应用自己 | 外部世界 |

**「你不能随便改状态」在 wagmi 里的具体体现**：

假设你想手动把 `address` 设成某个值：

```ts
// ❌ 这样做没意义（而且 wagmi 不暴露 setState 给用户）
config.setState((state) => ({ ...state, current: '0xabc' }))
```

即使你强行改了，下一次 `watchAccount` 触发时，wagmi 会用钱包的真实状态**覆盖**你的修改。你只是短暂地骗了自己和 UI。

**这就是为什么 `useAccount()` 返回的 `address` 是「只读的事实」**——你只能读它、基于它做判断，不能直接赋值。

---

## 在本项目中的表现：两组 zustand 的对照

这个项目里**同时存在两套 zustand**，正好是绝佳的对照组。

### 第一套：wagmi 内部的 zustand（现实的镜像）

```ts
// node_modules/@wagmi/core/dist/esm/createConfig.js
store = createStore(
  persist(subscribeWithSelector((set, get) => ({
    chainId: chains.getState()[0].id,
    connections: new Map(),
    current: null,
    status: 'disconnected',
  })), { ... })
)
```

- **状态内容**：账户、连接、链 ID、连接状态
- **谁写**：wagmi 的 watch 机制（响应钱包广播）
- **持久化**：`wagmi.store` 这个 localStorage key

### 第二套：我们自己的 zustand（用户的数据）

见 [`src/store/marketStore.ts`](../src/store/marketStore.ts)：

```ts
export const useMarketStore = create<MarketState>()(
  persist(
    (set) => ({
      symbol: DEFAULT_SYMBOL,
      timeframe: DEFAULT_TIMEFRAME,
      setSymbol: (symbol) => set({ symbol }),
      setTimeframe: (timeframe) => set({ timeframe }),
    }),
    {
      name: 'web3-market-store',
      partialize: (state) => ({ symbol: state.symbol, timeframe: state.timeframe }),
    },
  ),
)
```

- **状态内容**：当前交易对、K 线周期
- **谁写**：**用户**（点 SymbolPicker、点 TimeframeSelector）
- **持久化**：`web3-market-store` 这个 localStorage key

**对照表**：

| | wagmi 内部 | `marketStore` |
| --- | --- | --- |
| 库 | zustand | zustand |
| 状态语义 | **现实的镜像**（钱包的情况） | **用户的数据**（用户的选择） |
| 写入方式 | 外部事件驱动（watch） | 用户交互驱动（`setSymbol`） |
| 状态可写吗 | ❌ 只能间接改 | ✅ 直接改 |
| localStorage key | `wagmi.store` | `web3-market-store` |
| 状态会「过期」吗 | 会（外部变了就过时） | 不会 |

**最直观的差别**：`marketStore` 里有 `setSymbol` / `setTimeframe` 这类 action；wagmi 的 store 里**一个 setter 都没有**——因为它的状态只能由外部事件改写。

---

## 注意事项 / 坑

### 坑 1：wagmi 的 state 是 `Map`，不是普通对象

```ts
connections: new Map<string, Connection>()
```

`connections` 是一个 `Map`，键是 connector 的 uid。用 `Object.keys()` 遍历会得到空数组。

```ts
// ❌ 错误
Object.keys(connections)

// ✅ 正确
Array.from(connections.values())
```

### 坑 2：`status` 故意不持久化

`partialize` 只保留了 `chainId` / `connections` / `current`，**没有 `status`**。

原因：刷新页面后，浏览器可能已经不记得「连接中」还是「已连接」了。wagmi 会在 `Hydrate` 阶段（`reconnectOnMount`）重新向钱包握手，确认后再更新 `status`。

所以你会看到连接按钮在刷新后**短暂显示 loading**，然后才变成已连接状态。

### 坑 3：zustand 的 `persist` 会序列化到 localStorage

两个 store 都会在 localStorage 里留数据。调试时可以在 DevTools → Application → Local Storage 里看到：

| Key | 内容 |
| --- | --- |
| `wagmi.store` | `{ state: { chainId, connections, current }, version: 1 }` |
| `web3-market-store` | `{ state: { symbol, timeframe }, version: 1 }` |

如果钱包连不上，**清掉 `wagmi.store` 有时能解决**（清掉残留的连接信息导致的恢复失败）。

### 坑 4：`useSyncExternalStore` 与 `useSyncExternalStoreWithTracked`

wagmi 用的是 React 的 `useSyncExternalStoreWithTracked`（来自 `use-sync-external-store/shim/with-selector`）：

```js
export function useAccount(parameters = {}) {
  const config = useConfig(parameters)
  return useSyncExternalStoreWithTracked(
    (onChange) => watchAccount(config, { onChange }),   // 订阅
    () => getAccount(config),                           // 读快照
    () => getInitialState(config),                      // 服务端快照（SSR）
  )
}
```

这是 React 18 官方的「外部状态订阅」方案。**它保证在并发渲染下读到的一定是一致的快照**，不会读到「半新半旧」的状态。

### 坑 5：不要把 wagmi 的状态和 React Query 的数据混为一谈

| | wagmi state | React Query cache |
| --- | --- | --- |
| 数据源 | 钱包 / 链 | 外部 HTTP API |
| 例子 | 地址、余额、链 ID | K 线、24h 行情、盘口 |
| 更新触发 | 钱包事件 | 定时 refetch / 手动 invalidate |
| 过期策略 | 重新握手确认 | `staleTime` + `refetchInterval` |
| hook | `useAccount` | `useKlines` |

本项目里 `useKlines`（React Query）拿 K 线，`useBalance`（wagmi）拿余额——两套机制，各管各的。

---

## 小结

| 你的类比 | 准确度 | 补充 |
| --- | --- | --- |
| Rainbow 是 UI 库 | ✅ 完全正确 | 它只管长什么样 |
| Wagmi 类似 Redux 管理状态 | ✅ **源码级正确** | wagmi 内部用的就是 zustand（Redux 同作者） |
| 用户不能随便改状态 | ✅ **这是本质区别** | 状态是「现实的镜像」，只能通过让钱包执行操作来间接改 |

**精确表述**：
> **Redux 的状态是「我记的事」，wagmi 的状态是「钱包那边的情况」。**
> 前者由我 dispatch 改变；后者由外部世界变化驱动，我只能读。

**判断某个状态该不该可写，问一句**：
- 它是**外部事实**（账户、余额、链 ID、网络状态）→ 不可直接写，只能通过操作让外部改
- 它是**UI 偏好**（当前交易对、主题、排序方式）→ 可自由写

本项目里 `marketStore` 存 UI 偏好，wagmi 存外部事实——**两者用同一个库，但语义完全不同**。

**延伸阅读方向**：`createConfig` 接受 11 个配置项，每个都是干什么的？→ [008](./008-wagmi-config-items.md)