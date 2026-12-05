import { detectImportSource, getChapterRange, type ResolvedSource, type DetectedImport } from "./import-sources.server";

export type RunDetail = { title: string; ok: boolean; chapters: number; added?: number; error: string | null };

/** Nombre de titres traités par invocation du cron (évite les timeouts du runtime). */
const BATCH_SIZE = 10;
/** Une exécution restée « en cours » plus longtemps est considérée interrompue. */
const STALE_MINUTES = 45;
const SOURCES: ResolvedSource[] = ["anime-sama", "phenix-scans", "poseidon-scans", "ortega-scans", "raijin-scans"];

async function runWithLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]!);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Essaie d'abord la source mémorisée, puis les autres sources en secours. */
async function detectWithFallback(title: string, preferred: string | null): Promise<DetectedImport | null> {
  const order = preferred && SOURCES.includes(preferred as ResolvedSource)
    ? [preferred as ResolvedSource, ...SOURCES.filter((s) => s !== preferred)]
    : null;
  if (!order) return detectImportSource(title, "auto");
  for (const s of order) {
    try {
      const d = await detectImportSource(title, s);
      if (d?.count) return d;
    } catch {
      /* source bloquée : on passe à la suivante */
    }
  }
  return null;
}

/**
 * Mise à jour incrémentale : ne télécharge que les chapitres absents,
 * puis les ajoute à la suite des chapitres existants.
 */
export async function updateOne(row: { id: string; title: string }): Promise<RunDetail> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  try {
    const { data: lib } = await supabaseAdmin
      .from("library")
      .select("chapters, update_source")
      .eq("id", row.id)
      .maybeSingle();
    const existing = (((lib?.chapters as unknown as Array<{ urls: string[] }>) ?? []) || []).filter(Boolean);
    const detected = await detectWithFallback(row.title, lib?.update_source ?? null);
    const now = new Date().toISOString();
    if (!detected?.count) {
      await supabaseAdmin.from("library").update({ last_checked_at: now }).eq("id", row.id);
      return { title: row.title, ok: false, chapters: existing.length, error: "Aucune source n'a répondu" };
    }
    // Si la source a moins de chapitres qu'on en a déjà (changement de source), on ne touche à rien.
    const from = existing.length + 1;
    const added: Array<{ urls: string[] }> = [];
    const STEP = 20;
    for (let start = from; start <= detected.count; start += STEP) {
      const end = Math.min(start + STEP - 1, detected.count);
      const { chapters } = await getChapterRange(detected.title, detected.source, start, end);
      for (const c of chapters) if (c.urls.length) added.push({ urls: c.urls });
    }
    const patch: Record<string, unknown> = { last_checked_at: now, update_source: detected.source };
    if (added.length) {
      patch["chapters"] = [...existing, ...added];
      patch["updated_at"] = now;
    }
    const { error: upErr } = await supabaseAdmin.from("library").update(patch as never).eq("id", row.id);
    if (upErr) return { title: row.title, ok: false, chapters: existing.length, error: "Échec de l'enregistrement" };
    return { title: row.title, ok: true, chapters: existing.length + added.length, added: added.length, error: null };
  } catch (e) {
    return { title: row.title, ok: false, chapters: 0, error: (e as Error).message };
  }
}

/**
 * Avance la mise à jour globale d'un lot. Appelée régulièrement par le cron :
 * - reprend une exécution en cours là où elle s'est arrêtée,
 * - en démarre une nouvelle à l'heure planifiée,
 * - clôture et notifie quand tout le catalogue est passé.
 */
