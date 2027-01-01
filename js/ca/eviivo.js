/*
  Lecture des exports eviivo (déjà convertis en tableau de lignes).
  Les colonnes sont retrouvées par leur titre : l'ordre peut changer, ou des colonnes vides s'intercaler.
  Quatre rapports reconnus : « Toutes les réservations » (CSV), « Rapport OTA » (commissions), « Paiements et remboursements »,
  « Guest and Owner Charges » (suppléments et remises par réservation, pour les factures).
*/
import { strip, parseDate, parseDateTime, parseNum, chambreDe, normCanal, fraisBookingDesNotes, entDe, indexPaiements, pointageAuto, parLecteur, fraisDe, r2 } from "./calc.js";
import { paysDuTel, paysFr } from "../facture/calc.js";

/* Titres reconnus pour chaque colonne (export en français ou en anglais, variantes d'eviivo) */
const H = {
  n: ["n° de reservation", "no de reservation", "n° reservation", "numero de reservation", "booking reference", "booking ref", "booking ref.", "booking number", "booking id", "reservation number", "reference de reservation"],
  arr: ["arrivee", "date d'arrivee", "arrival", "arrival date", "check in", "check-in"],
  dep: ["depart", "date de depart", "departure", "departure date", "check out", "check-out"],
  etab: ["etablissement", "property", "property name", "hotel", "hotel name", "establishment"],
  resaLe: ["date de reservation", "booking date", "booked on", "date booked", "created"],
  prenom: ["prenom", "first name", "firstname", "guest first name"],
  nom: ["nom", "last name", "lastname", "surname", "guest last name", "guest name"],
  nomCh: ["nom de chambre", "room name", "room", "chambre"],
  ad: ["adultes", "adults", "nombre d'adultes"],
  enf: ["enfants", "children", "child", "nombre d'enfants"],
  total: ["total", "total amount", "montant total", "booking total"],
  paye: ["paye", "paid", "amount paid"],
  source: ["source", "booking source"],
  statut: ["statut", "status", "booking status"],
  notes: ["notes", "note", "comments"],
  /* pour les factures : part hébergement du total, extras achetés en ligne, indicatif du téléphone */
  rch: ["revenu de chambre", "room revenue"], extras: ["extras achetes en ligne", "extras purchased online"], societe: ["companyname", "company name", "company", "societe"], tel: ["telephone 1", "telephone", "phone 1", "phone"]
};
const KINDS = {
  resa: { need: [H.n, H.arr], label: "Réservations" },
  ota: { need: [["ota reference"], ["valeur nette", "net value"]], label: "Commissions OTA" },
  paie: { need: [["date de paiement", "payment date"], ["reference paiement", "payment reference"]], label: "Paiements" },
  charges: { need: [["date de la transaction", "transaction date"], ["entry date"], ["reservation", "booking"], ["nom", "name"]], label: "Suppléments et remises" },
  clients: { need: [H.nom, ["code postal", "postcode", "postal code", "zip code"], ["pays", "country"], ["communications autorisees", "communications allowed", "marketing allowed"]], label: "Clients (pays et adresses)" },
  sumup: { need: [["horodatage"], ["montant des frais"]], label: "Transactions SumUp" }
};
export const KIND_LABEL = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.label]));

/* Repère le type de rapport et la ligne des titres */
export function detect(rows) {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const cells = (rows[i] || []).map(strip);
    for (const [kind, def] of Object.entries(KINDS)) if (def.need.every(alts => alts.some(h => cells.includes(h)))) return { kind, header: i, cells };
  }
  return null;
}
const col = (cells, ...names) => { for (const n of names) { const i = cells.indexOf(n); if (i >= 0) return i; } return -1; };
const colRe = (cells, re) => cells.findIndex(c => re.test(c));

