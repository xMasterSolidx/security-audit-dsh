// Fidelity checks: every vendored file is byte-identical to the pinned upstream
// commit, the license is the upstream MIT text, and the manifest packages all of it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG = fileURLToPath(new URL('../..', import.meta.url))
const SKILL_DIR = join(PKG, 'skills', 'security-audit')
const lock = JSON.parse(readFileSync(join(PKG, 'upstream.lock.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

test('the lock pins the upstream repository, commit and license', () => {
  assert.equal(lock.upstream.repository, 'https://github.com/cloudflare/security-audit-skill')
  assert.match(lock.upstream.commit, /^[0-9a-f]{40}$/u)
  assert.equal(lock.upstream.license, 'MIT')
  assert.match(lock.upstream.copyright, /Cloudflare, Inc\./u)
})

test('the lock lists every shipped skill file and nothing else', () => {
  const onDisk = readdirSync(SKILL_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort()
  const locked = lock.vendored.map((entry) => entry.path.split('/').pop()).sort()
  assert.deepEqual(locked, onDisk)
})

test('every vendored file is byte-identical to its pinned sha256', () => {
  for (const entry of lock.vendored) {
    const path = join(PKG, entry.path)
    assert.equal(sha256(path), entry.sha256, `${entry.path} changed since the lock was written; run npm run write:lock only for an intentional upstream bump`)
    assert.equal(readFileSync(path).length, entry.bytes, `${entry.path} changed size since the lock was written`)
  }
})

test('no vendored file carries a line ending the upstream blob does not', () => {
  for (const entry of lock.vendored) {
    const bytes = readFileSync(join(PKG, entry.path))
    assert.equal(bytes.includes(Buffer.from('\r\n')), false, `${entry.path} has CRLF; upstream stores LF. Run npm run normalize:eol`)
  }
})

test('the package LICENSE is the upstream MIT text with the Cloudflare notice intact', () => {
  const license = readFileSync(join(PKG, 'LICENSE'), 'utf8')
  assert.ok(license.startsWith('MIT License'), 'the license file must be the MIT text')
  assert.match(license, /Copyright \(c\) 2025-2026 Cloudflare, Inc\./u)
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/u)
})

test('the manifest declares the bundle patch, the icon and the locale resources', () => {
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.dsh.bundle.patch, './adapters/dsh/cordis.patch.yml')
  assert.equal(manifest.icon, './adapters/dsh/icon.svg')
  assert.ok(manifest.exports['./locale/*.json'])
  assert.ok(manifest.exports['./icon'])
  assert.equal(manifest.private, undefined, 'a published bundle must not be private')
})

test('every runtime file, locale, icon and vendored asset is in files', () => {
  const required = [
    'adapters/dsh/skills-host.js',
    'adapters/dsh/cordis.patch.yml',
    'adapters/dsh/icon.svg',
    'adapters/dsh/locale/en.json',
    'adapters/dsh/locale/es.json',
    ...lock.vendored.map((entry) => entry.path),
    'upstream.lock.json',
    'README.md',
    'LICENSE',
    'NOTICE',
    'scripts/write-upstream-lock.mjs',
    'scripts/normalize-vendored-eol.mjs',
  ]
  for (const file of required) assert.ok(manifest.files.includes(file), `${file} is missing from files`)
})

test('the icon is a self-contained SVG inside the package', () => {
  const icon = readFileSync(join(PKG, 'adapters', 'dsh', 'icon.svg'), 'utf8')
  assert.ok(icon.trimStart().startsWith('<svg'), 'the icon must be SVG')
  assert.ok(!/<(script|image|foreignObject|style)\b/u.test(icon), 'the icon must be self-contained')
  assert.ok(readFileSync(join(PKG, 'adapters', 'dsh', 'icon.svg')).length <= 256 * 1024)
})

test('the locale files title the bundle and describe the capability', () => {
  for (const locale of ['en', 'es']) {
    const json = JSON.parse(readFileSync(join(PKG, 'adapters', 'dsh', 'locale', `${locale}.json`), 'utf8'))
    assert.equal(typeof json.meta.title, 'string')
    assert.ok(json.meta.description.length > 80, `${locale} description must explain the capability`)
    assert.ok(!/^My |template/u.test(json.meta.title), `${locale} must not keep template copy`)
  }
})
