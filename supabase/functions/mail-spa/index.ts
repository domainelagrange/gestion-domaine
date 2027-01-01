// Mails aux clients de l'espace détente (appelée par la base, voir supabase/espace-detente.sql) :
//   { quoi: "confirmation" | "modification" | "annulation", id }  -> un mail pour cette réservation
//   { quoi: "rappels" }                                           -> rappels dus (tâche toutes les 5 minutes) : équipe 1 h avant, client 30 min avant
// Envoi par Gmail (voir plus bas), réponses vers contact@la-grange.alsace.
// Nouvelle réservation ou annulation par le client : un mail récapitulatif part aussi vers la boîte de l'équipe.
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const FROM = "contact@la-grange.alsace";
const PAGE = "https://domainelagrange.github.io/gestion-domaine/espace-detente.html";
const RAPPEL_MIN = 30, RAPPEL_EQUIPE_MIN = 60;
/* Envoi par Gmail (boîte lagrange.ungersheim, mot de passe d'application : secret GMAIL_APP_PASS), réponses vers contact@.
   Le SMTP OVH accepte les mails automatiques puis les retient sans prévenir (constaté le 13/12/2026) : il ne sert que si GMAIL_APP_PASS est absent. */
const GMAIL = "lagrange.ungersheim@gmail.com", GPASS = (Deno.env.get("GMAIL_APP_PASS") || "").replace(/\s/g, "");
const SENDER = GPASS ? GMAIL : FROM, EQUIPE = GPASS ? GMAIL : FROM;
/* Rappel 1 h avant : sur contact@, et aussi en direct dans la boîte Gmail, car Gmail peut masquer la copie redirigée d'un mail qu'il a lui-même envoyé */
const EQUIPE_RAPPEL = [...new Set([FROM, EQUIPE])];
const smtp = GPASS
  ? nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL, pass: GPASS } })
  : nodemailer.createTransport({ host: "ssl0.ovh.net", port: 465, secure: true, auth: { user: FROM, pass: Deno.env.get("SMTP_PASS") || "" } });

type R = { date: string; h1: string; h2: string; duree?: number; ch: string; nom: string; email: string; n: number; temp?: string; supp?: number;
  demande150?: boolean; token: string; lang?: string; statut?: string; rappelLe?: string; rappelEquipe?: string; tel?: string; note?: string; annulePar?: string };
