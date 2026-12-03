# 033. 点击移动端钱包报 `RangeError: invalid border=0`——上游依赖不兼容

> **一句话结论**：`@rainbow-me/rainbowkit` 把传递依赖 `cuer` **锁死在精确版本 `0.0.3`**，而该版本给二维码库 `qr@0.7.2` 传了 `border: 0`；`qr` 依据 ISO/IEC 18004 要求必须存在静区（quiet zone），因此直接抛 `RangeError: invalid border=0`。上游 `cuer@0.0.4` 已修复（改传 `border: 1` 并自行切边），用 `pnpm.overrides` 强制升级即可。

## 问题背景

- 提问位置：线上 GitHub Pages（`https://immaturekid.github.io/web3/`）→ 连接钱包 → 「移动端 / 扫码」
- 原始现象：点击后控制台抛未捕获异常，页面无二维码
- 报错原文：

```
Uncaught RangeError: invalid border=0
    at UB (web3-AEZkUhkp.js:1719:14388)
    at zB (web3-AEZkUhkp.js:1719:15069)
    at web3-AEZkUhkp.js:1719:15815
    at Object.useMemo (index-Dfo122Ux.js:24:63351)
    at C.useMemo (react-DGsf...js:9:7498)
```

## 原理

### 一、依赖链

```
@rainbow-me/rainbowkit@2.2.11
        └─ dependencies: { "cuer": "0.0.3" }     ← 注意是精确版本，不是 ^0.0.3
              └─ dependencies: { "qr": "0.7.2" }
```

`cuer` 是 WalletConnect（Reown）团队的二维码渲染库，被 RainbowKit 用来画扫码框。

### 二、`qr@0.7.2` 的约束（问题的另一半）

`qr@0.7.2` 的 `src/index.ts:1233-1236`：

```ts
const border = opts.border === undefined ? 2 : asNum(opts.border, 'opts.border');
// A quiet zone is required (ISO/IEC 18004:2024 §5.3.8). Consumers that
// need the borderless module matrix (custom-design renderers like qrbtf /
// cuer) should request border: 1 and slice the padding ring off — the
// border is added after the symbol is drawn and never affects its content.
if (border <= 0)
  throw new RangeError(`invalid border=${border}`);
```

**`border` 是二维码四周的静区（quiet zone）**。ISO/IEC 18004:2024 §5.3.8 规定
二维码四周必须留白，否则扫码器识别率大幅下降。`qr` 因此把 `border <= 0` 视为非法输入。

> 关键在于：**`qr` 的注释里直接点名了 `cuer`** ——
> 说「像 querbtf / cuer 这类自定义渲染器应该请求 `border: 1`，然后自己把 padding ring 切掉」。

### 三、`cuer@0.0.3` 还在传 `border: 0`

```ts
// cuer@0.0.3 QrCode.ts:14
const grid = encodeQR(value, 'raw', {
  border: 0,        // ← 违反 qr>=0.7 的约束
  ecc: errorCorrection,
  scale: 1,
  version: version,
})
```

**两边一叠加就是崩溃**：`cuer` 按旧约定传 0，`qr` 按新规范拒绝 0 → `RangeError`。

### 四、为什么表现为「点了没反应」

异常发生在 React 的 `useMemo` 里（堆栈第 4、5 帧）——也就是**渲染期**。

React 渲染期抛异常的后果不是「这个组件不显示」，而是**整棵子树被卸载**：
二维码区域所在的整块 UI 被拆掉，弹窗退回列表状态，连接按钮停在 loading。

**这解释了为什么页面上看不到任何错误提示**——异常被 React 捕获并转成了控制台错误。

### 五、`cuer@0.0.4` 的修复方式

```ts
// cuer@0.0.4 QrCode.ts:13-21
const grid = encodeQR(value, 'raw', {
  border: 1,        // ← 改成 1，符合 ISO 静区要求
  ecc: errorCorrection,
  scale: 1,
  version: version,
})
// Remove `border: 1` (`qr >=0.6` only allows positive numbers).
.slice(1, -1)
.map((row) => row.slice(1, -1))
```

先按规范要 1 圈静区，**再自己把那圈切掉**（`.slice(1, -1)`），
最终视觉上仍然是无边框的二维码 —— 既合规又保持原设计。

## 在本项目中的表现

### 修复：`pnpm.overrides` 强制升级传递依赖

问题在于 **rainbowkit 用的是精确版本号 `cuer: 0.0.3`**（不是 `^0.0.3`），
所以 `pnpm update` **永远不会**带上修复；而 rainbowkit 最新版就是 2.2.11，也不含修复。

解法是根 `package.json` 的 `pnpm.overrides`（项目本来就有这个区块，用于锁 `viem` / `zod`）：

```json
"pnpm": {
  "overrides": {
    "viem": "2.58.8",
    "zod": "4.6.7",
    "cuer": "0.0.4"
  }
}
```

`pnpm install` 后 lockfile 里确认生效：

```yaml
overrides:
  viem: 2.58.8
  zod: 4.6.7
  cuer: 0.0.4      # ← 新增

'@rainbow-me/rainbowkit@2.2.11(...)':
  dependencies:
    cuer: 0.0.4(react-dom@19.3.1(react@19.3.1))(react@19.3.1)(typescript@5.7.3)
```

### 最小复现验证（不依赖浏览器和网络）

