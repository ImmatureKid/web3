# 020. SIWE 签名登录是怎么做的？——用一条签名换会话，而不是用密码

> **一句话结论**：SIWE（EIP-4361）就是「服务端发一条结构化明文消息 → 钱包用私钥签它 → 服务端验签后签发会话」的四步流程；它不产生链上交易、不消耗 Gas，防重放靠服务端生成的一次性 nonce，防跨站/跨链重放靠消息里绑定的 domain / uri / chainId。

## 问题背景

- 提问位置：`src/pages/LoginPage.tsx`、`src/api/siwe.ts`
- 原始疑问：钱包已经能拿到地址了，为什么还要「签名登录」？直接拿地址当用户名不行吗？
- 涉及代码：`src/api/siwe.ts`、`src/hooks/useSiweAuth.ts`、`src/config/siwe.ts`、`src/components/auth/SiweLoginCard.tsx`

先回答那个反直觉的点：**地址是公开的，任何人都能看见**，它只能证明「这个地址是谁的」，不能证明「现在操作的人就是这个地址的主人」。

| | 连接钱包 | 签名登录 |
| --- | --- | --- |
| 证明了什么 | dApp 知道了你的地址 | 服务端确认了「操作者持有该地址的私钥」 |
| 信任谁 | 不需要服务端 | 需要服务端参与（发 nonce、验签、签发会话） |
| 能不能当身份凭证 | 不能 | 能（有会话 token、有过期时间、可撤销） |

签名登录的本质，是把「用户名 + 密码」替换成「地址 + 一次性签名」：地址是用户名，签名是密码，nonce 是防重放的盐。

## 原理

### EIP-4361 的消息长什么样

```
localhost:5173 wants you to sign in with your Ethereum account:
0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A

Sign in to Web3 DApp Starter. This request does not trigger a blockchain transaction and costs no gas.

URI: http://localhost:5173/login
Version: 1
Chain ID: 1
Nonce: h5W79b1KFwdX1BhPy
Issued At: 2026-12-01T08:01:07.659Z
Expiration Time: 2026-12-01T08:06:07.659Z
```

每个字段都在承担安全职责，缺一不可：

- **domain**：请求方域名。防止别的网站拿同一条消息来登录你的服务（钓鱼站把 domain 改成自己就签不出你要的消息）。
- **address**：这条消息属于哪个地址。
- **statement**：给用户看的声明（要展示在钱包里，所以不能放敏感信息）。
- **URI**：请求的具体页面，进一步缩小适用范围。
- **Version**：协议版本。
- **Chain ID**：绑定网络，防止把主网的签名搬到 L2 上用。
- **Nonce**：一次性随机串，**防重放的核心**。
- **Issued At / Expiration Time**：消息的生效与失效时间。

### 四步流程

1. **索取挑战**：前端把地址和链 ID 发给服务端；服务端生成随机 nonce，落库，把 nonce + domain + uri + chainId + 时间窗拼成上面那条消息，返回给前端。
2. **钱包签名**：前端调用 `personal_sign`，钱包用私钥对**这条消息原文**签名（私钥不出钱包）。
3. **回传验签**：前端把 `message` + `signature` 发回服务端。服务端用**原封不动的 message** 验签（ECDSA 恢复出地址，必须等于消息里的 address），同时校验 nonce 存在、未用过、未过期，以及 domain / uri / chainId 是否与自己的配置一致。
4. **签发会话**：全部通过后，服务端把 nonce 标记为已用（一次性），生成一个带过期时间的随机 token 作为会话凭据。

### 为什么用 personal_sign 就够了

`personal_sign` 对应 EIP-191：`keccak256("\x19Ethereum Signed Message:\n" + len(message) + message)`。

因为加了这个前缀，签名**永远不会和链上交易、也不会和其它签名域混淆**（EIP-712 的 `"\x19\x01"` 前缀同理）。所以登录签名不需要 `eth_signTypedData`、不需要上链。

## 在本项目中的表现

### 分层

```
src/config/siwe.ts          域名 / URI / 白名单 / TTL（可用环境变量覆盖）
src/types/siwe.ts           Challenge / Session / AuthStage
src/api/siwe.ts             ⚠️ 扮演「认证服务端」：nonce 表、验签、会话表
src/store/authStore.ts      会话状态（zustand + persist）
src/hooks/useSiweAuth.ts    四步状态机 + 会话有效性轮询
src/components/auth/SiweLoginCard.tsx   登录卡片 + 待签名原文展示
src/pages/LoginPage.tsx     登录页（四步说明 + 服务端校验清单 + 边界声明）
```

### 服务端侧（`src/api/siwe.ts`）

校验顺序刻意从「便宜的字符串比较」排到「昂贵的密码学验签」：

```ts
// 1. 解析消息：ABNF 语法不合法直接拒绝
parsed = new SiweMessage(message)
// 2. 绑定关系：domain / uri / version / 链白名单
// 3. nonce：存在、未用过、未过期
// 4. 地址与链：message.address == nonce 记录里的地址 == 当前钱包地址
// 5. 时间窗：expirationTime / notBefore
// 6. 密码学验签
const valid = await verifyMessage({ address: signer, message, signature: signature as Hex })
// 7. 消费 nonce + 签发会话
```

关键细节：**nonce 是在验签成功之后才被标记为已用**（第 7 步）。如果放在最前面，用户一次误操作（钱包里点错了内容）就白白浪费一个 nonce，还得重新发起一轮。

### 前端侧（`src/hooks/useSiweAuth.ts`）