type L = "fr" | "de" | "en" | "it" | "es" | "nl";
const CH: Record<string, string> = { Auto: "Automobile", Train: "Train", Textile: "Textile", Jouet: "Jouet", Onirique: "L'Onirique" };
const LOC = { fr: "fr-FR", de: "de-DE", en: "en-GB", it: "it-IT", es: "es-ES", nl: "nl-NL" };
const T = {
  fr: {
    confirmation: ["Votre réservation de l'espace détente", "C'est réservé ! Nous préparons l'espace détente de L'Inspiration pour vous."],
    modification: ["Votre réservation de l'espace détente a été modifiée", "Nous avons modifié votre réservation de l'espace détente. Voici le nouvel horaire."],
    annulation: ["Réservation de l'espace détente annulée", "Votre réservation de l'espace détente est annulée."],
    rappel: ["Rappel : l'espace détente vous attend", "Petit rappel : votre moment dans l'espace détente de L'Inspiration commence bientôt."],
    bonjour: (n: string) => `Bonjour ${n},`, quand: "Quand", ch: "Chambre", pers: "Personnes", sauna: "Sauna", sansSauna: "pas de sauna",
    supp: (e: number) => `Supplément 2 h 30 : ${e} €, à régler sur place.`, dem: "Vous avez demandé 2 h 30 : nous vous confirmons dès que possible si c'est disponible.",
    lien: "Voir ou annuler ma réservation", nouvelle: "Réserver un autre créneau", fin: "À très bientôt,", sig: "L'équipe du Domaine La Grange",
    h: (h: string) => h.replace(":", "h"), de: "de", a: "à"
  },
  de: {
    confirmation: ["Ihre Reservierung des Wellnessbereichs", "Reserviert! Wir bereiten den Wellnessbereich von L'Inspiration für Sie vor."],
    modification: ["Ihre Reservierung des Wellnessbereichs wurde geändert", "Wir haben Ihre Reservierung des Wellnessbereichs geändert. Hier die neue Uhrzeit."],
    annulation: ["Reservierung des Wellnessbereichs storniert", "Ihre Reservierung des Wellnessbereichs ist storniert."],
    rappel: ["Erinnerung: Der Wellnessbereich erwartet Sie", "Kleine Erinnerung: Ihre Zeit im Wellnessbereich von L'Inspiration beginnt bald."],
    bonjour: (n: string) => `Guten Tag ${n},`, quand: "Wann", ch: "Zimmer", pers: "Personen", sauna: "Sauna", sansSauna: "keine Sauna",
    supp: (e: number) => `Aufpreis 2 ½ Std.: ${e} €, vor Ort zu zahlen.`, dem: "Sie haben 2 ½ Stunden angefragt: Wir bestätigen Ihnen so bald wie möglich, ob es frei ist.",
    lien: "Reservierung ansehen oder stornieren", nouvelle: "Weitere Zeit reservieren", fin: "Bis bald,", sig: "Ihr Team vom Domaine La Grange",
    h: (h: string) => h + " Uhr", de: "von", a: "bis"
  },
  en: {
    confirmation: ["Your relaxation area booking", "You're booked! We'll get the relaxation area of L'Inspiration ready for you."],
    modification: ["Your relaxation area booking has been changed", "We have changed your relaxation area booking. Here is the new time."],
    annulation: ["Relaxation area booking cancelled", "Your relaxation area booking is cancelled."],
    rappel: ["Reminder: the relaxation area is waiting for you", "A quick reminder: your time in the relaxation area of L'Inspiration starts soon."],
    bonjour: (n: string) => `Hello ${n},`, quand: "When", ch: "Room", pers: "People", sauna: "Sauna", sansSauna: "no sauna",
    supp: (e: number) => `2½-hour extra: €${e}, payable on site.`, dem: "You asked for 2½ hours: we'll confirm as soon as possible whether it is available.",
    lien: "View or cancel my booking", nouvelle: "Book another slot", fin: "See you soon,", sig: "The Domaine La Grange team",
    h: (h: string) => h, de: "from", a: "to"
  },
  it: {
    confirmation: ["La vostra prenotazione dell'area relax", "Prenotazione confermata! Prepariamo per voi l'area relax de L'Inspiration."],
    modification: ["La vostra prenotazione dell'area relax è stata modificata", "Abbiamo modificato la vostra prenotazione dell'area relax. Ecco il nuovo orario."],
    annulation: ["Prenotazione dell'area relax annullata", "La vostra prenotazione dell'area relax è annullata."],
    rappel: ["Promemoria: l'area relax vi aspetta", "Un breve promemoria: il vostro momento nell'area relax de L'Inspiration inizia tra poco."],
    bonjour: (n: string) => `Buongiorno ${n},`, quand: "Quando", ch: "Camera", pers: "Persone", sauna: "Sauna", sansSauna: "niente sauna",
    supp: (e: number) => `Supplemento 2 ore e 30: ${e} €, da pagare in loco.`, dem: "Avete richiesto 2 ore e 30: vi confermeremo al più presto se è disponibile.",
    lien: "Vedi o annulla la prenotazione", nouvelle: "Prenota un'altra fascia", fin: "A presto,", sig: "Il team del Domaine La Grange",
    h: (h: string) => h, de: "dalle", a: "alle"
  },
  es: {
    confirmation: ["Su reserva de la zona de relajación", "¡Reserva confirmada! Preparamos para usted la zona de relajación de L'Inspiration."],
    modification: ["Su reserva de la zona de relajación ha sido modificada", "Hemos modificado su reserva de la zona de relajación. Este es el nuevo horario."],
    annulation: ["Reserva de la zona de relajación cancelada", "Su reserva de la zona de relajación está cancelada."],
    rappel: ["Recordatorio: la zona de relajación le espera", "Un pequeño recordatorio: su momento en la zona de relajación de L'Inspiration empieza pronto."],
    bonjour: (n: string) => `Hola, ${n}:`, quand: "Cuándo", ch: "Habitación", pers: "Personas", sauna: "Sauna", sansSauna: "sin sauna",
    supp: (e: number) => `Suplemento 2 horas y media: ${e} €, a pagar en el establecimiento.`, dem: "Ha solicitado 2 horas y media: le confirmaremos lo antes posible si está disponible.",
    lien: "Ver o cancelar mi reserva", nouvelle: "Reservar otro turno", fin: "Hasta pronto,", sig: "El equipo del Domaine La Grange",
    h: (h: string) => h, de: "de", a: "a"
  },
  nl: {
    confirmation: ["Uw reservering van de wellnessruimte", "Gereserveerd! We maken de wellnessruimte van L'Inspiration voor u klaar."],
    modification: ["Uw reservering van de wellnessruimte is gewijzigd", "We hebben uw reservering van de wellnessruimte gewijzigd. Dit is de nieuwe tijd."],
    annulation: ["Reservering van de wellnessruimte geannuleerd", "Uw reservering van de wellnessruimte is geannuleerd."],
    rappel: ["Herinnering: de wellnessruimte wacht op u", "Een korte herinnering: uw moment in de wellnessruimte van L'Inspiration begint binnenkort."],
    bonjour: (n: string) => `Beste ${n},`, quand: "Wanneer", ch: "Kamer", pers: "Personen", sauna: "Sauna", sansSauna: "geen sauna",
    supp: (e: number) => `Toeslag 2,5 uur: € ${e}, ter plaatse te betalen.`, dem: "U hebt 2,5 uur aangevraagd: we laten u zo snel mogelijk weten of het beschikbaar is.",
    lien: "Mijn reservering bekijken of annuleren", nouvelle: "Nog een tijdslot reserveren", fin: "Tot binnenkort,", sig: "Het team van Domaine La Grange",
    h: (h: string) => h, de: "van", a: "tot"
  }
};
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const nowParis = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute, stamp: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` };
};
const mn = (h: string) => { const [a, b] = (h || "").split(":").map(Number); return a * 60 + (b || 0); };

function mail(r: R, quoi: "confirmation" | "modification" | "annulation" | "rappel") {
  const l: L = (Object.keys(T).includes(r.lang || "") ? r.lang : "fr") as L, t = T[l];
  const [sujet, intro] = t[quoi];
  const jour = new Date(r.date + "T12:00:00Z").toLocaleDateString(LOC[l], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const quand = `${jour}, ${t.de} ${t.h(r.h1)} ${t.a} ${t.h(r.h2)}`;
  const lien = `${PAGE}?t=${r.token}&l=${l}`;
  const lignes: [string, string][] = [[t.quand, quand], [t.ch, CH[r.ch] || r.ch], [t.pers, String(r.n)]];
  if (r.temp && quoi !== "annulation") lignes.push([t.sauna, r.temp === "non" ? t.sansSauna : r.temp + " °C"]);
  const notes = quoi === "annulation" ? [] : [r.supp ? t.supp(r.supp) : "", r.demande150 && !r.supp ? t.dem : ""].filter(Boolean);
  const bouton = quoi === "annulation" ? [t.nouvelle, `${PAGE}?l=${l}`] : [t.lien, lien];
  const text = [t.bonjour(r.nom), "", intro, "", ...lignes.map(([a, b]) => `${a} : ${b}`), ...(notes.length ? ["", ...notes] : []), "", `${bouton[0]} : ${bouton[1]}`, "", t.fin, t.sig, FROM].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#2A211B;max-width:560px;margin:0 auto;font-size:15px;line-height:1.5">
    <p style="text-align:center;margin:0 0 18px"><img src="https://domainelagrange.github.io/gestion-domaine/img/logo-domaine.jpg" alt="Domaine La Grange" width="160" style="border-radius:6px"></p>
    <p>${esc(t.bonjour(r.nom))}</p><p>${esc(intro)}</p>
    <table style="border-collapse:collapse;margin:14px 0;width:100%;background:#F2ECE6;border-radius:10px">${lignes.map(([a, b]) => `<tr><td style="padding:8px 14px;color:#6E6157;width:34%">${esc(a)}</td><td style="padding:8px 14px;font-weight:bold">${esc(b)}</td></tr>`).join("")}</table>
    ${notes.map((n) => `<p>${esc(n)}</p>`).join("")}
    <p style="text-align:center;margin:22px 0"><a href="${esc(bouton[1])}" style="background:#8A5F42;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;display:inline-block">${esc(bouton[0])}</a></p>
    <p>${esc(t.fin)}<br>${esc(t.sig)}<br><a href="mailto:${FROM}" style="color:#8A5F42">${FROM}</a></p></div>`;
  return { from: `Domaine La Grange <${SENDER}>`, replyTo: FROM, to: r.email, subject: sujet, text, html };
}
/* récapitulatif pour l'équipe (en français) */
function mailEquipe(r: R, quoi: "confirmation" | "annulation" | "rappel") {
  const jour = new Date(r.date + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const lignes: [string, string][] = [["Quand", `${jour}, ${r.h1.replace(":", "h")}–${r.h2.replace(":", "h")}`], ["Chambre", CH[r.ch] || r.ch], ["Client", r.nom],
    ["Personnes", String(r.n)], ["Téléphone", r.tel || "—"], ["Mail", r.email || "—"], ["Sauna", r.temp === "non" ? "pas de sauna" : (r.temp || "—") + " °C"]];
  if (r.demande150 && !r.supp) lignes.push(["Demande", "souhaite 2 h 30 : à confirmer (« Passer en 2 h 30 » dans l'appli)"]);
  if (r.supp) lignes.push(["Supplément 2 h 30", `${r.supp} €, à encaisser sur place`]);
  if (r.note) lignes.push(["Petit mot", r.note]);
  const sujet = quoi === "rappel" ? `Rappel espace détente · aujourd'hui ${r.h1.replace(":", "h")} · ${CH[r.ch] || r.ch}` : (quoi === "confirmation" ? "Nouvelle réservation espace détente" : "Annulation par le client · espace détente") + ` · ${jour} ${r.h1.replace(":", "h")} · ${CH[r.ch] || r.ch}`;
  const app = "https://domainelagrange.github.io/gestion-domaine/#dayspa";
  return { from: `Domaine La Grange <${SENDER}>`, to: quoi === "rappel" ? EQUIPE_RAPPEL : EQUIPE, replyTo: r.email || undefined, subject: sujet,
    text: [...lignes.map(([a, b]) => `${a} : ${b}`), "", `Ouvrir le calendrier : ${app}`].join("\n"),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#2A211B"><table style="border-collapse:collapse">${lignes.map(([a, b]) => `<tr><td style="padding:4px 14px 4px 0;color:#6E6157">${esc(a)}</td><td style="padding:4px 0;font-weight:bold">${esc(b)}</td></tr>`).join("")}</table><p><a href="${app}" style="color:#8A5F42">Ouvrir le calendrier</a></p></div>` };
}
/* rappel à l'équipe : on note le créneau rappelé (et non l'heure d'envoi), pour qu'un créneau déplacé soit rappelé à nouveau */
const creneau = (r: R) => `${r.date}T${r.h1}`;
async function rappelEquipe(id: string, r: R) {
  await smtp.sendMail(mailEquipe(r, "rappel"));
  const { data } = await sb.from("records").select("data").eq("id", id).single();
  if (data) await sb.from("records").update({ data: { ...data.data, rappelEquipe: creneau(r) } }).eq("id", id);
}
/* compte rendu du serveur SMTP (renvoyé à la base, visible dans net._http_response) */
const trace: string[] = [];
const resume = (i: { accepted?: unknown[]; rejected?: unknown[]; response?: string }) => JSON.stringify({ ok: i.accepted?.length || 0, refus: i.rejected?.length || 0, rep: i.response });
async function envoyer(id: string, r: R, quoi: "confirmation" | "modification" | "annulation" | "rappel") {
  if (quoi === "confirmation" || (quoi === "annulation" && r.annulePar === "client")) {
    try { trace.push("équipe " + resume(await smtp.sendMail(mailEquipe(r, quoi)))); } catch (e) { trace.push("équipe ERREUR " + (e as Error).message); }
  }
  if (!r.email) return false;
  trace.push("client " + resume(await smtp.sendMail(mail(r, quoi))));
  const champ = quoi === "rappel" ? "rappelLe" : quoi === "confirmation" ? "mailConfLe" : quoi === "modification" ? "mailModifLe" : "mailAnnulLe";
  const { data } = await sb.from("records").select("data").eq("id", id).single();
  if (data) await sb.from("records").update({ data: { ...data.data, [champ]: nowParis().stamp } }).eq("id", id);
  return true;
}

Deno.serve(async (req) => {
  const { data: k } = await sb.rpc("push_config");
  if (req.method !== "POST" || !k?.push_key || req.headers.get("x-push-key") !== k.push_key) return new Response("refusé", { status: 403 });
  const { quoi, id } = await req.json();
  try {
    if (quoi === "rappels") {
      const n = nowParis(), sent: string[] = [], equipe: string[] = [];
      const { data } = await sb.from("records").select("id,data").eq("col", "spa_creneaux").eq("data->>type", "client").eq("data->>date", n.date);
      for (const row of data || []) {
        const r = row.data as R, dans = mn(r.h1) - n.min;
        if (r.statut === "annule" || dans < 0) continue;
        if (dans <= RAPPEL_EQUIPE_MIN && r.rappelEquipe !== creneau(r)) {
          try { await rappelEquipe(row.id, r); equipe.push(row.id); } catch (e) { console.error("rappel équipe", row.id, (e as Error).message); }
        }
        if (r.rappelLe || dans > RAPPEL_MIN) continue;
        try { if (await envoyer(row.id, r, "rappel")) sent.push(row.id); } catch (e) { console.error("rappel", row.id, (e as Error).message); }
      }
      return Response.json({ sent, equipe });
    }
    const { data } = await sb.from("records").select("data").eq("id", id).eq("col", "spa_creneaux").single();
    if (!data || !["confirmation", "modification", "annulation"].includes(quoi)) return new Response("rien");
    trace.length = 0;
    const sent = await envoyer(id, data.data as R, quoi);
    console.log(quoi, id, trace.join(" | "));
    return Response.json({ sent, trace });
  } catch (e) {
    console.error(quoi, id, (e as Error).message);
    return Response.json({ erreur: (e as Error).message, trace }, { status: 500 });
  }
});
