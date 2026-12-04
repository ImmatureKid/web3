# 035. 登录与交易流程图——把 SIWE 登录、ERC-20 交易、ERC-4337 交易画清楚

> **一句话结论**：这个项目里其实只有**三种流程骨架**——「签名换会话」（SIWE 登录）、「钱包签一笔交易等回执」（ERC-20 读写）、以及「签 UserOperation 交给 Bundler」（ERC-4337）。看懂这三张骨架图，就看懂了项目里所有跟链上交互的代码；剩下的都是参数校验与 UI 细节。
>
> 本文含 **8 张 Mermaid 流程图**（时序图 1 张 + 状态机 1 张 + 流程图 6 张），全部经过 mermaid 官方解析器校验，可直接在 GitHub / VS Code（Mermaid 插件）/ Typora 里渲染。

---

## 问题背景

- 提问位置：整个项目（`packages/web3-core/src/hooks/`、`src/api/`）
- 原始疑问：「给我生成个流程图，你设计的登录和交易流程我需要重点学习一下」
- 涉及代码：
  - 登录：`packages/web3-core/src/api/siwe.ts`、`hooks/useSiweAuth.ts`、`config/siwe.ts`、`store/authStore.ts`
  - ERC-20 交易：`packages/web3-core/src/hooks/useToken.ts`、`apps/web3-dapp/src/components/token/{TokenApproveCard,TokenTransferCard,TxStatus}.tsx`
  - ERC-4337 交易：`packages/web3-core/src/hooks/useAaFlow.ts`、`api/aaBundler.ts`、`api/aaAccount.ts`

---

## 原理

### 一、先建立心智模型：三类流程的分野

| | SIWE 登录 | ERC-20 交易 | ERC-4337 交易 |
| --- | --- | --- | --- |
| 签的是什么 | 一条**明文消息** | 一笔**交易**（calldata） | 一个 **UserOperation** |
| 签名算法 | EIP-191 `personal_sign` | EIP-1559 交易签名 | EIP-191 签 `userOpHash` |
| 谁广播 | 没人（离线签名） | 钱包 / RPC 节点 | Bundler 代发 |
| 产生 Gas | **0** | 有 | 有（可由 Paymaster 代付） |
| 落地物 | 会话 token | 交易哈希 | userOpHash + 回执 |
| 上链结果 | 无 | `receipt.status` | `receipt.success` |

**一句话区分**：登录签的是「一句话」，交易签的是「一份合同」，4337 签的是「一张委托单」。

---

### 二、流程图 ①：SIWE 签名登录全景（时序图）

对应代码：`hooks/useSiweAuth.ts` 的 `signIn()` + `api/siwe.ts` 的三个函数。

```mermaid
sequenceDiagram
    autonumber
    actor U as 用户
    participant W as 钱包 MetaMask
    participant F as 前端 useSiweAuth
    participant S as 服务端 本项目用 localStorage 模拟

    U->>F: 点击「签名登录」
    F->>F: 校验 isConnected / address / chain
    F->>S: ① issueChallenge(address, chainId)
    S->>S: 校验地址格式 + 链 ID 白名单
    S->>S: generateNonce() 并写入 nonce 表 (used=false)
    S->>S: 按 EIP-4361 组装 message (domain/uri/chainId/有效期)
    S-->>F: message + nonce + issuedAt + expiresAt

    F->>W: ② signMessageAsync({ message })
    W-->>U: 弹窗展示**明文消息**
    U->>W: 确认签名（私钥不离开钱包）
    W-->>F: signature (EIP-191)

    F->>S: ③ verifySignedMessage({ message, signature, expectedAddress })
    S->>S: 校验 1 格式 → 2 绑定 → 3 nonce → 4 地址链 → 5 时间窗 → 6 验签
    S->>S: 消费 nonce (used=true) + 签发 token (24 小时)
    S-->>F: SiweSession { token, address, chainId, expiresAt }

    F->>F: setSession(session) → stage = authenticated
    Note over F,S: 全程无链上交易、不消耗 Gas
    Note over F,S: 之后每次用会话前调用 getSession(token) 复查
```

**这张图要记住的三件事**