/* Rapport « Toutes les réservations » */
export function parseResa(rows, det, P) {
  const c = det.cells, I = Object.fromEntries(Object.entries(H).map(([k, alts]) => [k, col(c, ...alts)]));
  I.refAchat = colRe(c, /^(reference de l.?achat|purchase reference|purchase ref)/);
  const out = [], unknownEtabs = new Set(), payes = new Map();
  for (const r of rows.slice(det.header + 1)) {
    const n = String(r[I.n] ?? "").trim(), etab = I.etab >= 0 ? String(r[I.etab] ?? "").trim() : "(établissement non indiqué)";
    if (!n || !etab || !r[I.arr]) continue;
    const ent = entDe(etab, P); if (!ent) unknownEtabs.add(etab);
    const nomCh = String(r[I.nomCh] ?? "").trim(), src = String(r[I.source] ?? "").trim();
    const montant = parseNum(r[I.total]) ?? 0;
    if (I.paye >= 0) { // « Voir 123-456-789 » : chambre d'un groupe, payée avec cette autre réservation
      const t = String(r[I.paye] ?? "").trim(), voir = t.match(/\d{3}-\d{3}-\d{3}/)?.[0], k = voir || n, g = payes.get(k) || payes.set(k, { total: 0, ids: [] }).get(k);
      g.total += montant; g.ids.push(n); if (!voir) g.paye = parseNum(r[I.paye]) ?? undefined;
    }
    out.push({
      id: n, ent, etab, nomCh, ch: ent === "inspiration" ? chambreDe(nomCh) : "",
      refAchat: String(r[I.refAchat] ?? "").trim(),
      client: [r[I.prenom], r[I.nom]].map(x => String(x ?? "").trim()).filter(Boolean).join(" "),
      arr: parseDate(r[I.arr]), dep: parseDate(r[I.dep]),
      ad: parseNum(r[I.ad]) ?? 0, enf: parseNum(r[I.enf]) ?? 0,
      canal: normCanal(src), ical: src === "ical1",
      statut: normStatut(r[I.statut]), montant,
      resaLe: parseDate(r[I.resaLe]),
      fcb: montant === 0 ? 0 : fraisBookingDesNotes(r[I.notes]),
      prenomF: String(r[I.prenom] ?? "").trim(), nomF: String(r[I.nom] ?? "").trim(),
      rch: I.rch >= 0 ? parseNum(r[I.rch]) ?? undefined : undefined,
      extras: I.extras >= 0 ? String(r[I.extras] ?? "").trim() : undefined,
      societe: I.societe >= 0 ? String(r[I.societe] ?? "").trim() : undefined,
      paysTel: I.tel >= 0 ? paysDuTel(r[I.tel]) : undefined // seul le pays est gardé, pas le numéro
    });
  }
  /* soldé dans eviivo : tout le groupe est payé (rien n'est dit si la réservation principale manque dans le fichier) */
  const solde = new Map(); for (const g of payes.values()) if (g.paye != null) for (const id of g.ids) solde.set(id, g.paye >= g.total - 0.011);
  for (const x of out) x.soldeOk = solde.get(x.id);
  return { items: out, unknownEtabs: [...unknownEtabs] };
}

/* Statut eviivo, ramené aux libellés français */
function normStatut(v) {
  const s = strip(v);
  if (/^confirm/.test(s)) return "Confirmée";
  if (/^(annul|cancel)/.test(s)) return "Annulée";
  if (/^(no.?show)/.test(s)) return "No show";
  return String(v ?? "").trim();
}

/* Rapport OTA : commission (« Valeur nette ») par clé réservation | chambre | arrivée */
export const cleOta = (refAchat, nomCh, arr) => `${refAchat}|${nomCh}|${arr}`;
export function parseOta(rows, det) {
  const c = det.cells, I = { ref: col(c, "reservation"), ch: col(c, "chambre"), arr: col(c, "check in"), com: col(c, "valeur nette") };
  const map = new Map(); let lignes = 0;
  for (const r of rows.slice(det.header + 1)) {
    const ref = String(r[I.ref] ?? "").trim(), arr = parseDate(r[I.arr]);
    if (!ref || !arr) continue;
    const k = cleOta(ref, String(r[I.ch] ?? "").trim(), arr);
    map.set(k, (map.get(k) || 0) + (parseNum(r[I.com]) || 0)); lignes++;
  }
  return { map, lignes };
}

