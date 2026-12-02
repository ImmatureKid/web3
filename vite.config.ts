import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    // 若需通过 https 访问钱包本地签名，vite 需配置 https（可选）
    // https: { cert: '', key: '' },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          // 拆分重依赖，避免单个 chunk 过大
          react: ['react', 'react-dom', 'react-router-dom'],
          web3: ['wagmi', 'viem', '@rainbow-me/rainbowkit', '@tanstack/react-query'],
          chart: ['lightweight-charts'],
        },
      },
    },
  },
})
