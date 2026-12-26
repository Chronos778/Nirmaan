import { runnerImport } from 'vite'
import { fileURLToPath } from 'node:url'

/** Signs in as the bot's own team member. What it may read or change is decided by the database, as for anyone else. */
export async function connectApp({ email, password }, define = {}) {
  const { module: app } = await runnerImport(fileURLToPath(new URL('./rules.ts', import.meta.url)), { define })
  await app.auth(app.cloud.auth.signInWithPassword({ email, password }))
  let day

  async function snapshot() {
    const book = await app.getBook()
    if (!book) throw new Error('The bot account is not in a company')
    day = book.day
    app.load({ ...book.records, today: day })
    return { version: book.version, state: app.settle(book.list), reply: app.reply }
  }

  /** False if the database said no. The server signs a change with the account's name, so the sender goes in the label. */
  async function save(action, id, name) {
    const { refused, list } = await app.call('save_changes', {
      p_day: day, p_add: [{ ...action, label: `${action.label} (${name})`.slice(0, 200), id, at: Date.now() }], p_remove: [],
    })
    if (refused.length) return false
    if (!list.some(row => row.id === id)) throw new Error('Update not saved')
    return true
  }
  return { snapshot, save, botWords: app.botWords }
}
