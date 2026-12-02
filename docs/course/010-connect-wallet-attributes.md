# 010. 「连接钱包」由哪些属性决定

> **一句话结论**：分**三层**——① `wallets` 配置决定**弹窗里列出哪些钱包**；② `<ConnectButton>` 的 4 个 props 决定**按钮本身长什么样**；③ `<RainbowKitProvider>` 的 `modalSize` / `theme` / `coolMode` 决定**弹窗的布局和配色**。

---

## 问题背景

- **原始疑问**：那那个连接钱包是哪个属性决定的
- **涉及文件**：[`src/config/wagmi.ts`](../src/config/wagmi.ts)、[`src/components/wallet/WalletButton.tsx`](../src/components/wallet/WalletButton.tsx)、[`src/main.tsx`](../src/main.tsx)

---

## 原理：三层结构总览

```
┌─ 第 3 层：弹窗的外观 ─────────────────────────────────┐
│  <RainbowKitProvider modalSize theme coolMode>        │
│   → 弹窗尺寸、配色、二维码动画                          │
└──────────────────────┬───────────────────────────────┘
                       │
┌─ 第 2 层：按钮的外观 ─────────────────────────────────┐
│  <ConnectButton label accountStatus chainStatus      │
│                   showBalance>                        │
│   → 按钮文字、账户区显示、链图标、余额显示              │
└──────────────────────┬───────────────────────────────┘
                       │
┌─ 第 1 层：弹窗的内容 ─────────────────────────────────┐
│  getDefaultConfig({ wallets: [...] })                 │
│   → 列出哪些钱包、分几组、顺序                          │
└──────────────────────────────────────────────────────┘
```

**三层互相独立**：

| 层 | 在哪配置 | 影响什么 |
| --- | --- | --- |
| 第 1 层 | `wagmi.ts` 的 `wallets` | 弹窗里**有哪些选项** |
| 第 2 层 | `WalletButton.tsx` 的 props | 按钮**长什么样** |
| 第 3 层 | `main.tsx` 的 `RainbowKitProvider` | 弹窗**什么风格** |

---

## 第 1 层：`wallets` 决定弹窗内容

```ts
wallets: hasRealProjectId
  ? undefined
  : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }]
```

### 三个可控维度

| 维度 | 控制什么 | 本项目 |
| --- | --- | --- |
| `groupName` | 分组标题 | `'浏览器钱包'` |
| `wallets` 数组顺序 | 弹窗里的显示顺序 | MetaMask → Rabby → 注入式 |
| 数组内容 | 哪些钱包 | 3 个 |

### 数组顺序真的决定显示顺序吗？

**是的。** RainbowKit 的 `useWalletConnectors` 源码：

```js
function useWalletConnectors({ ref } = {}) {
  const config = useConfig()
  const { connectors } = config
  const { installed, rkDetails } = useWalletConnectors({ ... })
  // ...

  return useMemo(() => {
    return connectors
      .map((connector) => ({
        ...connector,
        ...(rkDetails[connector.uid] ?? {}),
      }))
      .filter((wallet) => wallet.ready || !!wallet.extensionDownloadUrl)
      .sort((a, b) => a.groupIndex - b.groupIndex)
      .map((wallet) => ({
        ...wallet,
        connectors: [wallet],
      }))
      .reduce((acc, wallets) => {
        if (wallets[0].groupName) {
          const group = acc.find((group) => group.name === wallets[0].groupName)
          if (group) {
            group.wallets.push(...wallets)
            return acc
          }
          acc.push({ name: wallets[0].groupName, wallets })
          return acc
        }
        acc.push({ name: 'WalletConnect', wallets })
        return acc
      }, [])
  }, [...])
}
```

**关键三步**：

1. `.filter((wallet) => wallet.ready || !!wallet.extensionDownloadUrl)`
   → 没装且没有下载链接的钱包会被过滤掉（不显示）
2. `.sort((a, b) => a.groupIndex - b.groupIndex)`
   → 按 `groupIndex` 排序（这是 RainbowKit 内部按组顺序算出来的）
3. `.reduce(...)` → 按 `groupName` 分组

