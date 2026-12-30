/**
 * Host half of the security-audit-dsh bundle: the DeepSeek Harness integration layer.
 *
 * The Cloudflare `security-audit` skill is vendored VERBATIM from
 * cloudflare/security-audit-skill at the commit pinned in upstream.lock.json, so
 * this package ships no fork of the skill text. This adapter does exactly three
 * things and nothing else:
 *
 *   1. reads the frontmatter of the vendored SKILL.md to obtain the skill `name`
 *      and `description` that the Harness catalog needs;
 *   2. registers the file body, unmodified, with `ctx.skills.register(...)`;
 *   3. points the skill's resource base at the vendored directory so the relative
 *      companion links inside SKILL.md (`HUNTING.md`, `VALIDATION-AND-REPORTING.md`,
 *      `report-schema.json`, `validate-findings.cjs`, ...) resolve.
 *
 * No preamble is prepended and no instruction is rewritten: the body the model
 * loads is byte-identical to the upstream SKILL.md body.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'security-audit-dsh'

/** The plugin stays inactive when the Harness composes no skill registry. */
export const inject = ['skills']

// This module lives in adapters/dsh/, so skills/security-audit/ is two levels up.
// `fileURLToPath` keeps a trailing separator from the URL; strip it so the
// resource hint and the reported path read as an ordinary directory.
const SKILL_DIR = fileURLToPath(new URL('../../skills/security-audit/', import.meta.url)).replace(/[\\/]+$/u, '')
const SKILL_PATH = join(SKILL_DIR, 'SKILL.md')

/** Every file the skill documents and links to; a missing one is a packaging regression. */
export const COMPANION_FILES = [
  'SKILL.md',
  'RECONNAISSANCE.md',
  'HUNTING.md',
  'ATTACK-CLASSES.md',
  'MEMORY-SAFETY-AND-BINARY.md',
  'AI-AND-LLM.md',
  'WEB-PROTOCOL-AND-AUTH.md',
  'CLIENT-SIDE.md',
  'SUPPLY-CHAIN-AND-RELEASE.md',
  'CLOUD-AND-DEPLOYMENT.md',
  'PROTOCOLS-RPC-AND-MESSAGING.md',
  'RESOURCE-EXHAUSTION-AND-AVAILABILITY.md',
  'DATA-ISOLATION-AND-LIFECYCLE.md',
  'DESKTOP-MOBILE-AND-LOCAL-IPC.md',
  'VALIDATION-AND-REPORTING.md',
  'report-schema.json',
  'validate-findings.cjs',
  'validate-findings.test.cjs',
  'validate-coverage-ledger.cjs',
  'validate-coverage-ledger.test.cjs',
  'DIFF-REVIEW.md',
  'UNIT-REVIEW.md',
  'THREAT-MODEL.md',
  'DELEGATION.md',
  'ORG-CONTEXT-TEMPLATE.md',
  'prompt-parts.md',
  'FRAMEWORK-DEFAULTS.md',
]

const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const BLOCK_SCALAR = /^[>|][+-]?$/u

/**
 * Parse the YAML frontmatter block a SKILL.md starts with.
 *
 * Supports the subset upstream uses and that any future upstream revision is
 * likely to keep: single-line `key: value` pairs, single- or double-quoted
 * values, and folded (`>`, `>-`) or literal (`|`, `|-`) block scalars. A block
 * scalar is folded into one line because the DSH catalog renders descriptions
 * as a single line.
 * @param {string} source raw SKILL.md text.
 * @returns {{ meta: Record<string, string>, body: string }} parsed metadata and Markdown body.
 */
export function parseSkillDocument(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/u.exec(source)
  if (match === null) return { meta: {}, body: source.trim() }
  const lines = match[1].split(/\r?\n/u)
  const meta = {}
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const pair = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/u.exec(line)
    if (pair === null) throw new Error(`unsupported frontmatter line: ${JSON.stringify(line)}`)
    const key = pair[1]
    let value = pair[2].trim()
    if (BLOCK_SCALAR.test(value)) {
      const folded = value.startsWith('>')
      const block = []
      while (index + 1 < lines.length && (/^\s+/u.test(lines[index + 1]) || lines[index + 1].trim() === '')) {
        index += 1
        block.push(lines[index])
      }
      const meaningful = block.map((entry) => entry.trim()).filter((entry) => entry !== '')
      value = folded ? meaningful.join(' ') : meaningful.join('\n')
    } else if (value.length > 1 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1)
    } else if (value.length > 1 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1)
    }
    meta[key] = value
  }
  return { meta, body: source.slice(match[0].length).trim() }
}

/** Read a boolean-like frontmatter value the same way the DSH skill providers do. */
function parseBoolean(value) {
  const normalised = String(value).trim().toLowerCase()
  if (['true', 'yes', 'on', '1'].includes(normalised)) return true
  if (['false', 'no', 'off', '0'].includes(normalised)) return false
  throw new Error(`invalid boolean ${JSON.stringify(value)}`)
}

/**
 * Load the vendored skill directory into a Harness skill registration.
 *
 * The body is returned exactly as the provider layer would return it for a
 * filesystem skill: frontmatter stripped, outer whitespace trimmed, nothing
 * else touched.
 * @returns {object} arguments for `ctx.skills.register`.
 */
export function loadBundledSkill() {
  for (const file of COMPANION_FILES) {
    if (!existsSync(join(SKILL_DIR, file))) {
      throw new Error(`security-audit-dsh: missing bundled file skills/security-audit/${file}`)
    }
  }

  const { meta, body } = parseSkillDocument(readFileSync(SKILL_PATH, 'utf8'))

  const skillName = meta.name
  if (skillName === undefined || !SKILL_NAME.test(skillName)) {
    throw new Error(`${SKILL_PATH}: missing or invalid kebab-case "name"`)
  }
  const description = meta.description
  if (description === undefined || description.trim() === '') {
    throw new Error(`${SKILL_PATH}: missing "description"`)
  }
  if (body === '') throw new Error(`${SKILL_PATH}: empty skill body`)

  const modelInvocable = meta['disable-model-invocation'] === undefined
    ? true
    : !parseBoolean(meta['disable-model-invocation'])
  const userInvocable = meta['user-invocable'] === undefined
    ? true
    : parseBoolean(meta['user-invocable'])

  const skill = {
    name: skillName,
    description,
    content: body,
    invocation: { modelInvocable, userInvocable },
    source: 'bundled',
    path: SKILL_PATH,
    resourceBase: { kind: 'directory', path: SKILL_DIR },
  }
  if (meta.whenToUse !== undefined && meta.whenToUse !== '') skill.whenToUse = meta.whenToUse
  return skill
}

/**
 * Register the vendored Cloudflare security-audit skill in the Harness registry.
 *
 * A malformed bundle throws so the plugin row reports a failed activation;
 * shipped content is checksum-tested, so a throw means a packaging regression.
 * @param {import('@deepseek-ai/cordis').Context} ctx owning plugin context.
 */
export function apply(ctx) {
  const skill = loadBundledSkill()
  ctx.effect(() => ctx.skills.register(skill))
  console.log(`[security-audit-dsh] registered skill "${skill.name}" from ${SKILL_DIR}`)
}
