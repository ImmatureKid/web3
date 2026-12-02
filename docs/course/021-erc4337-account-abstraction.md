# 021. ERC-4337 账户抽象是怎么跑的？——把「签名」和「发交易」拆成两件事

> **一句话结论**：ERC-4337 把「我授权这笔操作」和「我付钱把操作发上链」拆开——用户只对一条 **UserOperation** 签名（不广播交易、不直接付 Gas），链下的 **Bundler** 负责打包上链，链上的 **EntryPoint** 负责验签与执行，**Paymaster** 可以替用户垫 Gas；四个角色各司其职，才让「用合约当钱包」「免 Gas 交互」「批量打包」成为可能。

## 问题背景

- 提问位置：`src/pages/AaPage.tsx`、`src/api/aaBundler.ts`、`src/api/aaAccount.ts`
- 原始疑问：账户抽象听起来像「又一个钱包概念」，它到底解决了什么问题？为什么需要四个角色，而不是让钱包自己发一笔普通交易？
- 涉及代码：`src/config/aa.ts`、`src/types/aa.ts`、`src/api/aaAccount.ts`、`src/api/aaBundler.ts`、`src/hooks/useAaFlow.ts`、`src/components/aa/*`

先回答「到底解决了什么」。传统账户里，签名的唯一用途是**授权一笔链上交易**，因此签名必然绑死三件事：必须自己发交易、必须自己付 Gas、必须逐笔发送。

| | EOA（传统账户） | ERC-4337（智能账户） |
| --- | --- | --- |
| 用户签什么 | 一笔具体交易 | 一条 UserOperation（可以是一次批量、一次订阅、一次无 Gas 的交互） |
| 谁发交易 | 用户自己 | Bundler 链下打包，代发 |
| 谁付 Gas | 用户自己 | 用户自己，或 Paymaster 代付 |
| 账户是什么 | 一个公钥 | 一个**合约**（可编程：能批量、能有社交恢复、能限额、能有 sponsored 交易） |
| 兼容性 | — | 链上多出一个单例 EntryPoint 合约，普通钱包也能用 |

一句话：**签名变成了「授权」而不是「交易」**。这才是账户抽象的本质。

## 原理

### 四个角色

```
   用户（owner，私钥在钱包里）
        │  ① 构造 UserOperation（11 个字段）
        │  ② 对 userOpHash 做 personal_sign 签名
        ▼
   Bundler（链下服务，JSON-RPC）
        │  ③ eth_estimateUserOperationGas 估 Gas
        │  ④ eth_sendUserOperation 收下操作，攒够一批打包成一笔 handleOps 交易
        ▼
   EntryPoint（链上单例合约，全网地址固定）
        │  ⑤ 校验 nonce → 验签 → 调 Paymaster 校验 → 调账户合约 execute
        ▼
   Smart Account（智能账户合约，替用户持币）
        │  ⑥ 以自己的名义执行调用
        ▼
   Paymaster（可选，链上合约）——代付 Gas，费用由它承担
```

- **Smart Account**：官方 `SimpleAccount`，它只认 EntryPoint 的调用，owner 用签名授权。地址可以**在部署前就算出来**（counterfactual）。
- **EntryPoint**：协议规定的链上单例合约（v0.6 地址 `0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789`）。所有 4337 链共用同一个地址，所以钱包只需认这一个合约。
- **Bundler**：链下服务，收 UserOperation、估 Gas、批量打包成一笔 `handleOps` 交易。用户永远不用自己发交易。
- **Paymaster**：链上合约，替用户垫 Gas（可以挂广告、做补贴）。EntryPoint 从它的 `deposit` 里扣款。

### UserOperation 的 11 个字段（v0.6）

