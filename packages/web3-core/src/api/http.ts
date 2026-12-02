/** 带超时与错误处理的 fetch 封装 */

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      throw new HttpError(`请求失败: HTTP ${res.status}`, res.status)
    }
    return (await res.json()) as T
  } catch (err) {
    if (err instanceof HttpError) throw err
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new HttpError(`请求超时 (${timeoutMs}ms)`)
    }
    throw new HttpError(err instanceof Error ? err.message : '网络异常')
  } finally {
    clearTimeout(timer)
  }
}

export function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}