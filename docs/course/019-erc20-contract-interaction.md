# 019. ERC-20 合约交互：读、写、事件三条链路怎么走

> **一句话结论**：链上交互只有三条链路——**读**走 `eth_call`（节点代跑、不签名、不烧 Gas），**写**走钱包代签 + `eth_sendTransaction`（拿到 `txHash` 后轮询回执确认结果），**事件**走 `eth_subscribe`（推送）或 `eth_getLogs`（按区块范围回溯）；前两条是「我 → 链」，第三条是「链 → 我」，方向不同，实现方式也不同。

## 问题背景

- 提问位置：`src/pages/TokenPage.tsx`、`src/hooks/useToken.ts`、`src/config/tokens.ts`（本次新增的代币页）
- 原始疑问：
  - 「读取合约余额」和「转账」在代码上到底差在哪？为什么一个不需要签名、一个必须弹钱包？
  - 「合约事件监听」是怎么实现的？既然项目里已经有 WebSocket 了，为什么还要单独搞一套？
  - 「交易状态轮询」到底轮询的是什么？失败了怎么知道是「用户拒签」还是「链上 revert」？
- 涉及代码：
  - `src/config/tokens.ts` — ERC-20 ABI + 多链代币表
  - `src/hooks/useToken.ts` — `useTokenBalance` / `useTokenAllowance` / `useTokenWrite` / `useTokenEvents`
  - `src/components/token/*` — 四个卡片 UI

## 原理

### 一、读：eth_call —— 「问」链

`useReadContract` 最终发的是 `eth_call`：

```
前端 → RPC 节点：eth_call { to: 合约地址, data: calldata, from: 我的地址 }
节点 → 前端：返回值（ABI 解码后的结果）
```

关键性质：

| 性质 | 说明 |
| --- | --- |
| 不需要签名 | 因为它**不产生交易**，只是让节点「在内存里模拟执行一遍」然后把返回值给你 |
| 不消耗 Gas | 没有交易落块，没有 gasUsed |
| 结果随状态变化 | 读的是**最新**状态；同一笔 `eth_call` 在不同区块高度结果可能不同 |
| 失败方式 | 合约 `revert` 会直接抛错（`execution reverted`），不会返回 0 |

所以「余额是 0」和「读余额失败了」是两件完全不同的事，UI 上必须分开显示。

### 二、写：eth_sendTransaction —— 「让链」记账

写操作 DApp 自己签不了名（私钥在钱包里），只能**请求钱包代劳**：

```
① 前端 → 钱包：eth_sendTransaction { from, to, data, value, gas }
② 钱包弹窗，用户确认 → 钱包用私钥签名 → 广播到 mempool
③ 钱包 → 前端：txHash（交易哈希）
④ 前端 → RPC 节点：eth_getTransactionReceipt { txHash }   ← 轮询这一步
⑤ 节点 → 前端：{ status: 0x1 | 0x0, gasUsed, blockNumber, logs }
```

三个阶段必须分开处理：

| 阶段 | 表现 | 典型失败原因 |
| --- | --- | --- |
| ① 等待签名 | `isPending` | 用户点了「拒绝」→ `User rejected the request` |
| ③ 已广播未确认 | 拿到 `txHash`，回执还没出 | 还在 mempool 排队 / Gas 费太低被卡住 |
| ④ 已确认 | 回执 `status === '0x1'` | `status === '0x0'` → 链上 revert（有 Gas 消耗，钱白花了） |

**「用户拒签」和「链上 revert」是完全不同的错误**：前者没花 Gas、没上链；后者钱花了、交易进了区块、但状态是失败。这个区分是链上产品做错误提示的基本要求。

### 三、事件：eth_subscribe / eth_getLogs —— 「链」推给我

合约事件本质是**交易收据里的一组日志**（`receipt.logs`），每条日志的 `topics[0]` 是事件签名的哈希：

```
Transfer(address indexed from, address indexed to, uint256 value)
  ├─ topics[0] = keccak256("Transfer(address,address,uint256)")  ← 用来过滤
  ├─ topics[1] = from（indexed 参数放 topics）
  ├─ topics[2] = to（indexed 参数放 topics）
  └─ data     = value（非 indexed 参数放 data）
```

两种拿法：