/* Rapport « Paiements et remboursements » : seules les lignes payées par carte ou en caisse (espèces, chèque, ANCV, virement) */
export function parsePaie(rows, det, P) {
  const c = det.cells, I = {
    date: col(c, "date de paiement"), etab: col(c, "etablissement"), ref: col(c, "reference paiement"), resa: col(c, "reservation"),
    type: col(c, "type"), meth: col(c, "methode"), typeCarte: col(c, "type de carte"), desc: col(c, "description"),
    carte: col(c, "carte"), caisse: col(c, "caisse / banque")
  };
  const out = [], seen = new Map();
  for (const r of rows.slice(det.header + 1)) {
    const dt = parseDateTime(r[I.date]); if (!dt) continue;
    const carte = parseNum(r[I.carte]) || 0, caisse = parseNum(r[I.caisse]) || 0;
    if (!carte && !caisse) continue;
    const resa = String(r[I.resa] ?? "").trim(), meth = String(r[I.meth] ?? "").trim(), etab = String(r[I.etab] ?? "").trim();
    let id = `p:${resa}|${dt}|${String(r[I.ref] ?? "").trim()}|${carte}|${caisse}`;
    const k = seen.get(id) || 0; seen.set(id, k + 1); if (k) id += "#" + k;
    out.push({ id, date: dt.slice(0, 10), heure: dt.slice(11, 16), resa, etab, ent: entDe(etab, P), meth, typeCarte: String(r[I.typeCarte] ?? "").trim(),
      desc: String(r[I.desc] ?? "").trim().slice(0, 120), carte, caisse, type: String(r[I.type] ?? "").trim() });
  }
  return out;
}
/* Rapport « Guest and Owner Charges » : une ligne par supplément (+) ou remise (-). Deux lignes identiques le même jour sont normales. */
export function parseCharges(rows, det) {
  const c = det.cells, I = { nom: col(c, "nom", "name"), date: col(c, "date de la transaction", "transaction date"), total: col(c, "total"), resa: col(c, "reservation", "booking"), type: col(c, "type") };
  const map = new Map(); let lignes = 0, du = "", au = "";
  for (const r of rows.slice(det.header + 1)) {
    const id = String(r[I.resa] ?? "").trim(), date = parseDate(r[I.date]), ttc = parseNum(r[I.total]), nom = String(r[I.nom] ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!/^\d{3}-\d{3}-\d{3}$/.test(id) || !date || !ttc || !nom) continue;
    if (/propri|owner/i.test(String(r[I.type] ?? ""))) continue; // charge du propriétaire, pas du client
    if (!map.has(id)) map.set(id, []);
    map.get(id).push({ date, nom, ttc: r2(ttc) }); lignes++;
    if (!du || date < du) du = date; if (date > au) au = date;
  }
  return { map, lignes, du, au };
}
/* Rapport « Guests » : ni N° ni établissement, donc rapproché par nom et prénom, parmi les séjours de la période écrite en titre.
   L'e-mail sert seulement à reconnaître une même personne ; ni lui ni le téléphone ne sont gardés. */
