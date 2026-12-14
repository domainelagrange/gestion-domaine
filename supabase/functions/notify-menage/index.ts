// Envoie les notifications du planning ménage (appelée par la base, voir supabase/push.sql).
//  - prestation proposée  -> intervenant(e)s (ou la personne à qui elle est attribuée)
//  - prestation prise     -> comptes Gestion
//  - prestation attribuée par la gestion -> la personne choisie (+ l'autre compte Gestion)
//  - prestation libérée   -> comptes Gestion, et intervenant(e)s si elle est à venir
//  - espace détente (voir supabase/espace-detente.sql) : réservation ou annulation par un client -> comptes Gestion
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
/* clés rangées dans le coffre de la base (voir supabase/push.sql) */
let keys: Record<string, string> | null = null;
async function loadKeys() {
  if (keys) return keys;
  const { data, error } = await sb.rpc("push_config");
  if (error || !data) throw new Error("clés introuvables");
  keys = data as Record<string, string>;
  webpush.setVapidDetails("mailto:lagrange.ungersheim@gmail.com", keys.vapid_public, keys.vapid_private);
  return keys;
}

type Req = { date?: string; time?: string; gite?: string; task?: string; takenBy?: string | null; takenName?: string | null };

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
function when(r: Req) {
  const d = new Date((r.date || "") + "T12:00:00Z");
  const day = isNaN(+d) ? (r.date || "") : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return [day + (r.time ? " à " + r.time.replace(":", " h ") : ""), r.gite, r.task].filter(Boolean).join(" · ");
}
async function usersWithRole(role: string) {
  const { data } = await sb.from("members").select("user_id").eq("role", role);
  return (data || []).map((m) => m.user_id as string);
}
async function send(userIds: string[], title: string, body: string, actor?: string | null, url = "./#menage", tag = "menage", sticky = false) {
  const ids = [...new Set(userIds)].filter((u) => u && u !== actor);
  if (!ids.length) return 0;
  const { data: subs } = await sb.from("push_subs").select("endpoint,sub").in("user_id", ids);
  let n = 0;
  for (const s of subs || []) {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title, body, url, tag, sticky }), { TTL: 86400 });
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
      else console.error("envoi refusé", code, (e as Error).message);
    }
  }
  return n;
}

Deno.serve(async (req) => {
  const k = await loadKeys();
  if (req.method !== "POST" || !k.push_key || req.headers.get("x-push-key") !== k.push_key) return new Response("refusé", { status: 403 });
  const payload = await req.json();
  if (payload.kind === "spa") return spa(payload);
  const { op, old, new: cur, actor } = payload as { op: string; old: Req | null; new: Req; actor: string | null };
  const future = (cur.date || "") >= today();
  let n = 0;
  if (op === "INSERT") {
    if (!future) return new Response("passée");
    if (cur.takenName) n = await send(cur.takenBy ? [cur.takenBy] : [], "Prestation pour vous", when(cur), actor);
    else n = await send(await usersWithRole("intervenant"), "Nouvelle prestation proposée", when(cur), actor);
  } else if (op === "UPDATE") {
    const was = old?.takenName || null, now = cur.takenName || null;
    const gestion = await usersWithRole("gestion");
    if (now && cur.takenBy && actor !== cur.takenBy) {
      // attribuée par la gestion : la personne choisie est prévenue (et l'ancienne, si on change de personne)
      if (future) n = await send([cur.takenBy], "Prestation pour vous", when(cur), actor);
      if (future && old?.takenBy && old.takenBy !== cur.takenBy) n += await send([old.takenBy], "Prestation retirée", when(cur), actor);
      n += await send(gestion, `Prestation attribuée à ${now}`, when(cur), actor);
    } else if (now) n = await send(gestion, `${now} a pris une prestation`, when(cur), actor);
    else if (was) {
      n = await send(gestion, `${was} s'est retiré(e) d'une prestation`, when(cur), actor);
      if (future) n += await send(await usersWithRole("intervenant"), "Prestation de nouveau disponible", when(cur), actor);
    }
  }
  return new Response(JSON.stringify({ sent: n }), { headers: { "Content-Type": "application/json" } });
});

/* Espace détente : réservation d'un client des chambres, ou annulation par le client */
const CH: Record<string, string> = { Auto: "chambre Automobile", Train: "chambre Train", Textile: "chambre Textile", Jouet: "chambre Jouet", Onirique: "L'Onirique" };
async function spa({ op, new: r }: { op: string; new: { date?: string; h1?: string; h2?: string; ch?: string; nom?: string; n?: number; duree?: number } }) {
  const d = new Date((r.date || "") + "T12:00:00Z");
  const day = isNaN(+d) ? (r.date || "") : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const body = [`${day}, ${(r.h1 || "").replace(":", "h")}–${(r.h2 || "").replace(":", "h")}`, [r.nom, CH[r.ch || ""] || r.ch].filter(Boolean).join(", "),
    `${r.n || 1} pers.${r.duree === 150 ? " · 2 h 30" : ""}`].join(" · ");
  const title = op === "INSERT" ? "Espace détente réservé" : "Espace détente annulé par le client";
  const n = await send(await usersWithRole("gestion"), title, body, null, "./#dayspa", "spa-" + Date.now(), true);   // reste affichée jusqu'à ce qu'on la touche
  return new Response(JSON.stringify({ sent: n }), { headers: { "Content-Type": "application/json" } });
}
