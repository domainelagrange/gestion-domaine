/*
  Calculs du chiffre d'affaires : mêmes règles que le classeur « CA automatisé ».
  Module sans dépendance au navigateur (testable avec Node).

  Une réservation (collection « sejours », id = N° de réservation eviivo) :
    champs de l'export : ent, etab, nomCh, ch, client, arr, dep, ad, enf, canal, statut, montant, resaLe,
                         refAchat, ical, fcb (frais de carte Booking lus dans les notes), com (commission du rapport OTA)
    m  : corrections saisies dans l'appli (jamais écrasées par un import)
    ct : suivi du contrat (gîtes)
    fx : chiffres figés (réservations reprises des anciens tableaux, avant eviivo)
*/

export const DEF_PARAMS = {
  tva: 0.10, tvaSpa: 0.20,
  supp20: "Formule Express, Crémant", supp20Du: "2027-01",  // suppléments de séjour à 20 % (choix d'Amaury), à partir de ce mois comptable
  fraisTpe: 0.0149, fraisLien: 0.025,  // frais SumUp : lecteur de carte, et paiements en ligne (lien, boutique)
  debutEviivo: "2025-01-01",
  taxe: {
    2025: { grange: 2.42, inspiration: 0.88, onirique: 2.42, authentique: 2.42 },
    2026: { grange: 2.42, inspiration: 0.88, onirique: 2.42, authentique: 2.42 }
  },
  ents: [
    { id: "grange", nom: "La Grange", gite: true, ouverture: "2019-06-06" },
    { id: "inspiration", nom: "L'Inspiration", gite: false, chambres: [
      { id: "Auto", nom: "Automobile", ouverture: "2023-06-01" },
      { id: "Train", nom: "Train", ouverture: "2023-06-01" },
      { id: "Textile", nom: "Textile", ouverture: "2023-06-01" },
      { id: "Jouet", nom: "Jouet", ouverture: "2026-12-01" }] },
    { id: "onirique", nom: "L'Onirique", gite: true, ouverture: "2026-12-01" },
    { id: "authentique", nom: "L'Authentique", gite: true, ouverture: "2027-01-01" }   // date à confirmer
  ],
  etabs: {}        // nom d'établissement eviivo -> id de logement, quand il n'est pas reconnu tout seul
};

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
export function mergeParams(over) {
  const out = structuredClone(DEF_PARAMS);
  for (const k in over || {}) {
    if (k === "taxe") { for (const y in over.taxe) out.taxe[y] = { ...(out.taxe[y] || {}), ...over.taxe[y] }; }
    else if (k === "ents" && Array.isArray(over.ents)) { // logements ajoutés depuis l'enregistrement des réglages : on les garde
      const ids = new Set(over.ents.map(e => e.id));
      out.ents = [...over.ents.map(e => { const d = DEF_PARAMS.ents.find(x => x.id === e.id); return d?.chambres && e.chambres ? { ...e, chambres: [...e.chambres, ...d.chambres.filter(c => !e.chambres.some(x => x.id === c.id))] } : e; }), ...DEF_PARAMS.ents.filter(e => !ids.has(e.id))];
    }
    else out[k] = isObj(out[k]) && isObj(over[k]) ? { ...out[k], ...over[k] } : over[k];
  }
  return out;
}

