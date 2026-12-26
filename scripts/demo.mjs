// `npm run demo`: the whole app on this computer, with a made-up contractor, two supervisors and plenty of records.
import { spawn } from 'node:child_process'
import { ACCOUNTS } from './demo-data.mjs'
import { startDemo } from './demo-server.mjs'

await startDemo()
if (!process.argv.includes('--server-only')) spawn('npx vite --mode localdb', { stdio: 'inherit', shell: true })
console.log('\nNirmaan demo is ready. Sign in with any of these (all made up, this computer only):')
for (const [role, a] of Object.entries(ACCOUNTS)) console.log(`  ${role.padEnd(12)} ${a.email}   password: ${a.password}`)
