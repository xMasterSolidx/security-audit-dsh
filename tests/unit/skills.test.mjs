// Registration checks against the real host module: frontmatter parsing, the
// registered skill fields, and the resource base the companions resolve against.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  COMPANION_FILES,
  parseSkillDocument,
  loadBundledSkill,
  apply,
} from '../../adapters/dsh/skills-host.js'

const PKG = fileURLToPath(new URL('../..', import.meta.url))
const SKILL_DIR = join(PKG, 'skills', 'security-audit')

test('frontmatter parsing folds block scalars and keeps single-line values', () => {
  const { meta, body } = parseSkillDocument('---\nname: demo\ndescription: >-\n  one\n  two\nlicense: MIT\n---\n\nBody\n')
  assert.equal(meta.name, 'demo')
  assert.equal(meta.description, 'one two')
  assert.equal(meta.license, 'MIT')
  assert.equal(body, 'Body')
})

test('frontmatter parsing keeps quoted values and tolerates CRLF', () => {
  const { meta, body } = parseSkillDocument('---\r\nname: demo\r\ndescription: "a: b"\r\n---\r\nBody\r\n')
  assert.equal(meta.description, 'a: b')
  assert.equal(body, 'Body')
})

test('frontmatter parsing rejects a line it cannot represent instead of guessing', () => {
  assert.throws(() => parseSkillDocument('---\nname: demo\n- item\n---\nBody\n'), /unsupported frontmatter line/u)
})

test('the bundled skill registers under the upstream name with a usable description', () => {
  const skill = loadBundledSkill()
  assert.equal(skill.name, 'security-audit')
  assert.ok(skill.description.length > 0)
  assert.ok(skill.description.length <= 500, 'the DSH catalog truncates past 500 characters')
  assert.deepEqual(skill.invocation, { modelInvocable: true, userInvocable: true })
  assert.equal(skill.source, 'bundled')
  assert.equal(skill.provider, undefined, 'the registry supplies the runtime provider label')
})

test('the registered body is the SKILL.md body, not a rewrite', () => {
  const skill = loadBundledSkill()
  const raw = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8')
  const { body } = parseSkillDocument(raw)
  assert.equal(skill.content, body)
  assert.ok(skill.content.startsWith('# Security Audit'))
  assert.ok(!skill.content.includes('name: security-audit'), 'the frontmatter must not leak into the body')
})

test('the resource base is the vendored directory so relative links resolve', () => {
  const skill = loadBundledSkill()
  assert.deepEqual(skill.resourceBase, { kind: 'directory', path: SKILL_DIR })
  assert.ok(skill.path.endsWith(join('skills', 'security-audit', 'SKILL.md')))
})

test('every file SKILL.md links to is shipped beside it', () => {
  const skill = loadBundledSkill()
  const linked = new Set([...skill.content.matchAll(/\[[^\]]+\]\(([^)#]+)\)/gu)]
    .map((match) => match[1])
    .filter((target) => !target.includes('/') && !target.includes(':')))
  assert.ok(linked.size >= 4, 'the skill body links its phase companions')
  for (const target of linked) {
    assert.ok(COMPANION_FILES.includes(target), `${target} is linked but not declared in COMPANION_FILES`)
    assert.ok(statSync(join(SKILL_DIR, target)).isFile(), `${target} is linked but not shipped`)
  }
})

test('apply registers exactly one skill and returns no cleanup outside the effect', () => {
  const registered = []
  const effects = []
  const ctx = {
    skills: { register: (skill) => { registered.push(skill); return () => {} } },
    effect: (run) => { effects.push(run) },
  }
  apply(ctx)
  assert.equal(effects.length, 1, 'registration is wrapped in a Cordis effect')
  const disposer = effects[0]()
  assert.equal(registered.length, 1)
  assert.equal(registered[0].name, 'security-audit')
  assert.equal(typeof disposer, 'function')
})
