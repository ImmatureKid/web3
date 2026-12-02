# 005. 项目里用的是 WagmiProvider，为什么说 RainbowKit

> **一句话结论**：因为项目里**用了两个不同的 Provider，各管各的**——`WagmiProvider`（wagmi 提供）注入链上状态和 config，`RainbowKitProvider`（RainbowKit 提供）注入钱包连接 UI 的主题和上下文。前面几篇笔记讲的是 RainbowKit 这条线，但配置来源其实是 wagmi 的 `createConfig`。

---

## 问题背景

- **原始疑问**：这看着是 WagmiProvider 用了，你为啥说是 RainbowKit
- **涉及文件**：[`src/main.tsx`](../src/main.tsx)

---

## 原理：先把两个 Provider 分清楚

```tsx
import { WagmiProvider } from 'wagmi'
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit'

<StrictMode>
  <WagmiProvider config={wagmiConfig}>          // ← wagmi 的
    <QueryClientProvider client={queryClient}>
      <RainbowKitProvider                          // ← RainbowKit 的
        modalSize="compact"
        coolMode={false}
        theme={darkTheme({...})}
      >
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </RainbowKitProvider>
    </QueryClientProvider>
  </WagmiProvider>
</StrictMode>
```

| | `WagmiProvider` | `RainbowKitProvider` |
| --- | --- | --- |
| **来自哪个包** | `wagmi` | `@rainbow-me/rainbowkit` |
| **注入什么** | `wagmiConfig`（connectors / chains / state） | 钱包 UI 的 theme、modalSize、coolMode、locale 等 |
| **谁在用它** | 所有 `useAccount` / `useBalance` / `useConnect` | `ConnectButton` / `ConnectModal` |
| **依赖谁** | 无（最底层） | 依赖 wagmi（内部调 `useConfig()`） |

**两个都要有，缺一不可**：

- 只有 `WagmiProvider` → 你能用 `useAccount` 拿到地址，但没有现成的连接按钮，得自己写 UI。
- 只有 `RainbowKitProvider` → RainbowKit 初始化时调 `useAccountEffect` → `useConfig()` → **抛 `WagmiProviderNotFoundError`**。

---

## 在本项目中的表现

### RainbowKitProvider 到底注入了什么

看 `node_modules/@rainbow-me/rainbowkit/dist/components/RainbowKitProvider/RainbowKitProvider.js`：

```js
function RainbowKitProvider({ children, id, initialChain, locale, modalSize, coolMode, theme, appInfo, showRecentTransactions, ...props }) {
  const config = useConfig()
  const { chainId, connector, connections, status } = useAccount()
  // ...
  useAccountEffect({
    onConnect() { /* ... */ },
    onDisconnect() { /* ... */ },
  })

  return createElement(
    RainbowKitChainContext.Provider,
    { value: { chainId: chainId ?? 0, connectors: connections.map(c => c.connector) } },
    createElement(
      RainbowKitContext.Provider,
      { value: { id, initialChain, locale, modalSize, coolMode, theme, appInfo, showRecentTransactions, ...props } },
      children
    )
  )
}
```

**关键点：第 3 行 `const config = useConfig()`**。

`useConfig()` 就是 wagmi 的 hook：

```js
export function useConfig() {
  const config = React.useContext(WagmiContext)
  if (!config) throw new WagmiProviderNotFoundError()
  return config
}
```

**这就是 RainbowKitProvider 必须在 WagmiProvider 内层的确切原因**——它一初始化就要拿 wagmi 的 config。

另外它还调用了 `useAccountEffect`：

```js
export function useAccountEffect(parameters) {
  const { connector, onConnect, onDisconnect } = parameters
  React.useEffect(() => {
    if (!connector) return
    const unwatch = watchAccount(config, {
      onChange(data, prevData) {
        if (data.status === 'connected' && prevData.status !== 'connected') onConnect?.(data)
        if (data.status === 'disconnected' && prevData.status !== 'disconnected') onDisconnect?.()
      },
    })
    return () => unwatch()
  }, [connector, onConnect, onDisconnect])
}
```

RainbowKit 用它来在连接/断开时更新自己的内部状态（比如关闭弹窗、记录「最近使用的钱包」）。

### 为什么 `main.tsx` 里两个 Provider 都用「官方」的写法

| Provider | 导入来源 | 用法 |
| --- | --- | --- |
| `WagmiProvider` | `wagmi` | `<WagmiProvider config={wagmiConfig}>` |
| `RainbowKitProvider` | `@rainbow-me/rainbowkit` | `<RainbowKitProvider theme={...} modalSize="compact">` |

**注意不要搞混**：`RainbowKitProvider` **不是** `WagmiProvider` 的替代品，也不是它的「增强版插件」——它是并列的另一个 Provider，只是碰巧被放在里面。

---

## 依赖关系图