1. **服务端签发 nonce，客户端不能自己造** —— 否则攻击者自己造 nonce 就能登录。
2. **message 原文必须原封不动回传** —— 服务端用同一份 message 验签，客户端重新拼一个就会失败。
3. **nonce 在验签成功之后才消费** —— 先消费会让用户一次误操作浪费掉一个挑战。

---

### 三、流程图 ②：登录状态机

对应代码：`hooks/useSiweAuth.ts` 的 `stage`（类型 `AuthStage`）。

```mermaid
stateDiagram-v2
    [*] --> idle : 初始 / 登出后
    idle --> challenging : signIn() 发起
    challenging --> signing : 拿到 challenge，调 signMessageAsync
    challenging --> error : 签发失败（地址非法 / 链不在白名单）
    signing --> verifying : 钱包返回 signature
    signing --> error : 用户拒签 / 钱包报错
    verifying --> authenticated : 验签通过，签发会话 token
    verifying --> error : 校验失败（nonce / 域名 / 签名）
    authenticated --> idle : signOut() 销毁会话
    authenticated --> idle : 定时器发现会话已过期
    error --> idle : reset() 复位提示
```

> `authenticated → idle` 的第二条边来自 `useSiweAuth.ts` 里的 60 秒定时器：它周期性调用 `getSession(token)`，服务端一旦销毁或会话过期，本地状态会被清掉。

---

### 四、流程图 ③：服务端验签的校验顺序（从便宜到昂贵）

对应代码：`api/siwe.ts` 的 `verifySignedMessage()`。

```mermaid
flowchart TD
    A["收到 message + signature"] --> B{"ABNF 语法解析"}
    B -- 不合法 --> X1["拒绝：消息格式不符合 EIP-4361"]
    B -- 合法 --> C{"domain 与服务端一致?"}
    C -- 否 --> X2["拒绝：域名不匹配"]
    C -- 是 --> D{"uri 一致?"}
    D -- 否 --> X3["拒绝：URI 不匹配"]
    D -- 是 --> E{"version 支持?"}
    E -- 否 --> X4["拒绝：不支持的 SIWE 版本"]
    E -- 是 --> F{"chainId 在白名单内?"}
    F -- 否 --> X5["拒绝：链 ID 不在白名单"]
    F -- 是 --> G{"nonce 存在且未用过且未过期?"}
    G -- 否 --> X6["拒绝：nonce 无效 / 已使用 / 已过期"]
    G -- 是 --> H{"消息地址 == 签发时的地址?"}
    H -- 否 --> X7["拒绝：地址不一致"]
    H -- 是 --> I{"消息链 ID == 签发时的链 ID?"}
    I -- 否 --> X8["拒绝：链 ID 不一致"]
    I -- 是 --> J{"当前钱包地址 == 签名恢复地址?"}
    J -- 否 --> X9["拒绝：签名地址与当前钱包不符"]
    J -- 是 --> K{"消息在有效时间窗内?"}
    K -- 否 --> X10["拒绝：消息过期 / 尚未生效"]
    K -- 是 --> L["密码学验签 verifyMessage"]
    L -- 失败 --> X11["拒绝：签名校验失败"]
    L -- 成功 --> M["消费 nonce + 签发会话 token"]
```

**为什么要按这个顺序**：字符串比较几乎不要钱，ECDSA 验签要恢复公钥（贵）。把便宜的检查放前面，能挡掉绝大多数伪造请求。

---

### 五、流程图 ④：ERC-20 交易流程（approve / transfer）

对应代码：`components/token/TokenApproveCard.tsx` 的 `handleApprove()` + `hooks/useToken.ts` 的 `useTokenWrite()`。