**`groupIndex` 怎么来的**？在 `connectorsForWallets` 里，RainbowKit 会按组的位置依次赋值：

```js
let index = 0
for (const group of wallets) {
  for (const wallet of group.wallets) {
    // ...
    connector.rkDetails = { ...connector.rkDetails, groupIndex: index, groupName: group.groupName }
    index++
  }
}
```

所以**组内按数组顺序、组间按组顺序**——完全由你在 `wallets` 里的写法决定。

### 「已安装」的分组是特殊的

EIP-6963 发现的钱包会被塞进一个名为 `'Installed'` 的组：

```js
if (eip6963) {
  walletConnectors.push({
    ...wallet,
    iconUrl: wallet.icon,
    ready: true,
    connect: connectWallet.bind(null, wallet),
    groupName: "Installed",    // ← 固定名
    recent
  })
  continue
}
```

而且它的 `groupIndex` 是 **0**（最先 push 的），所以**已安装的钱包总是排在最前面**。

**实际效果**：用户装了 OKX 扩展 → 弹窗顶部直接出现「Installed」组，里面是 OKX。

---

## 第 2 层：`ConnectButton` 的 4 个 props

`node_modules/@rainbow-me/rainbowkit/dist/components/ConnectButton/ConnectButton.d.ts`：

```ts
export type ConnectButtonProps = {
  label?: string
  accountStatus?: ResponsiveValue<AccountStatus>
  chainStatus?: ResponsiveValue<ChainStatus>
  showBalance?: ResponsiveValue<boolean>
}
```

**只有 4 个 prop。** 本项目（[`src/components/wallet/WalletButton.tsx`](../src/components/wallet/WalletButton.tsx)）：

```tsx
import { ConnectButton } from '@rainbow-me/rainbowkit'

export default function WalletButton() {
  return (
    <ConnectButton
      chainStatus={{ largeScreen: 'icon', smallScreen: 'icon' }}
      showBalance={{ largeScreen: true, smallScreen: false }}
      accountStatus={{ largeScreen: 'full', smallScreen: 'avatar' }}
    />
  )
}
```

### 逐个说明

#### `label` —— 未连接时按钮上的文字

**本项目没传！** 用的是默认值。RainbowKit 的 `__defaultProps`：

```js
ConnectButton.__defaultProps = {
  label: "Connect Wallet",
  accountStatus: { largeScreen: 'full', smallScreen: 'avatar' },
  chainStatus: { largeScreen: 'icon', smallScreen: 'icon' },
  showBalance: { largeScreen: true, smallScreen: false },
}
```

**所以本项目的按钮显示英文 `'Connect Wallet'`**——和整体中文界面不一致。改成 `label="连接钱包"` 即可。

#### `accountStatus` —— 已连接时账户区显示什么

类型：

```ts
type AccountStatus = 'avatar' | 'full' | 'address' | 'symbol'
```

| 值 | 显示 |
| --- | --- |
| `'avatar'` | 只显示钱包头像（圆形图标） |
| `'full'` | 头像 + 地址 + 余额（默认大屏行为） |
| `'address'` | 头像 + 地址（截断） |
| `'symbol'` | 头像 + 余额符号 |

本项目：大屏 `'full'`，小屏 `'avatar'`。

#### `chainStatus` —— 显示当前链的方式

```ts
type ChainStatus = 'icon' | 'full' | 'none'
```

| 值 | 显示 |
| --- | --- |
| `'icon'` | 只显示链图标（默认） |
| `'full'` | 链图标 + 链名 |
| `'none'` | 不显示 |

本项目：两个断点都是 `'icon'`。

**链图标从哪来？** RainbowKit 的 `RainbowKitChainContext` 需要链对象带 `iconUrl` / `iconBackground`：

```ts
export type RainbowKitChain = Chain & {
  iconUrl?: string | (() => Promise<string>)
  iconBackground?: string
}
```

本项目的 `supportedChains` **没有**加这两个字段，所以 RainbowKit 会回退到内置的链图标（它对常见链有内置映射）。

#### `showBalance` —— 是否显示余额

