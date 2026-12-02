import { ConnectButton } from '@rainbow-me/rainbowkit'

/** 钱包连接按钮（RainbowKit 内置） */
export default function WalletButton() {
  return (
    <ConnectButton
      chainStatus={{ largeScreen: 'icon', smallScreen: 'icon' }}
      showBalance={{ largeScreen: true, smallScreen: false }}
      accountStatus={{ largeScreen: 'full', smallScreen: 'avatar' }}
    />
  )
}