import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const ROOT = process.argv[2]
const dir = join(ROOT, 'skills', 'security-audit')
const files = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).sort()
const vendored = files.map((file) => {
  const bytes = readFileSync(join(dir, file))
  return { path: `skills/security-audit/${file}`, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
})
const lock = {
  upstream: {
    repository: 'https://github.com/cloudflare/security-audit-skill',
    commit: 'c1c8a8c1471069fb0e188eeaff69b8e8db6564a8',
    subject: 'Clarify guidance and full audit modes',
    license: 'MIT',
    copyright: 'Copyright (c) 2025-2026 Cloudflare, Inc.',
  },
  vendored,
}
writeFileSync(join(ROOT, 'upstream.lock.json'), JSON.stringify(lock, null, 2) + '\n')
console.log(`wrote ${vendored.length} entries`)