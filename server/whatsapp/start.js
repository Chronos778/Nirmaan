import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { connectApp } from './app.js'
import { createPracticeBot } from './practice.js'
import { checkConfig, createBot, openBudget, textSender } from './bot.js'
import { checkTwilioConfig, createTwilioWebhook } from './twilio.js'
import { checkOpenwaConfig, connectOpenwa, createOpenwaServer, LOCAL, PORT } from './openwa.js'
import { checkSmsConfig, connectPhone, createSmsWebhook, smsSender } from './sms.js'
import { createWebhook } from './webhook.js'

// Credentials and the free allowance ledger must never be served by Vite.
const directory = join(homedir(), '.nirmaan-whatsapp')
const twilioMode = process.argv.includes('--twilio')
const smsMode = process.argv.includes('--sms')
const openwaMode = process.argv.includes('--openwa')
const file = join(directory, openwaMode ? 'openwa.json' : smsMode ? 'sms.json' : twilioMode ? 'twilio.json' : 'config.json')

function init() {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const config = openwaMode
    ? {
        email: '', password: '', apiKey: randomBytes(32).toString('hex'), secret: randomBytes(32).toString('hex'), spareNumber: false, replyLimit: 1000,
        contacts: { 'COUNTRYCODE_AND_NUMBER': { name: 'Site supervisor', site: 'virar', lang: 'en' } },
      }
    : smsMode ? {
        email: '', password: '', gateway: 'https://api.sms-gate.app/3rdparty/v1', username: '', gatewayPassword: '', signingKey: '',
        webhookUrl: 'https://YOUR-TUNNEL.trycloudflare.com/sms', replyLimit: 300,
        contacts: { 'COUNTRYCODE_AND_NUMBER': { name: 'Site supervisor', site: 'virar', lang: 'en' } },
      }
    : twilioMode ? {
        email: '', password: '', authToken: '', webhookUrl: 'https://YOUR-TUNNEL.trycloudflare.com/webhook',
        sandboxNumber: 'whatsapp:+14155238886', noPaymentMethod: false, replyLimit: 45,
        contacts: { 'COUNTRYCODE_AND_NUMBER': { name: 'Site supervisor', site: 'virar', lang: 'en' } },
      }
    : {
        email: '', password: '', phoneId: '', appSecret: '', accessToken: '', verifyToken: randomBytes(32).toString('hex'),
        noPaymentMethod: false, replyLimit: 1000,
        contacts: { 'COUNTRYCODE_AND_NUMBER': { name: 'Site supervisor', site: 'virar', lang: 'en' } },
      }
  try { writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 }) }
  catch (e) { if (e.code !== 'EEXIST') throw e }
  console.log('Fill in the private settings at ' + file)
}

async function makeBot(config, options, demo) {
  if (demo) return createPracticeBot(options)
  let app
  try { app = await connectApp(config); await app.snapshot() } catch {
    throw new Error('Could not open the company records. Check the internet, and that the bot\'s email and password work in Nirmaan.')
  }
  return createBot({ ...options, app })
}

// Each gateway has its own port, so they can run side by side.
const listen = (server, port) => new Promise((resolve, reject) =>
  server.once('error', () => reject(new Error('Could not listen on 127.0.0.1:' + port))).listen(port, '127.0.0.1', resolve))

