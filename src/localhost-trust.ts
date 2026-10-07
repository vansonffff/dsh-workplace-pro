/** localhost HTTP 信任边界：宿主认证之外，拒绝非本机对端和浏览器跨站请求。 */
import type { IncomingMessage } from 'node:http'

function loopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

export function localhostRequestRejection(request: IncomingMessage): number | undefined {
  if (!loopback(request.socket?.remoteAddress)) return 403
  const host = request.headers.host
  if (typeof host !== 'string' || !/^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/.test(host)) return 403
  if (request.headers['sec-fetch-site'] === 'cross-site') return 403
  const origin = request.headers.origin
  if (origin !== undefined) {
    if (typeof origin !== 'string') return 403
    try {
      const url = new URL(origin), target = new URL(`http://${host}`)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return 403
      if (url.host !== target.host) return 403
    } catch { return 403 }
  }
  return undefined
}
