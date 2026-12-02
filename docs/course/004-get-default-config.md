# 004. getDefaultConfig 这段干了啥

> **一句话结论**：`getDefaultConfig` 是 RainbowKit 的「配置工厂」——它把你给的钱包列表转成 wagmi 的 connector 列表、为每条链配好 RPC transport、塞上 App 元信息，最后调用 wagmi 的 `createConfig` 生成最终的 config。**它只是 wagmi `createConfig` 的一层预设封装。**

---

## 问题背景

- **提问位置**：[`src/config/wagmi.ts`](../src/config/wagmi.ts) 第 64–84 行
- **原始疑问**：这个干了啥
- **涉及代码**：

```ts
export const wagmiConfig = getDefaultConfig({
  appName: APP_NAME,
  projectId,
  chains: supportedChains,
  ssr: true,
  wallets: hasRealProjectId
    ? undefined
    : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }],
})
```

---

## 原理：源码拆解

RainbowKit 的实现（`node_modules/@rainbow-me/rainbowkit/dist/index.js`）可以拆成**三步**。

### 第 1 步：算 WalletConnect 元信息

```js
function computeWalletConnectMetaData({ appName, projectId, walletConnectParameters }) {
  return {
    name: appName,
    url: window.location.href,
    icons: [],
    ...walletConnectParameters,
    projectId,
  }
}
```

这是 WalletConnect 协议要求的「App 元信息」——每次握手时告诉对端「我是谁」。

关键点：`url: window.location.href` 说明它**必须在浏览器环境执行**（SSR 会炸）。这也是 RainbowKit 只适合客户端渲染的原因之一。

### 第 2 步：把钱包列表转成 connector 列表

这是最核心的一步。`connectorsForWallets` 的源码结构：

```js
function connectorsForWallets(wallets, appMetadata, walletConnectParameters) {
  const connectors = []

  for (const group of wallets) {
    for (const wallet of group.wallets) {
      // ① 调用「钱包工厂函数」，拿到钱包描述对象
      const walletInstance = wallet({
        ...appMetadata,
        ...walletConnectParameters,
      })

      // ② 调用钱包的 createConnector，拿到 connector
      const connector = walletInstance.createConnector({
        ...appMetadata,
        appName: appMetadata.name,
        rkDetails: {
          id: walletInstance.id,
          name: walletInstance.name,
          iconUrl: walletInstance.iconUrl,
          iconBackground: walletInstance.iconBackground,
        },
      })

      // ③ 打上分组信息，挂到数组上
      connector.groupName = group.groupName
      connector.iconUrl = walletInstance.iconUrl
      connector.iconBackground = walletInstance.iconBackground
      connector.rkDetails = { ...connector.rkDetails }

      connectors.push(connector)
    }
  }

  return connectors
}
```

**这里体现了「钱包 = 工厂函数」的三层结构**：

```
第 1 层：CreateWalletFn（工厂函数）
         ↓ 调用
第 2 层：Wallet（钱包描述对象）
         ↓ .createConnector()
第 3 层：Connector（wagmi 的连接器）
```

### 第 3 步：为每条链生成 transport + 调用 createConfig

```js
var createDefaultTransports = (chains) => {
  const transportsObject = chains.reduce((acc, chain) => {
    const key = chain.id;
    acc[key] = http();        // ← 空参调用，不传 URL
    return acc;
  }, {});
  return transportsObject;
};
```

**注意 `http()` 是空参调用**——RainbowKit 并不显式读 `chain.rpcUrls.default` 再把 URL 传进去。真正的取值发生在 viem 内部（`node_modules/viem/_esm/clients/transports/http.js:32`）：

```js
const url_ = url || chain?.rpcUrls.default.http[0]
if (!url_) throw new UrlRequiredError()
```

**完整链路**：

```
withRpc(mainnet) 覆盖 chain.rpcUrls.default.http[0]
        ↓
RainbowKit → http()（空参）
        ↓
viem 执行 transport 时 → url || chain.rpcUrls.default.http[0]
        ↓
拿到自定义 RPC ✅
```

这就是 [003](./003-wagmi-config-file.md) 里 `withRpc` 能生效的原因——**覆盖 `default.http[0]` 就够了**，`public` 那个 key 当前无人读取（详见 [011](./011-with-rpc-and-rpc-urls.md)）。

最后：

```js
export function getDefaultConfig({ appName, projectId, chains, wallets, ssr, walletConnectParameters }) {
  const metadata = computeWalletConnectMetaData({ appName, projectId, walletConnectParameters })

  // 默认钱包列表（wallets 为 undefined 时使用）
  const defaultWallets = [
    { groupName: 'Recommended', wallets: [safeWallet, rainbowWallet, base3Wallet] },
    { groupName: 'Browser', wallets: [metaMaskWallet] },
    { groupName: 'WalletConnect', wallets: [walletConnectWallet] },
  ]

  return createConfig({
    chains,
    connectors: connectorsForWallets(wallets ?? defaultWallets, metadata, walletConnectParameters),
    transports: createDefaultTransports(chains),
    ssr,
    multiInjectedProviderDiscovery: true,
  })
}
```

