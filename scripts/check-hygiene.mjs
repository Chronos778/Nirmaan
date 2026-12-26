// Automated hygiene checks run locally (`npm run check`) and in CI.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

const ROOT = process.cwd()
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])
const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])
const TEXT_EXT = new Set([...CODE_EXT, '.css', '.md', '.json', '.html', '.yml', '.yaml'])

const files = []
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full)
    else if (TEXT_EXT.has(extname(name)) && name !== 'package-lock.json') files.push(full)
  }
}
walk(ROOT)

const problems = []
for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  if (rel === 'scripts/check-hygiene.mjs') continue
  const raw = readFileSync(file)
  if (raw.includes(0)) {
    problems.push(`Null bytes detected: ${rel}`)
    continue
  }
  const text = raw.toString('utf8')
  const ext = extname(file)

  if (/^(<<<<<<<|=======|>>>>>>>)/m.test(text)) {
    problems.push(`Merge conflict marker: ${rel}`)
  }
  // The files in scripts/ are command-line tools, where printing is the point.
  if (CODE_EXT.has(ext) && !rel.startsWith('scripts/') && /console\.log|\bdebugger\b/.test(text)) {
    problems.push(`Debug leftover (console.log/debugger): ${rel}`)
  }
  if (ext !== '.yml' && ext !== '.yaml' && /https?:\/\/github\.com\/(?!Chronos778\/NirmaanOps)/i.test(text)) {
    problems.push(`External GitHub link: ${rel}`)
  }
}

if (problems.length) {
  process.stderr.write(problems.map((p) => `- ${p}`).join('\n') + '\n')
  process.exit(1)
}
process.stdout.write(`Hygiene checks passed (${files.length} files scanned).\n`)
