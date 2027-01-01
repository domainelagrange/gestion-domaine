/*
  Lecture des exports eviivo (déjà convertis en tableau de lignes).
  Les colonnes sont retrouvées par leur titre : l'ordre peut changer, ou des colonnes vides s'intercaler.
  Trois rapports reconnus : « Toutes les réservations » (CSV), « Rapport OTA » (commissions), « Paiements et remboursements ».
*/
import { strip, parseDate, parseDateTime, parseNum, chambreDe, normCanal, fraisBookingDesNotes, entDe } from "./calc.js";
import { paysDuTel } from "../facture/calc.js";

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
  source: ["source", "booking source"],
  statut: ["statut", "status", "booking status"],
  notes: ["notes", "note", "comments"],
  /* pour les factures : part hébergement du total, extras achetés en ligne, indicatif du téléphone */
  rch: ["revenu de chambre", "room revenue"], extras: ["extras achetes en ligne", "extras purchased online"], societe: ["companyname", "company name", "company", "societe"], tel: ["telephone 1", "telephone", "phone 1", "phone"]
};
const KINDS = {
  resa: { need: [H.n, H.arr], label: "Réservations" },
  ota: { need: [["ota reference"], ["valeur nette", "net value"]], label: "Commissions OTA" },
  paie: { need: [["date de paiement", "payment date"], ["reference paiement", "payment reference"]], label: "Paiements" }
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
  const out = [], unknownEtabs = new Set();
  for (const r of rows.slice(det.header + 1)) {
    const n = String(r[I.n] ?? "").trim(), etab = I.etab >= 0 ? String(r[I.etab] ?? "").trim() : "(établissement non indiqué)";
    if (!n || !etab || !r[I.arr]) continue;
    const ent = entDe(etab, P); if (!ent) unknownEtabs.add(etab);
    const nomCh = String(r[I.nomCh] ?? "").trim(), src = String(r[I.source] ?? "").trim();
    const montant = parseNum(r[I.total]) ?? 0;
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
   existing : Map(id -> réservation), resas : réservations lues, otaMap : commissions, pays : paiements lus, oldPays : Set des id déjà connus */
const IMPORT_KEYS = ["ent", "etab", "nomCh", "ch", "refAchat", "client", "arr", "dep", "ad", "enf", "canal", "ical", "statut", "montant", "resaLe", "fcb", "prenomF", "nomF", "rch", "extras", "societe", "paysTel"];
export function planImport({ existing, resas = [], otaMaps = [], pays = [], oldPays = new Set(), P }) {
  const debut = P.debutEviivo || "0000";
  const work = new Map(), stats = { nouvelles: 0, modifiees: 0, inchangees: 0, ignorees: 0, otaTrouvees: 0, otaSansResa: 0, paiementsNouveaux: 0, paiementsConnus: 0, sansLogement: 0 };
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
  const sejours = [...touched].map(id => { const s = work.get(id); const { id: _, ...data } = s; return { id, data }; });
  const newPays = [];
  for (const p of pays) {
    if (oldPays.has(p.id)) { stats.paiementsConnus++; continue; }
    stats.paiementsNouveaux++; const { id, ...data } = p; newPays.push({ id, data });
  }
  return { sejours, paiements: newPays, stats };
}