/* ---------- lecture des valeurs ---------- */
const MOIS_FR = { janv: 1, jan: 1, fevr: 2, fev: 2, feb: 2, mars: 3, mar: 3, avr: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, jul: 7, aout: 8, aug: 8, sept: 9, sep: 9, oct: 10, nov: 11, dec: 12 };
export const strip = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const p2 = n => String(n).padStart(2, "0");
export function parseDate(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v) ? null : `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`;
  if (typeof v === "number") { // numéro de série Excel
    if (v < 20000 || v > 80000) return null;
    const d = new Date(Math.round((v - 25569) * 864e5)); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/); if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${p2(m[2])}-${p2(m[1])}`;
  m = strip(s).match(/^(\d{1,2})[- ]([a-z]+)\.?[- ](\d{4})/);
  if (m) { const mo = MOIS_FR[m[2].slice(0, 4)] || MOIS_FR[m[2].slice(0, 3)]; if (mo) return `${m[3]}-${p2(mo)}-${p2(m[1])}`; }
  return null;
}
export function parseDateTime(v) {
  if (v instanceof Date && !isNaN(v)) return `${parseDate(v)}T${p2(v.getHours())}:${p2(v.getMinutes())}:${p2(v.getSeconds())}`;
  if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? null : d.toISOString().slice(0, 19); }
  const s = String(v ?? "").trim(), d = parseDate(s); if (!d) return null;
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return t ? `${d}T${p2(t[1])}:${t[2]}:${t[3] || "00"}` : d + "T00:00:00";
}
export function parseNum(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v).replace(/[\s €]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const x = parseFloat(s); return isNaN(x) ? null : x;
}
export const r2 = x => Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100;

/* ---------- logements, chambres, canaux ---------- */
export function entDe(etab, P) {
  const map = P?.etabs || {}; if (map[etab]) return map[etab];
  const s = strip(etab);
  if (!s) return null;
  if (s.includes("onirique")) return "onirique";
  if (s.includes("authentique")) return "authentique";
  if (s.includes("chambre") || s.includes("inspiration")) return "inspiration";
  if (s.includes("grange")) return "grange";
  return null;
}
export function chambreDe(nomCh) {
  const s = strip(nomCh);
  if (s.includes("automobile")) return "Auto";
  if (s.includes("train")) return "Train";
  if (s.includes("textile")) return "Textile";
  if (s.includes("jouet")) return "Jouet";
  if (s.includes("inspiration") && !s.includes("chambre")) return "Gite"; // gîte entier L'Inspiration
  return "";
}
export function normCanal(src) {
  const s = String(src ?? "").trim();
  if (s === "My Web") return "Site web";
  if (s === "") return "Direct";
  if (s === "Booking.com") return "Booking";
  if (s === "ical1") return "Autre";
  return s;
}
export const CANAUX = ["Site web", "Direct", "Airbnb", "Booking", "Vrbo", "Agoda", "Hotels.com", "Autre"];
export const fraisBookingDesNotes = notes => {
  const m = String(notes ?? "").replace(/[\r\n]/g, " ").match(/Payment charge is EUR ([\d.,]+)/);
  if (!m) return 0; const x = parseNum(m[1]); return x == null ? 0 : r2(x);
};

/* ---------- calcul d'une réservation ---------- */
export const nuitsDe = s => (s.arr && s.dep) ? Math.max(0, Math.round((Date.parse(s.dep) - Date.parse(s.arr)) / 864e5)) : 0;
export function tauxTaxe(P, year, ent) {
  const ys = Object.keys(P.taxe || {}).map(Number).filter(y => y <= year).sort((a, b) => b - a);
  for (const y of ys) { const v = P.taxe[y]?.[ent]; if (v != null && v !== "") return Number(v) || 0; }
  return 0;
}
const num0 = v => { const x = parseNum(v); return x == null ? 0 : x; };
const has = v => v != null && v !== "" && parseNum(v) != null;
export function moisComptable(arr, dep) {
  if (!arr) return null;
  let last = dep ? new Date(Date.parse(dep) - 864e5).toISOString().slice(0, 10) : arr;
  if (last < arr) last = arr;
  return last.slice(0, 4) !== arr.slice(0, 4) ? arr.slice(0, 7) : last.slice(0, 7);
}

/* Renvoie le détail chiffré d'une réservation (montants en €) */
/* Part TTC des suppléments de séjour à 20 % (lus dans le rapport eviivo des suppléments) */
const mots = v => ` ${strip(v).replace(/[^a-z0-9]+/g, " ").trim()} `;
function suppA20(s, P, mois) {
  if (!s.charges?.length || !P.supp20 || String(mois) < P.supp20Du) return 0;
  const noms = P.supp20.split(",").map(mots).filter(x => x.trim());
  return r2(s.charges.reduce((t, x) => { const n = mots(x.nom); return noms.some(k => n.includes(k)) ? t + num0(x.ttc) : t; }, 0));
}
export function calc(s, P) {
  const m = s.m || {};
  if (s.fx) { // réservation reprise d'un ancien tableau : chiffres figés
    const f = s.fx, ad = has(m.ad) ? num0(m.ad) : num0(s.ad), enf = has(m.enf) ? num0(m.enf) : num0(s.enf), nuits = nuitsDe(s) || num0(f.nuits);
    return { type: f.type || "Séjour", montant: num0(f.montant), fraisSite: num0(f.fraisSite), fraisCarte: num0(f.fraisCarte), taxe: num0(f.taxe), tva: num0(f.tva),
      net: num0(f.net), mois: m.mois || f.mois, nuits, pers: num0(f.pers) || ad + enf, nuitees: num0(f.nuitees) || (ad + enf) * nuits, carte: 0, fige: true };
  }
  const montant = r2(num0(s.montant) + num0(m.ajust));
  const statut = s.statut || "";
  const type = statut === "Confirmée" ? "Séjour" : statut === "Annulée" && montant > 0 ? "Pénalité" : statut === "Annulée" && montant < 0 ? "Correction" : "Annulée";
  const nuits = nuitsDe(s);
  const ad = has(m.ad) ? num0(m.ad) : num0(s.ad), enf = has(m.enf) ? num0(m.enf) : num0(s.enf);
  const pers = has(m.pers) ? num0(m.pers) : ad + enf;
  const fraisSite = has(m.fraisSite) ? num0(m.fraisSite) : num0(s.com);
  const fraisCarte = r2((montant === 0 ? 0 : num0(s.fcb)) + num0(m.fraisCarte));
  const taxe = has(m.taxe) ? num0(m.taxe) : (type === "Séjour" ? ad * nuits * tauxTaxe(P, +String(s.arr).slice(0, 4), s.ent) : 0);
  const mois = m.mois || moisComptable(s.arr, s.dep), t20 = type === "Séjour" ? suppA20(s, P, mois) : 0;
  const tva = has(m.tva) ? num0(m.tva) : r2((montant - taxe - t20) * P.tva / (1 + P.tva) + t20 * P.tvaSpa / (1 + P.tvaSpa));
  const net = r2(montant - fraisSite - fraisCarte - taxe - tva);
  return { type, montant, fraisSite, fraisCarte, taxe: r2(taxe), tva, net, mois, nuits, pers, nuitees: pers * nuits };
}

/* Paiements par carte d'une réservation et état du pointage */
export function carteInfo(s, paiementsParResa) {
  const ps = paiementsParResa.get(s.id) || [];
  const carte = r2(ps.reduce((t, p) => t + (Number(p.carte) || 0), 0));
  const type = (ps.find(p => p.typeCarte) || {}).typeCarte || "";
  const v = s.m?.verif;
  const aVerifier = carte > 0 && (v == null || v === "" || (v !== "x" && Math.abs(num0(v) - carte) > 0.005));
  return { carte, type, aVerifier, paiements: ps };
}
/* Frais d'un paiement : p.frais s'il est connu (export SumUp, récap de la banque), sinon taux fixe SumUp. Les paiements « par lecteur de carte » d'eviivo sont donc calculables. Ceux
   « via le système » passent par le TPE virtuel de la banque, au taux variable : il faut son récap mensuel. */
export const parLecteur = p => /lecteur|card (reader|machine)/.test(strip(p.meth));
export const fraisConnus = p => p.frais != null || parLecteur(p);
export const fraisDe = (ps, P) => r2(ps.filter(fraisConnus).reduce((t, p) => t + (p.frais ?? r2((Number(p.carte) || 0) * (P.fraisTpe ?? 0))), 0));
/* Corrections à poser sur une réservation à pointer dont tous les frais sont connus ; null = ne rien toucher.
   Des frais saisis à la main, un pointage ou un remboursement ne sont jamais recalculés (fcAuto = posé par l'appli). */
export function pointageAuto(s, paiementsParResa, P) {
  if (s.fx || !(P.fraisTpe > 0)) return null;
  const k = carteInfo(s, paiementsParResa), ps = k.paiements.filter(p => Number(p.carte)), m = s.m || {};
  if (!ps.length || !(k.aVerifier || m.fcAuto) || !ps.every(p => fraisConnus(p) && Number(p.carte) > 0)) return null;
  if (!m.fcAuto && (has(m.fraisCarte) || has(m.verif))) return null;
  const fraisCarte = k.aVerifier || ps.some(p => p.frais != null) ? fraisDe(ps, P) : m.fraisCarte; // un changement de taux ne touche pas le passé
  return !k.aVerifier && fraisCarte === m.fraisCarte ? null : { ...m, fraisCarte, verif: k.carte, fcAuto: true };
}
export function indexPaiements(paiements) {
  const map = new Map();
  for (const p of paiements) { if (!p.resa) continue; if (!map.has(p.resa)) map.set(p.resa, []); map.get(p.resa).push(p); }
  for (const l of map.values()) l.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return map;
}

/* ---------- agrégats mensuels ---------- */
const zero = () => ({ net: 0, montant: 0, n: 0, nuits: 0, nuitees: 0, fraisSite: 0, fraisCarte: 0, taxe: 0, tva: 0, pers: 0 });
/* Retourne { [ent]: [13 lignes] } pour l'année : index 0..11 = mois, 12 = pénalités d'annulation */
export function parMois(sejours, P, year) {
  const out = {}; const Y = String(year);
  for (const e of P.ents) out[e.id] = Array.from({ length: 13 }, zero);
  for (const s of sejours) {
    if (!out[s.ent]) continue;
    const c = calc(s, P);
    if (!c.mois || c.mois.slice(0, 4) !== Y || c.type === "Annulée") continue;
    const i = c.type === "Pénalité" ? 12 : +c.mois.slice(5, 7) - 1, row = out[s.ent][i];
    row.net += c.net; row.montant += c.montant; row.fraisSite += c.fraisSite; row.fraisCarte += c.fraisCarte; row.taxe += c.taxe; row.tva += c.tva;
    if (c.type !== "Correction") { row.n++; }
    if (c.type === "Séjour") { row.nuits += c.nuits; row.nuitees += c.nuitees; row.pers += c.pers; }
  }
  for (const e in out) out[e].forEach(r => { for (const k in r) r[k] = r2(r[k]); });
  return out;
}

/* Sources des réservations (séjours rangés dans leur mois comptable) */
export function parCanal(sejours, P, year) {
  const Y = String(year), out = {};
  for (const s of sejours) {
    const c = calc(s, P); if (c.type !== "Séjour" || !c.mois || c.mois.slice(0, 4) !== Y) continue;
    const k = s.canal || "Direct"; out[k] ??= {}; out[k][s.ent] ??= { n: 0, net: 0 };
    out[k][s.ent].n++; out[k][s.ent].net += c.net;
  }
  return out;
}

/* ---------- taxe de séjour : présents nuit par nuit ----------
  Pour une période [du, au] (dates incluses, chaque date = la nuit qui commence ce jour-là) et des logements :
  jours = [{ date, ents: { id: { u, ad, enf, taxe } } }] (u = unités louées : une réservation = une chambre ou un gîte), sejours = détail par réservation sur la période. */
/* Les plateformes qui collectent et reversent elles-mêmes la taxe (Airbnb) sont mises à part : exclus = [...] */
export const TAXE_REVERSEE = ["Airbnb"];
export function presencesTaxe(sejours, P, du, au, ents, sansCanaux = TAXE_REVERSEE) {
  const D0 = Date.parse(du), D1 = Date.parse(au), dates = [];
  for (let t = D0; t <= D1; t += 864e5) dates.push(new Date(t).toISOString().slice(0, 10));
  const jours = dates.map(date => ({ date, ents: Object.fromEntries(ents.map(e => [e, { u: 0, ad: 0, enf: 0, taxe: 0 }])) }));
  const det = [], exclus = [];
  for (const s of sejours) {
    if (!ents.includes(s.ent) || !s.arr || !s.dep) continue;
    if (s.fx ? (s.fx.type || "Séjour") !== "Séjour" : s.statut !== "Confirmée") continue;
    if (s.dep <= du || s.arr > au) continue;
    const m = s.m || {}, ad = has(m.ad) ? num0(m.ad) : num0(s.ad), enf = has(m.enf) ? num0(m.enf) : num0(s.enf);
    if (sansCanaux.includes(s.canal)) {
      const n = dates.filter(d => d >= s.arr && d < s.dep).length;
      if (n) exclus.push({ id: s.id, ent: s.ent, ch: s.ch, client: s.client || "", arr: s.arr, dep: s.dep, nuits: n, ad, enf, canal: s.canal });
      continue;
    }
    let n = 0, tx = 0;
    jours.forEach(j => {
      if (j.date < s.arr || j.date >= s.dep) return;
      const t = r2(ad * tauxTaxe(P, +j.date.slice(0, 4), s.ent)), o = j.ents[s.ent];
      o.u++; o.ad += ad; o.enf += enf; o.taxe = r2(o.taxe + t); n++; tx = r2(tx + t);
    });
    if (n) det.push({ id: s.id, ent: s.ent, ch: s.ch, client: s.client || "", arr: s.arr, dep: s.dep, nuits: n, ad, enf, taxe: tx, canal: s.canal || "" });
  }
  det.sort((a, b) => a.arr.localeCompare(b.arr)); exclus.sort((a, b) => a.arr.localeCompare(b.arr));
  return { jours, sejours: det, exclus };
}

/* ---------- CA TTC d'une période (contrôle avec eviivo) ----------
  Séjours confirmés ayant au moins une nuit dans [du, au] (dates incluses).
  prorata = montant × nuits dans la période ÷ nuits du séjour ; arrivee = montant des séjours arrivés dans la période. */
export function caPeriode(sejours, P, du, au, ents) {
  const out = Object.fromEntries(ents.map(e => [e, { n: 0, nuits: 0, prorata: 0, taxeP: 0, nArr: 0, nuitsA: 0, arrivee: 0, taxeA: 0, lignes: [] }]));
  const fin = new Date(Date.parse(au) + 864e5).toISOString().slice(0, 10);
  for (const s of sejours) {
    const o = out[s.ent]; if (!o || !s.arr || !s.dep) continue;
    if (s.fx ? (s.fx.type || "Séjour") !== "Séjour" : s.statut !== "Confirmée") continue;
    const c = calc(s, P), tot = Math.max(1, Math.round((Date.parse(s.dep) - Date.parse(s.arr)) / 864e5));
    const a = s.arr > du ? s.arr : du, b = s.dep < fin ? s.dep : fin, nIn = Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
    const arrIn = s.arr >= du && s.arr <= au;
    if (!nIn && !arrIn) continue;
    if (nIn) { o.n++; o.nuits += nIn; o.prorata = r2(o.prorata + c.montant * nIn / tot); o.taxeP = r2(o.taxeP + c.taxe * nIn / tot); }
    if (arrIn) { o.nArr++; o.nuitsA += tot; o.arrivee = r2(o.arrivee + c.montant); o.taxeA = r2(o.taxeA + c.taxe); }
    if (arrIn) o.lignes.push({ id: s.id, client: s.client || "", ch: s.ch, arr: s.arr, dep: s.dep, canal: s.canal || "", nuits: tot, nIn, montant: c.montant, prorata: r2(c.montant * nIn / tot), taxe: c.taxe });
  }
  ents.forEach(e => out[e].lignes.sort((x, y) => x.arr.localeCompare(y.arr)));
  return out;
}

/* ---------- remplissage ---------- */
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
function overlap(arr, dep, y, m) {
  const a = Date.UTC(y, m, 1), b = Date.UTC(y, m + 1, 1);
  const s = Math.max(Date.parse(arr), a), e = Math.min(Date.parse(dep), b);
  return Math.max(0, Math.round((e - s) / 864e5));
}
function joursOuverts(ouv, y, m) {
  const n = daysIn(y, m); if (!ouv) return n;
  const first = `${y}-${p2(m + 1)}-01`, last = `${y}-${p2(m + 1)}-${p2(n)}`;
  if (ouv > last) return 0; if (ouv <= first) return n;
  return n - (+ouv.slice(8, 10)) + 1;
}
/* Nuits occupées et taux par mois : { grange:{nuits[12],taux[12]}, onirique:…, Auto:…, Train:…, …, chambres:{taux[12]} } */
export function remplissage(sejours, P, year) {
  const out = {}, units = [];
  for (const e of P.ents) {
    if (e.chambres) e.chambres.forEach(c => units.push({ key: c.id, ent: e.id, ouv: c.ouverture, room: true }));
    else units.push({ key: e.id, ent: e.id, ouv: e.ouverture });
  }
  units.forEach(u => out[u.key] = { nuits: Array(12).fill(0), jours: Array(12).fill(0), taux: Array(12).fill(null) });
  const valid = sejours.filter(s => !s.fx && s.arr && s.dep && s.statut === "Confirmée" || s.fx && s.arr && s.dep && (s.fx.type || "Séjour") === "Séjour");
  for (let m = 0; m < 12; m++) {
    for (const u of units) out[u.key].jours[m] = joursOuverts(u.ouv, year, m);
    for (const s of valid) {
      const n = overlap(s.arr, s.dep, year, m); if (!n) continue;
      if (s.ent === "inspiration") {
        const targets = s.ch === "Gite" ? units.filter(u => u.room) : units.filter(u => u.key === s.ch);
        targets.forEach(u => out[u.key].nuits[m] += n);
      } else if (out[s.ent]) out[s.ent].nuits[m] += n;
    }
  }
  const rooms = units.filter(u => u.room);
  out.chambres = { nuits: Array(12).fill(0), jours: Array(12).fill(0), taux: Array(12).fill(null) };
  for (let m = 0; m < 12; m++) {
    for (const u of units) { const o = out[u.key]; if (u.room && !o.jours[m]) o.nuits[m] = 0; else if (o.jours[m]) o.nuits[m] = Math.min(o.nuits[m], o.jours[m]); o.taux[m] = o.jours[m] ? o.nuits[m] / o.jours[m] : null; }
    rooms.forEach(u => { out.chambres.nuits[m] += out[u.key].nuits[m]; out.chambres.jours[m] += out[u.key].jours[m]; });
    out.chambres.taux[m] = out.chambres.jours[m] ? out.chambres.nuits[m] / out.chambres.jours[m] : null;
  }
  return out;
}

/* ---------- spa (Day Spa de l'appli) et bons cadeaux ----------
  Bons « prestation » : comptés au mois de la vente (HT, taux du Day Spa) ; la part d'un Day Spa réglée avec n'est pas recomptée.
  Cartes « montant » : comptées quand elles servent. Day Spa : la part réglée par la carte reste dans le CA du spa.
  Séjour : déjà dans le montant eviivo. Reste jamais utilisé : compté au mois de l'expiration.
  Un bon offert ne rapporte rien : la part d'un Day Spa réglée avec n'est jamais comptée.
  Frais SumUp déduits d'après le mode de paiement : ceux d'un Day Spa dans son mois, ceux d'un bon au mois de sa vente.
  Avant décembre 2026 le détail des paiements n'existe pas : rien n'est déduit, les anciens chiffres ne bougent pas. */
const DEBUT_FRAIS_BONS = "2026-12-01";
export const fraisMode = (mode, montant, P) => {
  const t = mode === "CB" ? P.fraisTpe : mode === "SumUp (lien)" || mode === "Boutique en ligne" ? P.fraisLien : 0, x = Number(montant) || 0;
  return x > 0 ? r2(x * (t || 0)) : 0;
};
const vendu = b => b.paiement !== "Offert" && b.statut !== "annule";
export function spaParMois(dayspa, P, year, bons = []) {
  const rows = Array(12).fill(0), Y = String(year);
  const carte = new Set(bons.filter(b => b.type === "montant" && vendu(b) && b.code).map(b => b.code));
  for (const r of dayspa) {
    if (!(r.date || "").startsWith(Y)) continue;
    const pays = r.paiements || [];
    if (r.statut !== "annule" || r.acompteGarde !== false) rows[+r.date.slice(5, 7) - 1] -= pays.reduce((a, p) => a + (p.bonCode ? 0 : fraisMode(p.mode, p.montant, P)), 0);
    // annulée : seul l'acompte gardé (hors bons) compte
    if (r.statut === "annule") {
      if (r.acompteGarde !== false) rows[+r.date.slice(5, 7) - 1] += pays.reduce((a, p) => a + (p.bonCode ? 0 : Number(p.montant) || 0), 0) / (1 + P.tvaSpa);
      continue;
    }
    // part réglée par un bon prestation ou un bon offert : déjà comptée à la vente ou jamais comptée ; carte à montant : comptée ici
    const pb = pays.length ? pays.reduce((a, p) => a + (p.bonCode && !carte.has(p.bonCode) ? Number(p.montant) || 0 : 0), 0)
      : r.bonCode && carte.has(r.bonCode) ? 0 : Number(r.partBon) || 0;
    rows[+r.date.slice(5, 7) - 1] += ((Number(r.total) || 0) - pb) / (1 + P.tvaSpa);
  }
  return rows.map(r2);
}
export function bonsParMois(bons, year, P = DEF_PARAMS, today = new Date().toISOString().slice(0, 10)) {
  const rows = Array(12).fill(0), Y = String(year);
  for (const b of bons) {
    if (!vendu(b)) continue;
    if ((b.achatLe || "") >= DEBUT_FRAIS_BONS && b.achatLe.startsWith(Y)) rows[+b.achatLe.slice(5, 7) - 1] -= fraisMode(b.paiement, b.prix ?? b.montant, P);
    if (b.type === "montant") {
      const exp = b.validJusquau || ""; if (!exp.startsWith(Y) || exp >= today || b.statut === "utilise") continue;
      const val = Number(b.montant) || 0, reste = val - (b.utilisations || []).reduce((s, u) => s + (Number(u.montant) || 0), 0);
      if (reste > 0.005 && val) rows[+exp.slice(5, 7) - 1] += reste * (Number(b.prix ?? val) || 0) / val / (1 + P.tvaSpa);
    } else if ((b.achatLe || "").startsWith(Y)) rows[+b.achatLe.slice(5, 7) - 1] += (Number(b.prix) || 0) / (1 + P.tvaSpa);
  }
  return rows.map(r2);
}
/* Mode de paiement d'un Day Spa d'après le texte saisi : renvoie "especes" | "cheque" | "ancv" | "autre" | "mixte" */
export function modeSpa(txt) {
  const s = strip(txt); if (!s || s === "—") return "autre";
  const e = /espece/.test(s), c = /cheque/.test(s) && !/ancv/.test(s), a = /ancv/.test(s), other = /cb|sum ?up|carte|virement|bon|site|lien/.test(s);
  const n = [e, c, a, other].filter(Boolean).length;
  if (n > 1) return "mixte";
  return e ? "especes" : c ? "cheque" : a ? "ancv" : "autre";
}