async function start() {
  let config
  try { config = JSON.parse(readFileSync(file, 'utf8')) } catch {
    throw new Error('Missing or invalid config. Run npm run whatsapp -- ' + (openwaMode ? '--openwa ' : smsMode ? '--sms ' : twilioMode ? '--twilio ' : '') + '--init and check ' + file)
  }
  const demo = process.argv.includes('--demo')
  if (openwaMode) {
    checkOpenwaConfig(config, { demo })
    const gateway = connectOpenwa(config)
    const budget = openBudget(join(directory, 'openwa.sqlite'), config.replyLimit)
    const onMessage = await makeBot(config, { contacts: config.contacts, budget, send: gateway.send }, demo)
    const server = createServer(createOpenwaServer({ ...config, onMessage, gateway }))
    await listen(server, PORT)
    try { await gateway.start() } catch (e) {
      server.close()
      throw new Error('Could not start OpenWA. Is it running? ' + e.message)
    }
    console.log('WhatsApp bot is ready. Link the spare number at ' + LOCAL + '/link. ' + (demo ? 'Only sample records, discarded on restart.' : 'It changes the live records.'))
    return
  }
  if (smsMode) {
    checkSmsConfig(config, { demo })
    const budget = openBudget(join(directory, 'sms.sqlite'), config.replyLimit)
    const options = { contacts: config.contacts, budget, send: smsSender(config) }
    const onMessage = await makeBot(config, options, demo)
    const server = createServer(createSmsWebhook({ ...config, onMessage }))
    await listen(server, 8788)
    try { await connectPhone(config) } catch (e) {
      server.close()
      throw new Error('Could not reach the phone\'s SMS gateway. ' + e.message)
    }
    console.log('SMS bot is ready on port 8788. ' + (demo ? 'Only sample records, discarded on restart.' : 'It changes the live records.'))
    return
  }
  if (twilioMode) {
    checkTwilioConfig(config, { demo })
    const budget = openBudget(join(directory, 'twilio.sqlite'), config.replyLimit)
    const replies = new Map()
    const options = {
      contacts: config.contacts,
      budget,
      send: async (msg, text) => {
        replies.set(msg.id, text)
        console.log('Twilio TwiML reply ready (' + text.length + ' chars)')
      },
    }
    let onMessage
    if (demo) {
      onMessage = await createPracticeBot(options)
      console.log('Twilio WhatsApp demo. Only sample records, discarded on restart.')
    } else {
      let app
      try { app = await connectApp(config); await app.snapshot() } catch {
        throw new Error('Could not open the company records. Check the internet, and that the bot\'s email and password work in Nirmaan.')
      }
      onMessage = createBot({ ...options, app })
    }
    const server = createServer(createTwilioWebhook({
      authToken: config.authToken,
      webhookUrl: config.webhookUrl,
      sandboxNumber: config.sandboxNumber,
      onMessage,
      takeReply: id => {
        const text = replies.get(id) ?? ''
        replies.delete(id)
        return text
      },
    }))
    server.once('error', () => {
      budget?.close()
      console.error('Could not bind the WhatsApp listener on 127.0.0.1:8787')
      process.exitCode = 1
    })
    server.listen(8787, '127.0.0.1', () => {
      console.log('Twilio WhatsApp is listening at http://127.0.0.1:8787/webhook. Only expose this port.')
    })
    return
  }
  let budget, onMessage
  if (process.argv.includes('--listen-only')) {
    // Test Meta's connection before any test recipient has been authorised.
    onMessage = () => console.log('Verified an inbound test message. Replies and changes are disabled.')
    console.log('Listen only. No app records, recipients or outbound messaging.')
  } else {
    checkConfig(config, { demo })
    budget = openBudget(join(directory, config.phoneId + '.sqlite'), config.replyLimit)
    const options = { contacts: config.contacts, budget, send: textSender(config) }
    if (demo) {
      onMessage = await createPracticeBot(options)
      console.log('WhatsApp demo. Only sample records, discarded on restart.')
    } else {
      let app
      try { app = await connectApp(config); await app.snapshot() } catch {
        throw new Error('Could not open the company records. Check the internet, and that the bot\'s email and password work in Nirmaan.')
      }
      onMessage = createBot({ ...options, app })
    }
  }
  const onStatus = (st) => {
    const errors = Array.isArray(st.errors) ? st.errors.map(e => `${e?.code ?? '?'} ${e?.title ?? ''}`.trim()).join('; ') : ''
    console.log('WhatsApp delivery status:', st.status + (errors ? ' · ' + errors : ''))
  }
  const server = createServer(createWebhook({ ...config, onMessage, onStatus }))
  server.once('error', () => {
    budget?.close()
    console.error('Could not bind the WhatsApp listener on 127.0.0.1:8787')
    process.exitCode = 1
  })
  server.listen(8787, '127.0.0.1', () => {
    console.log('WhatsApp is listening at http://127.0.0.1:8787/webhook. Only expose this port.')
  })
}

try {
  if (process.argv.includes('--init')) init()
  else await start()
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
