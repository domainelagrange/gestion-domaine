/* Accès aux données CA dans le store, et totaux mensuels prêts à afficher (onglet CA et tableau de bord) */
import { mergeParams, parMois, spaParMois, bonsParMois, remplissage, r2 } from "./calc.js";

export const COL_SEJ = "sejours", COL_PAY = "ca_paiements", COL_PAR = "ca_params";

export const params = store => mergeParams(store.get(COL_PAR, "ca:main") || {});
export const objectifs = store => store.get(COL_PAR, "ca:objectifs") || {};
export const historique = store => (store.get(COL_PAR, "ca:historique") || {}).rows || [];

/* Totaux d'une année, mois par mois (index 12 = pénalités d'annulation de l'année) */
export function totauxAnnee(store, year, P = params(store), sej = store.list(COL_SEJ)) {
  const pm = parMois(sej, P, year), H = historique(store).filter(h => h.y === year);
  const ents = P.ents.map(e => e.id), src = {};
  const out = Array.from({ length: 13 }, () => ({ ents: {}, spa: 0, bons: 0, total: 0 }));
  for (const e of ents) {
    const hasSej = pm[e].some(r => r.n || r.net);
    const useH = !hasSej && H.some(h => h[e] != null);
    src[e] = hasSej ? "calcul" : useH ? "historique" : "vide";
    pm[e].forEach((r, i) => { out[i].ents[e] = useH ? (H.find(h => h.m === i + 1)?.[e] || 0) : r.net; });
  }
  const ds = store.list("dayspa"), bonsL = store.list("bons"), spa = spaParMois(ds, P, year, bonsL), hasSpa = ds.some(r => (r.date || "").startsWith(String(year)) && r.statut !== "annule");
  const useHs = H.some(h => h.spa != null); // avant 2025 : chiffres des anciens tableaux, tels quels
  src.spa = useHs ? "historique" : hasSpa ? "calcul" : "vide";
  const bons = bonsParMois(bonsL, year, P);
  out.forEach((o, i) => {
    if (i < 12) { o.spa = useHs ? (H.find(h => h.m === i + 1)?.spa || 0) : spa[i]; o.bons = bons[i]; }
    o.total = r2(Object.values(o.ents).reduce((a, b) => a + b, 0) + o.spa + o.bons);
  });
  return { mois: out, src, detail: pm };
}

/* Taux de remplissage d'une année ; avant eviivo, les taux figés des anciens tableaux priment */
export function tauxAnnee(store, year, P = params(store), sej = store.list(COL_SEJ)) {
  const rp = remplissage(sej, P, year), H = historique(store).filter(h => h.y === year);
  const fb = (key, hk) => {
    const o = rp[key]; if (!o) return;
    if (!H.some(h => h[hk] != null)) return;
    if (o.nuits.some(Boolean) && year >= +String(P.debutEviivo || "2025").slice(0, 4)) return; // avant eviivo : taux des anciens tableaux
    o.taux = o.taux.map((t, i) => { const h = H.find(x => x.m === i + 1)?.[hk]; return h != null ? h : t; }); o.histo = true;
  };
  fb("grange", "tGrange"); fb("Auto", "tAuto"); fb("Train", "tTrain"); fb("Textile", "tTextile"); fb("chambres", "tCh");
  return rp;
}

/* Pour le tableau de bord général : CA de chaque mois de l'année */
export function caParMois(store, y) {
  const { mois } = totauxAnnee(store, y);
  return mois.slice(0, 12).map(m => ({ total: m.total, hebergement: r2(Object.values(m.ents).reduce((a, b) => a + b, 0)), dayspa: m.spa, bons: m.bons }));
}