export const cleNom = v => strip(v).split(/[^\p{L}\d]+/u).filter(Boolean).sort().join(" ");
export function parseClients(rows, det) {
  const c = det.cells, I = { civ: col(c, "salutation", "title"), prenom: col(c, ...H.prenom), nom: col(c, ...H.nom), mail: col(c, "e-mail", "email"), ville: col(c, "ville", "city", "town"), cp: col(c, "code postal", "postcode", "postal code", "zip code"), pays: col(c, "pays", "country") };
  const rues = c.map((x, i) => /^(adresse|address)( \d)?$/.test(x) ? i : -1).filter(i => i >= 0);
  const per = rows.slice(0, det.header).flat().map(x => String(x ?? "").match(/\d{1,2}-[^\s-]+-\d{4}/g)).find(x => x?.length >= 2) || [];
  const map = new Map(), doubles = new Set(); let lignes = 0;
  for (const r of rows.slice(det.header + 1)) {
    const v = i => i < 0 ? "" : String(r[i] ?? "").replace(/,?\s*\bN\/A\b/gi, "").replace(/\s+/g, " ").trim().replace(/[\s,;]+$/, "").slice(0, 120);
    const nom = [v(I.prenom), v(I.nom)].filter(Boolean).join(" "), k = cleNom(nom); if (!v(I.nom) || !k.includes(" ")) continue;
    lignes++;
    const ville = [v(I.cp), v(I.ville)].filter(Boolean).join(" "), rue = rues.map(v).filter(Boolean), civ = strip(v(I.civ)).replace(/\./g, "");
    const x = { nom, mail: strip(v(I.mail)), cli: { pays: paysFr(v(I.pays)), adresse: rue.length && ville ? [...rue, ville].join("\n") : "", civ: /^(mrs|ms|miss|mme|mlle|madame)$/.test(civ) ? "f" : /^(mr|m|monsieur)$/.test(civ) ? "m" : "" } };
    const a = map.get(k); if (!a) { map.set(k, x); continue; }
    if (a.mail && a.mail === x.mail) for (const q in x.cli) a.cli[q] ||= x.cli[q];
    else if (JSON.stringify(a.cli) !== JSON.stringify(x.cli)) doubles.add(k); // homonymes : à remplir à la main
  }
  return { map, doubles, lignes, du: parseDate(per[0]) || "", au: parseDate(per[1]) || "" };
}
/* Export « Transactions » de SumUp : paiements réussis, avec leurs frais. L'heure y est en temps universel. */
const enParis = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
export function parseSumup(rows, det) {
  const c = det.cells, I = { ts: col(c, "horodatage"), sens: col(c, "direction"), ref: col(c, "reference"), type: col(c, "type de transaction"), statut: col(c, "statut"), montant: col(c, "montant"), frais: col(c, "montant des frais") };
  const out = [];
  for (const r of rows.slice(det.header + 1)) {
    const v = k => r[I[k]] instanceof Date ? r[I[k]].toISOString().slice(0, 19).replace("T", " ") : String(r[I[k]] ?? "").trim();
    const ts = v("ts"), ref = v("ref"), montant = parseNum(r[I.montant]), frais = parseNum(r[I.frais]);
    if (!/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(ts) || !ref || !(montant > 0) || frais == null) continue;
    if (strip(v("type")) !== "paiement" || !/^reussi/.test(strip(v("statut"))) || strip(v("sens")) === "debit") continue;
    const [date, heure] = enParis.format(new Date(ts.slice(0, 10) + "T" + ts.slice(11, 16) + ":00Z")).split(" ");
    out.push({ ref, date, heure, montant, frais });
  }
  return out;
}
/* Rattache les transactions SumUp aux paiements « par lecteur » d'eviivo : même montant, puis l'heure la plus proche
   (eviivo est rempli dans la foulée). Un paiement noté sans heure (00:00) se compare au jour. À plus de 2 h, et jusqu'à
   3 jours, on ne rattache que s'il n'y a qu'une possibilité, ou le même jour si les frais sont identiques. Un client qui règle plusieurs réservations d'un coup : la
   transaction est partagée entre les paiements notés au même moment. Retourne Map(id du paiement -> { ref, frais }). */