状态机：`idle → challenging → signing → verifying → authenticated`，出错落到 `error` 并把异常翻译成人话（区分「用户拒绝签名」和「链上/校验错误」）。

会话有效性用 60 秒定时器向服务端确认（`getSession(token)`），服务端销毁或过期就同步清掉本地状态；同时对外暴露 `addressMismatch`——**当前钱包地址与会话地址不一致**时给出提示（用户切了账号，会话仍属于旧地址）。

### 消息构造

用官方库 `siwe`（Spruce ID 的 EIP-4361 实现），它基于 ABNF 语法解析器严格校验消息格式：

```ts
const message = new SiweMessage({
  domain: SIWE_DOMAIN,
  address: checksum,        // 必须是 EIP-55 checksum 格式
  statement: SIWE_STATEMENT,
  uri: SIWE_URI,
  version: '1',
  chainId,
  nonce,                    // generateNonce() 生成，字母数字
  issuedAt: issuedAt.toISOString(),
  expirationTime: expiresAt.toISOString(),
}).prepareMessage()
```

## 注意事项 / 坑

**坑 1：nonce 必须由服务端生成。** 这是整套机制的地基。如果 nonce 由前端生成，攻击者可以自己造一个 nonce、拼一条自己域名的消息、用自己的私钥签，再让服务端把这条 nonce 存进库——重放保护就完全失效了。本项目没有后端，用 localStorage 模拟服务端存储，**校验规则与真实服务端一致**，但迁到线上时 `issueChallenge` / `verifySignedMessage` / `getSession` 三个函数必须搬到服务端。

**坑 2：nonce 只能是字母数字，且至少 8 位。** ABNF 语法对 nonce 有硬性约束，实测传 `'not-issued-nonce'`（含连字符）会在**消息构造阶段**就抛 `invalid nonce`，根本走不到验签。`generateNonce()` 生成的是纯字母数字，符合要求。

**坑 3：地址必须是 EIP-55 checksum 格式。** 解析器会拿地址做 keccak 校验，逐字节比对大小写，大小写不对直接判定非法。所以构造消息前一定要 `getAddress(address)` 规范化（viem 的 `getAddress` 就是干这个的），不能直接用用户输入或某些钱包返回的小写地址。

**坑 4：`domain` 可以带端口。** 实测 `localhost:5173` 能通过 ABNF 解析（authority 允许 `:port`）。但生产环境必须配置真实域名，并且**服务端要比对**——不然任何站点都能构造一条 domain 不同的消息来试探。

**坑 5：验签必须用原封不动的 message。** 签名是对字节签的，服务端如果「重新拼一遍消息再验签」，哪怕多一个空格都会验签失败。所以 `verifySignedMessage` 收到什么就验什么，重新拼消息只发生在**签发挑战**那一步。

**坑 6：验签用 viem 还是 siwe 自带的 verify？** `siwe` 的 `verify()` 内部走 ethers 的 `verifyMessage`，并额外支持 EIP-1271（智能合约钱包）。本项目选 viem 的 `verifyMessage`，理由是：项目技术栈是 viem/wagmi、ethers 在核心链路里没必要再引一遍；viem 的实现是纯函数、无需 provider。
**代价**：不支持 EIP-1271，智能合约钱包（如 Safe）登录会验签失败——这是已知限制，不是 bug。

**坑 7：token 存 localStorage 有 XSS 风险。** 本项目的会话 token 存在 `localStorage`（zustand persist），任何一段注入到页面里的脚本都能读到。生产环境应该用 httpOnly Cookie，让 JS 根本碰不到 token。

**坑 8：消息里不能放敏感信息。** `statement`、域名、URI 全都会明文显示在钱包弹窗里，用户会逐字看。

**坑 9：签名登录不消耗 Gas，但钱包可能仍弹 Gas 相关提示。** `personal_sign` 是纯签名，不广播交易、不付手续费。但如果钱包侧把「签名」和「交易」混在一起提示（个别钱包会显示估算费用），文案上要解释清楚，避免用户以为被扣钱。

**坑 10：`siwe` 是 CommonJS 包，vite dev 首次访问需要预打包。** 首次打开 `/login` 时 vite 会把 `siwe`、`@spruceid/siwe-parser`、`apg-js` 等依赖预打包，页面可能闪一下或触发一次 reload，属正常现象；构建产物里它会被 Rollup 打进独立的 login chunk。

**坑 11：message 原文要能被用户看到。** 本项目在登录卡片里用 `<details>` 展示了完整的待签名原文——这既是透明度（用户能看清自己签了什么），也是排查「为什么验签失败」的第一现场。

**坑 12：会话和钱包是两回事。** 断开钱包不会自动登出（会话在服务端独立存活 24 小时）；反之切换钱包地址时，旧会话依然属于旧地址，所以需要 `addressMismatch` 提示。

## 小结

- SIWE = EIP-4361，四步流程：索取挑战 → 钱包签名 → 回传验签 → 签发会话
- 安全靠三件事：一次性 nonce（防重放）+ 消息绑定 domain/uri/chainId（防跨站跨链）+ 服务端验签（证明持钥）
- 签名是 EIP-191 `personal_sign`，不上链、不耗 Gas
- 本项目用 `siwe` 官方库做消息构造与 ABNF 解析，用 viem 做验签，nonce 表 / 会话表用 localStorage 模拟服务端
- 已知限制：EIP-1271 智能合约钱包不支持、token 存 localStorage、零后端仅为教学演示