---

## 三层结构：一个钱包是怎么变成一个可连接项的

以本项目用到的 `metaMaskWallet` 为例。

### 第 1 层：工厂函数

```ts
// RainbowKit 内部（metaMaskWallet.js）
var metaMaskWallet = ({ projectId, walletConnectParameters }) => {
  const isMetaMask = hasInjectedProvider({ namespace: "io.metamask" })
  const shouldUseWalletConnect = !isMetaMask

  return {
    id: "metaMask",
    name: "MetaMask",
    rdns: "io.metamask",
    iconUrl: async () => (await import("./metaMaskWallet-XXXX.js")).default,
    iconBackground: "#F6851B",
    installed: !shouldUseWalletConnect ? isMetaMask : void 0,
    downloadUrls: { ... },
    createConnector: shouldUseWalletConnect
      ? getWalletConnectConnector({ projectId, walletConnectParameters })
      : getInjectedConnector({ namespace: "io.metamask" }),
  }
}
```

注意这个函数的**参数解构**——它接收 `projectId` 和 `walletConnectParameters`，这些正是 `getDefaultConfig` 传进来的。

**它是「双模」的**：装了扩展走注入式，没装走 WalletConnect。

### 第 2 层：钱包描述对象

工厂函数的返回值，是一个纯数据对象（`Wallet` 类型）：

```ts
export type Wallet = {
  id: string
  aliases?: string[]
  name: string
  rdns?: string
  shortName?: string
  iconUrl: string | (() => Promise<string>)
  iconAccent?: string
  iconBackground: string
  installed?: boolean
  downloadUrls?: { android?; ios?; mobile?; qrCode?; chrome?; edge?; firefox?; ... }
  hidden?: () => boolean
  createConnector: (walletDetails: WalletDetailsParams) => CreateConnectorFn
} & RainbowKitConnector
```

### 第 3 层：connector

`createConnector` 返回的是 wagmi 的 `CreateConnectorFn`。调用它后得到一个真正能执行 `connect()` 的连接器。

**connector 才是 wagmi 真正认识的东西**——`useConnect()` 返回的就是 connector 数组。

### 为什么要分三层？

因为**「钱包品牌信息」和「连接技术」是两件事**：

| 层 | 描述的东西 | 例子 |
| --- | --- | --- |
| Wallet | 品牌、图标、下载链接、怎么跳转到 App | "OKX Wallet"，黑色图标，`okex://main/wc?uri=...` |
| Connector | 实际怎么建立连接 | `window.ethereum` / WalletConnect 协议 |

同一个品牌可以有多个 connector（比如装了扩展走注入式 + 扫码走 WC）。三层分离让 RainbowKit 能在 UI 层灵活组合。

---

## `wallets: undefined` 的语义

```ts
wallets: hasRealProjectId
  ? undefined
  : [{ groupName: '浏览器钱包', wallets: [...] }]
```

`getDefaultConfig` 内部：

```js
const defaultWallets = [
  { groupName: 'Recommended', wallets: [safeWallet, rainbowWallet, base3Wallet] },
  { groupName: 'Browser', wallets: [metaMaskWallet] },
  { groupName: 'WalletConnect', wallets: [walletConnectWallet] },
]

connectorsForWallets(wallets ?? defaultWallets, ...)
```

`??` 是**空值合并运算符**：`wallets` 为 `null` / `undefined` 时用 `defaultWallets`，其他 falsy 值（比如 `[]`）不会触发兜底。

所以：

| `wallets` 值 | 结果 |
| --- | --- |
| `undefined` | 用默认 5 个（Safe / Rainbow / Base3 / MetaMask / WalletConnect） |
| `[]` | **一个都没有**（空数组不是 null/undefined） |
| 自定义数组 | 用你给的 |

---

## 在本项目中的表现

### 本项目实际生成了哪些 connector？

配置 `wallets` 传的是 3 个钱包：

```ts
[{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }]
```

展开成 connector：

| 钱包 | 工厂函数产出 | 最终 connector |
| --- | --- | --- |
| MetaMask | 有扩展 → 注入式 | `injected`（`window.ethereum` + `io.metamask` 校验） |
| Rabby | 有扩展 → 注入式 | `injected`（`window.ethereum` + `com.rabby` 校验） |
| 注入式 | 无品牌要求 | `injected`（直接用 `window.ethereum`） |

**注意一个细节**：这三个钱包在「装了扩展」时，可能都指向 `window.ethereum`（浏览器只有一个注入位），但每个 connector 有自己的 `rdns` 校验逻辑，所以实际不会重复。

### 再叠加 EIP-6963 发现的第三方钱包

`getDefaultConfig` 里固定设了：

