# 006. wagmi 和 RainbowKit 分别干啥，为什么后者依赖前者

> **一句话结论**：wagmi 是「跟钱包和区块链打交道」的**底层工具箱**（连钱包、读链上数据、发交易、管理状态）；RainbowKit 是「把这些能力做成好看按钮」的**UI 组件库**。RainbowKit 自己不会连接钱包，它所有的工作都要委托给 wagmi，所以它必须依赖 wagmi。

---

## 问题背景

- **原始疑问**：说一下 wagmi 和 RainbowKit 分别是干啥的，为啥 Rainbow 依赖 wagmi，说得通俗一点
- **涉及范围**：整体概念

---

## 原理：用「打电话」来比喻

想象你要给客户打电话谈成一笔生意。

### viem = 拨号和通话的「物理层」

- 知道电话号码格式（EIP-1193 的 provider 接口）
- 知道怎么把我的话变成信号发出去（ABI 编码 → RPC 请求）
- 知道对方回的话怎么翻译（ABI 解码）

viem 本身**不关心**我在跟谁说话，它只负责「把消息送出去、把消息收回来」。

### wagmi = 「通讯录 + 通话记录 + 转接服务」

- **通讯录**：有哪些客户可以联系（connectors：MetaMask、WalletConnect…）
- **通话记录**：现在跟谁通话中（connections / current / status）
- **转接服务**：客户说的话自动翻译成我能用的数据（`useBalance` → 自动选对链、发对 RPC、格式化）
- **重拨**：客户挂了我自动重连（reconnect）

wagmi 也不关心界面长什么样。

### RainbowKit = 「拨号界面」

- 一个漂亮的「连接钱包」按钮
- 一个弹窗，里面列出所有能连的钱包（带 logo、下载引导、二维码）
- 连接后的账户展示（头像、地址、余额、链名）
- 深色/浅色主题

**它自己一个电话都不会打**——用户一点「连接」，它就转头跟 wagmi 说：「帮我把 MetaMask 连上」。

---

## 依赖方向的含义

```
RainbowKit（拨号界面）
    │  calls
    ▼
wagmi（通讯录 + 转接）
    │  calls
    ▼
viem（物理层）
```

**为什么 RainbowKit 必须依赖 wagmi？**

因为「连钱包」这件事本身很复杂：

| 需要做的事 | 谁负责 |
| --- | --- |
| 找到 `window.ethereum` 并发起 `eth_requestAccounts` | wagmi / viem |
| 处理连接超时、用户拒绝授权（code 4001） | wagmi |
| 把连接状态同步到 React 组件 | wagmi |
| 连接后自动切到用户预期的链 | wagmi |
| 把「连接中/已连接/断开」这些状态暴露给 UI | wagmi |
| 弹窗长什么样、按钮怎么排版 | **RainbowKit** |

如果 RainbowKit 不依赖 wagmi，它就得自己实现上面所有底层逻辑——那它就不是 UI 库，而是一个重复造轮子的 wagmi。

**实际上 RainbowKit 内部确实调了 wagmi 的东西**：

```js
// RainbowKitProvider 源码
const config = useConfig()          // ← wagmi 的 hook
const { chainId, connector, connections, status } = useAccount()   // ← wagmi 的 hook
useAccountEffect({ ... })           // ← wagmi 的 hook
```

---

## 在本项目中的表现

### 项目里分别用了它们的什么

| 用到的 | 来自 | 位置 |
| --- | --- | --- |
| `getDefaultConfig` | RainbowKit | [`src/config/wagmi.ts`](../src/config/wagmi.ts) |
| `metaMaskWallet` 等 | RainbowKit | 同上 |
| `WagmiProvider` | wagmi | [`src/main.tsx`](../src/main.tsx) |
| `RainbowKitProvider` | RainbowKit | 同上 |
| `ConnectButton` | RainbowKit | [`src/components/wallet/WalletButton.tsx`](../src/components/wallet/WalletButton.tsx) |
| `useAccount` / `useBalance` / `useChainId` / `useSwitchChain` | wagmi | [`src/components/wallet/ChainSelector.tsx`](../src/components/wallet/ChainSelector.tsx) |
| `mainnet` / `arbitrum` / `http()` | viem | [`src/config/wagmi.ts`](../src/config/wagmi.ts) |

### 一个具体例子：`ChainSelector.tsx`

这个组件最能体现「分层」：

