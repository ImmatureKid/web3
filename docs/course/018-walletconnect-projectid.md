# 018. WalletConnect 的 projectId 是随便配置的吗

> **一句话结论**：**不能随便填**。projectId 是**由 Reown Cloud 服务端签发的凭据**，不是客户端自造的标签——客户端会用它参与 **CACAO 签名校验**，Relay 服务端也会校验它是否被分配过，**无效值一律返回 403**。必须到 [`dashboard.reown.com`](https://dashboard.reown.com/) 免费申请（旧的 `cloud.walletconnect.com` 已迁移），并建议同时把域名加入 **Allowlist**。

---

## 问题背景

- **原始疑问**：projectID 是随便配置吗
- **涉及文件**：
  - [`src/config/wagmi.ts`](../src/config/wagmi.ts)（`projectId` 定义处）
  - [`.env.example`](../.env.example)
  - [`README.md`](../README.md)
- **关联笔记**：[013](./013-rpc-urls-usage.md)、[017](./017-add-okx-binance-wallets.md)

---

## 一、项目里怎么用的

`src/config/wagmi.ts`：

```tsx
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'placeholder-project-id'

/** 是否配置了真实的 WalletConnect projectId */
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)
```

**两个变量的分工不同：**

| 变量 | 作用 |
| --- | --- |
| `projectId` | 传给 RainbowKit / wagmi，**无论真假都要传**（占位符是兜底） |
| `hasRealProjectId` | 只用于**决定注册哪些钱包**（见笔记 017） |

> **注意**：`hasRealProjectId` 判断的是**环境变量是否存在**，不判断内容是否合法。
> 所以 `.env` 里填一个乱填的字符串 → `hasRealProjectId = true` → 扫码分组会出现 → 但点了就 403。

---

## 二、为什么不能随便填：三条实证

### 实证 1：客户端把 projectId 用于**密码学签名校验**

在 `@walletconnect/sign-client` 和 `@walletconnect/universal-provider` 的源码里：

```js
// @walletconnect/sign-client/dist/index.es.js
const { cacaos: me, responder: M } = V.result;
for (const K of me) {
  if (!await i.validateSignedCacao({ cacao: K, projectId: this.client.core.projectId })) {
    this.client.logger.error(K, "Signature verification failed");
    Z(i.getSdkError("SESSION_SETTLEMENT_FAILED", "Signature verification failed"));
    ...
  }
}
```

**projectId 是 CACAO 签名的组成部分。**

> **CACAO** = *Connect + Client Authentication + One-shot Authentication*，是 WalletConnect v2 的会话授权机制。客户端用私钥对「projectId + 会话提案内容」做签名，服务端/对端用 projectId 验签。

**含义**：projectId 不是一个「随便填个字符串也能跑」的参数——它绑定了密钥体系。

### 实证 2：Relay 服务端对无效 projectId 返回 403

实测 `https://api.web3modal.org/`（源码里能找到的服务端地址）：

```
占位符(当前项目值)      projectId="placeholder-project-id"
    HTTP 403 Forbidden
    body: Forbidden
格式正确的随机32位hex   projectId="a1b2c3d4e5f60718293a4b5c6d7e8f90"
    HTTP 403 Forbidden
    body: Forbidden
短字符串                projectId="abc"
    HTTP 403 Forbidden
    body: Forbidden
空字符串                projectId=""
    HTTP 403 Forbidden
    body: Forbidden
```

**关键点：格式完全正确的 32 位十六进制也是 403。**

> 这排除了「只要长得像就行」的猜测——**服务端查的是「这个 ID 是否由我分配过」**。

### 实证 3：客户端本身不做格式校验，校验全在服务端

在 `@walletconnect/core` 全部源码里搜 `projectId` + 校验相关关键词（`length` / `regex` / `match` / `test` / `throw` / `invalid`），**没有任何长度或格式断言**。

唯一的 `projectId` 相关逻辑是拿它去拼 URL 参数、生成事件上报字段：

```js
// @walletconnect/core/index.es.js
E(this, "createEvent", s => {
  const { event: n = "ERROR", type: o = "", properties: { topic: a, trace: c } } = s,
        h = bt(),
        l = this.core.projectId || "",
        ...
})
```

**结论**：格式对不对无所谓，**服务端认不认才是关键**。

---

## 三、怎么申请

### 入口已迁移

| 地址 | 状态 |
| --- | --- |
| `https://cloud.walletconnect.com/` | **旧地址**，现已迁移 |
| `https://cloud.reown.com/` | Reown Cloud |
| **`https://dashboard.reown.com/`** | **当前正确的 Dashboard 入口** |

> Reown 是 WalletConnect 的新品牌（WalletConnect 协议本身仍由 Reown 维护）。

### 申请步骤

1. 打开 [`https://dashboard.reown.com/`](https://dashboard.reown.com/)，注册 / 登录账号
2. **Create Project**
3. 填项目信息：
   - **Project Name**：项目名
   - **Project Homepage**：网站地址（本地开发可填 `http://localhost:5173`）
4. 复制生成的 **Project ID**（一串 32 位十六进制）
5. 填入 `.env.local`：

```bash
VITE_WALLETCONNECT_PROJECT_ID=你申请到的ID
```

6. 建议在 Dashboard 里配置 **Allowlist**（见下文）

### 费用与配额

- **免费**：个人项目免费申请
- 有**用量配额**（按连接数 / relay 请求量计），个人学习和小规模应用够用

---

## 四、Allowlist（域名白名单）—— 官方强烈建议

Reown 官方文档原文：

> "To help prevent malicious use of your project ID you are strongly encouraged to set an allowlist of origins or application/bundle ids for mobile applications."

AppKit FAQ 补充：

> "Create a valid project ID at https://dashboard.reown.com/; ... To avoid being flagged, keep your allowed domains up to date in the Reown Dashboard"

### 为什么需要

projectId 是**公开的前端变量**（`VITE_` 前缀 = 打进 bundle，任何人反编译 JS 都能拿到）。

**没有 Allowlist** → 别人可以拿你的 projectId 搭一个站，接走你的 relay 配额，甚至让你的域名被判定为异常。

**配了 Allowlist** → 只有白名单域名发起的会话才被接受。

### 本地开发要注意

把 `http://localhost:5173`（以及 `127.0.0.1`）也加进 Allowlist，否则本地扫码会失败。

---

## 五、在本项目中的表现

### 未配置 projectId 时（当前状态）

| 能力 | 状态 | 说明 |
| --- | --- | --- |
| 注入式钱包（MetaMask / Rabby / OKX / 币安） | ✅ **可用** | 走 EIP-1193，**完全不经过 WalletConnect** |
| OKX / 币安 未装扩展时扫码 | ❌ 不可用 | 回退 WalletConnect，占位 ID → 403 |
| 通用 WalletConnect 扫码 | ❌ 不可用 | 该分组压根没注册 |
| 移动端钱包连接 | ❌ 不可用 | 同上 |

**实测确认**：上一轮浏览器验证时，控制台**无任何 WalletConnect 403/400 错误**，网络面板**无 `walletconnect.com` / `reown.com` 请求**——因为整个 WalletConnect 分组被条件关闭了。

### 配置了 projectId 后

```tsx
const walletList: WalletList = [
  { groupName: '浏览器钱包', wallets: [metaMaskWallet, rabbyWallet, okxWallet, binanceWallet, injectedWallet] },
  ...(hasRealProjectId
    ? [{ groupName: '移动端 / 扫码', wallets: [walletConnectWallet] }]
    : []),
]
```

弹窗会多出「移动端 / 扫码」分组，OKX / 币安在**未装扩展**时也能扫码连。

### 本机网络环境实测（补充）

```
relay.walletconnect.com → 108.160.166.42     ← 被 DNS 污染（Dropbox IP 段）
cloud.walletconnect.com → 199.16.156.71      ← 被 DNS 污染（Twitter IP 段）
api.web3modal.org       → 104.18.19.237     ← 正常（Cloudflare）
reown.com               → 76.76.21.21       ← 正常（Vercel）
```

> **即使申请了 projectId**，若走 `relay.walletconnect.com` 也可能因为 DNS 污染连不上——与本项目之前 `api.binance.com` 被污染导致走 Mock 是同一类问题。`api.web3modal.org` 解析正常，说明 Reown 的部分端点可用。

---

## 六、注意事项 / 坑

### 坑 1：`.env` 填了乱填的字符串，比不填更糟

```tsx
const hasRealProjectId = Boolean(import.meta.env.VITE_WALLETCONNECT_PROJECT_ID)
```

**只判断「非空」，不判断「是否合法」**。

| `.env` 内容 | `hasRealProjectId` | 结果 |
| --- | --- | --- |
| 空（不配置） | `false` | 干净降级，无噪音 ✅ |
| 填了乱填的字符串 | `true` | 扫码分组出现 → **点了必 403** ❌ |

**改进建议**（未实施，等你决定）：加一个格式校验。

```tsx
// 真实的 projectId 是 32 位十六进制
const RAW_PID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? ''
const hasRealProjectId = /^[0-9a-fA-F]{32}$/.test(RAW_PID)
const projectId = hasRealProjectId ? RAW_PID : 'placeholder-project-id'
```

这样乱填的值会**自动降级为占位符**，行为回到「不配置」状态，不会产生 403 噪音。

### 坑 2：别把 projectId 提交进 Git

`VITE_` 前缀的变量**会被打进前端 bundle**，等同于公开。

- ❌ 不要写进 `.env`（`.env` 在 `.gitignore` 里 ✅）
- ❌ 不要硬编码在 `src/` 里
- ✅ 只放 `.env.local`

本项目的 `.gitignore` 已正确处理，`.env.example` 里只有空值。

### 坑 3：改了 `.env` 要重启 dev server

Vite 的 `import.meta.env` 是**构建期注入**的常量。改 `.env.local` 后不重启，值不会变。

### 坑 4：生产部署也要配

`.env.local` 只在本地生效。部署到 Vercel / 生产服务器时，要在平台的**环境变量**配置里加 `VITE_WALLETCONNECT_PROJECT_ID`，并把生产域名加进 Allowlist。

### 坑 5：projectId 与项目是一对一但可多域名

一个 projectId 可以配多个 Allowed Origins / Bundle IDs，本地 + 预发 + 生产可以放一起。

---

## 七、小结

| 问题 | 答案 |
| --- | --- |
| **能随便填吗** | ❌ **不能**。服务端签发的凭据，无效值返回 403 |
| **那格式对就行吗** | ❌ **也不行**。实测 32 位随机 hex 同样 403——服务端查的是「是否分配过」 |
| **它到底干什么用** | 参与 **CACAO 签名校验**，绑定会话授权；也用于 Relay 路由和用量计费 |
| **在哪申请** | [`https://dashboard.reown.com/`](https://dashboard.reown.com/)（旧 `cloud.walletconnect.com` 已迁移） |
| **收费吗** | 个人项目**免费**，有连接数配额 |
| **还要配什么** | 建议配 **Allowlist**（域名白名单），防止 projectId 被盗用 |
| **不配会怎样** | 注入式钱包**完全正常**（MetaMask / Rabby / OKX / 币安），只有扫码 / 移动端不可用 |
| **本项目状态** | 未配置（`.env.example` 留空），走注入式降级，**无 403 噪音** |

**一句话记忆**：
> **projectId 是 Reown Cloud 发的「身份证」，不是随便填的字符串——它要参与 CACAO 签名验证，服务端只认自己签发过的。到 `dashboard.reown.com` 免费申请，顺手把域名加进 Allowlist；不申请也不影响注入式钱包（MetaMask / OKX / 币安）使用。**