```mermaid
flowchart TD
    A["用户填 spender / amount"] --> B{"isAddress(spender) 合法?"}
    B -- 否 --> E1["提示：地址格式非法"]
    B -- 是 --> C{"parseTokenAmount 未超出精度?"}
    C -- 否 --> E2["提示：数量非法或超出 decimals 位"]
    C -- 是 --> D["useEstimateGas → eth_estimateGas 预估"]
    D --> E["点击「发起授权」"]
    E --> F["writeContractAsync → 钱包弹窗"]
    F --> G{"用户确认?"}
    G -- 拒签 --> X1["stage = failed（钱包拒绝）"]
    G -- 确认 --> H["钱包广播交易 → 返回 txHash"]
    H --> I["useWaitForTransactionReceipt 轮询回执"]
    I --> J{"receipt.status"}
    J -- success --> K["stage = success<br/>refetch allowance 刷新额度"]
    J -- reverted --> X2["stage = failed（链上回滚）"]
    I --> L["HTTP transport 下退化为轮询 eth_getLogs"]
```

> 图中「HTTP transport 下退化为轮询」这一条属于**事件流**（`useTokenEvents`）：`watchContractEvent` 在 http transport 下会反复扫 `eth_getLogs`，只有配了 `VITE_WS_RPC_*` 才是真正的 `eth_subscribe` 推送。订阅与历史回溯互补——只订阅会漏掉「页面打开之前」发生的转账。

---

### 六、流程图 ⑤：所有链上写操作的通用三段式骨架

这张图是本项目最值得背下来的模式，`useTokenWrite()` 与 `useAaFlow()` 都是它的变体。

```mermaid
flowchart LR
    S1["① 请求签名<br/>writeContractAsync / signMessageAsync"] --> S2["② 拿到凭证<br/>txHash / signature / userOpHash"]
    S2 --> S3["③ 等确认<br/>轮询回执"]
    S3 --> S4["④ 判成败<br/>status / success"]
```

| 阶段 | 含义 | 失败时的表现 |
| --- | --- | --- |
| ① 请求签名 | DApp 只能**请求**钱包代签，私钥永远不离开钱包 | 用户拒签 → `UserRejectedRequestError` |
| ② 拿到凭证 | 交易哈希 / 签名 / userOpHash | RPC 失败 |
| ③ 等确认 | 交易进 mempool → 被打包上链 | 超时 / 节点不返回 |
| ④ 判成败 | 看回执的状态位 | `status: 0` = revert |

**关键区别**：

- **失败发生在 ①** → 什么都没上链，Gas 全额退回；
- **失败发生在 ④** → 交易已上链但执行回滚，**Gas 照扣**。

---

### 七、流程图 ⑥：ERC-4337 UserOperation 六步（账户抽象交易）

对应代码：`hooks/useAaFlow.ts` 的 `run()`。

```mermaid
flowchart TD
    A["1. 构造 UserOperation"] --> A1["deriveCounterfactualAddress → sender<br/>buildInitCode → initCode<br/>encodeExecuteCall → callData"]
    A1 --> A2["取 nonce（真实链上 = EntryPoint.getNonce）"]
    A2 --> B{"启用 Paymaster?"}
    B -- 是 --> B1["pm_getPaymasterData<br/>→ 写入 paymasterAndData"]
    B -- 否 --> C
    B1 --> C["3. eth_estimateUserOperationGas<br/>回填 callGasLimit / verificationGasLimit / preVerificationGas"]
    C --> D["4. getUserOperationHash<br/>owner 对 hash 做 personal_sign"]
    D --> D1{"故障注入: bad-signature?"}
    D1 -- 是 --> D2["换一把私钥重签<br/>格式合法但归属错误"]
    D1 -- 否 --> E
    D2 --> E["5. eth_sendUserOperation 提交"]
    E --> F["6. eth_getUserOperationReceipt 轮询（最多 10 次，间隔 200ms）"]
    F --> G{"receipt.success?"}
    G -- 是 --> H["confirmed：拿到 actualGasUsed / actualGasCost / sponsor"]
    G -- 否 --> I["rejected：整个批次回滚"]
```

**与普通交易的本质差别**：用户签完之后**不广播任何东西**，交易由 Bundler 代发；Gas 可以由 Paymaster 垫付，用户全程零 Gas 感知。

---

### 八、流程图 ⑦：本地模拟 Bundler 的校验顺序（= EntryPoint `innerHandleOp` 语义）

对应代码：`api/aaBundler.ts` 的 `createLocalBundler()`。