export function rapprocheSumup(txs, pays) {
  const t = x => Date.parse(`${x.date}T${x.heure || "00:00"}:00Z`) / 6e4, pris = new Set(pays.map(p => p.sumup).filter(Boolean));
  const T = [...new Map(txs.map(x => [x.ref, x])).values()].filter(x => !pris.has(x.ref)), L = pays.filter(p => !p.sumup && Number(p.carte) > 0 && parLecteur(p));
  const paires = [];
  for (const p of L) for (const x of T) {
    if (Math.abs(x.montant - p.carte) > 0.005) continue;
    const sansHeure = !p.heure || p.heure === "00:00", ecart = sansHeure && p.date === x.date ? 0 : Math.abs(t(p) - t(x));
    if (ecart <= 4320) paires.push({ p, x, ecart });
  }
  const lien = new Map(), vu = new Set(), libre = q => !lien.has(q.p.id) && !vu.has(q.x.ref), prend = q => { lien.set(q.p.id, q.x); vu.add(q.x.ref); };
  paires.sort((a, b) => a.ecart - b.ecart).filter(q => q.ecart <= 120).forEach(q => { if (libre(q)) prend(q); });
  const reste = paires.filter(libre);
  reste.filter(q => reste.filter(o => o.p === q.p || o.x === q.x).length === 1).forEach(prend);
  /* plusieurs possibilités (deux clients, même montant, notés plus tard dans la journée) : sans conséquence si les frais sont les mêmes */
  reste.filter(q => q.p.date === q.x.date && reste.every(o => (o.p !== q.p && o.x !== q.x) || o.x.frais === q.x.frais)).forEach(q => { if (libre(q)) prend(q); });
  /* plusieurs réservations réglées en une fois : 2 à 4 paiements notés au même moment (5 min, ou sans heure le même jour) */
  const seuls = L.filter(p => !lien.has(p.id)), groupes = [];
  const memeMoment = (a, b) => a.date === b.date && (!a.heure || a.heure === "00:00" ? !b.heure || b.heure === "00:00" : b.heure !== "00:00" && Math.abs(t(a) - t(b)) <= 5);
  const combine = (g, i) => { if (g.length > 1) groupes.push(g); if (g.length < 4) for (let j = i; j < seuls.length; j++) if (g.every(p => memeMoment(p, seuls[j]))) combine([...g, seuls[j]], j + 1); };
  combine([], 0);
  for (const g of groupes.sort((a, b) => b.length - a.length)) {
    if (g.some(p => lien.has(p.id))) continue;
    const total = r2(g.reduce((a, p) => a + Number(p.carte), 0)), sansHeure = !g[0].heure || g[0].heure === "00:00";
    const C = T.filter(x => !vu.has(x.ref) && Math.abs(x.montant - total) < 0.005 && (sansHeure ? x.date === g[0].date : Math.abs(t(x) - t(g[0])) <= 120));
    if (C.length !== 1) continue;
    let cumul = 0, fait = 0; vu.add(C[0].ref);
    for (const p of g) { cumul += Number(p.carte); const f = r2(r2(cumul * C[0].frais / total) - fait); fait = r2(fait + f); lien.set(p.id, { ref: C[0].ref, frais: f }); }
  }
  return lien;
}
/* Récapitulatif mensuel des frais d'encaissement de la banque (texte du PDF, morceaux séparés par « | ») : la ligne TOTAL
   donne le nombre d'encaissements, leur montant et la commission. Retourne { mois, n, total, frais } ou null. */
const MOIS_R = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
export function lireRecapBanque(texte) {
  const s = strip(texte).replace(/\s*\|[\s|]*/g, "|");
  if (!/recapitulatif mensuel des frais d.?encaissement/.test(s.replace(/\|/g, " "))) return null;
  const per = s.replace(/\|/g, " ").match(/\b01 ([a-z]+) (\d{4}) - \d\d ([a-z]+) (\d{4})/), M = per && per[1] === per[3] && per[2] === per[4] ? MOIS_R.indexOf(per[1]) + 1 : 0;
  const t = s.match(/\|total\|(\d+)\|(\d[\d ]*,\d\d)\|(\d[\d ]*,\d\d)/);
  return M && t ? { mois: `${per[2]}-${String(M).padStart(2, "0")}`, n: +t[1], total: parseNum(t[2]), frais: parseNum(t[3]) } : null;
}
/* Répartit la commission du mois entre les paiements du TPE virtuel, au prorata des montants (au centime près en tout).
   Un paiement des derniers jours du mois peut passer à la banque le mois suivant : si le récap ne correspond pas tel quel,
   on cherche le plus petit report de fin de mois (3 derniers jours) qui donne exactement son nombre et son montant.
   Les remboursements comptent dans le récap (une opération de plus, montant déduit) ; la commission reste sur les encaissements. */