```tsx
import { useAccount, useChainId, useSwitchChain } from 'wagmi'

export default function ChainSelector() {
  const { chainId } = useAccount()          // wagmi：当前链
  const { switchChain, isPending } = useSwitchChain()   // wagmi：切链
  const chains = useMemo(() => Object.entries(chainMeta), [])  // 我们自己的：链的展示信息

  return (
    <select value={chainId} onChange={(e) => switchChain({ chainId: Number(e.target.value) })}>
      {chains.map(([id, meta]) => (
        <option key={id} value={id}>{meta.short} · {meta.label}</option>
      ))}
    </select>
  )
}
```

**分工非常清晰**：

- **wagmi** 提供「当前链 ID 是多少」「怎么切链」
- **我们自己** 提供「链叫什么名字、什么颜色」(`chainMeta`)
- **原生 HTML** 提供「下拉框」

**这里完全没用 RainbowKit**——因为 RainbowKit 的 `ConnectButton` 自带链展示，不需要额外的选择器。这正说明：**RainbowKit 是可选的 UI 层，不是必需品**。

---

## 注意事项 / 坑

### 坑 1：以为 `ConnectButton` 是 wagmi 的

很多人看到 `ConnectButton` 就以为它是 wagmi 的。实际上：

```tsx
// ✅ 正确
import { ConnectButton } from '@rainbow-me/rainbowkit'

// ❌ 错误：wagmi 里没有 ConnectButton
import { ConnectButton } from 'wagmi'
```

wagmi 只有 hooks（`useConnect` 返回 connector 数组），**没有任何 UI 组件**。

### 坑 2：以为不用 RainbowKit 就没法连钱包

不对。完全可以自己写：

```tsx
const { connectors, connect } = useConnect()

return (
  <div>
    {connectors.map((c) => (
      <button key={c.uid} onClick={() => connect({ connector: c })}>
        {c.name}
      </button>
    ))}
  </div>
)
```

**这就是 RainbowKit 帮你省掉的部分**——UI、图标、下载引导、二维码、错误提示，全是它做的。

本项目的 `ChainSelector.tsx` 就是「自己写 UI + 用 wagmi hooks」的范例。

### 坑 3：以为 RainbowKit 能替代 wagmi

不能。删掉 `WagmiProvider` 只留 `RainbowKitProvider` → 立即抛 `WagmiProviderNotFoundError`。

反过来，删掉 `RainbowKitProvider` 只留 `WagmiProvider` → 不会报错，但你得自己写所有连接 UI。

**两者的关系是「都要」还是「二选一」？**

| 场景 | WagmiProvider | RainbowKitProvider |
| --- | --- | --- |
| 想用 wagmi hooks | ✅ 必须 | ❌ |
| 想用 `ConnectButton` | ✅ 必须 | ✅ 必须 |
| 想完全自己写 UI | ✅ 必须 | ❌ 可选 |

### 坑 4：版本耦合

RainbowKit 的 `peerDependencies`（`node_modules/@rainbow-me/rainbowkit/package.json`）：

```json
{
  "peerDependencies": {
    "@tanstack/react-query": ">=5.0.0",
    "react": ">=18",
    "react-dom": ">=18",
    "viem": "2.x",
    "wagmi": "^2.9.0"
  }
}
```

**注意 `@tanstack/react-query` 是必需的 peer dependency**——因为 RainbowKit 的 `useBalance` 内部用了 React Query。这就是为什么本项目必须套 `QueryClientProvider`。

而且 RainbowKit 必须放在 `QueryClientProvider` 内层（RainbowKitProvider 内部要用 React Query 的 client）。

### 坑 5：RainbowKit 的「默认钱包列表」也依赖 wagmi 的 connector 机制

RainbowKit 造出来的 connector，最终还是要交给 wagmi 的 `config.connectors` 数组。所以「RainbowKit 弹窗里能选哪些钱包」和「wagmi 的 `useConnect()` 返回哪些 connector」是**同一份数据**。

---

## 小结

| 库 | 定位 | 一句话 | 有 UI 吗 |
| --- | --- | --- | --- |
| **viem** | 底层 | 发 RPC、编解码 ABI、定义链 | ❌ |
| **wagmi** | 核心 | 连钱包、管链上状态、发交易 | ❌ |
| **RainbowKit** | UI | 把连接钱包做成好看的按钮和弹窗 | ✅ |

**为什么 RainbowKit 依赖 wagmi**：连钱包是底层活（找 provider、发起授权、管状态、重连），wagmi 已经做完了；RainbowKit 只负责「长什么样」和「点了之后转交给 wagmi」。

**能不能只用 wagmi**：能，但要自己写全部连接 UI（本项目 `ChainSelector.tsx` 演示了这种写法的一半）。

**延伸阅读方向**：wagmi 内部的状态管理到底长什么样？→ [007](./007-wagmi-state-management-analogy.md)