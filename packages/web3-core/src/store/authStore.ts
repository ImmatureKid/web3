import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { SiweSession } from '../types/siwe'

interface AuthState {
  /** 当前登录会话，未登录为 null */
  session: SiweSession | null
  setSession: (session: SiweSession | null) => void
  clearSession: () => void
}

/**
 * 登录会话全局状态（zustand + persist）。
 *
 * 这里只存「服务端签发的会话凭据」，不存私钥、也不存签名原文。
 *
 * ⚠️ 生产环境请把 token 放进 httpOnly Cookie，而不是 localStorage：
 * localStorage 里的内容任何一段 XSS 脚本都能直接读到。
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      setSession: (session) => set({ session }),
      clearSession: () => set({ session: null }),
    }),
    {
      name: 'web3-auth-store',
      partialize: (state) => ({ session: state.session }),
    },
  ),
)