| 字段 | 作用 |
| --- | --- |
| `sender` | 智能账户地址 |
| `nonce` | 账户级递增序号，防重放 / 防乱序 |
| `initCode` | 首次部署账户用的初始化代码（工厂地址 ++ 工厂 calldata） |
| `callData` | 要让账户合约执行的调用 |
| `callGasLimit` | 业务调用的 Gas 上限 |
| `verificationGasLimit` | 验签 + 部署的 Gas 上限 |
| `preVerificationGas` | 交易本身的固定开销 |
| `maxFeePerGas` / `maxPriorityFeePerGas` | EIP-1559 费用参数 |
| `paymasterAndData` | Paymaster 地址 + 它的业务数据（不赞助时为空） |
| `signature` | owner 对 userOpHash 的签名 |

### 三个关键编码细节

**1. `initCode` 的格式（v0.6）**

```
initCode = SimpleAccountFactory 地址(20 字节) ++ createAccount(owner, salt) 的 calldata
```

EntryPoint 发现 `sender` 还没有字节码时，就拿这段 initCode 去调工厂，把账户**真正部署出来**——这就是「counterfactual 地址能被使用」的原因：**地址在部署之前就已经确定了**。

**2. counterfactual 地址怎么推**

CREATE2 的地址只由三个东西决定：**部署者地址 + salt + initcode 哈希**，与部署顺序无关，因此可以提前算出还没部署的合约地址。

```ts
const creationCode = encodeDeployData({
  abi: simpleAccountAbi,
  bytecode: simpleAccountBytecode,
  args: [AA_ENTRY_POINT_ADDRESS],   // SimpleAccount v0.6 构造函数只有 anEntryPoint 一个参数
})
const address = getCreate2Address({
  bytecode: creationCode,
  from: AA_ACCOUNT_FACTORY,
  salt: numberToHex(salt, { size: 32 }),
})
```

注意这里的 salt 是**调用方指定**的：官方 v0.6 的 `SimpleAccountFactory.createAccount(address owner, uint256 salt)` 把 salt 暴露出来了，所以推导结果与链上 `factory.getAddress(owner, salt)` 完全一致。

**3. `paymasterAndData` 的格式（v0.6）——最容易踩坑的一个**

```
paymasterAndData = [paymaster: 20 字节][data: 任意字节]
```

**它不是 `abi.encode(address, bytes)`。** EntryPoint 的实现是按 `bytes20(paymasterAndData[:20])` 取地址、`paymasterAndData[20:]` 取数据。如果写成 ABI 编码（32 字节左填充 + offset + length），EntryPoint 读到的会是一个**全零地址**。

### userOpHash 与签名语义

v0.6 的哈希：

```
hashStruct = keccak256(abi.encode(
  keccak256(initCode), keccak256(callData), keccak256(paymasterAndData),
  accountGasLimits, gasFees, paymasterVerificationGasLimit, paymasterPostOpGasLimit
))
userOpHash = keccak256(abi.encode(hashStruct, entryPoint, chainId))
```

`SimpleAccount.validateUserOp` 里 owner 做的签名是 **EIP-191 `personal_sign` 签 `userOpHash` 本身**（不是签一个结构化消息）：

```ts
const signature = await owner.signMessage({ message: { raw: userOpHash } })
// EntryPoint 侧等价的验证
const ok = await verifyMessage({ address: owner, message: { raw: userOpHash }, signature })
```

所以本页的「钱包签名」按钮调用的是 `signMessageAsync({ message: hash })`——注意这与 SIWE 登录签名的是「一条明文消息」不同，这里签的是**32 字节哈希**。

### ERC-4337 的 JSON-RPC 方法

| 方法 | 作用 |
| --- | --- |
| `eth_estimateUserOperationGas` | Bundler 预估三个 Gas 字段 |
| `eth_sendUserOperation` | 提交，返回 userOpHash |
| `eth_getUserOperationReceipt` | 查回执（打包期间返回 null） |
| `eth_getUserOperationByHash` | 查操作本身 |
| `eth_supportedEntryPoints` | 列出支持的 EntryPoint |
| `pm_getPaymasterData` / `pm_getPaymasterStubData` | 向 Paymaster 索取赞助数据 |

