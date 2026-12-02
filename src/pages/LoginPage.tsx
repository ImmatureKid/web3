import SiweLoginCard from '@/components/auth/SiweLoginCard'

/** EIP-4361 的标准四步流程 */
const STEPS = [
  {
    title: '1. 索取挑战（challenge）',
    desc: '前端把钱包地址和当前链 ID 发给服务端，服务端生成一次性 nonce，连同域名、URI、有效期一起拼成 EIP-4361 消息。',
  },
  {
    title: '2. 钱包签名',
    desc: '前端用 personal_sign 让钱包对这条消息签名。签名发生在用户设备上，私钥不离开钱包，全程不产生链上交易、不消耗 Gas。',
  },
  {
    title: '3. 回传验签',
    desc: '前端把 message + signature 发回服务端。服务端重新解析消息，校验域名、URI、链白名单、nonce 是否存在且未使用，再做 ECDSA 验签。',
  },
  {
    title: '4. 签发会话',
    desc: '全部校验通过后，服务端把 nonce 标记为已用（一次性），并签发一个带过期时间的会话 token，后续请求带上它即视为已登录。',
  },
]

/** 服务端必须做的安全校验 */
const CHECKS = [
  'nonce 由服务端生成并落库，验签时必须能查到，且用过即作废（防重放）',
  '校验消息里的 domain / uri 与自己的配置一致（防跨站伪造登录请求）',
  '校验 chain ID 在白名单内（防跨链重放）',
  '校验消息里的地址 == 验签恢复出的地址 == 当前连接的钱包地址',
  '校验 expirationTime / notBefore，拒绝过期或尚未生效的消息',
  '会话 token 用 CSPRNG 生成，带过期时间，登出时服务端立即作废',
]

/**
 * 登录页：SIWE（EIP-4361）签名登录。
 *
 * 与「钱包连接」的区别：
 *
 * - 连接钱包 = 让 dApp 知道你的地址（只是读权限，任何人都能看）
 * - 签名登录 = 服务端通过一次签名验证「地址确实归你控制」，并据此签发会话
 */
export default function LoginPage() {
  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Sign-In with Ethereum</h2>
          <span className="chip chip-mock">EIP-4361</span>
          <span className="text-[11px] text-app-muted">零 Gas · 无密码 · 可撤销</span>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-app-muted">
          SIWE 用一条结构化的明文消息代替密码：服务端把一次性 nonce、域名、URI、链 ID
          写进消息，用户用钱包签名，服务端验签通过后签发会话。
          因为 nonce 一次性、消息绑定域名与链，同一条签名无法被搬到别的站点或链上重放。
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <SiweLoginCard />

        <div className="space-y-4">
          <div className="panel">
            <div className="panel-header">标准流程（EIP-4361）</div>
            <ol className="space-y-3 p-4">
              {STEPS.map((step) => (
                <li key={step.title} className="text-[11px] leading-relaxed">
                  <div className="font-medium text-app-text">{step.title}</div>
                  <div className="mt-0.5 text-app-muted">{step.desc}</div>
                </li>
              ))}
            </ol>
          </div>

          <div className="panel">
            <div className="panel-header">服务端必须做的校验</div>
            <ul className="space-y-2 p-4">
              {CHECKS.map((item) => (
                <li key={item} className="flex gap-2 text-[11px] leading-relaxed text-app-muted">
                  <span className="text-app-up">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel p-4 text-[11px] leading-relaxed text-app-muted">
            <div className="mb-1 text-[12px] font-semibold text-app-accent">本项目的边界</div>
            这个项目没有后端，nonce 表与会话表用 localStorage
            模拟服务端存储，校验规则与真实服务端一致。迁移到线上时，
            <code className="mx-1 font-mono text-app-text">issueChallenge</code>、
            <code className="mx-1 font-mono text-app-text">verifySignedMessage</code>、
            <code className="mx-1 font-mono text-app-text">getSession</code>{' '}
            三个函数需要搬到服务端，前端改为调用 HTTP 接口；
            会话 token 也应改用 httpOnly Cookie，而不是 localStorage。
          </div>
        </div>
      </div>
    </div>
  )
}
