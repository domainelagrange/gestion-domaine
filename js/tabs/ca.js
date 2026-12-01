/* Onglet Chiffre d'affaires.
   Pour l'instant : ce que l'appli sait déjà calculer seule (bons cadeaux vendus, Day Spa).
   À compléter avec le tableur Excel actuel d'Amaury (hébergements, boutique, etc.). */
import { $, esc, eur, pad } from "../util.js";

const GRANGE = f => f === "detente" || f === "privilege";
const MOIS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
let ctx, root, year = new Date().getFullYear();

export function caParMois(store, y) {
  const rows = MOIS.map(() => ({ bons: 0, dayspa: 0 }));
  store.list("bons").forEach(b => {
    if (b.statut === "annule" || b.paiement === "Offert" || !(b.achatLe || "").startsWith(String(y))) return;
    rows[+b.achatLe.slice(5, 7) - 1].bons += Number(b.prix ?? b.montant) || 0;
  });
  store.list("dayspa").forEach(r => {
    if (r.statut === "annule" || !(r.date || "").startsWith(String(y))) return;
    rows[+r.date.slice(5, 7) - 1].dayspa += (Number(r.total) || 0) - (Number(r.partBon) || 0); // la part payée par un bon cadeau est déjà comptée à la vente du bon
  });
  return rows;
}

export default {
  mount(el, c) {
    ctx = c; root = el;
    el.innerHTML = `
      <div class="page-head"><div><h1>Chiffre d'affaires</h1><p class="sub">Calculé automatiquement à partir des autres onglets.</p></div>
        <div class="mnav"><button class="iconbtn" data-y="-1" aria-label="Année précédente">‹</button><span class="lbl" id="caY"></span><button class="iconbtn" data-y="1" aria-label="Année suivante">›</button></div></div>
      <div class="note info">Cet onglet sera complété avec ton tableur Excel actuel (hébergements, boutique, autres recettes). Envoie-le quand tu peux : on reprendra ses colonnes et ses calculs ici.</div>
      <div class="kpis" id="caK"></div>
      <div id="caT"></div>
      <p class="muted small">Bons cadeaux : comptés au mois de la vente, au prix payé (hors bons offerts et annulés). Day Spa : comptés au mois de la venue, au montant de la réservation (hors annulations), sans la part réglée par un bon cadeau de l'appli, déjà comptée à la vente du bon.</p>`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-y]"); if (b) { year += +b.dataset.y; draw(); } });
  },
  update() { draw(); }
};

function draw() {
  if (!$("#caT")) return;
  $("#caY").textContent = year;
  const rows = caParMois(ctx.store, year), tot = rows.reduce((s, r) => ({ bons: s.bons + r.bons, dayspa: s.dayspa + r.dayspa }), { bons: 0, dayspa: 0 });
  const now = new Date(), m = now.getFullYear() === year ? now.getMonth() : 11;
  $("#caK").innerHTML = `
    <div class="kpi"><span class="l">Total ${year}</span><span class="v num">${eur(tot.bons + tot.dayspa)}</span><span class="s">sources suivies dans l'appli</span></div>
    <div class="kpi"><span class="l">${MOIS[m]} ${year}</span><span class="v num">${eur(rows[m].bons + rows[m].dayspa)}</span><span class="s">mois ${now.getFullYear() === year ? "en cours" : ""}</span></div>
    <div class="kpi"><span class="l">Bons cadeaux</span><span class="v num">${eur(tot.bons)}</span></div>
    <div class="kpi"><span class="l">Day Spa</span><span class="v num">${eur(tot.dayspa)}</span></div>`;
  $("#caT").innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Mois</th><th class="r">Bons cadeaux</th><th class="r">Day Spa</th><th class="r">Total</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr><td>${MOIS[i]}</td><td class="r num">${eur(r.bons)}</td><td class="r num">${eur(r.dayspa)}</td><td class="r num"><b>${eur(r.bons + r.dayspa)}</b></td></tr>`).join("")}
    </tbody><tfoot><tr><td>Total</td><td class="r num">${eur(tot.bons)}</td><td class="r num">${eur(tot.dayspa)}</td><td class="r num">${eur(tot.bons + tot.dayspa)}</td></tr></tfoot></table></div>`;
}
