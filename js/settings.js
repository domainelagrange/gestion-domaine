/* Réglages généraux, partagés entre tous les postes (collection "config", id "main") */
import { store } from "./store.js";

export const DEFAULTS = {
  gites: ["La Grange", "L'Inspiration", "L'Authentique"],
  menage: { rates: { semaine: 15.5, repassage: 16, weekend: 25 } },
  bons: { validiteMois: 12, prefixe: "LG", prestations: [] },
  dayspa: {
    prix: { express: { pp: 18 }, relaxation: { pp: 39 }, detente: { base: 120, supp: 30 }, privilege: { base: 180, supp: 35 } },
    pct: 50,
    dur: { express: 60, relaxation: 150, detente: 240, privilege: 360 },
    debut: { express: "", relaxation: "", detente: "14:00", privilege: "14:00" },
    gmail: "lagrange.ungersheim@gmail.com",
    objetI: 'DAY SPA INSPIRATION - Formule "{F}" - Domaine La Grange Ungersheim',
    objetG: 'Day Spa - Formule "{F}" - Domaine La Grange Ungersheim'
  }
};

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
function merge(base, over) {
  const out = structuredClone(base);
  for (const k in over || {}) out[k] = isObj(out[k]) && isObj(over[k]) ? merge(out[k], over[k]) : over[k];
  return out;
}

export function settings() { return merge(DEFAULTS, store.get("config", "main") || {}); }
export async function saveSettings(partial) {
  const cur = store.get("config", "main") || {}; delete cur.id; delete cur.owner;
  return store.put("config", "main", merge(cur, partial));
}
export async function replaceSetting(key, value) {
  const cur = store.get("config", "main") || {}; delete cur.id; delete cur.owner;
  cur[key] = value; return store.put("config", "main", cur);
}
