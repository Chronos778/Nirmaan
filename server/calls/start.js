import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { API_PORT, checkCallsConfig, createCaller, HOOK_PORT } from './calls.js'

// Write operator status lines directly to stdout.
const log = (msg) => process.stdout.write(msg + '\n')

// The key and phone numbers stay out of the repo and are never served by Vite.
const directory = join(homedir(), '.nirmaan-whatsapp'), file = join(directory, 'calls.json')

const listen = (handler, port) => new Promise((resolve, reject) => {
  const server = createServer((req, res) => handler(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end() }))
  server.once('error', () => reject(new Error('Could not listen on 127.0.0.1:' + port))).listen(port, '127.0.0.1', resolve)
})

/** A temporary web address, so Twilio can fetch the message and send back the key press. Only the hook port is on it. */
const tunnel = () => new Promise((resolve, reject) => {
  const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + HOOK_PORT], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
  const late = setTimeout(() => { child.kill(); reject(new Error('cloudflared gave no address in 40 seconds. Check the internet.')) }, 40_000)
  let url, out = ''
  child.once('error', () => { clearTimeout(late); reject(new Error('Install cloudflared first')) })
  child.once('exit', () => { clearTimeout(late); console.error('The web address closed. Start this again to make calls.'); process.exit(1) })
  child.stderr.on('data', (d) => {
    if (out === null) return
    out += d
    url ??= out.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0]
    if (url && out.includes('Registered tunnel connection')) { out = null; clearTimeout(late); resolve(url) }
  })
  process.on('exit', () => child.kill())
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())
})

try {
  if (process.argv.includes('--init')) {
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    try { writeFileSync(file, JSON.stringify({ accountSid: '', authToken: '', from: '', phones: { 1: '+COUNTRYCODE_AND_NUMBER' } }, null, 2) + '\n', { flag: 'wx', mode: 0o600 }) }
    catch (e) { if (e.code !== 'EEXIST') throw e }
    log('Fill in the private settings at ' + file)
  } else {
    let config
    try { config = JSON.parse(readFileSync(file, 'utf8')) } catch { throw new Error('Missing or invalid settings. Run npm run calls -- --init and check ' + file) }
    checkCallsConfig(config)
    const caller = createCaller({ ...config, publicUrl: await tunnel() })
    await listen(caller.hook, HOOK_PORT)
    await listen(caller.api, API_PORT)
    log(`Ready to call ${Object.keys(config.phones).length} real ${Object.keys(config.phones).length === 1 ? 'phone' : 'phones'}. Nobody is called until someone taps the button in the app.`)
  }
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
