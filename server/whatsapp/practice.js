import { runnerImport } from 'vite'
import { fileURLToPath } from 'node:url'
import { createBot } from './bot.js'

// The only shared state between numbers is the real sending allowance. The sample
// changes and pending confirmations never reach Supabase or another test phone.
export async function createPracticeBot({ contacts, budget, send }) {
  const { module: rules } = await runnerImport(fileURLToPath(new URL('./practice-rules.ts', import.meta.url)))
  const sessions = new Map()
  const labels = { en: 'Demo · Sample data', hi: 'डेमो · नमूना डेटा', mr: 'डेमो · नमुना नोंदी' }
  for (const [phone, contact] of Object.entries(contacts)) {
    let state = []
    const app = {
      botWords: rules.botWords,
      snapshot: () => ({ state, version: state.length, reply: rules.reply }),
      save(action) {
        state = [...state, action]
        return true
      },
    }
    sessions.set(phone, createBot({
      app, contacts: { [phone]: contact }, budget,
      send: (msg, text) => send(msg, labels[contact.lang] + '\n' + text),
    }))
  }
  return msg => sessions.get(msg.from)?.(msg)
}
