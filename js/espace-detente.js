/* Page publique : réservation de l'espace détente de L'Inspiration par les clients des chambres.
   espace-detente.html (lien fixe du livret d'accueil) ; espace-detente.html?t=<jeton> = la réservation d'un client (voir, annuler).
   Pas de compte : fonctions supabase/espace-detente.sql (spa_dispo, spa_reserver, spa_lire, spa_annuler).
   espace-detente.html?apercu affiche un exemple sans rien enregistrer. */
import { CONFIG } from "./config.js";
import { CRENEAUX, PAS, MAX_PERS, CHAMBRES, hm, mn } from "./spa/creneaux.js";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const qs = new URLSearchParams(location.search);
const APERCU = qs.has("apercu"), TOKEN = qs.get("t") || "";
const LS = "lagrange-espace-detente";
const JOURS = 60;
const CODES = ["fr", "de", "en", "it", "es", "nl"];   // aussi dans mail-spa et spa_reserver (SQL)
let L = CODES.includes(qs.get("l")) ? qs.get("l") : null;
let sb = null, dispo = {}, R = { duree: 60, n: 2, temp: "" }, jour = null, err = {}, mine = [];

const T = {
  fr: {
    titre: "Espace détente", sous: "L'Inspiration · sauna et spa privatisés",
    intro: "Réservez un moment rien que pour vous dans l'espace détente de L'Inspiration. L'espace est privatisé pour votre chambre pendant votre créneau.",
    regles: ["Créneau d'1 h, compris dans votre séjour.", "Envie de plus ? 2 h 30 possible sur demande, selon disponibilité (supplément de 20 € par personne, à régler sur place).", "Une réservation par chambre et par jour, jusqu'à 1 h avant le créneau."],
    jour: "Choisissez le jour", duree: "Durée", d60: "1 h", d60s: "compris", d150q: "Je souhaiterais 2 h 30 (supplément 20 € / pers.), selon disponibilité", d150n: "Nous vous confirmons au plus vite si c'est possible. Votre créneau d'1 h reste réservé dans tous les cas.",
    mailEnv: "Un e-mail de confirmation vous a été envoyé, avec un rappel 30 minutes avant.",
    heure: "Choisissez l'heure", aucun: "Plus de créneau libre ce jour-là. Essayez un autre jour.", aucun150: "Pas de créneau de 2 h 30 libre ce jour-là. Essayez 1 h ou un autre jour.",
    libres: n => n ? `${n} libre${n > 1 ? "s" : ""}` : "complet", vous: "Vos coordonnées",
    ch: "Votre chambre", choisir: "Choisir…", nom: "Nom", email: "E-mail", tel: "Téléphone", n: "Nombre de personnes",
    temp: "Température souhaitée pour le sauna", guide: [["65–70 °C", "première expérience ou personne peu habituée"], ["80 °C", "pratique occasionnelle"], ["90 °C", "habitué du sauna"]], sans: "Pas de sauna",
    note: "Un petit mot (facultatif)", supp: "Supplément à régler sur place", reserver: "Réserver", envoi: "Réservation…",
    oblig: "À remplir", choisirH: "Choisissez une heure.",
    e_pris: "Désolé, ce créneau vient d'être réservé. Choisissez-en un autre.", e_chambre: "Votre chambre a déjà une réservation ce jour-là. Pour la changer, annulez-la d'abord (lien ci-dessous ou dans votre confirmation).",
    e_delai: "Ce créneau n'est plus réservable (au plus tard 1 h avant).", e_autre: "La réservation n'a pas pu être enregistrée. Réessayez ou contactez-nous.",
    merci: "C'est réservé !", merci2: "Nous préparons l'espace détente pour vous.", garder: "Gardez ce lien pour retrouver ou annuler votre réservation :",
    vos: "Vos réservations", annuler: "Annuler", annulerOk: "Confirmer l'annulation", annulee: "Réservation annulée.", passee: "Créneau passé.",
    nouvelle: "Réserver un autre créneau", invalide: "Ce lien de réservation n'est pas valable.", erreur: "La page n'a pas pu se charger. Vérifiez votre connexion et réessayez.",
    contact: "Une question ? Contactez-nous : contact@la-grange.alsace", pers: "pers.", le: "le", de: "de", a: "à",
    apercu: "Aperçu : rien n'est enregistré."
  },
  de: {
    titre: "Wellnessbereich", sous: "L'Inspiration · Sauna und Whirlpool privat",
    intro: "Reservieren Sie einen Moment nur für sich im Wellnessbereich von L'Inspiration. Während Ihrer Zeit ist der Bereich ausschließlich für Ihr Zimmer reserviert.",
    regles: ["1 Stunde, im Aufenthalt inbegriffen.", "Lust auf mehr? 2 ½ Stunden auf Anfrage, je nach Verfügbarkeit (Aufpreis 20 € pro Person, vor Ort zu zahlen).", "Eine Reservierung pro Zimmer und Tag, bis spätestens 1 Stunde vorher."],
    jour: "Wählen Sie den Tag", duree: "Dauer", d60: "1 Std.", d60s: "inklusive", d150q: "Ich hätte gern 2 ½ Stunden (Aufpreis 20 € / Pers.), je nach Verfügbarkeit", d150n: "Wir bestätigen Ihnen so bald wie möglich, ob es frei ist. Ihre 1 Stunde bleibt auf jeden Fall reserviert.",
    mailEnv: "Sie haben eine Bestätigung per E-Mail erhalten, mit einer Erinnerung 30 Minuten vorher.",
    heure: "Wählen Sie die Uhrzeit", aucun: "An diesem Tag ist nichts mehr frei. Bitte wählen Sie einen anderen Tag.", aucun150: "An diesem Tag sind keine 2 ½ Stunden frei. Wählen Sie 1 Std. oder einen anderen Tag.",
    libres: n => n ? `${n} frei` : "ausgebucht", vous: "Ihre Angaben",
    ch: "Ihr Zimmer", choisir: "Bitte wählen…", nom: "Name", email: "E-Mail", tel: "Telefon", n: "Anzahl Personen",
    temp: "Gewünschte Saunatemperatur", guide: [["65–70 °C", "erstes Mal oder wenig Erfahrung"], ["80 °C", "gelegentlich"], ["90 °C", "Sauna-Kenner"]], sans: "Keine Sauna",
    note: "Eine Nachricht (optional)", supp: "Aufpreis vor Ort zu zahlen", reserver: "Reservieren", envoi: "Reservierung…",
    oblig: "Pflichtfeld", choisirH: "Bitte wählen Sie eine Uhrzeit.",
    e_pris: "Leider wurde diese Zeit gerade reserviert. Bitte wählen Sie eine andere.", e_chambre: "Ihr Zimmer hat an diesem Tag bereits eine Reservierung. Um sie zu ändern, stornieren Sie sie zuerst (Link unten oder in Ihrer Bestätigung).",
    e_delai: "Diese Zeit kann nicht mehr reserviert werden (spätestens 1 Stunde vorher).", e_autre: "Die Reservierung konnte nicht gespeichert werden. Bitte erneut versuchen oder uns kontaktieren.",
    merci: "Reserviert!", merci2: "Wir bereiten den Wellnessbereich für Sie vor.", garder: "Bewahren Sie diesen Link auf, um Ihre Reservierung wiederzufinden oder zu stornieren:",
    vos: "Ihre Reservierungen", annuler: "Stornieren", annulerOk: "Stornierung bestätigen", annulee: "Reservierung storniert.", passee: "Termin vorbei.",
    nouvelle: "Weitere Zeit reservieren", invalide: "Dieser Reservierungslink ist ungültig.", erreur: "Die Seite konnte nicht geladen werden. Bitte prüfen Sie Ihre Verbindung.",
    contact: "Fragen? Kontakt: contact@la-grange.alsace", pers: "Pers.", le: "am", de: "von", a: "bis",
    apercu: "Vorschau: es wird nichts gespeichert."
  },
  en: {
    titre: "Relaxation area", sous: "L'Inspiration · private sauna and hot tub",
    intro: "Book some time just for you in the relaxation area of L'Inspiration. The area is private to your room during your slot.",
    regles: ["1-hour slot, included in your stay.", "Fancy longer? 2½ hours on request, subject to availability (€20 extra per person, payable on site).", "One booking per room per day, up to 1 hour before the slot."],
    jour: "Choose the day", duree: "Duration", d60: "1 hour", d60s: "included", d150q: "I would like 2½ hours (€20 extra / person), subject to availability", d150n: "We'll confirm as soon as possible. Your 1-hour slot stays booked either way.",
    mailEnv: "A confirmation email has been sent to you, with a reminder 30 minutes before.",
    heure: "Choose the time", aucun: "No free slot left that day. Please try another day.", aucun150: "No 2½-hour slot free that day. Try 1 hour or another day.",
    libres: n => n ? `${n} free` : "full", vous: "Your details",
    ch: "Your room", choisir: "Choose…", nom: "Name", email: "Email", tel: "Phone", n: "Number of people",
    temp: "Preferred sauna temperature", guide: [["65–70 °C", "first time or not used to it"], ["80 °C", "occasional"], ["90 °C", "sauna regular"]], sans: "No sauna",
    note: "A note (optional)", supp: "Extra charge payable on site", reserver: "Book", envoi: "Booking…",
    oblig: "Required", choisirH: "Please choose a time.",
    e_pris: "Sorry, this slot has just been booked. Please choose another one.", e_chambre: "Your room already has a booking that day. To change it, cancel it first (link below or in your confirmation).",
    e_delai: "This slot can no longer be booked (1 hour notice at the latest).", e_autre: "The booking could not be saved. Please try again or contact us.",
    merci: "You're booked!", merci2: "We'll get the relaxation area ready for you.", garder: "Keep this link to find or cancel your booking:",
    vos: "Your bookings", annuler: "Cancel", annulerOk: "Confirm cancellation", annulee: "Booking cancelled.", passee: "Slot over.",
    nouvelle: "Book another slot", invalide: "This booking link is not valid.", erreur: "The page could not load. Please check your connection and try again.",
    contact: "Any question? Contact us: contact@la-grange.alsace", pers: "people", le: "on", de: "from", a: "to",
    apercu: "Preview: nothing is saved."
  },
  it: {
    titre: "Area relax", sous: "L'Inspiration · sauna e vasca idromassaggio privati",
    intro: "Prenotate un momento tutto per voi nell'area relax de L'Inspiration. Durante la vostra fascia oraria l'area è riservata esclusivamente alla vostra camera.",
    regles: ["Fascia di 1 ora, inclusa nel soggiorno.", "Desiderate di più? 2 ore e 30 su richiesta, secondo disponibilità (supplemento di 20 € a persona, da pagare in loco).", "Una prenotazione per camera al giorno, fino a 1 ora prima dell'inizio."],
    jour: "Scegliete il giorno", duree: "Durata", d60: "1 ora", d60s: "inclusa", d150q: "Vorrei 2 ore e 30 (supplemento 20 € / persona), secondo disponibilità", d150n: "Vi confermeremo al più presto se è possibile. La vostra fascia di 1 ora resta comunque prenotata.",
    mailEnv: "Vi abbiamo inviato un'e-mail di conferma; riceverete un promemoria 30 minuti prima.",
    heure: "Scegliete l'orario", aucun: "Nessuna fascia libera in questo giorno. Provate un altro giorno.", aucun150: "Nessuna fascia di 2 ore e 30 libera in questo giorno. Provate 1 ora o un altro giorno.",
    libres: n => n ? `${n} ${n > 1 ? "liberi" : "libero"}` : "completo", vous: "I vostri dati",
    ch: "La vostra camera", choisir: "Scegliete…", nom: "Nome e cognome", email: "E-mail", tel: "Telefono", n: "Numero di persone",
    temp: "Temperatura desiderata per la sauna", guide: [["65–70 °C", "prima esperienza o poca abitudine"], ["80 °C", "uso occasionale"], ["90 °C", "abituati alla sauna"]], sans: "Niente sauna",
    note: "Un messaggio (facoltativo)", supp: "Supplemento da pagare in loco", reserver: "Prenota", envoi: "Prenotazione in corso…",
    oblig: "Campo obbligatorio", choisirH: "Scegliete un orario.",
    e_pris: "Spiacenti, questa fascia è appena stata prenotata. Sceglietene un'altra.", e_chambre: "La vostra camera ha già una prenotazione in questo giorno. Per modificarla, annullatela prima (link qui sotto o nella conferma).",
    e_delai: "Questa fascia non è più prenotabile (al più tardi 1 ora prima).", e_autre: "Non è stato possibile registrare la prenotazione. Riprovate o contattateci.",
    merci: "Prenotazione confermata!", merci2: "Prepariamo l'area relax per voi.", garder: "Conservate questo link per ritrovare o annullare la prenotazione:",
    vos: "Le vostre prenotazioni", annuler: "Annulla la prenotazione", annulerOk: "Conferma l'annullamento", annulee: "Prenotazione annullata.", passee: "Fascia oraria passata.",
    nouvelle: "Prenota un'altra fascia", invalide: "Questo link di prenotazione non è valido.", erreur: "Impossibile caricare la pagina. Verificate la connessione e riprovate.",
    contact: "Domande? Contattateci: contact@la-grange.alsace", pers: "pers.", le: "il", de: "dalle", a: "alle",
    apercu: "Anteprima: non viene salvato nulla."
  },
  es: {
    titre: "Zona de relajación", sous: "L'Inspiration · sauna y jacuzzi privados",
    intro: "Reserve un momento solo para usted en la zona de relajación de L'Inspiration. Durante su turno, el espacio es de uso exclusivo para su habitación.",
    regles: ["Turno de 1 hora, incluido en su estancia.", "¿Le apetece más? 2 horas y media previa solicitud, según disponibilidad (suplemento de 20 € por persona, a pagar en el establecimiento).", "Una reserva por habitación y día, hasta 1 hora antes del turno."],
    jour: "Elija el día", duree: "Duración", d60: "1 hora", d60s: "incluida", d150q: "Me gustaría 2 horas y media (suplemento 20 € / persona), según disponibilidad", d150n: "Le confirmaremos lo antes posible si está disponible. En cualquier caso, su turno de 1 hora queda reservado.",
    mailEnv: "Le hemos enviado un correo de confirmación; recibirá un recordatorio 30 minutos antes.",
    heure: "Elija la hora", aucun: "No quedan turnos libres ese día. Pruebe con otro día.", aucun150: "No hay turnos de 2 horas y media libres ese día. Pruebe con 1 hora u otro día.",
    libres: n => n ? `${n} libre${n > 1 ? "s" : ""}` : "completo", vous: "Sus datos",
    ch: "Su habitación", choisir: "Elija…", nom: "Nombre y apellidos", email: "Correo electrónico", tel: "Teléfono", n: "Número de personas",
    temp: "Temperatura deseada para la sauna", guide: [["65–70 °C", "primera vez o poca costumbre"], ["80 °C", "uso ocasional"], ["90 °C", "habituales de la sauna"]], sans: "Sin sauna",
    note: "Un mensaje (opcional)", supp: "Suplemento a pagar en el establecimiento", reserver: "Reservar", envoi: "Reservando…",
    oblig: "Campo obligatorio", choisirH: "Elija una hora.",
    e_pris: "Lo sentimos, este turno acaba de ser reservado. Elija otro.", e_chambre: "Su habitación ya tiene una reserva ese día. Para cambiarla, cancélela primero (enlace más abajo o en su confirmación).",
    e_delai: "Este turno ya no se puede reservar (como máximo 1 hora antes).", e_autre: "No se ha podido guardar la reserva. Inténtelo de nuevo o contáctenos.",
    merci: "¡Reserva confirmada!", merci2: "Preparamos la zona de relajación para usted.", garder: "Guarde este enlace para consultar o cancelar su reserva:",
    vos: "Sus reservas", annuler: "Cancelar la reserva", annulerOk: "Confirmar la cancelación", annulee: "Reserva cancelada.", passee: "Turno pasado.",
    nouvelle: "Reservar otro turno", invalide: "Este enlace de reserva no es válido.", erreur: "No se ha podido cargar la página. Compruebe su conexión e inténtelo de nuevo.",
    contact: "¿Alguna pregunta? Contáctenos: contact@la-grange.alsace", pers: "pers.", le: "el", de: "de", a: "a",
    apercu: "Vista previa: no se guarda nada."
  },
  nl: {
    titre: "Wellnessruimte", sous: "L'Inspiration · privésauna en bubbelbad",
    intro: "Reserveer een moment helemaal voor uzelf in de wellnessruimte van L'Inspiration. Tijdens uw tijdslot is de ruimte uitsluitend voor uw kamer gereserveerd.",
    regles: ["Tijdslot van 1 uur, inbegrepen bij uw verblijf.", "Liever langer? 2,5 uur op aanvraag, afhankelijk van beschikbaarheid (toeslag van € 20 per persoon, ter plaatse te betalen).", "Eén reservering per kamer per dag, tot uiterlijk 1 uur van tevoren."],
    jour: "Kies de dag", duree: "Duur", d60: "1 uur", d60s: "inbegrepen", d150q: "Ik wil graag 2,5 uur (toeslag € 20 / persoon), afhankelijk van beschikbaarheid", d150n: "We laten u zo snel mogelijk weten of het kan. Uw tijdslot van 1 uur blijft in elk geval gereserveerd.",
    mailEnv: "We hebben u een bevestiging per e-mail gestuurd; 30 minuten van tevoren krijgt u een herinnering.",
    heure: "Kies de tijd", aucun: "Op deze dag is niets meer vrij. Probeer een andere dag.", aucun150: "Op deze dag is geen 2,5 uur vrij. Probeer 1 uur of een andere dag.",
    libres: n => n ? `${n} vrij` : "vol", vous: "Uw gegevens",
    ch: "Uw kamer", choisir: "Kies…", nom: "Naam", email: "E-mail", tel: "Telefoon", n: "Aantal personen",
    temp: "Gewenste saunatemperatuur", guide: [["65–70 °C", "eerste keer of weinig ervaring"], ["80 °C", "af en toe"], ["90 °C", "ervaren saunaganger"]], sans: "Geen sauna",
    note: "Een berichtje (optioneel)", supp: "Toeslag ter plaatse te betalen", reserver: "Reserveren", envoi: "Bezig met reserveren…",
    oblig: "Verplicht veld", choisirH: "Kies een tijd.",
    e_pris: "Helaas is dit tijdslot net gereserveerd. Kies een ander tijdslot.", e_chambre: "Uw kamer heeft op deze dag al een reservering. Wilt u deze wijzigen, annuleer ze dan eerst (link hieronder of in uw bevestiging).",
    e_delai: "Dit tijdslot kan niet meer worden gereserveerd (uiterlijk 1 uur van tevoren).", e_autre: "De reservering kon niet worden opgeslagen. Probeer het opnieuw of neem contact met ons op.",
    merci: "Gereserveerd!", merci2: "We maken de wellnessruimte voor u klaar.", garder: "Bewaar deze link om uw reservering terug te vinden of te annuleren:",
    vos: "Uw reserveringen", annuler: "Annuleren", annulerOk: "Annulering bevestigen", annulee: "Reservering geannuleerd.", passee: "Tijdslot voorbij.",
    nouvelle: "Nog een tijdslot reserveren", invalide: "Deze reserveringslink is niet geldig.", erreur: "De pagina kon niet worden geladen. Controleer uw verbinding en probeer het opnieuw.",
    contact: "Vragen? Neem contact op: contact@la-grange.alsace", pers: "pers.", le: "op", de: "van", a: "tot",
    apercu: "Voorbeeld: er wordt niets opgeslagen."
  }
};
const LANGS = CODES.map(c => [c, c.toUpperCase()]);
const t = k => T[L][k];
const loc = () => ({ fr: "fr-FR", de: "de-DE", en: "en-GB", it: "it-IT", es: "es-ES", nl: "nl-NL" }[L]);
const langNav = () => { const n = (navigator.language || "fr").slice(0, 2); return CODES.includes(n) ? n : "en"; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const dateL = s => new Date(s + "T12:00:00").toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" });
const heure = h => L === "fr" ? h.replace(":", "h") : L === "de" ? h + " Uhr" : h;
const plage = r => `${heure(r.h1)} – ${heure(r.h2)}`;
const lien = tok => `${location.origin}${location.pathname}?t=${tok}&l=${L}`;
const nomCh = id => (CHAMBRES.find(c => c[0] === id) || [, id])[1];

/* créneaux de départ possibles pour la durée choisie */
function departs(d) {
  const libres = new Set(dispo[d] || []);
  return CRENEAUX.map(hm).filter(h => libres.has(h) && (R.duree === 60 || libres.has(hm(mn(h) + PAS))));
}

async function start() {
  L = L || langNav();
  mine = (() => { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch (e) { return []; } })();
  if (APERCU) {
    for (let i = 0; i < 20; i++) dispo[plus(i)] = CRENEAUX.map(hm).filter((h, k) => i === 0 ? k > 6 : (k + i) % 4 !== 1);
  } else {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
      sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
      if (TOKEN) return voir(TOKEN);
      await charger();
    } catch (e) { console.error(e); return fatal("erreur"); }
  }
  jour = Object.keys(dispo).sort().find(d => departs(d).length) || plus(0);
  draw();
  mesResas();
}
async function charger() {
  const { data, error } = await sb.rpc("spa_dispo", { d1: plus(0), d2: plus(JOURS) });
  if (error) throw error;
  dispo = data || {};
}