| 方式 | RPC | 特点 |
| --- | --- | --- |
| 推送订阅 | `eth_subscribe("logs", {...})` | 节点**主动推**新日志，延迟低；但**只推订阅之后发生的** |
| 范围回溯 | `eth_getLogs({ fromBlock, toBlock, topics })` | 一次性拉指定区块范围的历史日志 |

必须**两者结合**：只有订阅会漏掉「页面打开之前」发生的转账；只有回溯则拿不到实时。

> ⚠️ **本项目实测的一个反直觉点**：viem 的 `watchContractEvent` 会根据 transport 类型选实现（源码 `viem/_esm/actions/public/internal/watchTransport.js` 的 `shouldPoll()`）：
>
> - `webSocket` / `ipc` transport → 走 `eth_subscribe`（真推送）
> - `http` transport → **退化为轮询**，反复 `eth_getLogs` 扫新区块
>
> 而本项目 wagmi 的 publicClient 默认就是 `http()` transport，所以**不配 `VITE_WS_RPC_*` 时，所谓「实时事件」其实是轮询**。这不是 bug，是 transport 层的客观差异——UI 上已如实标注「链上轮询监听 / 链上推送订阅」。

### 四、calldata 是怎么拼出来的

写合约调用的 data = **4 字节 function selector + ABI 编码的参数**：

```
selector = keccak256("approve(address,uint256)") 的前 4 字节
data     = selector ‖ abi.encode(spender, amount)
```

viem 的 `encodeFunctionData` 一行搞定（`src/components/token/TokenApproveCard.tsx`）。而 `eth_estimateGas` 预估 Gas 也需要这个 data——所以「构造 calldata」是写操作的前置步骤，不是可选步骤。

### 五、approve / allowance / transferFrom 三件套

这是 ERC-20 里最容易搞混的一组：

```
approve(spender, amount)      我授权 spender 最多能动用我的 amount 枚币
allowance(owner, spender)     查当前还剩多少额度
transferFrom(from, to, amount) spender 从 from 拿币（需要先有额度）
```

而 `transfer(to, amount)` 是**花自己的币**，不需要任何授权。

「无限授权」= `approve(spender, 2^256 - 1)`。安全上的权衡：省事（一次授权永久有效），但一旦 spender 出问题，你的币可以被全部转走——所以现在主流做法是**按额度授权**（用完再续），或者用 Permit2。

## 在本项目中的表现

### 目录与分层

```
src/config/tokens.ts      ERC-20 ABI（as const）+ 内置代币表 + getTokenConfig()
src/types/token.ts        TokenConfig / TokenEventItem / TxStage
src/hooks/useToken.ts     读（balanceOf/allowance/symbol/decimals）
                           写（writeContractAsync + 等待回执）
                           事件（watchContractEvent + getContractEvents）
src/components/token/     四个卡片：概览 / 授权 / 转账 / 事件流
src/pages/TokenPage.tsx   页面编排
```

### 读

```ts
// src/hooks/useToken.ts
const query = useReadContract({
  address: token.address,
  abi: erc20Abi,
  functionName: 'balanceOf',
  args: account ? [account] : undefined,
  chainId,
  query: { enabled: Boolean(account) },
})
```

`erc20Abi` 用 `as const` 声明（`src/config/tokens.ts`），所以 TS 能推导出精确的参数与返回类型——这也是为什么 `approve` 的 `args` 必须是 `[Address, bigint]` 而不是 `[string, number]`。

### 写：三段式状态机

```ts
// src/hooks/useToken.ts · useTokenWrite
const { writeContractAsync, data: hash, isPending, error } = useWriteContract()
const receipt = useWaitForTransactionReceipt({ hash })

let stage: TxStage = 'idle'
if (writeError) stage = 'failed'
else if (receipt.error) stage = 'failed'
else if (receipt.isSuccess) stage = 'success'
else if (hash) stage = 'pending'
else if (isPending) stage = 'signing'
```

`TxStage` 把「等待签名 / 已广播待确认 / 成功 / 失败」区分开，UI 上对应不同提示（`src/components/token/TxStatus.tsx`）。

### 事件：实时 + 历史