function paiementsDuRecap(b, tpe) {
  const [y, m] = b.mois.split("-").map(Number), jour = (a, n) => new Date(Date.UTC(y, a, n)).toISOString().slice(0, 10);
  const L = tpe.filter(p => p.date.startsWith(b.mois)), cents = x => Math.round(Number(x) * 100);
  const mobiles = [...tpe.filter(p => p.date >= jour(m - 1, -2) && p.date < jour(m - 1, 1)).map(p => ({ p, s: 1 })),
    ...L.filter(p => p.date >= jour(m, -2)).map(p => ({ p, s: -1 }))].slice(0, 14);
  const dn = b.n - L.length, dt = cents(b.total) - L.reduce((a, p) => a + cents(p.carte), 0);
  let best = null;
  for (let k = 0; k < 1 << mobiles.length; k++) {
    const q = mobiles.filter((_, i) => k >> i & 1);
    if (best && q.length >= best.length) continue;
    if (q.reduce((a, x) => a + x.s, 0) === dn && q.reduce((a, x) => a + x.s * cents(x.p.carte), 0) === dt) best = q;
  }
  const avant = (best || []).filter(x => x.s > 0).map(x => x.p), apres = (best || []).filter(x => x.s < 0).map(x => x.p);
  return { ok: !!best, avant, apres, L: [...avant, ...L.filter(p => !apres.includes(p))] };
}
export function repartitBanque(b, pays) {
  const { ok, avant, apres, L } = paiementsDuRecap(b, pays.filter(p => !parLecteur(p) && Number(p.carte) && p.date)); L.sort((x, y) => x.id < y.id ? -1 : 1);
  const somme = A => r2(A.reduce((a, p) => a + Number(p.carte), 0)), positifs = L.filter(p => Number(p.carte) > 0), rendus = L.filter(p => Number(p.carte) < 0);
  const base = ok ? somme(positifs) : b.total, parts = new Map(); let cumul = 0, fait = 0;
  for (const p of positifs) { cumul += Number(p.carte); const f = r2(r2(cumul * b.frais / base) - fait); parts.set(p.id, f); fait = r2(fait + f); }
  return { parts, n: L.length, total: somme(L), reparti: fait, ok, avant, apres, rendus };
}
/* Catégorie de caisse d'un paiement eviivo */
export function caisseCat(meth) {
  const s = strip(meth);
  if (s.includes("espece")) return "especes";
  if (s.includes("ancv")) return "ancv";
  if (s.includes("cheque")) return "cheque";
  if (s.includes("virement")) return "virement";
  return null;
}

/* Lecture d'un CSV (séparateur deviné, guillemets et retours à la ligne gérés) */
export function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  const first = text.slice(0, text.indexOf("\n") > 0 ? text.indexOf("\n") : 2000);
  const sep = [";", ",", "\t"].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/* Prépare l'enregistrement d'un import : ne touche jamais aux corrections (m), au contrat (ct) ni aux chiffres figés.
   existing : Map(id -> réservation), resas : réservations lues, otaMap : commissions, pays : paiements lus, oldPays : paiements déjà enregistrés */