```ts
showBalance={{ largeScreen: true, smallScreen: false }}
```

大屏显示余额、小屏不显示（省空间）。

**余额数据来自 wagmi 的 `useBalance`**（内部走 React Query + RPC）。

### `ResponsiveValue` 与 768px 断点

`accountStatus` / `chainStatus` / `showBalance` 都接受两种形式：

```ts
// 形式 1：单一值（所有屏幕一样）
chainStatus="icon"

// 形式 2：响应式对象
chainStatus={{ largeScreen: 'icon', smallScreen: 'icon' }}
```

`ResponsiveValue<T>` 的定义：

```ts
export type ResponsiveValue<T> = T | { largeScreen?: T; smallScreen?: T }
```

**断点是 768px**（Tailwind 的 `md`）。`largeScreen` = ≥768px，`smallScreen` = <768px。

**本项目的三个 props 都没区分断点**（除了 `showBalance` 和 `accountStatus`），所以其实可以直接传单值：

```tsx
<ConnectButton
  chainStatus="icon"
  showBalance={{ largeScreen: true, smallScreen: false }}
  accountStatus={{ largeScreen: 'full', smallScreen: 'avatar' }}
/>
```

---

## 第 3 层：`RainbowKitProvider` 决定弹窗风格

```tsx
<RainbowKitProvider
  modalSize="compact"
  coolMode={false}
  theme={darkTheme({
    accentColor: '#f0b90b',
    accentColorForeground: '#0b0e11',
    borderRadius: 'medium',
    fontStack: 'system',
  })}
>
```

| 属性 | 作用 | 本项目值 |
| --- | --- | --- |
| `modalSize` | 弹窗尺寸 | `'compact'`（小） |
| `coolMode` | 连接时展示旋转二维码动画 | `false` |
| `theme` | 配色方案 | `darkTheme` + 金色强调色 |
| `locale` | 界面语言 | 未传 → 默认 `'en'` |
| `showRecentTransactions` | 展示最近交易 | 未传 |
| `initialChain` | 新用户默认链 | 未传 → 用 `chains[0]` |
| `appInfo` | 自定义应用信息 | 未传 |

### `darkTheme` 的配置项

```ts
darkTheme({
  accentColor: '#f0b90b',            // 强调色（金色，呼应币安）
  accentColorForeground: '#0b0e11',   // 强调色上的文字色
  borderRadius: 'medium',             // 圆角
  fontStack: 'system',                // 字体
})
```

**`accentColor`** 会被应用到：按钮背景、焦点环、加载指示器等。本项目用金色（`#f0b90b`）——和 K 线图的主色调统一。

### `modalSize` 的三个值

| 值 | 效果 |
| --- | --- |
| `'compact'` | 小弹窗，适合移动端 |
| `'medium'` | 中等（默认） |
| `'large'` | 大弹窗，能显示更多信息 |

本项目选 `'compact'`——因为钱包列表只有 3 个 + 已安装的，不需要大弹窗。

### `locale` 值得注意

**RainbowKit 的界面语言也是可控的**，但本项目没传 `locale`，所以**弹窗内部文字是英文**（"Connect Wallet"、"WalletConnect"、"Install"、"Recent Transactions"…）。

加上前面 `label` 没传的问题，**弹窗整体是英文的**。如果要做完整中文界面：

```tsx
import { RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { zhCN } from '@rainbow-me/rainbowkit/locales'

<RainbowKitProvider locale={zhCN} ...>
```

**注意**：RainbowKit 内置的语言包**不包含中文**（`zh-CN` 在 v2 里被移出了主包，需要额外安装）。常见做法是自己写一份翻译，或者只用英文界面。

---

## 完整对照表