```mermaid
flowchart TD
    A["Bundler 收到 UserOperation"] --> B{"nonce == 账户期望 nonce?"}
    B -- 否 --> X1["拒绝：nonce 校验失败<br/>（防重放 / 顺序错乱）"]
    B -- 是 --> C["按链上规则重算 userOpHash"]
    C --> D{"owner 对 userOpHash 的签名有效?"}
    D -- 否 --> X2["拒绝：SIG_VALIDATION_FAILED"]
    D -- 是 --> E{"paymasterAndData 非空?"}
    E -- 否 --> F["用户自付 Gas"]
    E -- 是 --> G{"Paymaster 在白名单内?"}
    G -- 否 --> X3["拒绝：未知 Paymaster"]
    G -- 是 --> H{"Paymaster 额度充足?"}
    H -- 否 --> X4["拒绝：Paymaster 余额不足"]
    H -- 是 --> I["从 Paymaster deposit 扣款"]
    F --> J["执行 callData → 生成回执"]
    I --> J
```

> 这张图解释了项目里的**故障注入**按钮为何能复现真实错误：
> 「签名被篡改」用的是**另一把私钥**重签（格式完全合法，只是恢复出的地址不是 owner），
> 所以能走到验签那一关，而不是停在签名解析层；
> 「nonce 不匹配」直接把 nonce 改写成 999。

---

### 九、三张流程图放在一起对照

```mermaid
flowchart LR
    subgraph L["SIWE 登录"]
        L1["签明文消息"] --> L2["服务端验签"] --> L3["会话 token"]
    end
    subgraph T["ERC-20 交易"]
        T1["签交易"] --> T2["广播"] --> T3["等回执"]
    end
    subgraph A["ERC-4337 交易"]
        A1["签 userOpHash"] --> A2["Bundler 代发"] --> A3["等回执"]
    end
    L3 -.->|"携带 token 访问受保护接口"| T1
    A2 -.->|"Paymaster 可代付 Gas"| T3
```

**记忆锚点**：

| 你想搞清 | 看这张图 |
| --- | --- |
| 为什么签名登录不要 Gas | 图 ① 末尾的 Note |
| 登录失败到底卡在哪一步 | 图 ② 状态机 + 图 ③ 校验顺序 |
| 交易卡在「等待上链」还是「上链失败」 | 图 ⑤ 三段式 + 图 ④ |
| 为什么 Gas 花了但交易没成功 | 图 ⑤（④ 阶段 revert 照扣 Gas） |
| 4337 的 Gas 是谁付的 | 图 ⑥ 的 Paymaster 分支 + 图 ⑦ |
| 故障注入为什么能复现真实错误 | 图 ⑦ |

---

## 在本项目中的表现

| 流程 | 入口 | 核心实现 | 状态存放 |
| --- | --- | --- | --- |
| SIWE 登录 | `pages/LoginPage.tsx` → `components/auth/SiweLoginCard.tsx` | `hooks/useSiweAuth.ts`（编排）+ `api/siwe.ts`（模拟服务端） | `store/authStore.ts` 的 `session` |
| ERC-20 交易 | `pages/TokenPage.tsx` → `components/token/TokenApproveCard.tsx` / `TokenTransferCard.tsx` | `hooks/useToken.ts` 的 `useTokenWrite()` | hook 内部 `useState` + wagmi 的 `useWriteContract` |
| ERC-4337 交易 | `pages/AaPage.tsx` → `components/aa/AaFlowCard.tsx` | `hooks/useAaFlow.ts`（编排）+ `api/aaBundler.ts`（模拟 Bundler） | hook 内部 `useState`（`stage` / `steps` / `receipt`） |

**关键配置项**（`packages/web3-core/src/config/siwe.ts`）：

| 配置 | 默认值 | 作用 |
| --- | --- | --- |
| `NONCE_TTL_MS` | 5 分钟 | 挑战有效期，超时作废 |
| `SESSION_TTL_MS` | 24 小时 | 会话有效期 |
| `SIWE_ALLOWED_CHAIN_IDS` | `1,10,56,137,8453,42161,11155111` | 允许登录的链白名单 |
| `SIWE_DOMAIN` / `SIWE_URI` | 当前域名 / `<origin>/login` | 把签名绑定到站点与页面 |

