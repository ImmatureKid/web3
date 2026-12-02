import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WagmiProvider, createConfig, http } from 'wagmi'
import { mainnet } from 'viem/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useSiweAuth } from '@web3/core/hooks/useSiweAuth'
import type { ReactNode } from 'react'

/**
 * 回归测试：wagmi 的 React Context 必须在全仓库是**同一份**。
 *
 * 背景
 * ----
 * wagmi 的 Config 是靠 React Context 下发的，Context 对象在**模块加载时**创建：
 *
 *   // wagmi/dist/esm/context.js
 *   export const WagmiContext = createContext(undefined)
 *   export function WagmiProvider({ children, config }) {
 *     return <WagmiContext.Provider value={config}>{children}</WagmiContext.Provider>
 *   }
 *
 * pnpm 是严格隔离的：如果 `packages/web3-core` 把 wagmi 写在 `dependencies` 里，
 * 它就会拿到一份**独立的物理目录**——版本号一模一样也是两个不同的模块实例，
 * 于是 `WagmiContext` 也是两个不同的对象。
 *
 * 后果是：
 *   - `main.tsx` 的 `WagmiProvider` 写入实例 A 的 Context
 *   - `useSiweAuth` 里的 `useSignMessage` 读取实例 B 的 Context
 *   → 实例 B 读不到值 → 抛
 *     `Uncaught WagmiProviderNotFoundError: 'useConfig' must be used within 'WagmiProvider'`
 *
 * 这个坑的危险之处在于**报错点离根因很远**：
 * 首页、行情页、钱包页用的都是 app 自己的 wagmi，完全正常；
 * 只有走 `@web3/core` 的登录（SIWE）与账户抽象流程才会炸。
 */

/** 最小可用的 wagmi config：只需要一个链和一条 transport */
const testConfig = createConfig({
  chains: [mainnet],
  transports: { [mainnet.id]: http() },
  ssr: true,
})

const queryClient = new QueryClient()

/** 与 `main.tsx` 保持一致的包裹顺序：WagmiProvider 在外，QueryClientProvider 在内 */
function Wrapper({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={testConfig}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  )
}

describe('wagmi React Context 单实例', () => {
  it('core 的 useSiweAuth 能拿到 app 侧 WagmiProvider 下发的 context', () => {
    // 如果 core 与 app 解析到了两份不同的 wagmi，
    // 这里的 useConfig() 会抛 WagmiProviderNotFoundError。
    const { result, unmount } = renderHook(() => useSiweAuth(), { wrapper: Wrapper })

    expect(result.current).toBeDefined()
    expect(typeof result.current.signIn).toBe('function')

    unmount()
  })

  it('缺少 WagmiProvider 时确实会抛错（证明上面的断言有效）', () => {
    // 反向验证：如果哪天 wagmi 改了行为导致上面那个测试永远通过，
    // 这个测试会先失败，提醒我们「断言本身失效了」。
    expect(() => renderHook(() => useSiweAuth())).toThrow(/WagmiProvider/)
  })
})
