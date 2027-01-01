/*
  Reprise unique du classeur Excel « CA automatisé » : réservations (onglets Import), commissions (OTA), paiements,
  corrections (Saisies), suivi des contrats (Contrat Grange), objectifs, historique avant 2025 et taux de taxe de séjour.
  sheets = { nomOnglet: lignes } (tableaux de lignes, comme lus par SheetJS).
*/
import { detect, parseResa, parseOta, parsePaie, planImport } from "./eviivo.js";
import { parseDate, parseNum } from "./calc.js";

export const estClasseur = sheets => ["Saisies", "Import La Grange", "Import Inspiration"].every(n => sheets[n]);

const ym = v => { const d = parseDate(v); return d ? d.slice(0, 7) : null; };
const filled = v => v != null && String(v).trim() !== "";

export function lireClasseur(sheets, P, existing = new Map()) {
  const resas = [], otaMaps = [], pays = [];
  for (const n of ["Import La Grange", "Import Inspiration"]) {
    const rows = sheets[n].map(r => (r || []).slice(0, 40)), d = detect(rows);
    if (d?.kind === "resa") resas.push(...parseResa(rows, d, P).items);
  }
  for (const n of ["OTA La Grange", "OTA Inspiration"]) {
    if (!sheets[n]) continue; const rows = sheets[n].map(r => (r || []).slice(0, 30)), d = detect(rows);
    if (d?.kind === "ota") otaMaps.push(parseOta(rows, d).map);
  }
  for (const n of ["Paiements La Grange", "Paiements Inspiration"]) {
    if (!sheets[n]) continue; const rows = sheets[n].map(r => (r || []).slice(0, 30)), d = detect(rows);
    if (d?.kind === "paie") pays.push(...parsePaie(rows, d, P));
  }
  const plan = planImport({ existing, resas, otaMaps, pays, P: { ...P, fraisTpe: 0 } });
  const sej = new Map(plan.sejours.map(s => [s.id, { ...s.data }]));
  existing.forEach((v, k) => { if (!sej.has(k)) sej.set(k, structuredClone(v)); });
  const touched = new Set(plan.sejours.map(s => s.id));

  /* corrections de l'onglet Saisies */
  let nCorr = 0;
  for (const r of (sheets["Saisies"] || []).slice(4)) {
    const id = String(r?.[2] ?? "").trim(), s = sej.get(id); if (!id || !s) continue;
    const m = {}, set = (k, v) => { if (filled(v)) m[k] = v; }, n = v => parseNum(v);
    set("fraisSite", n(r[10])); if (n(r[13])) m.fraisCarte = n(r[13]);
    if (filled(r[14])) m.verif = /^x$/i.test(String(r[14]).trim()) ? "x" : n(r[14]);
    set("taxe", n(r[16])); set("tva", n(r[17])); set("pers", n(r[18])); set("ajust", n(r[19])); set("mois", ym(r[20])); set("comment", filled(r[21]) ? String(r[21]).trim() : null);
    if (Object.keys(m).length) { s.m = { ...(s.m || {}), ...m }; touched.add(id); nCorr++; }
  }
  /* suivi des contrats */
  let nCt = 0;
  for (const r of (sheets["Contrat Grange"] || []).slice(4)) {
    const id = String(r?.[2] ?? "").trim(), s = sej.get(id); if (!id || !s) continue;
    const ct = {}; [["form", 10], ["envoye", 11], ["signe", 12], ["merci", 13]].forEach(([k, i]) => { if (filled(r[i])) ct[k] = true; });
    if (filled(r[14])) { s.m = s.m || {}; s.m.comment = s.m.comment ? `${s.m.comment} · ${String(r[14]).trim()}` : String(r[14]).trim(); }
    if (Object.keys(ct).length || filled(r[14])) { if (Object.keys(ct).length) s.ct = { ...(s.ct || {}), ...ct }; touched.add(id); nCt++; }
  }
  /* objectifs et prévisionnel */
  const O = {}, blank = () => ({ obj: Array(12).fill(null), fort: Array(12).fill(null), ch: Array(12).fill(null), prev: null });
  for (const r of (sheets["Objectifs"] || []).slice(4)) {
    if (!r) continue;
    const y = parseNum(r[0]), mo = parseNum(r[7]);
    if (y && mo >= 1 && mo <= 12) { O[y] ??= blank(); O[y].obj[mo - 1] = parseNum(r[2]); O[y].fort[mo - 1] = parseNum(r[3]); O[y].ch[mo - 1] = parseNum(r[4]); }
    const yp = parseNum(r[9]), pv = parseNum(r[10]); if (yp && pv != null) { O[yp] ??= blank(); O[yp].prev = pv; }
  }
  /* historique figé (avant 2025) */
  const H = [];
  for (const r of (sheets["Historique"] || []).slice(3)) {
    const y = parseNum(r?.[0]), mo = parseNum(r?.[1]); if (!y || !mo) continue;
    const o = { y, m: mo };
    [["grange", 2], ["inspiration", 3], ["spa", 4], ["tGrange", 5], ["tAuto", 6], ["tTrain", 7], ["tTextile", 8], ["tCh", 9]].forEach(([k, i]) => { const v = parseNum(r[i]); if (v != null) o[k] = v; });
    H.push(o);
  }
  /* taux de taxe de séjour */
  const taxe = {};
  for (const r of (sheets["Paramètres"] || []).slice(5, 14)) {
    const y = parseNum(r?.[0]); if (!y || y < 2000) continue;
    taxe[y] = { grange: parseNum(r[1]), inspiration: parseNum(r[2]) };
  }
  const sejours = [...touched].map(id => { const { id: _, owner, ...data } = sej.get(id); return { id, data }; });
  return { sejours, paiements: plan.paiements, objectifs: O, historique: H, taxe, stats: { reservations: resas.length, corrections: nCorr, contrats: nCt, paiements: plan.paiements.length, annees: Object.keys(O).length } };
}