前端一行协议代码都不用手写：viem 2.x 自带 `viem/account-abstraction`，导出 `bundlerActions` / `paymasterActions` / `getUserOperationHash` 等。

## 在本项目中的表现

### 分层

```
src/config/aa.ts             EntryPoint / 工厂 / Paymaster / 私钥 / Gas / 费用 / 额度等常量
src/types/aa.ts              阶段、步骤日志、UserOperation 视图模型、回执视图模型、故障注入类型
src/api/aaAccount.ts         合约编码层：官方 ABI + 字节码、initCode、execute calldata、CREATE2 推导
src/api/aaBundler.ts         本地模拟 Bundler + Paymaster（ERC-4337 JSON-RPC）
src/hooks/useAaFlow.ts       六步流程编排 + 故障注入
src/components/aa/AaFlowCard.tsx          流程控制台（签名方式 / Paymaster 开关 / 故障下拉 / 执行日志）
src/components/aa/AaUserOperationCard.tsx  11 字段明细 + 回执 + Paymaster 额度
src/pages/AaPage.tsx         /aa 页面（四角色说明 + 两栏布局）
```

### 合约产物用的是官方包，不手写 ABI

`@account-abstraction/contracts@0.6.0` 直接提供 `SimpleAccount` / `SimpleAccountFactory` 的 artifacts（含 ABI + 字节码）。之所以不手写：

账户抽象最关键的不是「调用得到」，而是**「部署字节码 + 构造参数」**——它们决定 counterfactual 地址推导是否正确。手写 ABI 只能覆盖前者。

```ts
import simpleAccountArtifact from '@account-abstraction/contracts/artifacts/SimpleAccount.json'
export const simpleAccountAbi = simpleAccountArtifact.abi as unknown as Abi
export const simpleAccountBytecode = simpleAccountArtifact.bytecode as Hex
```

> 副作用：TS 需要开 `resolveJsonModule`（`tsconfig.app.json`）。

### 本地模拟 Bundler：协议语义真，链上执行假

`src/api/aaBundler.ts` 用一个 `custom({ request })` transport 接进 viem client，**实现真实 ERC-4337 JSON-RPC**：

- 前端调的是 **viem 官方 `bundlerActions` / `paymasterActions`**，一行协议代码都没手写
- UserOperation 字段结构、userOpHash 计算、签名校验、nonce 校验全部按协议真实实现
- 但 `handleOps` 交易**不会真的发到链上**，回执里的区块号 / 交易哈希是本地生成的
- Paymaster 的「赞助额度」是内存计数器，不是链上 `deposit` 余额

校验顺序刻意与 EntryPoint 的 `innerHandleOp` 对齐：

```
nonce 校验 → 重算 userOpHash → 解析 owner → verifyMessage 验签 → Paymaster 白名单 → Paymaster 额度
```

配置 `VITE_BUNDLER_URL` 后 transport 换成真实 HTTP（`http(AA_BUNDLER_URL)`），**同样的代码即可对接 Pimlico / Alchemy 等真实 Bundler**——这是这个模块最重要的设计：没有本地 EVM（无 anvil/forge）也能把协议讲清楚，同时保留一键切真实的通道。

### 六步流程

`useAaFlow.run()` 按真实链上顺序编排，每步都往执行日志里写一条带 RPC 方法名和耗时的记录：

| 步骤 | 动作 | 真实世界对应 |
| --- | --- | --- |
| 1 构造 | 生成 sender、initCode、callData，取当前 nonce | dApp 侧准备 UserOperation |
| 2 Paymaster | `pm_getPaymasterData` 拿赞助数据，写入 `paymasterAndData` | Paymaster 决定赞助多少 |
| 3 预估 | `eth_estimateUserOperationGas` 填三个 Gas 字段 | Bundler 模拟执行 |
| 4 签名 | `getUserOperationHash` → owner `personal_sign` | 钱包弹窗 |
| 5 提交 | `eth_sendUserOperation` 拿 userOpHash | Bundler 收单 |
| 6 回执 | 轮询 `eth_getUserOperationReceipt`（最多 10 次 × 200ms） | 等上链 |