用 Node 直接调 `qr@0.7.2` 的 `encodeQR`：

```js
// 模拟 cuer@0.0.3
encodeQR(URI, 'raw', { border: 0, scale: 1 })
// → RangeError: invalid border=0          ← 与用户控制台报错完全一致

// 模拟 cuer@0.0.4
const grid = encodeQR(URI, 'raw', { border: 1, scale: 1 })
const trimmed = grid.slice(1, -1).map((row) => row.slice(1, -1))
// → OK，模块尺寸 41 x 41（无边框）
```

**根因与修复同时被证实**，且验证不依赖 relay 网络、不依赖浏览器。

### 线上验收（GitHub Pages，2026-12-03）

部署后用浏览器自动化在**线上环境**实测两轮：

| 检查项 | 结果 |
| --- | --- |
| 控制台 `RangeError: invalid border=0` | ✅ **不再出现** |
| 控制台其他 error / warning | ✅ **0 条**（并用探针自检确认采集通道有效，排除“采集失效”假阴性） |
| 二维码渲染 | ✅ 正常（SVG，`viewBox="0 0 57 57"`，278×278px，中心带 WalletConnect Logo） |
| 页面文案 | `Scan with your phone`，无任何错误/降级提示 |

> **附带修正**：这次实测里 **relay 是通的**（二维码 URI 已经拿到才会进入渲染阶段）。
> 之前笔记 029 把「二维码出不来」归因为「relay 1006」，那个判断是错的——
> 1006 只是特定网络环境的真实限制，**不是**本 bug 的 blocker。

### 副作用检查

override 升级后，`cuer@0.0.4` 的 peerDependencies 反而**更少**
（只有 react / react-dom / typescript，去掉了 `@vanilla-extract/sprinkles` 与 `clsx`），
不会引入 peer 冲突。

`pnpm install` 后 `.pnpm` 下出现了**两个** `rainbowkit` 目录
（`_2f63fa…` → `cuer@0.0.4`、`_828ee3…` → `cuer@0.0.3`），
这是 pnpm 的 peer 组合分叉 + **不清理孤儿目录**导致的。

**判断实际是否受影响，要看 realpath 而不是目录个数** ——
这正是 `scripts/check-deps.mjs` 里单例包检查的判据：

```js
const real = realpathSync(path.join(absDir, 'node_modules', pkg))
const distinct = new Set(resolved.values())
if (distinct.size > 1) problems.push({ pkg, resolved })
```

实测 `pnpm check:deps` 通过（各包指向同一个实体，孤儿目录无人引用）。

## 注意事项 / 坑

### 坑 1：`qr` 降级解决不了

`qr@0.7.0` 的 `src/index.ts:1003` 是**同一行约束**：

```ts
if (border <= 0) throw new RangeError(`invalid border=${border}`);
```

而 `qr@0.6.x` 的 API 与 `cuer@0.0.3` 用法不匹配（`encodeQR` 是 0.7 引入的）。
**所以「降级 qr」这条路是死的**，必须升级上游的 `cuer`。

### 坑 2：精确版本号让 `pnpm update` 失效

`"cuer": "0.0.3"` 不是 `^0.0.3`。**传递依赖被上游锁死精确版本时，
`pnpm update` / `pnpm update --latest` 都不会动它**（除非加 `--depth` 之类）。
必须用 `pnpm.overrides` 显式覆盖。

### 坑 3：别数 `.pnpm` 目录个数判断「是否分裂」

pnpm **不会及时清理不再被引用的孤儿目录**，数目录会误报。
必须用 `realpath` 比对各包 `node_modules/<pkg>` 指向的是不是同一个实体。

### 坑 4：渲染期抛异常 = 静默失败

React 渲染期抛错时，**页面上没有任何错误提示**，只有控制台有红字。
表现常常是「区域空白」「按钮卡 loading」「点了没反应」，
很容易被误判成网络问题或配置问题。

### 坑 5：这条链路修正了笔记 029 的一个结论

笔记 029 曾把「二维码出不来」归因为「relay 在国内被干扰（`close code=1006`）」。

**实测修正**：1006 确实存在（Browser agent 所在网络的真实限制），
但它**不是**二维码出不来的原因——真正的 blocker 是上面的 `RangeError`。
而且用户在能触发 `RangeError` 的环境里，说明 **relay 实际是通的**
（二维码 URI 已经拿到，才会进入渲染阶段）。

**教训**：控制台有异常时，先把异常解决再谈网络——
异常会伪装成「功能没反应」，把排查引向错误的方向。

## 小结

| 问题 | 答案 |
| --- | --- |
| 报错从哪来？ | `qr@0.7.2` 的 `if (border <= 0) throw new RangeError(...)` |
| 谁传了非法值？ | `cuer@0.0.3` 的 `QrCode.ts` 里 `border: 0` |
| 为什么没人修？ | rainbowkit 把 `cuer` 锁在**精确版本** `0.0.3`，`pnpm update` 不生效 |
| 怎么修的？ | 根 `package.json` 加 `pnpm.overrides: { "cuer": "0.0.4" }` |
| 为什么不降级 `qr`？ | `qr@0.7.0` 同样强制 `border >= 1`，且 0.6.x API 不匹配 |
| 怎么证明修好了？ | Node 直接调 `encodeQR`：`border: 0` 抛错、`border: 1` 正常出 41×41 模块 |