function head() {
  return `<div class="fc-top"><img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">
    <div class="langs" role="group" aria-label="Langue / Sprache / Language">${LANGS.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${k === L}" lang="${k}">${n}</button>`).join("")}</div></div>`;
}
function bindLangs(redraw) {
  document.documentElement.lang = L;
  document.querySelectorAll(".langs button").forEach(b => b.onclick = () => { collect(); L = b.dataset.l; redraw(); });
}
function fatal(k) {
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("titre"))}</div><p class="muted">${esc(t(k))}</p><p class="muted small">${esc(t("contact"))}</p></div>`;
  bindLangs(() => fatal(k));
}
const hero = () => `<header class="hero"><img class="hero-img" src="img/photo-relaxation.jpg" alt="" onerror="this.remove()"><div class="hero-t"><h1>${esc(t("titre"))}</h1><p>${esc(t("sous"))}</p></div></header>`;

function draw() {
  const jours = Array.from({ length: JOURS + 1 }, (_, i) => plus(i)).filter(d => APERCU ? dispo[d] : true);
  const libres = departs(jour);
  const opt = (v, cur, lab) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(lab)}</option>`;
  const fe = k => err[k] ? ` class="f invalid"` : ` class="f"`;
  $("#fc").innerHTML = head() + hero()
    + (APERCU ? `<p class="note info" style="margin-top:14px">${esc(t("apercu"))}</p>` : "")
    + `<div class="intro"><p style="margin:0">${esc(t("intro"))}</p><ul>${t("regles").map(r => `<li>${esc(r)}</li>`).join("")}</ul></div>
    <div id="mine"></div>
    <form id="f" novalidate>
    <section class="card"><h2>${esc(t("jour"))}</h2>
      <div class="jours" id="jours">${jours.map(d => { const n = departs(d).length, x = new Date(d + "T12:00:00");
        return `<button type="button" data-d="${d}" aria-pressed="${d === jour}" class="${n ? "" : "full"}"><span class="w">${esc(x.toLocaleDateString(loc(), { weekday: "short" }).replace(".", ""))}</span><span class="n">${x.getDate()}</span><span class="m">${esc(x.toLocaleDateString(loc(), { month: "short" }).replace(".", ""))}</span><span class="c">${esc(t("libres")(n))}</span></button>`; }).join("")}</div>
    </section>
    <section class="card${err.h1 ? " invalid" : ""}" id="secH"><h2>${esc(t("heure"))} <span class="muted small" style="font-weight:500">· ${esc(dateL(jour))}</span></h2>
      ${libres.length ? `<div class="slots">${libres.map(h => { const e = hm(mn(h) + R.duree); return `<button type="button" data-h="${h}" aria-pressed="${h === R.h1}">${esc(heure(h))} – ${esc(heure(e))}</button>`; }).join("")}</div>`
        : `<p class="muted" style="margin:0">${esc(t(R.duree === 150 && (dispo[jour] || []).length ? "aucun150" : "aucun"))}</p>`}
      ${err.h1 ? `<p class="err" style="margin:0">${esc(err.h1)}</p>` : ""}
    </section>
    <section class="card"><h2>${esc(t("vous"))}</h2>
      <div class="grid2">
        <label${fe("ch")}>${esc(t("ch"))}<select id="ch"><option value="">${esc(t("choisir"))}</option>${CHAMBRES.map(([id, n]) => opt(id, R.ch, n)).join("")}</select></label>
        <label${fe("n")}>${esc(t("n"))}<select id="n">${Array.from({ length: MAX_PERS }, (_, i) => opt(String(i + 1), String(R.n), String(i + 1))).join("")}</select></label>
        <label${fe("nom")}>${esc(t("nom"))}<input type="text" id="nom" autocomplete="name" value="${esc(R.nom || "")}"></label>
        <label${fe("tel")}>${esc(t("tel"))}<input type="tel" id="tel" autocomplete="tel" value="${esc(R.tel || "")}"></label>
        <label${fe("email")} style="grid-column:1/-1">${esc(t("email"))}<input type="email" id="email" autocomplete="email" value="${esc(R.email || "")}"></label>
      </div>
      <div class="temps${err.temp ? " invalid" : ""}"><div style="font-weight:600;font-size:14px">${esc(t("temp"))}</div>
        <div class="yn">${["65", "70", "80", "90"].map(v => `<label><input type="radio" name="temp" value="${v}" ${R.temp === v ? "checked" : ""}> ${v} °C</label>`).join("")}<label><input type="radio" name="temp" value="non" ${R.temp === "non" ? "checked" : ""}> ${esc(t("sans"))}</label></div>
        <div class="g">${t("guide").map(([a, b]) => `<b>${esc(a)}</b> : ${esc(b)}`).join(" · ")}</div>
        ${err.temp ? `<p class="err" style="margin:0">${esc(t("oblig"))}</p>` : ""}</div>
      <label class="f">${esc(t("note"))}<input type="text" id="note" maxlength="300" value="${esc(R.note || "")}"></label>
      <label class="check" style="align-items:flex-start"><input type="checkbox" id="d150" ${R.demande150 ? "checked" : ""}> <span>${esc(t("d150q"))}${R.demande150 ? `<br><span class="muted small">${esc(t("d150n"))}</span>` : ""}</span></label>
    </section>
    ${err.gen ? `<p class="err" style="margin-top:14px">${esc(err.gen)}</p>` : ""}
    <button class="btn send" type="submit">${esc(t("reserver"))}</button>
    </form>
    <p class="foot">${esc(t("contact"))}</p>`;
  bindLangs(() => { draw(); mesResas(); });
  const sel = $("#jours [aria-pressed=true]"); if (sel) sel.scrollIntoView({ block: "nearest", inline: "center" });
  $("#jours").onclick = e => { const b = e.target.closest("button[data-d]"); if (!b) return; collect(); jour = b.dataset.d; R.h1 = null; delete err.h1; draw(); mesResas(); };
  document.querySelectorAll(".slots button").forEach(b => b.onclick = () => { collect(); R.h1 = b.dataset.h; delete err.h1; draw(); mesResas(); });
  $("#d150").onchange = () => { collect(); draw(); mesResas(); };
  $("#f").onsubmit = envoyer;
}
function collect() {
  if (!$("#f")) return;
  R.ch = $("#ch").value; R.n = +$("#n").value; R.nom = $("#nom").value.trim(); R.tel = $("#tel").value.trim(); R.email = $("#email").value.trim(); R.note = $("#note").value.trim(); R.demande150 = $("#d150").checked;
  R.temp = document.querySelector("input[name=temp]:checked")?.value || "";
}

async function envoyer(e) {
  e.preventDefault(); collect(); err = {};
  if (!R.h1) err.h1 = t("choisirH");
  if (!R.ch) err.ch = 1; if (R.nom.length < 2) err.nom = 1; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(R.email)) err.email = 1;
  if (R.tel.replace(/\D/g, "").length < 6) err.tel = 1; if (!R.temp) err.temp = 1;
  if (Object.keys(err).length) { draw(); mesResas(); document.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  const btn = $(".send"); btn.disabled = true; btn.textContent = t("envoi");
  const C = { date: jour, h1: R.h1, duree: R.duree, ch: R.ch, nom: R.nom, email: R.email, tel: R.tel, n: R.n, temp: R.temp, note: R.note, demande150: !!R.demande150 };
  let res;
  if (APERCU) res = { ok: true, token: "apercu" };
  else {
    try { const { data, error } = await sb.rpc("spa_reserver", { r: C, l: L }); if (error) throw error; res = data; }
    catch (x) { console.error(x); res = { ok: false, err: "autre" }; }
  }
  if (!res?.ok) {
    err.gen = t("e_" + (["pris", "chambre", "delai"].includes(res?.err) ? res.err : "autre"));
    if (res?.err === "pris" || res?.err === "delai") { R.h1 = null; try { await charger(); } catch (x) { } }
    draw(); mesResas(); return;
  }
  const r = { token: res.token, date: jour, h1: R.h1, h2: hm(mn(R.h1) + R.duree), ch: R.ch };
  if (!APERCU) { mine = [r, ...mine.filter(m => m.token !== r.token)].slice(0, 10); try { localStorage.setItem(LS, JSON.stringify(mine)); } catch (x) { } }
  merci(r);
}
function merci(r) {
  const u = lien(r.token);
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("merci"))}</div>
    <p style="font-size:17px;font-weight:600;margin:6px 0">${esc(dateL(r.date))}<br>${esc(plage(r))}</p>
    <p class="muted">${esc(nomCh(r.ch))} · ${R.n} ${esc(t("pers"))}</p>
    ${R.demande150 ? `<p class="muted">${esc(t("d150n"))}</p>` : ""}
    <p class="muted">${esc(t("merci2"))} ${esc(t("mailEnv"))}</p>
    <p class="small" style="margin-top:16px">${esc(t("garder"))}<a class="lien" href="${esc(u)}">${esc(u)}</a></p>
    <button class="btn ghost" type="button" id="again" style="margin-top:14px">${esc(t("nouvelle"))}</button></div><p class="foot">${esc(t("contact"))}</p>`;
  bindLangs(() => merci(r));
  $("#again").onclick = async () => { R.h1 = null; err = {}; if (!APERCU) try { await charger(); } catch (x) { } draw(); mesResas(); };
}

