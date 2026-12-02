# @web3/ui

交易所风格深色主题的通用 React 组件库。

## 设计约束

1. **零运行时依赖** —— 除 `react` / `react-dom`（peer）外不引任何包，连 className 合并都是手写的十行 `cx`。
2. **样式随包走** —— 所有设计令牌与组件样式集中在 `src/styles.css`，消费方 `import '@web3/ui/styles.css'` 一步到位。
3. **语义化类名** —— 组件用 `.ui-panel` / `.ui-btn` 这类语义类，而不是把 Tailwind utility 拼进组件。跨包内容扫描很脆弱，语义类不会因 tree-shake 掉类名而失效。
4. **不覆盖宿主的 reset** —— 全局 reset 只做 border-color 与滚动条，不写 `* { margin: 0 }` 之类会影响宿主布局的规则。

## 用法

```tsx
import { Panel, Button, Chip, Field, Label, Tnum } from '@web3/ui'
import '@web3/ui/styles.css'

<Panel title="持仓" actions={<Chip tone="live">实时</Chip>}>
  <Label htmlFor="addr">地址</Label>
  <Field id="addr" placeholder="0x…" />
  <Button variant="primary" onClick={submit}>提交</Button>
  <Tnum>1234.56</Tnum>
</Panel>
```

## 组件清单

| 组件 | 说明 |
| --- | --- |
| `Panel` | 容器。`Panel.Header` / `Panel.Title` / `Panel.Actions` / `Panel.Body` |
| `Button` | 按钮。`variant: default \| primary`，`size: sm \| md` |
| `Chip` | 状态徽标。`tone: default \| live \| mock` |
| `Field` | 单行输入框；另有 `Textarea` / `Select` |
| `Label` | 表单标签 |
| `Skeleton` | 骨架屏 |
| `Tnum` | 等宽数字（行情界面逐位对齐用） |

## 构建

```bash
pnpm --filter @web3/ui build
```

产出：

- `dist/index.js` —— ESM 产物，react / react-dom 保持 external
- `dist/index.d.ts` —— 类型声明（`tsc --emitDeclarationOnly`）

## 换肤

所有颜色 / 字体都是 `@theme` 令牌，集中在 `src/styles.css` 顶部。改令牌即可整体换肤，不需要动组件代码。