```ts
// 实时：优先用 WS transport，否则用 wagmi 的 http publicClient（轮询）
const client = useMemo(() => {
  if (!wsUrl || !chain) return httpClient
  return createPublicClient({ chain, transport: webSocket(wsUrl) })
}, [wsUrl, chain, httpClient])

useEffect(() => {
  const unwatch = watchContractEvent(client, {
    address: token.address, abi: erc20Abi, eventName: 'Transfer',
    onLogs: (logs) => { /* 插到列表最前 */ },
    onError: () => setIsLive(false),
  })
  return () => unwatch()
}, [client, token.address])

// 历史：一次性回溯最近 500 个区块
const logs = await client.getContractEvents({
  address: token.address, abi: erc20Abi, eventName: 'Transfer',
  fromBlock, toBlock,
})
```

### 链上数据不做 Mock 降级

这是本模块和行情模块**最关键的设计差异**：

| 模块 | 数据源 | 失败时 |
| --- | --- | --- |
| 行情页 | Binance 中心化服务器 | 降级为本地 Mock，界面标注「模拟数据」 |
| 代币页 | 区块链 | **直接显示失败**，绝不伪造 |

理由：伪造的余额会让人误以为链上真的有钱；伪造的事件流会让人误以为交易成功了。链上数据必须「要么真，要么报错」。

## 注意事项 / 坑

1. **链上数据绝对不能 mock**。行情可以降级，链上不行。
2. **「拒签」≠「revert」**。前者没上链没花 Gas；后者进了区块但状态失败。UI 要分开提示。
3. **`eth_call` 也会失败**。合约在某些条件下 `revert`，读操作会直接抛 `execution reverted`，要 catch 并显示，而不是当成「余额为 0」。
4. **HTTP transport 下事件监听是轮询**，不是推送（`shouldPoll()` 实测源码确认）。想要真推送必须配 `wss://`。
5. **只订阅不拉历史会漏事件**。页面打开前的转账不会出现在订阅流里。
6. **大额代币的历史事件会拉爆 RPC**。USDC 主网一个区块可能有几十条 Transfer，本项目把范围限制在 500 个区块、最多 20 条，并对区块号去重后再查时间戳，避免 N+1 次 RPC。
7. **数量精度**：链上一律 `bigint`。`Number()` 会丢精度，必须先用 `formatUnits` 在字符串域做十进制换算（`src/lib/format.ts` 的 `formatTokenAmount` / `parseTokenAmount`）。另外 `parseUnits` 的**静默截断**问题见坑 8。
8. **`parseUnits` 对「超精度」输入是静默截断，不报错**（实测）：`parseUnits('0.0000001', 6)` 直接返回 `0n`；加 `{ strict: true }` 也一样——strict 只拦「不是合法十进制数」的情况（如 `abc`）。不提前拦掉，用户输入 0.0000001 会变成一笔 `approve(0)` / `transfer(0)` 的空交易，白花 Gas 还以为「转错了没反应」。本项目在 `parseTokenAmount` 里显式检查小数位数（`src/lib/format.ts`）。
9. **indexed 事件参数可能取不到**。viem 的类型里 `log.args.from` 是可选的，本项目用 `toEventItem()` 显式过滤不完整日志，而不是用 `!` 断言。
10. **重复事件**：订阅 + 历史回溯 + 交易成功后的 `refetch` 三条路径可能产生重复项，需要按「交易哈希 + 区块号」去重。
11. **StrictMode 会执行两次 effect**，订阅必须返回清理函数 `unwatch()`，否则会订阅两次、事件翻倍。
12. **写操作要消耗原生币**。链上没有 Gas 币时，钱包会直接拒绝签名。
13. **多链同地址不同合约**：同一个 `0x…` 地址在 Ethereum 是 USDC、在 Base 是另一个 USDC，所有读都要带 `chainId`。
14. **`useWaitForTransactionReceipt` 的 hash 未产生前不能查**，否则拿 `undefined` 去轮询会报错。

## 小结

- 读 = `eth_call`（问链）；写 = 钱包代签 + `eth_sendTransaction` + 轮询回执（让链记账）；事件 = `eth_subscribe`（推）或 `eth_getLogs`（拉）。
- 写操作的通用骨架：**签名 → txHash → 回执 → 按 status 判成败 → 刷新读数据**，本项目把它收敛成 `useTokenWrite` 一个 hook。
- 事件的通用骨架：**实时订阅 + 历史回溯** 两条腿走路，缺一不可。
- 链上数据与行情数据要用**不同的容错策略**：行情可 Mock，链上必须诚实。