nonce 的来源值得单独说：真实环境要从链上 `EntryPoint.getNonce(sender, key)` 查；本地模拟没有链可查，于是给模拟 Bundler 加了一个**非标准扩展方法** `aa_getAccountNonce`：

```ts
const raw = await client.request({ method: 'aa_getAccountNonce' as never, params: [sender] })
nonce = hexToBigInt(raw as Hex)
```

查不到时回退 0。**这不是 ERC-4337 标准方法**，注释里已明确标注。

### 故障注入：让校验分支肉眼可见

只有能亲眼看到「签名错了会被拒」「nonce 重复会被拒」「Paymaster 没钱会拒」，才算真的理解 EntryPoint 做了什么。所以控制台提供五个选项：

| 故障 | 实现方式 | 页面上的报错 |
| --- | --- | --- |
| 正常流程 | — | — |
| 签名被篡改 | **用另一个私钥**重新签一次（格式合法但归属错误） | `签名校验失败：EntryPoint 会返回 SIG_VALIDATION_FAILED 并回滚整批操作` |
| nonce 不匹配 | 把 nonce 改写成 999 | `nonce 校验失败：期望 1，收到 0` |
| Paymaster 拒绝 | `pm_getPaymasterData` 时把申请量放大 1000 倍 | `Paymaster 拒绝赞助：本次申请 … Gas，剩余额度 …` |
| 重放攻击 | 先正常提交一次，再提交同一条 | 第二次被 nonce 拦下 |

### 已知边界（页面与代码注释里都写了）

- 模拟 Bundler **不上链**：区块号、交易哈希、`actualGasCost` 都是本地算的
- Paymaster 额度是**内存计数器**，不是链上 `deposit`
- 「重置」按钮会**同时复位本地模拟 Bundler 的状态**（nonce / 已提交操作 / Paymaster 额度），因此可以反复从 nonce=0 开始演示；接真实 Bundler 时 `local` 是 `undefined`，链上状态**不会**被复位（浏览器也没这个能力）
- Paymaster 面板会显示**剩余额度与按上次消耗估算的剩余可用次数**，避免用户点到额度耗尽才被拒

## 注意事项 / 坑

**坑 1：`paymasterAndData` 不是 `abi.encode(address, bytes)`。** 这是本模块最贵的一个坑。最初用 ABI 编码写，页面报「未知的 Paymaster：`0x0000…0000`」——因为 EntryPoint 用 `bytes20(paymasterAndData[:20])` 取地址，ABI 编码的 32 字节左填充让前 20 字节全成了 0。正确写法是**20 字节地址直接拼接原始数据**。

**坑 2：官方 v0.6 工厂是 `createAccount(address owner, uint256 salt)` 双参数。** 按直觉只传 owner 会直接报 `AbiEncodingLengthMismatchError: Expected length (params): 2, Given length (values): 1`。这个双参设计反而是好事——salt 由调用方指定，counterfactual 地址才能精确推导。

**坑 3：counterfactual 地址与 owner 无关。** CREATE2 只看（工厂地址, salt, initcode 哈希）。owner 是写进 `initCode` 里的初始化参数，不参与哈希。所以**同一个 salt 下，换 owner 地址不变**——这跟直觉相反，值得记住。

**坑 4：nonce 绝不能写死。** 最初每次都写 `nonce: 0n`，第一次成功后第二次运行立刻被 nonce 校验拦下。真实环境必须查链上 `EntryPoint.getNonce`。这个缺陷是靠浏览器实测（连跑三次）才发现的，离线断言没覆盖到。

