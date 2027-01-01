// Exercise the actual page scripts offline. No network, real invitation or OS clipboard.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {createContext, runInContext} = require('node:vm')
const landing = readFileSync('amarox/academy/index.html', 'utf8')
const join = readFileSync('academy/join/index.html', 'utf8')
const branded = 'https://veridiqa.net/amarox/academy/'
const original = 'https://veridiqa.net/academy/join/'
const personal = 'https://veridiqa.net/academy/live/'
const fixture = 'test-ONLY_'.repeat(4) + 'abc'

function visit(url, framed = false) {
  const location = new URL(url)
  const actions = []
  const nodes = {open: {}, copy: {}, lang: {}, h1: {}}
  const document = {
    documentElement: {},
    getElementById: id => nodes[id],
    querySelector: key => nodes[key]
  }
  const history = {replaceState(state, title, path) {
    assert.equal(state, null)
    actions.push(['clear', path])
    location.href = new URL(path, location.href).href
  }}
  location.replace = target => actions.push(['forward', target])
  const self = {}
  const context = createContext({location, document, history, URLSearchParams, self, top: framed ? {} : self})
  for (const [, source] of landing.matchAll(/<script>([\s\S]*?)<\/script>/gi)) {
    runInContext(source, context, {timeout: 1000})
  }
  assert.ok(!JSON.stringify(nodes).includes(fixture))
  return {nodes, actions, html: document.documentElement}
}

test('Bare branded address and language switch lead to personal sign-in', () => {
  assert.match(landing, /id="open"[^>]*href="https:\/\/veridiqa\.net\/academy\/live\/"/)
  for (const arabic of [false, true]) {
    const {nodes, actions, html} = visit(branded + (arabic ? '?lang=ar' : ''))
    assert.deepEqual(actions, [])
    assert.equal(html.dir, arabic ? 'rtl' : 'ltr')
    assert.equal(nodes.open.href, personal + (arabic ? '?lang=ar' : ''))
    nodes.lang.onclick()
    assert.equal(nodes.open.href, personal + (arabic ? '' : '?lang=ar'))
  }
})

test('Team links clear history first and forward the invitation only in the fragment', () => {
  for (const query of ['', '?lang=en', '?lang=ar']) {
    for (const prefix of ['#', '#invite=']) {
      const {actions} = visit(branded + query + prefix + fixture)
      assert.deepEqual(actions, [
        ['clear', '/amarox/academy/' + query],
        ['forward', original + query + '#' + fixture]
      ])
    }
  }
  assert.match(landing, /name="referrer" content="no-referrer"/)
  assert.match(landing, /connect-src 'none'/)
  assert.doesNotMatch(landing, /(?:localStorage|sessionStorage|document\.cookie|#[\w-]{43})/)
})

test('Malformed fragments, frames and other origins cannot forward an invitation', () => {
  for (const fragment of ['short', fixture + 'x', fixture.slice(1), fixture + '&extra=1', '/' + fixture.slice(1)]) {
    const {nodes, actions} = visit(branded + '#' + fragment)
    assert.deepEqual(actions, [['clear', '/amarox/academy/']])
    assert.equal(nodes.open.href, personal)
  }
  for (const [base, framed] of [[branded, true], [branded + 'extra/'], ['https://example.invalid/amarox/academy/']]) {
    assert.equal(visit(base + '#' + fixture, framed).actions.some(([kind]) => kind === 'forward'), false)
  }
})

function sharing({lang = 'en', active = true, mode = 'live', native = true} = {}) {
  const calls = []
  const navigator = {clipboard: {writeText: async url => calls.push(['copy', url])}}
  if (native) navigator.share = async ({url}) => calls.push(['share', url])
  const context = createContext({
    document: {documentElement: {lang}}, navigator, current: () => active,
    eventMode: mode, invitation: fixture, alert: () => {}
  })
  for (const pattern of [/async function shareInvite\(\)\s*\{[\s\S]*?\n\s*\}(?=\s*el\('share'\))/,
    /function parseInvite\(value\)\s*\{[\s\S]*?\n\s*\}(?=\s*el\('openLink'\))/]) {
    const match = join.match(pattern)
    assert.ok(match, 'Update the harness if the share or invitation handlers have moved')
    runInContext(match[0], context, {timeout: 1000})
  }
  return {calls, share: context.shareInvite, parse: context.parseInvite}
}

test('Only a current live session may share. Both transports preserve Arabic and English', async () => {
  for (const native of [true, false]) {
    for (const settings of [{active: false}, {mode: 'preview'}, {mode: 'test'}]) {
      const {calls, share} = sharing({...settings, native})
      await share()
      assert.deepEqual(calls, [])
    }
    for (const lang of ['en', 'ar']) {
      const {calls, share, parse} = sharing({lang, native})
      await share()
      const url = branded + (lang === 'ar' ? '?lang=ar' : '') + '#' + fixture
      assert.deepEqual(calls, [[native ? 'share' : 'copy', url]])
      assert.equal(parse(url), fixture)
    }
  }
})

test('Pasted invitations accept the original and branded routes and reject lookalikes', () => {
  const {parse} = sharing()
  for (const base of [original, branded]) {
    for (const query of ['', '?lang=ar', '?lang=en']) {
      assert.equal(parse('Invitation ' + base + query + '#invite=' + fixture + '.'), fixture)
      assert.equal(parse(base + query + '#' + fixture), fixture)
    }
    for (const invalid of [base, base + '#' + fixture.slice(1), base + '#' + fixture + 'x',
      base.replace('veridiqa.net', 'example.invalid') + '#' + fixture, base + '?other=1#' + fixture]) {
      assert.equal(parse(invalid), '')
    }
  }
})
