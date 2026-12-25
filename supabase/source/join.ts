import { api, Refuse, rpc, serve } from './http'

/*
 * Joining a company with a code from the contractor. The code stands in for the confirmation email, because the contractor
 * handed it over in person, so a supervisor can start work without waiting for one.
 */
serve(async ({ code, email, password, name }) => {
  if (typeof code !== 'string' || code.length > 40) throw new Refuse(400, 'bad_code')
  const invite = await rpc<object | null>('server_peek_invite', { p_code: code })
  if (!invite) throw new Refuse(400, 'bad_code')
  if (email === undefined) return invite

  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email) || email.length > 200) throw new Refuse(400, 'bad_email')
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) throw new Refuse(400, 'weak_password')
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 40) throw new Refuse(400, 'bad_name')

  const made = await api('/auth/v1/admin/users', { body: { email, password, email_confirm: true, user_metadata: { name: name.trim() } } })
  if (!made.ok) {
    const why = made.data?.error_code
    if (why === 'email_exists') throw new Refuse(409, 'email_exists')
    if (why === 'weak_password') throw new Refuse(400, 'weak_password')
    if (made.status === 400 || made.status === 422) throw new Refuse(400, 'bad_email')
    throw new Error(`create user: ${made.status} ${why}`)
  }
  try {
    await rpc('server_take_invite', { p_code: code, p_user: made.data.id, p_name: name })
  } catch (e) {
    // Someone else used the code first. Don't leave an account that belongs nowhere.
    await api(`/auth/v1/admin/users/${made.data.id}`, { method: 'DELETE' })
    throw e
  }
  return { ok: true }
})
