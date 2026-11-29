import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const files = readdirSync(join(dir, 'phases'))
  .filter((f) => /^phase-\d+\.md$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))

let total = 0
let failed = 0
for (const file of files) {
  const text = readFileSync(join(dir, 'phases', file), 'utf8')
  const num = Number(file.match(/\d+/)[0])
  const checks = {
    start: text.includes('SUPERGOAL_PHASE_START'),
    phaseLine: new RegExp(`Phase:\\s*${num} of 10`).test(text),
    task: /^Task:\s+\S/m.test(text),
    commands: /^Mandatory commands:.*npm run typecheck.*npm test.*npm run build/m.test(text),
    criteriaCount: /^Acceptance criteria:\s*\d+/m.test(text),
    evidence: /^Evidence required:\s+\S/m.test(text),
    depends: /^Depends on phases:/m.test(text),
    criteriaSection: /## Acceptance criteria/.test(text),
  }
  const declared = Number(text.match(/^Acceptance criteria:\s*(\d+)/m)?.[1] ?? 0)
  const section = text.split('## Acceptance criteria')[1]?.split(/\n## /)[0] ?? ''
  const actual = (section.match(/^\d+\. /gm) ?? []).length
  const ok = Object.values(checks).every(Boolean) && declared === actual && declared > 0
  total += declared
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${file} declared=${declared} actual=${actual} ${JSON.stringify(checks)}`)
}
console.log(`TOTAL_CRITERIA=${total} FAILED_SPECS=${failed}`)
process.exit(failed === 0 ? 0 : 1)