**坑 5：`initCode` 里 owner 的字节偏移容易算错。** `initCode = 工厂(40 字符) + selector(8 字符) + abi.encode(owner, salt)(128 字符)`，owner 是第一个 32 字节参数的低 20 字节。按「工厂 + selector + owner」去切会切错位置（之前就切到了 salt 的高字节）。

**坑 6：地址大小写必须统一。** 同一地址 `0xAbC…` 与 `0xabc…` 在 `Map` 里是两个 key，导致「owner 解析出来但和签名地址对不上」。统一用 `getAddress()` 规范化（同时也是 EIP-55 checksum 化）。

**坑 7：EIP-55 checksum 会被 viem 校验。** Paymaster 地址写成大小写混排但 checksum 不对时，ABI 编码阶段直接抛 `InvalidAddressError: Address must match its checksum counterpart.`。演示用的假地址直接全小写最省事。

**坑 8：viem 的错误信息在 `details` 里，不在 `message` 里。** transport 抛出的原始错误会被包装成 `UnknownRpcError`，`message` 是无用的「An unknown RPC error occurred.」，真实原因在 `details` 字段。必须自己提取：

```ts
function extractErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'details' in err) {
    const details = (err as { details?: unknown }).details
    if (typeof details === 'string' && details.trim()) return details
  }
  return err instanceof Error ? err.message : String(err)
}
```

**坑 9：改签名字节来制造故障会失败。** 改末字节 `v` → 「Invalid yParityOrV value」；改 `r` → 「Point is not on curve: Cannot find square root」。这两种报错都太底层，看不出是「签名归属错了」。正确做法是**用另一个私钥签同一条消息**：格式完全合法，但恢复出来的地址不是 owner，才能得到干净的「签名校验失败」。

**坑 10：`getUserOperationHash` 不从 `viem` 根导出。** 必须从 `viem/account-abstraction` 导入；同理 `toBeHex` 也不从根导出（用 `numberToHex(v, { size: 32 })` 代替）。

**坑 11：Paymaster 的额度有两个口径。** 额度扣减用的是 `preVerificationGas + verificationGasLimit + callGasLimit`（EntryPoint 侧申请的口径），而回执里的 `actualGasUsed` 是 `(verification + call) × 0.9`（实际消耗）。两者不相等，页面上的「已用额度」以申请口径为准。

**坑 12：本地模拟 Bundler 不上链，边界必须写在明面上。** 代码注释、页面说明、`config` 注释三处都声明了「协议语义真、链上执行假」，并列出真实 Bundler 模式下 nonce 要查链上 `getNonce`。不写清楚，这页就变成了一个「看起来在跑链上交易」的假象。

**坑 13：`getUserOperationReceipt` 在打包期间返回 null 是正常的。** 第一次轮询返回 null、第二次才命中，模拟 Bundler 的打包延迟。所以轮询逻辑必须容忍 null 而不是把它当错误。

## 小结

- ERC-4337 的本质：把「签名」从「交易」里拆出来，签名变成授权，交易由 Bundler 代发
- 四个角色：Smart Account 持币 / EntryPoint 验签执行 / Bundler 链下打包 / Paymaster 代付 Gas
- UserOperation 11 个字段；`initCode` = 工厂地址 ++ 工厂 calldata；`paymasterAndData` = 20 字节地址 ++ 原始数据（**不是 ABI 编码**）
- counterfactual 地址由 CREATE2 决定（工厂, salt, initcode），**与 owner 无关**，部署前就能算出
- 签名是 EIP-191 `personal_sign` 签 `userOpHash`；nonce 决定顺序与防重放，必须查链上
- 本项目用 viem 官方 `bundlerActions` / `paymasterActions` + 官方合约 artifacts，配套一个本地模拟 Bundler：协议语义真、链上执行假，`VITE_BUNDLER_URL` 保留切真实 Bundler 的通道
- 故障注入（错签名 / 错 nonce / Paymaster 拒绝 / 重放）是理解 EntryPoint 校验分支最快的手段
