import { isAddress, type Address } from 'viem'
import type { TokenConfig } from '../types/token'

/**
 * ERC-20 最小可用 ABI。
 *
 * 只声明本项目真正会用到的函数与事件，够用且体积小。
 * 真实项目里通常从 npm 包（如 `@openzeppelin/contracts`）或构建产物里
 * 导入完整 ABI，而不是手写。
 *
 * `as const` 的作用：让 TypeScript 保留字面量类型，
 * 这样 `useReadContract` / `useWriteContract` 能推导出参数与返回值的精确类型
 * （例如 `approve` 的 args 必须是 `[Address, bigint]`）。
 */
export const erc20Abi = [
  {
    name: 'symbol',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'Transfer',
    type: 'event',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'to', type: 'address', indexed: true },
      { name: 'value', type: 'uint256', indexed: false },
    ],
    outputs: [],
  },
] as const

/**
 * 内置代币表：各链的主流稳定币。
 *
 * ⚠️ 地址来源于各链官方文档，**请以链上实际部署为准**；
 * 若地址失效，该链的读操作会直接失败（链上模块不做 mock 降级，
 * 因为伪造链上数据会掩盖真实错误）。
 *
 * 想换成别的代币，走环境变量 `VITE_TOKEN_ADDRESS` 即可，无需改代码。
 */
export const BUILTIN_TOKENS: Record<number, TokenConfig> = {
  // Ethereum · Circle USDC
  1: {
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
  // Optimism · Circle 原生 USDC
  10: {
    address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
  // BNB Smart Chain · Binance-Peg USDT
  56: {
    address: '0x55d398326f99059fF775485246999027B3197955',
    symbol: 'USDT',
    decimals: 18,
    source: 'builtin',
  },
  // Polygon PoS · Circle 原生 USDC
  137: {
    address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
  // Arbitrum One · Circle 原生 USDC
  42161: {
    address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
  // Base · Circle 原生 USDC
  8453: {
    address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
  // Sepolia 测试网 · Circle 测试网 USDC
  11155111: {
    address: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
    symbol: 'USDC',
    decimals: 6,
    source: 'builtin',
  },
}

/**
 * 取当前链的代币配置。
 *
 * 优先级：
 * 1. 环境变量 `VITE_TOKEN_ADDRESS`（对所有链生效，用于接入自己部署的测试合约）
 * 2. 内置表 `BUILTIN_TOKENS[chainId]`
 * 3. 都没有 → 返回 undefined，页面提示「当前链未配置代币」
 */
export function getTokenConfig(chainId?: number): TokenConfig | undefined {
  const envAddress = import.meta.env.VITE_TOKEN_ADDRESS?.trim()
  if (envAddress && isAddress(envAddress)) {
    const envDecimals = Number(import.meta.env.VITE_TOKEN_DECIMALS)
    return {
      address: envAddress as Address,
      symbol: import.meta.env.VITE_TOKEN_SYMBOL?.trim() || 'TOKEN',
      decimals: Number.isFinite(envDecimals) && envDecimals >= 0 ? envDecimals : 18,
      source: 'env',
    }
  }

  if (chainId === undefined) return undefined
  return BUILTIN_TOKENS[chainId]
}