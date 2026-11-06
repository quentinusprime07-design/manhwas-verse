import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Sign in with username: resolve email server-side and return the session only
// if the password is correct, so emails are never exposed to anonymous callers.
export const signInWithUsername = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ username: z.string().trim().min(1).max(64), password: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createClient } = await import("@supabase/supabase-js");
    const fail = { ok: false as const, error: "Pseudo ou mot de passe incorrect" };
    const { data: rows } = await supabaseAdmin
      .from("profiles")
      .select("email")
      .ilike("username", data.username.replace(/[\\%_]/g, (c) => "\\" + c))
      .limit(2);
    const email = rows?.length === 1 ? rows[0].email : null;
    if (!email) return fail;
    const client = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: s, error } = await client.auth.signInWithPassword({ email, password: data.password });
    if (error || !s.session) return fail;
    return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
  });

// Username-only sign-up: creates a confirmed account with an internal address.
export const signUpWithUsername = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        username: z.string().trim().min(3).max(30).regex(/^[\p{L}\p{N} ._-]+$/u),
        password: z.string().min(6).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const slug = data.username.toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (slug.length < 3) return { ok: false as const, error: "Pseudo invalide (3 lettres/chiffres minimum)" };
    const { data: taken } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("username", data.username.replace(/[\\%_]/g, (c) => "\\" + c))
      .limit(1);
    if (taken?.length) return { ok: false as const, error: "Ce pseudo est déjà pris" };
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email: `${slug}@users.manhwaverse.app`,
      password: data.password,
      email_confirm: true,
      user_metadata: { username: data.username },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) return { ok: false as const, error: "Ce pseudo est déjà pris" };
      console.error("signup", error.message);
      return { ok: false as const, error: "Impossible de créer le compte" };
    }
    return { ok: true as const };
  });