/* réservations faites depuis cet appareil (annulables tant que le créneau n'est pas passé) */
async function mesResas() {
  const box = $("#mine"); if (!box || !sb || !mine.length) return;
  const today = plus(0), list = [];
  for (const m of mine.filter(m => m.date >= today)) {
    try { const { data } = await sb.rpc("spa_lire", { t: m.token }); if (data && data.statut !== "annule" && !data.passe) list.push({ ...data, token: m.token }); } catch (e) { }
  }
  if (!list.length || !$("#mine")) return;
  $("#mine").innerHTML = `<section class="card"><h2>${esc(t("vos"))}</h2><div class="mine">${list.map(r => `<div class="it"><span><b>${esc(dateL(r.date))}</b> · ${esc(plage(r))}<br><span class="muted small">${esc(nomCh(r.ch))} · ${r.n} ${esc(t("pers"))}</span></span><a class="btn sm line" href="${esc(lien(r.token))}">${esc(t("annuler"))}…</a></div>`).join("")}</div></section>`;
}

/* lien personnel : voir, annuler */
async function voir(tok, confirmer) {
  let r;
  try { const { data, error } = await sb.rpc("spa_lire", { t: tok }); if (error) throw error; r = data; } catch (e) { console.error(e); return fatal("erreur"); }
  if (!r) return fatal("invalide");
  if (!qs.get("l") && CODES.includes(r.lang)) L = r.lang;
  const etat = r.statut === "annule" ? t("annulee") : r.passe ? t("passee") : "";
  $("#fc").innerHTML = head() + hero() + `<div class="card done" style="margin-top:16px"><div class="big">${esc(dateL(r.date))}</div>
    <p style="font-size:17px;font-weight:600;margin:0 0 6px">${esc(plage(r))}</p>
    <p class="muted">${esc(r.nom)} · ${esc(nomCh(r.ch))} · ${r.n} ${esc(t("pers"))}${r.supp ? ` · ${esc(t("supp"))} : ${r.supp} €` : ""}</p>
    ${etat ? `<p class="note" style="margin-top:12px">${esc(etat)}</p>` : `<button class="btn ${confirmer ? "danger" : "line"}" type="button" id="ann" style="margin-top:14px">${esc(t(confirmer ? "annulerOk" : "annuler"))}</button>`}
    <p style="margin-top:16px"><a class="btn ghost" href="${esc(location.pathname)}?l=${L}">${esc(t("nouvelle"))}</a></p></div><p class="foot">${esc(t("contact"))}</p>`;
  bindLangs(() => voir(tok, confirmer));
  const b = $("#ann");
  if (b) b.onclick = async () => {
    if (!confirmer) return voir(tok, true);
    b.disabled = true;
    try { const { data } = await sb.rpc("spa_annuler", { t: tok }); if (!data) throw new Error("refus"); } catch (e) { console.error(e); }
    voir(tok);
  };
}

start();
