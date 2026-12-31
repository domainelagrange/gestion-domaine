// Mail récapitulatif du carnet, chaque matin à 8 h (appelée par la base, voir supabase/carnet.sql) :
//   { quoi: "recap" } -> un seul mail dans la boîte du Domaine, rien s'il n'y a rien à rappeler
//   { quoi: "essai" } -> le même mail tout de suite, même vide, sans compter comme l'envoi du jour
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const GMAIL = "lagrange.ungersheim@gmail.com";
const APP = "https://domainelagrange.github.io/gestion-domaine/#carnet";
const smtp = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL, pass: (Deno.env.get("GMAIL_APP_PASS") || "").replace(/\s/g, "") } });

type R = { type: string; texte?: string; nom?: string; tel?: string; email?: string; date?: string; dep?: string; h1?: string; n?: number; closLe?: string | null; creeA?: number;
  rappel?: string; rappelJour?: number; rappelLe?: string; quoi?: string; statut?: string; f?: string; log?: string };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const FORMULES: Record<string, string> = { express: "Express", relaxation: "Relaxation", detente: "Détente", privilege: "Privilège" };
const LOGS: Record<string, string> = { grange: "Gîte La Grange", authentique: "Gîte L'Authentique", onirique: "Gîte L'Onirique", inspiration: "Chambre L'Inspiration",
  "inspiration:Auto": "Chambre Automobile", "inspiration:Train": "Chambre Train", "inspiration:Textile": "Chambre Textile", "inspiration:Jouet": "Chambre Jouet" };
const STATUTS: Record<string, string> = { rappeler: "à rappeler", attente: "en attente du client" };
const jourSem = (d: string) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7 + 1;
const long = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/* même règle que js/carnet/regles.js */
const aRappeler = (r: R, t: string) => !r.closLe && r.type !== "note" && (r.rappel === "jour"
  || (r.rappel === "semaine" && Number(r.rappelJour) === jourSem(t))
  || (r.rappel === "date" && !!r.rappelLe && r.rappelLe <= t));

function ligne(r: R) {
  const dem = r.type === "demande", L = (r.texte || "").trim().split("\n"), titre = L[0] || r.nom || "Sans titre";
  const quand = !r.date ? "" : dem && r.quoi === "logement" && r.dep ? `du ${long(r.date)} au ${long(r.dep)}` : long(r.date) + (dem && r.quoi === "dayspa" && r.h1 ? " à " + r.h1.replace(":", "h") : "");
  const det = [dem && (r.quoi === "logement" ? (LOGS[r.log || ""] || "Logement") : "Day Spa" + (FORMULES[r.f || ""] ? " " + FORMULES[r.f!] : "")), dem && STATUTS[r.statut || ""], quand, dem && r.n && r.n + " pers.",
    r.nom !== titre && r.nom, r.tel, r.email].filter(Boolean).join(" · ");
  return { titre, reste: L.slice(1).join("\n").trim(), det };
}
function mail(rs: R[], t: string) {
  const tri = (a: R, b: R) => (a.date || "9").localeCompare(b.date || "9") || (a.creeA || 0) - (b.creeA || 0);
  const faire = rs.filter((r) => r.type === "faire").sort(tri), dem = rs.filter((r) => r.type === "demande").sort(tri);
  const compte = [faire.length ? `${faire.length} à faire` : "", dem.length ? `${dem.length} demande${dem.length > 1 ? "s" : ""} en cours` : ""].filter(Boolean).join(", ") || "rien à rappeler";
  const blocs = ([["À faire", faire], ["Demandes en cours", dem]] as [string, R[]][]).filter((b) => b[1].length);
  const text = [...blocs.flatMap(([h, l]) => [h.toUpperCase(), ...l.map(ligne).map((x) => `- ${[x.titre, x.det, x.reste].filter(Boolean).join("\n  ")}`), ""]), ...(blocs.length ? [] : ["Rien à rappeler aujourd'hui.", ""]), `Ouvrir le carnet : ${APP}`].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#2A211B;max-width:600px;font-size:15px;line-height:1.45">
    ${blocs.map(([h, l]) => `<h2 style="font-size:17px;margin:20px 0 8px;color:#8A5F42">${h}</h2>${l.map(ligne).map((x) => `<div style="padding:10px 14px;margin:0 0 8px;background:#F2ECE6;border-radius:8px"><b>${esc(x.titre)}</b>${x.det ? `<br><span style="color:#6E6157">${esc(x.det)}</span>` : ""}${x.reste ? `<br>${esc(x.reste).replace(/\n/g, "<br>")}` : ""}</div>`).join("")}`).join("") || "<p>Rien à rappeler aujourd'hui.</p>"}
    <p style="margin:20px 0"><a href="${APP}" style="background:#8A5F42;color:#fff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:bold;display:inline-block">Ouvrir le carnet</a></p>
    <p style="color:#6E6157;font-size:13px">Pour arrêter un rappel : cochez « Fait », ou choisissez « Aucun » dans la fiche.</p></div>`;
  return { from: `Carnet La Grange <${GMAIL}>`, to: GMAIL, subject: `Carnet du ${long(t)} : ${compte}`, text, html };
}

Deno.serve(async (req) => {
  const { data: k } = await sb.rpc("push_config");
  if (req.method !== "POST" || !k?.push_key || req.headers.get("x-push-key") !== k.push_key) return new Response("refusé", { status: 403 });
  const { quoi } = await req.json(), essai = quoi === "essai";
  if (!essai && quoi !== "recap") return new Response("rien");
  const t = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
  try {
    const { data, error } = await sb.from("records").select("data").eq("col", "carnet");
    if (error) throw error;
    const rs = (data || []).map((x) => x.data as R).filter((r) => aRappeler(r, t));
    let rep = "aucun rappel, pas de mail";
    if (rs.length || essai) rep = (await smtp.sendMail(mail(rs, t))).response;
    /* envoi du jour noté seulement s'il a réussi : sinon la base réessaie 20 minutes plus tard */
    if (!essai) {
      const { error: e2 } = await sb.from("records").upsert({ id: "carnet:envoi", col: "carnet_envoi", data: { date: t, n: rs.length }, owner: null, updated_at: new Date().toISOString() });
      if (e2) throw e2;
    }
    console.log(quoi, rs.length, rep);
    return Response.json({ n: rs.length, rep });
  } catch (e) {
    console.error(quoi, (e as Error).message);
    return Response.json({ erreur: (e as Error).message }, { status: 500 });
  }
});