```js
multiInjectedProviderDiscovery: true
```

这意味着 wagmi 会监听 EIP-6963 广播，把**任何已安装的、支持该标准的钱包扩展**自动加进连接器列表（分组名 "Installed"）。

所以最终连接弹窗里可能出现的项 = **3 个配置的钱包 + 所有已安装的 EIP-6963 钱包**。

---

## 注意事项 / 坑

### 坑 1：`getDefaultConfig` 必须在浏览器环境调用

因为 `computeWalletConnectMetaData` 里有 `window.location.href`。SSR 场景下会报 `window is not defined`。

本项目虽然是纯 CSR，但 `ssr: true` 传给了 wagmi（不是给 RainbowKit），所以没有冲突。

### 坑 2：钱包工厂函数在**配置创建时**就执行

```js
const walletInstance = wallet({ ...appMetadata, ...walletConnectParameters })
```

这行代码在 `getDefaultConfig()` 被调用的那一刻就执行了（也就是 `src/config/wagmi.ts` 模块加载时）。

**后果**：钱包的「是否已安装」判断（`hasInjectedProvider`）是在**页面加载时**做的快照。如果用户是在页面打开后才安装的扩展，需要刷新页面才能识别。

### 坑 3：`createConnector` 是**懒执行**的

```js
const connector = walletInstance.createConnector({ ... })
```

`createConnector` 返回一个函数，真正建立连接（发起 WalletConnect 握手）是用户点击时才发生的。所以**未使用的钱包不会产生网络请求**。

但注意：`getWalletConnectConnector({ projectId })` 这个**工厂本身**在配置创建时就执行了——它会捕获 `projectId`。所以用占位 projectId 时，即使不点也会在初始化阶段有一点点开销。

### 坑 4：不要在 `wallets` 里放已经在 `chains` 之外的东西

钱包和链是两个维度。`chains` 决定「支持哪些链」，`wallets` 决定「支持哪些钱包」。混淆会导致「钱包连上了但交易发不出去」。

### 坑 5：想加 OKX / 币安钱包该改哪

改 `wallets` 数组：

```ts
import { okxWallet, binanceWallet } from '@rainbow-me/rainbowkit/wallets'

wallets: hasRealProjectId
  ? undefined
  : [{ groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, injectedWallet] }]
```

但要注意（**重要**）：`okxWallet` 和 `binanceWallet` 的 `createConnector` 逻辑是：

```js
createConnector: shouldUseWalletConnect
  ? getWalletConnectConnector({ projectId, walletConnectParameters })
  : getInjectedConnector({ namespace: "okxwallet" })
```

`shouldUseWalletConnect = !hasInjectedProvider({ namespace: "okxwallet" })`。

**所以**：
- 用户**装了** OKX 扩展 → 走注入式 → 正常连接 ✅
- 用户**没装** → 走 WalletConnect → 需要**真实 projectId** → 用占位符会 403 ❌

它们的 `downloadUrls.chrome` 存在，所以**没装也会显示**（带「安装」引导），点了会失败。

### 坑 6：`injectedWallet` 的特殊性

`injectedWallet` 是 RainbowKit 提供的「通用注入式」钱包：

```ts
var injectedWallet = ({ projectId, walletConnectParameters }) => {
  const ssr = typeof document !== "undefined"
  return {
    id: "injected",
    name: "Injected",
    rdns: undefined,          // ← 不校验 rdns
    iconUrl: async () => ...,
    iconBackground: "#000000",
    createConnector: ssr
      ? getInjectedConnector({ target: ... })   // SSR 时用空 target
      : getInjectedConnector(),
  }
}
```

它**不校验 rdns**，所以能连任何注入了 `window.ethereum` 的钱包（包括 OKX、币安、小狐狸之外的各种国产钱包）。这就是它的兜底价值。

---

## 小结

| 步骤 | 做什么 | 关键源码 |
| --- | --- | --- |
| 1 | 算 WalletConnect 元信息 | `computeWalletConnectMetaData`（含 `window.location.href`） |
| 2 | 钱包列表 → connector 列表 | `connectorsForWallets` |
| 3 | 每条链配 transport，最后 `createConfig` | `createDefaultTransports` → `http()`（空参），URL 由 viem 运行时回退到 `chain.rpcUrls.default.http[0]` |

**三层结构**：工厂函数（`CreateWalletFn`）→ 钱包描述（`Wallet`）→ 连接器（`Connector`）

**`wallets: undefined`** = 用默认 5 个；`[]` = 一个都没有（`??` 不对 `[]` 兜底）

**本项目最终连接器来源**：3 个配置的钱包 + `multiInjectedProviderDiscovery: true` 自动发现的 EIP-6963 钱包

**延伸阅读方向**：既然 RainbowKit 内部只是调用 wagmi 的 `createConfig`，那 wagmi 的 `createConfig` 本身接受哪些参数、每个参数干什么用？→ [008](./008-wagmi-config-items.md)