| 想改的效果 | 改哪里 | 改法 |
| --- | --- | --- |
| 弹窗里多一个钱包 | `wagmi.ts` | `wallets: [..., okxWallet]` |
| 弹窗里钱包换个顺序 | `wagmi.ts` | 调整 `wallets` 数组顺序 |
| 弹窗分组改名 | `wagmi.ts` | 改 `groupName` |
| 按钮文字改成中文 | `WalletButton.tsx` | `label="连接钱包"` |
| 按钮显示完整地址 | `WalletButton.tsx` | `accountStatus="full"` |
| 按钮显示链名 | `WalletButton.tsx` | `chainStatus="full"` |
| 按钮不显示余额 | `WalletButton.tsx` | `showBalance={false}` |
| 弹窗更大 | `main.tsx` | `modalSize="large"` |
| 弹窗换配色 | `main.tsx` | `theme={lightTheme(...)}` 或换 `accentColor` |
| 二维码动画 | `main.tsx` | `coolMode={true}` |

---

## 注意事项 / 坑

### 坑 1：`label` 不传就是英文

这是本项目当前最明显的 UI 不一致点。

```tsx
// 当前
<ConnectButton chainStatus={...} showBalance={...} accountStatus={...} />

// 改成
<ConnectButton label="连接钱包" chainStatus={...} showBalance={...} accountStatus={...} />
```

### 坑 2：`showBalance` 的余额是**当前链**的

如果用户钱包在 Ethereum，`showBalance` 显示的是 ETH 余额。切到 BSC 后会变成 BNB——**这正是 `syncConnectedChain` 和 `switchChain` 联动的结果**。

### 坑 3：`chainStatus="icon"` 的图标可能不显示

如果链不在 RainbowKit 的内置图标映射里，且你的 `supportedChains` 没加 `iconUrl`，图标位置会是空白。

本项目没加 `iconUrl`，但用的都是主流链（Ethereum / Arbitrum / Optimism / Base / BNB / Polygon / Sepolia），RainbowKit 内置图标能覆盖。

**想加自定义图标**：

```ts
export const supportedChains = [
  { ...withRpc(mainnet), iconUrl: '/chains/ethereum.png', iconBackground: '#627eea' },
  ...
] as const satisfies readonly [Chain, ...Chain[]]
```

注意：`iconUrl` / `iconBackground` 是 RainbowKit 的扩展字段，**viem 的 `Chain` 类型里没有**，所以要靠 `satisfies` 保留字面量类型 + 类型断言。

### 坑 4：EIP-6963 发现的钱包排在最前

即使你的 `wallets` 数组顺序是 MetaMask 第一，用户装的 OKX 也会出现在**「Installed」组**里，位置在最上面。

**这是设计意图**——用户最可能想用的是已经装好的钱包。

### 坑 5：WalletConnect 需要真实 projectId

如果你的 `wallets` 里有 `walletConnectWallet`，而 `projectId` 是占位符 → 点 WalletConnect 会失败。

本项目已经通过降级逻辑规避了这个问题（无 projectId 时不注册 WalletConnect）。

### 坑 6：`ConnectButton` 需要 `RainbowKitProvider`

```tsx
// ❌ 没有 RainbowKitProvider，ConnectButton 会报错或样式异常
<WagmiProvider config={config}>
  <ConnectButton />
</WagmiProvider>
```

`ConnectButton` 依赖 `RainbowKitContext` 里的 theme 等信息。

---

## 小结

| 层 | 配置位置 | 控制什么 |
| --- | --- | --- |
| ① 弹窗内容 | `wagmi.ts` → `wallets` | 哪些钱包、分几组、顺序 |
| ② 按钮外观 | `WalletButton.tsx` → `ConnectButton` props | `label` / `accountStatus` / `chainStatus` / `showBalance`（共 4 个） |
| ③ 弹窗风格 | `main.tsx` → `RainbowKitProvider` | `modalSize` / `theme` / `coolMode` / `locale` |

**`ConnectButton` 只有 4 个 prop**，断点 768px。

**本项目可改进**：`label` 没传，按钮显示英文 `'Connect Wallet'`；`RainbowKitProvider` 没传 `locale`，弹窗内部也是英文。

**延伸阅读方向**：下一题可以看 [`src/components/wallet/ChainSelector.tsx`](../src/components/wallet/ChainSelector.tsx)——它是本项目里「自己写钱包相关 UI + 用 wagmi hooks」的范例，可以对比着看「用 RainbowKit」和「不用 RainbowKit」两种写法的取舍。