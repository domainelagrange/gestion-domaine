/* Tableau de bord : l'essentiel de chaque onglet sur une page */
import { $, esc, eur, hfmt, todayS, addDays, addMonths, monthKey, dayLabel, dateShort } from "../util.js";
import { settings } from "../settings.js";
import { caParMois } from "./ca.js";

let ctx, root;
const NOMS = { express: "Express", relaxation: "Relaxation", detente: "Détente", privilege: "Privilège" };

export default {
  mount(el, c) {
    ctx = c; root = el;
    const h = new Date().getHours();
    el.innerHTML = `
      <div class="page-head"><div><h1>${h < 18 ? "Bonjour" : "Bonsoir"}</h1><p class="sub" style="text-transform:capitalize">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
        <div class="actions"><button class="btn ghost" data-go="dayspa">Nouvelle réservation Day Spa</button><button class="btn" data-go="bons" data-new="1">Nouveau bon cadeau</button></div></div>
      ${ctx.store.shared ? "" : `<div class="note">Mode local : les données sont enregistrées sur ce PC uniquement. La synchronisation entre PC sera activée à la mise en ligne.</div>`}
      <div class="kpis" id="aK"></div>
      <div class="cols"><section class="sec"><h3>Day Spa · 14 prochains jours</h3><div id="aDS"></div></section>
        <section class="sec"><h3>Ménage · prochaines prestations</h3><div id="aMen"></div></section>
        <section class="sec"><h3>Bons cadeaux · expirent bientôt</h3><div id="aBons"></div></section></div>`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) ctx.go(b.dataset.go, b.dataset.new ? { new: true } : {}); });
  },
  update() { draw(); }
};

function draw() {
  if (!$("#aK")) return;
  const S = ctx.store, t = todayS(), mk = monthKey(new Date());
  const heures = S.list("menage_heures");
  const aValider = heures.filter(e => e.status !== "valide").length;
  const rates = settings().menage.rates;
  const aPayer = heures.filter(e => (e.date || "").startsWith(mk)).reduce((s, e) => s + (Number(e.hours) || 0) * (Number(e.rate) || rates[e.cat] || 0), 0);
  const ca = caParMois(S, new Date().getFullYear())[new Date().getMonth()];
  const bons = S.list("bons").filter(b => b.statut !== "annule" && b.statut !== "utilise" && (!b.validJusquau || b.validJusquau >= t));
  const ds = S.list("dayspa").filter(r => r.statut !== "annule" && r.date >= t && r.date <= addDays(t, 14)).sort((a, b) => (a.date + a.h1).localeCompare(b.date + b.h1));
  const acompte = S.list("dayspa").filter(r => r.statut !== "annule" && r.date >= t && (r.f === "detente" || r.f === "privilege") && !r.acompteRecu).length;
  $("#aK").innerHTML = `
    <button class="kpi link" data-go="ca"><span class="l">CA net du mois</span><span class="v num">${eur(ca.total)}</span><span class="s">hébergements ${eur(ca.hebergement)} · Day Spa HT ${eur(ca.dayspa)}${ca.bons ? ` · bons HT ${eur(ca.bons)}` : ""}</span></button>
    <button class="kpi link" data-go="menage"><span class="l">Ménage ce mois</span><span class="v num">${eur(aPayer)}</span><span class="s">${aValider ? `${aValider} ligne(s) d'heures à valider` : "toutes les heures sont validées"}</span></button>
    <button class="kpi link" data-go="dayspa"><span class="l">Day Spa à venir (14 j)</span><span class="v num">${ds.length}</span><span class="s">${acompte ? `${acompte} acompte(s) attendu(s)` : "aucun acompte en attente"}</span></button>
    <button class="kpi link" data-go="bons"><span class="l">Bons cadeaux valables</span><span class="v num">${bons.length}</span><span class="s">à honorer</span></button>`;
  $("#aDS").innerHTML = ds.length ? `<div class="list">${ds.map(r => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${dayLabel(r.date)} · ${esc(r.h1 || "")}</span><span class="s">${esc(r.nom || "")} · ${NOMS[r.f] || ""} · ${r.n} pers.</span></div><div class="side2"><b class="num">${eur(r.total)}</b></div></div>`).join("")}</div>` : `<div class="card empty">Aucune réservation.</div>`;
  const men = S.list("menage_demandes").filter(r => r.date >= t).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 6);
  $("#aMen").innerHTML = men.length ? `<div class="list">${men.map(r => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${dayLabel(r.date)} · ${esc(r.time || "")}</span><span class="s">${esc(r.task || "")} · ${esc(r.gite || "")}</span></div><div class="side2">${r.takenName ? `<span class="pill ok">${esc(r.takenName)}</span>` : `<span class="pill wait">Personne</span>`}</div></div>`).join("")}</div>` : `<div class="card empty">Aucune prestation prévue.</div>`;
  const soon = bons.filter(b => b.validJusquau && b.validJusquau <= addMonths(t, 2)).sort((a, b) => a.validJusquau.localeCompare(b.validJusquau)).slice(0, 6);
  $("#aBons").innerHTML = soon.length ? `<div class="list">${soon.map(b => `<div class="item"><span class="stripe"></span><div class="main"><span class="t code">${esc(b.code)}</span><span class="s">${esc(b.pour || "")}</span></div><div class="side2"><span class="small">jusqu'au ${dateShort(b.validJusquau)}</span></div></div>`).join("")}</div>` : `<div class="card empty">Aucun bon n'expire dans les 2 mois.</div>`;
}
