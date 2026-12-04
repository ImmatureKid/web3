/**
 * 英文字典。
 *
 * 类型由 `zh.ts` 推导（`Localized<typeof zh>`），所以：
 * - 少一个 key / 多一个 key / 拼错一个 key → `tsc` 直接报错
 * - 但**占位符名不会被类型系统校验**，改占位符时要人工保证两边一致，
 *   否则插值会静默失效（模板里残留 `{xxx}`）
 *
 * 约定同 `zh.ts`：注释、代码标识符、协议名保持原文。
 */
import type { Localized } from './types'
import { zh } from './zh'

export const en: Localized<typeof zh> = {
  common: {
    loading: 'Loading...',
    refresh: 'Refresh',
    reset: 'Reset',
    unknown: 'Unknown',
    yes: 'Yes',
    no: 'No',
    explorer: 'Explorer',
  },

  nav: {
    market: 'Market',
    wallet: 'Wallet',
    token: 'Token',
    login: 'Sign in',
    aa: 'Account Abstraction',
    tools: 'Toolbox',
  },

  header: {
    siweLoggedIn: 'Signed in with SIWE',
    siweSessionTitle: 'SIWE session address: {address}',
    wcMissing: 'WalletConnect ID not configured',
    wcMissingTitle:
      'Set VITE_WALLETCONNECT_PROJECT_ID in .env to enable QR / mobile wallet connections',
    languageLabel: 'Switch language',
    languageZh: '中文',
    languageEn: 'English',
  },

  market: {
    lastPrice: 'Last price',
    change24h: '24h change',
    high24h: '24h high',
    low24h: '24h low',
    volume24h: '24h volume ({asset})',
    quoteVolume24h: '24h quote volume ({asset})',
    orderBook: 'Order Book',
    recentTrades: 'Recent Trades',
    mockData: 'Mock data',
    live: 'Live',
    price: 'Price',
    amount: 'Amount',
    total: 'Total',
    time: 'Time',
    midPrice: 'Mid price',
    symbol: 'Symbol',
    timeframeAria: 'K-line timeframe',
    timeframe1m: '1m',
    timeframe5m: '5m',
    timeframe15m: '15m',
    timeframe30m: '30m',
    timeframe1h: '1h',
    timeframe4h: '4h',
    timeframe1d: '1d',
    livePush: 'Live push',
    connecting: 'Connecting...',
    refreshing: 'Refreshing...',
    fetching: 'Fetching live market data...',
    dataSource: 'Source: ',
    dataSourceLive: 'Binance public market data',
    dataSourceMock: 'Local mock fallback',
    pair: 'Pair: ',
    period: 'Timeframe: ',
    loadedCandles: '{count} candles loaded',
    chartAria: 'K-line chart',
  },

  wallet: {
    groupBrowser: 'Browser Wallets',
    groupMobile: 'Mobile / QR Code',
    notConnected: 'Wallet not connected',
    notConnectedHint:
      'Click the "Connect Wallet" button in the top right to connect with MetaMask, OKX, Rabby or another browser wallet.',
    accountOverview: 'Account overview',
    disconnect: 'Disconnect',
    address: 'Address',
    currentNetwork: 'Current network',
    nativeBalance: 'Native balance',
    connector: 'Connector',
    switchNetwork: 'Switch network',
    switchNetworkAria: 'Switch network',
    notConnectedShort: 'Not connected',
    messageSign: 'Message signing',
    signContent: 'Message to sign',
    signAction: 'Sign with personal_sign',
    signing: 'Waiting for signature...',
    signResult: 'Signature',
    signFailed: 'Signing failed',
    multiChainBalance: 'Multi-chain balances',
    multiChainHint: 'Native coin balance of the current address on each chain',
  },

  token: {
    title: 'ERC-20 contract interaction',
    chains: 'Three paths: read (eth_call) · write (wallet signature) · events (eth_subscribe)',
    intro:
      'Reads go through the RPC node, cost no gas and need no signature; writes are signed by the wallet and broadcast, then polled for a receipt to confirm the on-chain result; event subscriptions listen to on-chain logs directly. On-chain data is never mocked — if it cannot be read, it is not there.',
    notConnected: 'Wallet not connected',
    notConnectedHint:
      'Balances, allowances and transfers all depend on the wallet address, so connect a wallet first (top right).',
    notConfigured: 'No token configured for this chain',
    notConfiguredHint:
      'Current network: {chain} (chainId: {chainId}). Switch to a chain with a built-in token, or set VITE_TOKEN_ADDRESS in .env to point at any ERC-20 contract.',

    overview: 'Token overview',
    readContract: 'Read contract · eth_call',
    contractAddress: 'Contract address',
    onChainSymbol: 'On-chain symbol',
    decimals: 'Decimals',
    myBalance: 'My balance',
    rawValue: 'Raw value: {value}',
    readFailed: 'Read failed',
    configSource: 'Configured by: {source}',
    configSourceEnv: 'environment variable VITE_TOKEN_ADDRESS',
    configSourceBuiltin: 'the built-in token table',

    approveTitle: 'Allowance (approve)',
    writeContract: 'Write contract · wallet signature required',
    spender: 'Spender',
    spenderPlaceholder: '0x...  address of the spender contract',
    invalidAddress: 'Invalid address format',
    approveAmount: 'Amount to approve ({symbol})',
    unlimited: 'Unlimited approval',
    unlimitedOn: 'Unlimited approval on',
    amountInvalid:
      'Invalid amount or beyond precision (this token allows at most {decimals} decimals)',
    currentAllowance: 'Current allowance',
    infiniteAllowance: '∞ Unlimited',
    estimateGas: 'Estimated gas',
    estimating: 'Estimating...',
    gasFailed: 'Gas estimation failed: {message}',
    waitingWallet: 'Waiting for wallet confirmation...',
    waitingChain: 'Waiting for on-chain confirmation...',
    approveAction: 'Approve',
    approveUnlimitedAction: 'Approve unlimited',

    transferTitle: 'Transfer (transfer)',
    recipient: 'Recipient address',
    recipientPlaceholder: '0x...  recipient address',
    transferAmount: 'Amount to transfer ({symbol})',
    insufficient: 'Insufficient balance, {amount} {symbol} available',
    availableBalance: 'Available balance',
    transferAction: 'Transfer',

    eventsTitle: 'Transfer event stream',
    pushSub: 'Push subscription',
    pollSub: 'Polling listener',
    listenNotReady: 'Listener not established',
    loadingEvents: 'Fetching...',
    fetchHistory: 'Fetch history',
    fetchHistoryFailed: 'Failed to fetch history: {message}',
    noEvents:
      'No events yet. Click "Fetch history" to backfill Transfer logs from recent blocks.',
    history: 'History',
    block: 'Block {number}',
    eventsNote:
      "viem's watchContractEvent picks an implementation based on the transport type: with VITE_WS_RPC_* configured it uses eth_subscribe (the node pushes proactively); without it the http transport degrades to polling eth_getLogs. History is fetched with eth_getLogs over a block range too — subscribing alone would miss transfers that happened before the page opened.",

    txHash: 'Transaction hash',
    blockHeight: 'Block height: {number}',
    txStageIdle: 'Not started',
    txStageSigning: 'Waiting for wallet confirmation',
    txStagePending: 'Broadcast, waiting for on-chain confirmation',
    txStageSuccess: 'Transaction succeeded',
    txStageFailed: 'Transaction failed',
    waitingBlock: 'Waiting for the block to be packaged…',
  },

  auth: {
    title: 'Sign-In with Ethereum',
    tagline: 'Zero gas · No password · Revocable',
    intro:
      'SIWE replaces a password with a structured plain-text message: the server writes a one-time nonce, the domain, the URI and the chain ID into the message, the user signs it with their wallet, and the server issues a session once the signature verifies. Because the nonce is single-use and the message is bound to a domain and chain, the same signature can never be replayed on another site or chain.',
    stageIdle: 'Not signed in',
    stageChallenging: 'Requesting challenge…',
    stageSigning: 'Waiting for wallet signature…',
    stageVerifying: 'Verifying signature…',
    stageAuthenticated: 'Signed in',
    stageError: 'Sign-in failed',
    notConnected: 'Wallet not connected',
    notConnectedHint:
      'Signing in requires signing a message with your wallet private key, so connect a wallet first (top right).',
    loginAddress: 'Login address',
    boundChain: 'Bound chain',
    issuedAt: 'Issued at',
    expiresAt: 'Expires at',
    valid24h: '(valid for 24 hours)',
    sessionToken: 'Session token',
    mismatch:
      '⚠️ The connected wallet address ({current}) differs from the signed-in session ({session}); the session still belongs to the original address. Sign out and sign in again with the current wallet.',
    signOut: 'Sign out and destroy session',
    signOutHint: 'Signing out also invalidates the token on the server',
    signHint:
      'The current wallet {address} ({chain}) will sign an EIP-4361 message.',
    noGas: 'Signing produces no on-chain transaction and costs no gas',
    signHintTail: ', and the server will issue a session valid for 24 hours once verification passes.',
    signIn: 'Sign in',
    lastMessage: 'Latest message to sign (EIP-4361)',
    nonceHint: 'nonce: {nonce} (single-use, valid for 5 minutes)',

    standardFlow: 'Standard flow (EIP-4361)',
    step1Title: '1. Request a challenge',
    step1Desc:
      'The frontend sends the wallet address and current chain ID to the server; the server generates a one-time nonce and assembles it with the domain, URI and expiry into an EIP-4361 message.',
    step2Title: '2. Wallet signature',
    step2Desc:
      'The frontend calls personal_sign so the wallet signs that message. Signing happens on the user device, the private key never leaves the wallet, and no on-chain transaction is produced — no gas is burned.',
    step3Title: '3. Send back for verification',
    step3Desc:
      'The frontend sends message + signature back to the server. The server re-parses the message, checks the domain, URI, chain allowlist and whether the nonce exists and is unused, then performs ECDSA verification.',
    step4Title: '4. Issue the session',
    step4Desc:
      'Once every check passes, the server marks the nonce as used (single-use) and issues a session token with an expiry; presenting it on later requests counts as being signed in.',

    serverChecks: 'Checks the server must perform',
    check1:
      'The nonce is generated and stored server-side, must be found during verification, and is void once used (replay protection)',
    check2:
      'Check that domain / uri in the message match your own configuration (prevents cross-site forged sign-in requests)',
    check3: 'Check that the chain ID is on the allowlist (prevents cross-chain replay)',
    check4:
      'Check that the address in the message == the recovered address == the currently connected wallet address',
    check5:
      'Check expirationTime / notBefore and reject messages that are expired or not yet valid',
    check6:
      'The session token is generated with a CSPRNG, carries an expiry, and is invalidated server-side immediately on sign-out',

    boundaryTitle: 'Boundaries of this project',
    boundary:
      'This project has no backend: the nonce table and the session table are simulated in localStorage, while the validation rules are identical to a real server. When moving to production, the three functions issueChallenge, verifySignedMessage and getSession have to move to the server and the frontend must call HTTP endpoints instead; the session token should also switch from localStorage to an httpOnly cookie.',
  },

  aa: {
    title: 'ERC-4337 Account Abstraction',
    intro:
      'In traditional accounts users send transactions and pay gas themselves; account abstraction splits "signing" from "sending": the user only signs a UserOperation, the Bundler sends the transaction, and a Paymaster can pay the gas. The field structure, the userOpHash computation, signature verification and nonce checks in the flow below are all implemented per the real protocol — only the "on-chain" step happens in the browser (a locally simulated Bundler).',
    roleSmartAccount: 'Smart Account',
    roleSmartAccountDesc:
      'The smart contract holding a user’s assets (this project uses the official SimpleAccount). It only accepts calls from the EntryPoint and is authorized by the owner through signatures.',
    roleEntryPoint: 'EntryPoint',
    roleEntryPointDesc:
      'The singleton contract defined by the protocol. It verifies signatures, deducts fees and calls the account contract. Its address is fixed network-wide and it is the common entry point for every 4337 chain.',
    roleBundler: 'Bundler',
    roleBundlerDesc:
      'An off-chain service: it receives UserOperations, estimates gas and batches them into a single handleOps transaction. Users never send transactions themselves.',
    rolePaymaster: 'Paymaster',
    rolePaymasterDesc:
      'The contract that pays gas on behalf of users (it can host ads or subsidies). The EntryPoint deducts the cost from its deposit.',

    consoleTitle: 'UserOperation flow console',
    stageIdle: 'Idle',
    stagePreparing: 'Building',
    stageEstimating: 'Estimating gas',
    stageSigning: 'Waiting for signature',
    stageSubmitting: 'Submitting',
    stagePolling: 'Waiting for receipt',
    stageConfirmed: 'Confirmed',
    stageRejected: 'Rejected',

    signerMode: 'Signer',
    demoAccount: 'Local demo account',
    walletSigner: 'Current wallet',
    walletSignerTitle: 'Sign the userOpHash with the current wallet',
    connectFirst: 'Connect a wallet first',
    demoHint:
      'Uses anvil’s default test private key #0 (a public key, for demos only); the whole signing flow is automatic.',
    walletHint:
      'Signs the userOpHash with the wallet’s personal_sign — note that this is different from signing a "message" during SIWE sign-in.',
    paymasterLabel: 'Sponsor gas with a Paymaster (users pay no gas themselves)',
    targetLabel: 'Target address of the demo call (recipient of the account’s execute)',
    faultLabel: 'Fault injection (exercise the EntryPoint / Bundler validation branches)',

    faultNone: 'Normal flow',
    faultNoneHint: 'Build → estimate → sign → submit → receipt',
    faultBadSignature: 'Tampered signature',
    faultBadSignatureHint: 'EntryPoint signature verification fails and returns SIG_VALIDATION_FAILED',
    faultStaleNonce: 'Nonce mismatch',
    faultStaleNonceHint: 'NonceManager rejects stale or out-of-order nonces',
    faultPaymasterDenied: 'Paymaster denies',
    faultPaymasterDeniedHint: 'The Paymaster has no quota left and refuses to sponsor gas for this user',
    faultReplay: 'Replay attack',
    faultReplayHint:
      'The same UserOperation is submitted twice; the second one is inevitably blocked by the nonce',

    runAction: 'Run the full flow',
    running: 'Running…',
    resetAction: 'Reset',
    resetTitle:
      'Clears this page and resets the state of the locally simulated Bundler (account nonce, submitted operations, Paymaster quota). On a real Bundler the on-chain state is not reset.',
    resetHint:
      '"Reset" also resets the nonce and the Paymaster quota of the locally simulated Bundler, so you can demo repeatedly starting from nonce=0; on a real Bundler the on-chain state cannot be reset.',
    rejectedTitle: 'Flow rejected',
    logs: 'Execution log',
    stepCount: '{count} steps',
    logsEmpty: 'Click "Run the full flow" to start.',
    statusOk: 'OK',
    statusFailed: 'Failed',
    statusPending: 'In progress',

    opTitle: 'UserOperation fields',
    opEmpty: 'Not built yet. Run the flow to see all 11 fields here.',
    fieldSender: 'sender (smart account)',
    fieldNonce: 'nonce (replay protection)',
    fieldInitCode: 'initCode (factory + calldata)',
    fieldCallData: 'callData (execute)',
    fieldPaymasterSelf: '0x (self-paid gas)',
    expandRaw: 'Expand the full initCode / callData',

    receiptTitle: 'Execution receipt',
    receiptEmpty: 'No receipt yet.',
    actualGasCost: '{wei} wei (≈ {eth} ETH)',
    packTxHash: 'Bundled transaction hash',
    gasPayer: 'Who paid the gas',
    payerPaymaster: 'Paymaster (simulated sponsorship)',
    payerUser: 'Paid by the user',
    failReason: 'Failure reason',

    quota: 'Paymaster quota',
    remaining: 'Remaining quota',
    remainingHint: '(about {count} more runs at {gas} gas each)',
    quotaExhausted:
      'The quota is exhausted, so the next run will be rejected by the Paymaster; click "Reset" to restore the local simulated state.',
    bundlerLocal: 'Locally simulated Bundler',
    bundlerRemote: 'Real Bundler RPC',

    sponsorUser: 'User pays gas',
    sponsorMock: 'Simulated Paymaster',
    walletModeNeedsWallet:
      'Wallet mode requires a connected wallet — or switch back to the local demo account',
    stepFaultNonce: 'Fault injected: nonce does not match the chain',
    stepFaultNonceDetail: 'Expected nonce={nonce}, rewritten to 999',
    stepBuild: 'Build the UserOperation',
    stepBuildDetail: 'Smart account (counterfactual): {sender}',
    stepPaymaster: 'Request gas sponsorship from the Paymaster',
    stepPaymasterDetail: 'paymasterAndData written into the UserOperation ({ms}ms)',
    stepEstimate: 'Bundler estimates gas',
    stepEstimateDetail:
      'callGasLimit={callGasLimit} · verificationGasLimit={verificationGasLimit} · preVerificationGas={preVerificationGas}',
    stepSignDemo: 'Local demo account signs the userOpHash',
    stepSignWallet: 'Wallet signs the userOpHash (personal_sign)',
    stepSignDetail: 'userOpHash={hash}',
    stepReplay: 'Pre-submit the same UserOperation (replay demo)',
    stepReplayDetail: 'The first submission succeeded and the nonce was consumed',
    stepSubmit: 'Submit the UserOperation to the Bundler',
    stepSubmitDetail: 'userOpHash={hash}',
    stepReceipt: 'Fetch the UserOperation receipt',
    stepReceiptDetail:
      'Hit on poll #{attempt} · actually consumed {gas} gas',
  },

  tools: {
    unitTitle: 'Unit conversion · viem',
    unitDesc: 'parseEther / formatEther / formatUnits',
    ethAmount: 'Amount (ETH)',
    abiTitle: 'ABI encoding · viem vs ethers',
    abiDesc: 'The same ABI encoded by two different libraries',
    abiCurrent:
      'Current ABI fragment: {count} methods, parameter types address, uint256',
    hashTitle: 'Hash · keccak256',
    hashDesc: 'viem.keccak256 and ethers.id must produce identical results',
    hashInput: 'String to hash',
    hashSame: 'Identical',
    addressTitle: 'Address utilities · viem',
    addressDesc: 'Validation and EIP-55 checksum',
    rawAddress: 'Raw address',
    isValid: 'Valid',
    priceTitle: 'Local price simulation',
    priceDesc: 'Formatting helpers (lib/format.ts)',
    priceTiny: 'Tiny value',
    priceSmall: 'Small value',
    priceLarge: 'Large value',
    errorPrefix: 'Error: {message}',
    invalidAddress: 'Invalid address',
  },

  error: {
    httpFailed: 'Request failed: HTTP {status}',
    httpTimeout: 'Request timed out ({ms}ms)',
    networkError: 'Network error',
    wsCreateFailed: 'Failed to create the WebSocket',
    wsError: 'WebSocket connection error',
    wsClosed: 'WebSocket connection closed',
    marketUnavailable: 'Market API unavailable',
    historyFetchFailed: 'Failed to fetch event history',

    siweInvalidAddress: 'Invalid wallet address, cannot start sign-in',
    siweChainNotAllowed:
      'The current chain (chainId: {chainId}) is not on the allowlist of chains allowed to sign in',
    siweBadFormat: 'The message does not conform to EIP-4361: {message}',
    siweDomainMismatch: 'Domain mismatch: expected {expected}, got {actual}',
    siweUriMismatch: 'URI mismatch: expected {expected}, got {actual}',
    siweVersionUnsupported: 'Unsupported SIWE version: {version}',
    siweChainIdNotAllowed:
      'Chain ID {chainId} is not on the allowlist of chains allowed to sign in',
    siweNonceInvalid: 'The nonce is invalid or has expired, please sign in again',
    siweNonceUsed: 'The nonce has already been used (replay attack), please sign in again',
    siweNonceExpired: 'The nonce has expired, please sign in again',
    siweAddressMismatch:
      'The address in the message differs from the address the challenge was issued for',
    siweChainMismatch:
      'The chain ID in the message ({actual}) differs from the one the challenge was issued for ({expected})',
    siweSignerMismatch:
      'The signing address does not match the currently connected wallet address',
    siweMessageExpired: 'The message has expired, please sign in again',
    siweNotYetValid: 'The message is not valid yet',
    siweInvalidSignature: 'Signature verification failed',
    siweUnknown: 'An unknown error occurred during sign-in',
    siweRejected: 'You rejected the wallet signature request',
    siweInsufficientGas:
      'The wallet balance is too low to pay for gas (signing in itself costs no gas — check your wallet settings if you see this)',
    siweConnectFirst: 'Connect a wallet first',

    aaNonceMismatch:
      'Nonce check failed: expected {expected}, received {actual} (replay protection / ordering)',
    aaUnknownOwner:
      'Cannot determine the owner of the smart account: the UserOperation has neither an initCode nor a known account',
    aaBadSignature:
      'Signature verification failed: the EntryPoint would return SIG_VALIDATION_FAILED and revert the whole batch',
    aaUnknownPaymaster: 'Unknown Paymaster: {address}',
    aaPaymasterInsufficient:
      'Paymaster balance too low: this call needs {need} gas, {remaining} gas of quota left',
    aaPaymasterDenied:
      'Paymaster refused to sponsor: requested {need} gas, {remaining} gas of quota left',
    aaUnsupportedMethod: 'The locally simulated Bundler does not support the method: {method}',
    aaSponsorName: 'Web3 DApp Starter · Simulated Paymaster',
  },
}
