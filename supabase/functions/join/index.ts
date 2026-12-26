// supabase/source/http.ts
var cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS"
};
var reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
var Refuse = class extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
  status;
  code;
};
function serve(work, most = 1e4) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      if (req.method !== "POST") throw new Refuse(405, "post_only");
      const text = await req.text();
      if (text.length > most) throw new Refuse(413, "too_much");
      let body;
      try {
        body = text ? JSON.parse(text) : {};
      } catch {
        throw new Refuse(400, "not_json");
      }
      if (!body || typeof body !== "object") throw new Refuse(400, "not_json");
      return reply(200, await work(body, req));
    } catch (e) {
      if (e instanceof Refuse) return reply(e.status, { error: e.code });
      console.error(e);
      return reply(500, { error: "server" });
    }
  });
}
var url = () => Deno.env.get("SUPABASE_URL");
var key = () => Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
async function api(path, init = {}) {
  const r = await fetch(`${url()}${path}`, {
    method: init.method ?? "POST",
    headers: { apikey: key(), authorization: `Bearer ${init.token ?? key()}`, "content-type": "application/json" },
    body: init.body === void 0 ? void 0 : JSON.stringify(init.body)
  });
  const text = await r.text();
  return { ok: r.ok, status: r.status, data: text ? JSON.parse(text) : null };
}
async function rpc(name, body) {
  const r = await api(`/rest/v1/rpc/${name}`, { body });
  if (r.ok) return r.data;
  if (["bad_code", "already_in_a_company"].includes(r.data?.message)) throw new Refuse(400, r.data.message);
  throw new Error(`${name}: ${JSON.stringify(r.data)}`);
}

// supabase/source/join.ts
serve(async ({ code, email, password, name }) => {
  if (typeof code !== "string" || code.length > 40) throw new Refuse(400, "bad_code");
  const invite = await rpc("server_peek_invite", { p_code: code });
  if (!invite) throw new Refuse(400, "bad_code");
  if (email === void 0) return invite;
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email) || email.length > 200) throw new Refuse(400, "bad_email");
  if (typeof password !== "string" || password.length < 8 || password.length > 72) throw new Refuse(400, "weak_password");
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 40) throw new Refuse(400, "bad_name");
  const made = await api("/auth/v1/admin/users", { body: { email, password, email_confirm: true, user_metadata: { name: name.trim() } } });
  if (!made.ok) {
    const why = made.data?.error_code;
    if (why === "email_exists") throw new Refuse(409, "email_exists");
    if (why === "weak_password") throw new Refuse(400, "weak_password");
    if (made.status === 400 || made.status === 422) throw new Refuse(400, "bad_email");
    throw new Error(`create user: ${made.status} ${why}`);
  }
  try {
    await rpc("server_take_invite", { p_code: code, p_user: made.data.id, p_name: name });
  } catch (e) {
    await api(`/auth/v1/admin/users/${made.data.id}`, { method: "DELETE" });
    throw e;
  }
  return { ok: true };
});
