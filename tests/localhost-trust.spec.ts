import type { IncomingMessage } from 'node:http'
import { describe, expect, it } from 'vitest'
import { localhostRequestRejection } from '../src/localhost-trust.ts'
function request(host = '127.0.0.1:3080', remoteAddress: string | undefined = '127.0.0.1', origin?: string) {
  return { socket: { remoteAddress }, headers: { host, ...(origin === undefined ? {} : { origin }) } } as IncomingMessage
}
describe('localhost 信任边界', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('接受本机对端 %s', peer => {
    expect(localhostRequestRejection(request('127.0.0.1:3080', peer, 'http://127.0.0.1:3080'))).toBeUndefined()
  })
  it.each(['192.168.1.10', '10.0.0.1', '::ffff:192.168.1.10', ''])('不信任伪造 Host 的非本机对端 %s', peer => {
    expect(localhostRequestRejection(request('127.0.0.1:3080', peer))).toBe(403)
  })
  it.each(['http://127.0.0.1:3081', 'http://user@127.0.0.1:3080', 'http://127.0.0.1:3080/path', 'null'])('拒绝非法/不同端口 Origin %s', origin => {
    expect(localhostRequestRejection(request('127.0.0.1:3080', '127.0.0.1', origin))).toBe(403)
  })
  it('允许 localhost 与 IPv6 回环的同源请求', () => {
    for (const host of ['localhost:3080', '[::1]:3080']) expect(localhostRequestRejection(request(host, '::1', `http://${host}`))).toBeUndefined()
  })
})