**三个「服务端」在本项目里的真实身份**（重要）：

| 本该在服务端 | 本项目实际在哪 | 换成真实后端要改什么 |
| --- | --- | --- |
| nonce 表 | `localStorage['web3-siwe-nonces']` | `issueChallenge` 改成 HTTP 接口 |
| 会话表 | `localStorage['web3-siwe-sessions']` | `verifySignedMessage` / `getSession` 改成 HTTP 接口 |
| Bundler / EntryPoint | `api/aaBundler.ts` 内存 Map | 配 `VITE_BUNDLER_URL` 走真实 RPC |

---

## 注意事项 / 坑

### ① 「本项目没有后端」不等于「流程是假的」

`api/siwe.ts` 的 nonce / session 存在 localStorage，但**校验规则与真实服务端一致**：一次性、5 分钟过期、域名与链绑定、CSPRNG token。
迁移到线上时要搬的是**存储位置**，不是**安全语义**；另外会话 token 应从 localStorage 改成 httpOnly Cookie。

### ② 消息改一个空格就验签失败

服务端必须用**原封不动**的 message 验签。客户端如果重新拼一遍消息（哪怕只是多一个换行），`verifyMessage` 一定返回 false。

### ③ 「签名登录」本身不该出现「Gas 不足」

SIWE 是离线签名，不广播交易。如果登录时报 `insufficient funds`，那不是登录的问题，而是钱包自身的设置问题——`useSiweAuth.ts` 的 `normalizeError()` 专门把这类错误翻译成了提示文案。

### ④ 交易的 Gas 分两个阶段扣

`eth_estimateGas` 只是估算，不扣钱；真正扣钱的是交易被打包进区块时。用户在弹窗里看到的「Gas 预估」失败，和交易上链失败，是两件事。

### ⑤ 轮询回执不是「等区块」，是「等这笔交易被打包」

`useWaitForTransactionReceipt` 轮询的是 `eth_getTransactionReceipt`，拿到回执才说明已上链。链拥堵时这一步可能等很久——4337 流程里就显式做了最多 10 次、间隔 200ms 的重试。

### ⑥ 事件的「推送」与「回溯」缺一不可

`watchContractEvent`（订阅）漏掉页面打开之前的事件，`getContractEvents`（回溯）漏掉订阅建立之后的事件。代币页两个都做了，并且按 `hash + blockNumber` 去重合并。

### ⑦ 本地模拟 Bundler 的「重置」会复位链上状态，真实 Bundler 不会

`local.reset()` 会清掉账户 nonce、已提交操作、Paymaster 额度，让你能反复从 `nonce=0` 演示。真实环境里 nonce 在 EntryPoint、额度在 Paymaster 的 deposit 里，浏览器无权也不该去改。

### ⑧ 4337 的签名对象不是交易，是 `userOpHash`

`getUserOperationHash()` 算出的 hash 依赖 `chainId` + `entryPointAddress` + `entryPointVersion` + UserOperation 字段。
任何一个字段变了（哪怕只是 Gas 上调），hash 就变，之前的签名立刻失效——所以 Gas 预估必须排在签名**之前**。

---

## 小结

- **只有三种骨架**：签名换会话（SIWE）、签交易等回执（ERC-20）、签 UserOperation 交给 Bundler（ERC-4337）。
- **登录的关键在服务端校验顺序**：便宜的字符串比较在前，密码学验签在后；nonce 验签成功才消费。
- **交易的关键在三段式**：请求签名 → 拿到凭证 → 等回执判成败；失败发生在哪一段，决定了 Gas 退不退。
- **4337 的关键是顺序**：构造 → Paymaster → 估 Gas → **算 hash 并签名** → 提交 → 轮询回执；签名之后不能再改 UserOperation 字段。
- **本项目的「服务端」都在浏览器里**（localStorage / 内存 Map），但**安全语义是真的**——迁移到线上搬的是存储位置，不是规则。
- 看图顺序建议：图 ⑤（骨架）→ 图 ①（登录）→ 图 ④（交易）→ 图 ⑥（4337）→ 图 ③ / 图 ⑦（两套校验顺序）。