const IMPORT_KEYS = ["ent", "etab", "nomCh", "ch", "refAchat", "client", "arr", "dep", "ad", "enf", "canal", "ical", "statut", "montant", "resaLe", "fcb", "prenomF", "nomF", "rch", "extras", "societe", "paysTel", "soldeOk"];
export function planImport({ existing, resas = [], otaMaps = [], charges = [], clients = [], pays = [], oldPays = [], txs = [], banques = [], P }) {
  const debut = P.debutEviivo || "0000";
  const work = new Map(), stats = { nouvelles: 0, modifiees: 0, inchangees: 0, ignorees: 0, otaTrouvees: 0, otaSansResa: 0, chargesResas: 0, chargesSansResa: 0, clientsResas: 0, clientsSans: [], clientsDoubles: [], paiementsNouveaux: 0, paiementsConnus: 0, sansLogement: 0, fraisAuto: 0, fraisAutoTotal: 0, sumupLus: txs.length, sumupRattaches: 0, sumupEcarts: [], sumupAbsents: [], banques: [] };
  const touched = new Set(), unchanged = new Set();
  for (const r of resas) {
    if (!r.arr || r.arr < debut) { stats.ignorees++; continue; }
    if (!r.ent) { stats.sansLogement++; continue; }
    const prev = existing.get(r.id);
    const base = work.get(r.id) || (prev ? structuredClone(prev) : { id: r.id });
    const before = JSON.stringify(IMPORT_KEYS.map(k => base[k] ?? null));
    for (const k of IMPORT_KEYS) if (r[k] !== undefined) base[k] = r[k];
    delete base.fx; base.src = "eviivo";
    const after = JSON.stringify(IMPORT_KEYS.map(k => base[k] ?? null));
    work.set(r.id, base);
    if (!prev) { stats.nouvelles++; touched.add(r.id); }
    else if (before !== after || prev.fx) { stats.modifiees++; touched.add(r.id); }
    else { stats.inchangees++; unchanged.add(r.id); }
  }
  /* commissions OTA : rattachées par référence d'achat, nom de chambre et date d'arrivée */
  if (otaMaps.length) {
    const byKey = new Map();
    const all = new Map(existing); work.forEach((v, k) => all.set(k, v));
    all.forEach(s => { if (s.refAchat && s.arr) byKey.set(cleOta(s.refAchat, s.nomCh, s.arr), s.id); });
    const sums = new Map();
    for (const m of otaMaps) m.forEach((v, k) => sums.set(k, (sums.get(k) || 0) + v));
    sums.forEach((v, k) => {
      const id = byKey.get(k);
      if (!id) { stats.otaSansResa++; return; }
      stats.otaTrouvees++;
      const s = work.get(id) || structuredClone(all.get(id));
      const val = Math.round(v * 100) / 100;
      if (s.com !== val) {
        s.com = val; work.set(id, s);
        if (!touched.has(id)) { touched.add(id); stats.modifiees++; if (unchanged.has(id)) stats.inchangees--; }
      }
    });
  }
  /* suppléments et remises : ceux de la période du fichier remplacent les précédents, réservation par réservation */
  const ordre = L => [...L].sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom) || a.ttc - b.ttc), cle = L => JSON.stringify(ordre(L || []).map(x => [x.date, x.nom, x.ttc]));
  for (const f of charges) f.map.forEach((L, id) => {
    const s = work.get(id) || existing.get(id);
    if (!s || s.fx) { stats.chargesSansResa++; return; }
    stats.chargesResas++;
    const neuf = ordre([...(s.charges || []).filter(x => x.date < f.du || x.date > f.au), ...L]);
    if (cle(neuf) === cle(s.charges)) return;
    work.set(id, { ...structuredClone(s), charges: neuf });
    if (!touched.has(id)) { touched.add(id); stats.modifiees++; if (unchanged.has(id)) stats.inchangees--; }
  });
  /* pays et adresses du rapport clients : jamais sur un homonyme, et la saisie (fa) reste à part */
  for (const f of clients) {
    const vus = new Set(), all = new Map(existing); work.forEach((s, k) => all.set(k, s));
    if (f.du && f.au) for (const [id, s] of all) {
      if (s.fx || s.ical || s.statut !== "Confirmée" || !s.arr || s.arr > f.au || (s.dep || s.arr) < f.du) continue;
      const k = cleNom(s.client), x = f.map.get(k); if (!x) continue;
      vus.add(k); if (f.doubles.has(k)) continue;
      stats.clientsResas++;
      const cli = { ...(s.cli || {}) }; let neuf = false;
      for (const q in x.cli) if (x.cli[q] && cli[q] !== x.cli[q]) { cli[q] = x.cli[q]; neuf = true; }
      if (!neuf) continue;
      work.set(id, { ...structuredClone(s), cli });
      if (!touched.has(id)) { touched.add(id); stats.modifiees++; if (unchanged.has(id)) stats.inchangees--; }
    }
    f.map.forEach((x, k) => { if (f.doubles.has(k)) stats.clientsDoubles.push(x.nom); else if (!vus.has(k)) stats.clientsSans.push(x.nom); });
  }
  const newPays = [], connus = new Set(oldPays.map(p => p.id));
  for (const p of pays) {
    if (connus.has(p.id)) { stats.paiementsConnus++; continue; }
    stats.paiementsNouveaux++; const { id, ...data } = p; newPays.push({ id, data });
  }
  /* frais des réservations pas encore pointées, quand ceux de chaque paiement sont connus */
  let tous = [...oldPays, ...newPays.map(p => ({ id: p.id, ...p.data }))];
  const lien = rapprocheSumup(txs, tous), majPays = [], change = new Set(lien.keys());
  tous = tous.map(p => lien.has(p.id) ? { ...p, sumup: lien.get(p.id).ref, frais: lien.get(p.id).frais } : p);
  for (const b of banques) {
    const R = repartitBanque(b, tous); stats.banques.push({ ...b, appliN: R.n, appliTotal: R.total, reparti: R.reparti, ok: R.ok, avant: R.avant, apres: R.apres, rendus: R.rendus });
    tous = tous.map(p => { const f = R.parts.get(p.id); if (f == null || p.frais === f) return p; change.add(p.id); return { ...p, frais: f }; });
  }
  if (change.size) {
    for (const p of tous) if (change.has(p.id)) { const { id, owner, ...data } = p, n = newPays.find(x => x.id === id); if (n) n.data = data; else majPays.push({ id, data }); }
  }
  const idx = indexPaiements(tous);
  if (txs.length) {
    const refs = new Set(txs.map(x => x.ref)), jours = txs.map(x => x.date).sort();
    stats.sumupRattaches = new Set(tous.map(p => p.sumup).filter(x => refs.has(x))).size;
    stats.sumupAbsents = [...new Set(tous.filter(p => parLecteur(p) && Number(p.carte) > 0 && !p.sumup && p.date >= jours[0] && p.date <= jours.at(-1)).map(p => p.resa))].map(id => {
      const l = tous.filter(p => p.resa === id && parLecteur(p) && Number(p.carte) > 0 && !p.sumup), s = work.get(id) || existing.get(id);
      return { id, client: s?.client || "", date: l[0].date, montant: r2(l.reduce((a, p) => a + Number(p.carte), 0)) };
    });
    /* frais saisis à la main qui ne correspondent pas à SumUp : signalés, jamais modifiés */
    for (const [id, l] of idx) {
      const s = work.get(id) || existing.get(id), ps = l.filter(p => Number(p.carte)), saisi = parseNum(s?.m?.fraisCarte);
      if (!s || s.fx || s.m?.fcAuto || saisi == null || !ps.some(p => refs.has(p.sumup)) || !ps.every(p => p.sumup)) continue;
      const exact = fraisDe(ps, P); if (Math.abs(exact - saisi) > 0.011) stats.sumupEcarts.push({ id, client: s.client || "", saisi, exact });
    }
  }
  for (const id of idx.keys()) {
    const s = work.get(id) || existing.get(id); if (!s) continue;
    const m = pointageAuto(s, idx, P); if (!m) continue;
    work.set(id, { ...s, m });
    stats.fraisAuto++; stats.fraisAutoTotal += m.fraisCarte;
    if (!touched.has(id)) { touched.add(id); stats.modifiees++; if (unchanged.has(id)) stats.inchangees--; }
  }
  const sejours = [...touched].map(id => { const { id: _, ...data } = work.get(id); return { id, data }; });
  return { sejours, paiements: [...newPays, ...majPays], stats };
}