export async function stepCatalogUpdate(opts: { force?: boolean } = {}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // Nettoyage des exécutions figées (worker interrompu, déploiement, etc.)
  await supabaseAdmin
    .from("update_runs")
    .update({ status: "interrupted", finished_at: new Date().toISOString() })
    .eq("status", "running")
    .lt("updated_at", new Date(Date.now() - STALE_MINUTES * 60_000).toISOString());

  const { data: schedule } = await supabaseAdmin
    .from("update_schedule")
    .select("enabled, hour_utc, include_completed, interval_hours")
    .eq("id", true)
    .maybeSingle();

  let { data: run } = await supabaseAdmin
    .from("update_runs")
    .select("*")
    .eq("status", "running")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!run) {
    const interval = schedule?.interval_hours ?? 24;
    if (!opts.force) {
      if (!schedule?.enabled) return { skipped: "disabled" as const };
      // Mode quotidien : on attend l'heure choisie. Sinon : toutes les N heures.
      if (interval >= 24 && new Date().getUTCHours() !== (schedule?.hour_utc ?? 3))
        return { skipped: "not-scheduled-hour" as const };
      const { data: recent } = await supabaseAdmin
        .from("update_runs")
        .select("id")
        .eq("trigger", "scheduled")
        .gte("started_at", new Date(Date.now() - (interval - 0.5) * 3600_000).toISOString())
        .limit(1);
      if (recent?.length) return { skipped: "too-soon" as const };
    }

    const includeCompleted = schedule?.include_completed ?? false;
    let query = supabaseAdmin.from("library").select("id").eq("is_paused", false);
    if (!includeCompleted) query = query.eq("is_completed", false);
    const { data: rows, error } = await query;
    if (error) throw new Error("Lecture du catalogue impossible");
    const ids = (rows ?? []).map((r) => r.id);
    if (!ids.length) return { skipped: "empty-catalog" as const };

    const { data: created, error: insErr } = await supabaseAdmin
      .from("update_runs")
      .insert({
        trigger: opts.force ? "manual" : "scheduled",
        status: "running",
        total: ids.length,
        include_completed: includeCompleted,
        target_ids: ids as unknown as never,
      })
      .select("*")
      .single();
    if (insErr || !created) throw new Error("Impossible de créer l'exécution");
    run = created;
  }

  const targetIds = ((run.target_ids as unknown as string[]) ?? []).filter(Boolean);
  const start = run.cursor ?? 0;
  const slice = targetIds.slice(start, start + BATCH_SIZE);

  if (!slice.length) {
    await finishRun(run.id);
    return { finished: true as const, runId: run.id };
  }

  const { data: rows } = await supabaseAdmin.from("library").select("id, title").in("id", slice);
  const details = await runWithLimit(rows ?? [], 2, updateOne);

  const succeeded = (run.succeeded ?? 0) + details.filter((d) => d.ok).length;
  const failed = (run.failed ?? 0) + details.filter((d) => !d.ok).length;
  const previous = ((run.details as unknown as RunDetail[]) ?? []).filter(Boolean);
  const newChapters = (run.new_chapters ?? 0) + details.reduce((n, d) => n + (d.added ?? 0), 0);
  // On garde les échecs et les titres qui ont reçu de nouveaux chapitres.
  const nextDetails = [...previous, ...details.filter((d) => !d.ok || (d.added ?? 0) > 0)].slice(0, 200);
  const cursor = start + slice.length;

  await supabaseAdmin
    .from("update_runs")
    .update({
      succeeded,
      failed,
      cursor,
      new_chapters: newChapters,
      details: nextDetails as unknown as never,
      updated_at: new Date().toISOString(),
    })
    .eq("id", run.id);

  if (cursor >= targetIds.length) {
    await finishRun(run.id);
    return { finished: true as const, runId: run.id, succeeded, failed };
  }

  return { progressed: cursor, total: targetIds.length, runId: run.id };
}

async function finishRun(runId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: run } = await supabaseAdmin
    .from("update_runs")
    .update({ status: "done", finished_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", runId)
    .select("*")
    .single();
  if (run && !run.notified) {
    await notifyAdmins(run);
    await supabaseAdmin.from("update_runs").update({ notified: true }).eq("id", runId);
  }
}

/** Envoie le récapitulatif aux administrateurs (silencieux si l'e-mail n'est pas configuré). */
async function notifyAdmins(run: {
  id: string;
  total: number;
  succeeded: number;
  failed: number;
  trigger: string;
  details: unknown;
}) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: admins } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
    const ids = (admins ?? []).map((a) => a.user_id);
    if (!ids.length) return;
    const { data: profiles } = await supabaseAdmin.from("profiles").select("email").in("id", ids);
    const emails = (profiles ?? []).map((p) => p.email).filter((e): e is string => !!e);
    if (!emails.length) return;

    const failures = (((run.details as RunDetail[]) ?? []) || [])
      .filter((d) => d && !d.ok)
      .slice(0, 20)
      .map((d) => `<li>${d.title} — ${d.error ?? "échec"}</li>`)
      .join("");
    const news = (((run.details as RunDetail[]) ?? []) || [])
      .filter((d) => d && d.ok && (d.added ?? 0) > 0)
      .map((d) => `<li>${d.title} : +${d.added} chapitre(s)</li>`)
      .join("");

    const html = `
      <h2>Mise à jour ${run.trigger === "scheduled" ? "automatique" : "manuelle"} terminée</h2>
      <p><strong>${run.succeeded}</strong> réussite(s) sur <strong>${run.total}</strong> · ${run.failed} échec(s)</p>
      ${news ? `<h3>Nouveaux chapitres</h3><ul>${news}</ul>` : "<p>Aucun nouveau chapitre.</p>"}
      ${failures ? `<h3>Échecs</h3><ul>${failures}</ul>` : "<p>Aucun échec 🎉</p>"}
    `;

    const apiKey = process.env["LOVABLE_API_KEY"];
    const senderDomain = process.env["LOVABLE_EMAIL_SENDER_DOMAIN"];
    if (!apiKey || !senderDomain) return; // e-mail pas encore configuré

    const text = `Mise à jour terminée : ${run.succeeded}/${run.total} réussite(s), ${run.failed} échec(s).`;
    const { sendLovableEmail } = await import("@lovable.dev/email-js");
    for (const to of emails) {
      await sendLovableEmail(
        {
          to,
          from: { name: "Manhwas Verse", address: `notify@${senderDomain}` },
          sender_domain: senderDomain,
          subject: `Manhwas Verse — mise à jour terminée (${run.succeeded}/${run.total})`,
          html,
          text,
          idempotency_key: `update-run-${run.id}-${to}`,
        },
        { apiKey },
      );
    }

  } catch {
    /* la notification ne doit jamais faire échouer l'exécution */
  }
}

/** Compatibilité : exécution complète en un seul appel (déclenchement manuel). */
export async function runCatalogUpdate(opts: { trigger: string; includeCompleted: boolean }) {
  void opts;
  return stepCatalogUpdate({ force: true });
}