```
┌─────────────────────────────────────────────────────────┐
│  @rainbow-me/rainbowkit  (UI 层)                        │
│  ├─ RainbowKitProvider   ← theme / modalSize / locale   │
│  ├─ ConnectButton        ← 连接按钮 UI                  │
│  ├─ ConnectModal         ← 连接弹窗 UI                  │
│  └─ getDefaultConfig     ← 配置工厂（内部调 wagmi）     │
│           │ 需要                                          │
│           ▼                                             │
│  ┌────────────────────────────────────────────────────┐ │
│  │  wagmi  (核心层)                                  │ │
│  │  ├─ WagmiProvider    ← 注入 config                 │ │
│  │  ├─ createConfig     ← 创建 config                 │ │
│  │  ├─ useAccount / useConnect / useBalance ...       │ │
│  │  └─ 内部用 zustand 管理状态                        │ │
│  │           │ 需要                                    │ │
│  │           ▼                                         │ │
│  │  ┌──────────────────────────────────────────────┐  │ │
│  │  │  viem  (底层)                                │  │ │
│  │  │  ├─ Chain 定义                              │  │ │
│  │  │  ├─ http() transport                         │  │ │
│  │  │  └─ ABI 编解码 / RPC 客户端                   │  │ │
│  │  └──────────────────────────────────────────────┘  │ │
│  └────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

**箭头方向 = 依赖方向**。上层依赖下层，下层完全不知道上层的存在。

---

## 注意事项 / 坑

### 坑 1：两个 Provider 的位置不能换

```tsx
// ❌ 错误：RainbowKitProvider 在外层
<RainbowKitProvider>
  <WagmiProvider config={wagmiConfig}>
```

RainbowKitProvider 初始化时 `useConfig()` 拿不到 config → 抛错 → 白屏。

### 坑 2：不要重复导入 RainbowKitProvider 的 theme 工厂

```tsx
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit'
```

`darkTheme` / `lightTheme` 是**主题工厂函数**，调用一次生成一个主题对象：

```tsx
theme={darkTheme({ accentColor: '#f0b90b', ... })}
```

不是在模块顶层定义好再用，而是**直接内联调用**。这样每次渲染生成新对象也没关系（React 会 diff）。

不过更规范的做法是提到模块作用域：

```tsx
const theme = darkTheme({ accentColor: '#f0b90b', ... })
```

避免每次渲染重建。

### 坑 3：`modalSize` 和 `coolMode` 只有 RainbowKitProvider 能配

这两个是 RainbowKit 的 UI 选项，wagmi 完全不知道。

| 属性 | 作用 |
| --- | --- |
| `modalSize` | 弹窗尺寸（`'compact' \| 'medium' \| 'large'`） |
| `coolMode` | 「酷炫模式」——连接时展示旋转的二维码动画 |
| `theme` | 配色方案 |
| `locale` | 界面语言（默认 `'en'`） |
| `showRecentTransactions` | 是否展示最近交易 |
| `initialChain` | 新用户连接时的默认链 |

### 坑 4：`initialChain` 的取值范围受 `chains` 限制

`initialChain` 可以是链 ID（number）或 Chain 对象。**必须在 `config.chains` 里**，否则 wagmi 抛 `ChainNotConfiguredError`。

本项目没传 `initialChain`，所以用 `chains[0]` = Ethereum。

### 坑 5：两个 Provider 都能单独 import

```tsx
import { WagmiProvider } from 'wagmi'                          // ✅
import { RainbowKitProvider } from '@rainbow-me/rainbowkit'    // ✅
```

但 `ConnectButton` 只能从 RainbowKit 导入，wagmi 里没有。

---

## 小结

| 问题 | 答案 |
| --- | --- |
| 为什么说 RainbowKit | 因为**配置工厂**（`getDefaultConfig`）、**连接 UI**（`ConnectButton`）、**主题 Provider** 都是 RainbowKit 的 |
| 那 WagmiProvider 呢 | 它是**底座**：注入 config、提供所有 hooks、 RainbowKit 自己都要靠它 |
| 两者关系 | **并列的 Provider + 上层依赖下层**，不是替代关系 |
| 为什么顺序固定 | RainbowKitProvider 初始化时调 `useConfig()`，必须在 WagmiProvider 内层 |
| 怎么区分 | 看导入语句：`from 'wagmi'` vs `from '@rainbow-me/rainbowkit'` |

**一句话记忆**：
> **wagmi 是发动机，RainbowKit 是车身。** 发动机决定能跑多快（状态管理、连接协议），车身决定长什么样（按钮、弹窗、主题）。车身里装着发动机，但发动机不知道车身的存在。

**延伸阅读方向**：
- 发动机有多强？→ [007](./007-wagmi-state-management-analogy.md)（wagmi 内部就是 zustand）
- 车身有哪些配件？→ [010](./010-connect-wallet-attributes.md)（ConnectButton 的 4 个 props）