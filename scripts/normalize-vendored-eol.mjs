// Normalize the vendored files to the exact bytes upstream stores in Git.
//
// A Windows checkout of cloudflare/security-audit-skill with core.autocrlf=true
// produces CRLF working files, while the Git blob itself is LF. This script
// rewrites the copy in skills/security-audit/ with LF so the shipped bytes are
// the upstream bytes, and so the flow can be re-run after an upstream bump
// without depending on the machine's autocrlf setting.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.argv[2] ?? '.'
const DIRECTORY = join(ROOT, 'skills', 'security-audit')

function walk(dir) {
  let changed = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isFile()) {
      const text = readFileSync(path, 'utf8')
      const normalized = text.replaceAll('\r\n', '\n')
      if (normalized !== text) {
        writeFileSync(path, normalized)
        changed += 1
      }
    } else if (entry.isDirectory()) {
      changed += walk(path)
    }
  }
  return changed
}

const changed = walk(DIRECTORY)
console.log(`normalized ${changed} file(s) to LF in ${DIRECTORY}`)
