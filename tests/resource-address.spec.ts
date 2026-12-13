/**
 * The address a file row opens.
 *
 * It is the PRODUCT's own file scheme, not one of ours, and that is the point:
 * the product's preview tab claims `dsh-resource://file/**`, accepts a Session
 * address whose path may be relative or absolute, and dispatches to whichever
 * renderer registered for the extension. Writing our own scheme here would mean
 * owning the reading, the renderer choice and the tab body — all of which the
 * product already does, and which its own readers perform without a root check
 * (only directory LISTING is confined).
 *
 * So these cases pin the product's spelling: the scheme prefix the preview tab
 * matches on, `:` kept literal for a drive letter, `/` as the only separator,
 * and every character that would otherwise change the address escaped.
 */

import { describe, expect, it } from 'vitest'

import { encodeSegment, productFileAddress } from '../src/client/resource-address.ts'

describe('productFileAddress', () => {
  it('opens with the scheme the product preview tab claims', () => {
    // `canOpen` on the shipped `text` type accepts a Session address; the
    // prefix is the whole contract, so it is asserted literally.
    expect(productFileAddress('s1', '/tmp/a.txt')).toBe(
      'dsh-resource://file/session/s1//tmp/a.txt',
    )
  })

  it('carries an ABSOLUTE path outside the session workspace', () => {
    // The case this plugin exists for: a shared root is not under the session's
    // workspace, so `fileAddressFor`'s relative form cannot express it.
    const address = productFileAddress('s1', '/Users/example/Documents/DSH-release/README.md')
    expect(address).toBe(
      'dsh-resource://file/session/s1//Users/example/Documents/DSH-release/README.md',
    )
  })

  it('keeps `:` literal so a Windows drive letter stays readable', () => {
    const address = productFileAddress('s1', 'C:/proj/a.txt')
    expect(address).toContain('C:/proj/a.txt')
    expect(address).not.toContain('%3A')
  })

  it('normalizes Windows separators to `/`', () => {
    expect(productFileAddress('s1', 'C:\\proj\\sub\\a.txt')).toBe(
      productFileAddress('s1', 'C:/proj/sub/a.txt'),
    )
  })

  it('escapes characters that would otherwise change the address', () => {
    expect(productFileAddress('s1', '/tmp/a b?c#d.txt')).toContain('a%20b%3Fc%23d.txt')
  })

  it('survives CJK, spaces and a literal percent', () => {
    const address = productFileAddress('s-2', '/tmp/我的 案件 (2026)/证据 #1 —— 50%.docx')
    expect(address.startsWith('dsh-resource://file/session/s-2/')).toBe(true)
    // A literal `%` must be escaped, or it would decode into something else.
    expect(address).toContain('50%25.docx')
  })

  it('round-trips through the product codec shape', () => {
    const address = productFileAddress('s1', '/tmp/a b/文件.md')
    const rest = address.slice('dsh-resource://file/session/'.length)
    const cut = rest.indexOf('/')
    expect(decodeURIComponent(rest.slice(0, cut))).toBe('s1')
    const path = rest
      .slice(cut + 1)
      .split('/')
      .map(segment => decodeURIComponent(segment))
      .join('/')
    expect(path).toBe('/tmp/a b/文件.md')
  })
})

describe('encodeSegment', () => {
  it('encodes everything encodeURIComponent does, except `:`', () => {
    expect(encodeSegment('a b')).toBe('a%20b')
    expect(encodeSegment('C:')).toBe('C:')
    expect(encodeSegment('50%')).toBe('50%25')
  })
})
