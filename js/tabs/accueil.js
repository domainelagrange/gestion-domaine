/* Tableau de bord : l'essentiel de chaque onglet sur une page */
import { $, esc, eur, hfmt, todayS, addDays, addMonths, monthKey, dayLabel, dateShort } from "../util.js";
import { settings } from "../settings.js";
import { caParMois } from "./ca.js";
import { params } from "../ca/data.js";
import { etapeDe, pillEtape } from "./contrats.js";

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
      <section class="sec" style="margin-top:22px"><h3>Prochaines arrivées</h3><div class="kpis" id="aArr"></div></section>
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
  drawArrivees(S, t);
  $("#aDS").innerHTML = ds.length ? `<div class="list">${ds.map(r => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${dayLabel(r.date)} · ${esc(r.h1 || "")}</span><span class="s">${esc(r.nom || "")} · ${NOMS[r.f] || ""} · ${r.n} pers.</span></div><div class="side2"><b class="num">${eur(r.total)}</b></div></div>`).join("")}</div>` : `<div class="card empty">Aucune réservation.</div>`;
  const men = S.list("menage_demandes").filter(r => r.date >= t).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 6);
  $("#aMen").innerHTML = men.length ? `<div class="list">${men.map(r => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${dayLabel(r.date)} · ${esc(r.time || "")}</span><span class="s">${esc(r.task || "")} · ${esc(r.gite || "")}</span></div><div class="side2">${r.takenName ? `<span class="pill ok">${esc(r.takenName)}</span>` : `<span class="pill wait">Personne</span>`}</div></div>`).join("")}</div>` : `<div class="card empty">Aucune prestation prévue.</div>`;
  const soon = bons.filter(b => b.validJusquau && b.validJusquau <= addMonths(t, 2)).sort((a, b) => a.validJusquau.localeCompare(b.validJusquau)).slice(0, 6);
  $("#aBons").innerHTML = soon.length ? `<div class="list">${soon.map(b => `<div class="item"><span class="stripe"></span><div class="main"><span class="t code">${esc(b.code)}</span><span class="s">${esc(b.pour || "")}</span></div><div class="side2"><span class="small">jusqu'au ${dateShort(b.validJusquau)}</span></div></div>`).join("")}</div>` : `<div class="card empty">Aucun bon n'expire dans les 2 mois.</div>`;
}

/* La prochaine arrivée de chaque gîte et de chaque chambre de L'Inspiration (seulement la prochaine) */
function drawArrivees(S, t) {
  const P = params(S), sej = S.list("sejours").filter(s => s.statut === "Confirmée" && !s.ical && s.arr && s.arr >= t);
  const prochaine = f => sej.filter(f).sort((a, b) => a.arr.localeCompare(b.arr))[0];
  const ouvert = o => !o || o <= addDays(t, 60);
  const cases = [];
  for (const e of [...P.ents.filter(x => x.gite), ...P.ents.filter(x => !x.gite)]) {
    if (e.chambres) {
      const ch = [...e.chambres, { id: "Gite", nom: "Gîte entier" }];
      for (const c of ch) {
        const s = prochaine(x => x.ent === e.id && (x.ch || "") === c.id);
        if (s || (c.id !== "Gite" && ouvert(c.ouverture))) cases.push({ l: `${e.nom} · ${c.nom}`, s, go: "ca" });
      }
    } else {
      const s = prochaine(x => x.ent === e.id);
      if (s || ouvert(e.ouverture)) cases.push({ l: e.nom, s, go: e.gite ? "contrats" : "ca", gite: e.gite });
    }
  }
  const dans = s => { const n = Math.round((Date.parse(s.arr) - Date.parse(t)) / 864e5); return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`; };
  const pers = s => (Number(s.m?.ad ?? s.ad) || 0) + (Number(s.m?.enf ?? s.enf) || 0);
  $("#aArr").innerHTML = cases.map(({ l, s, go, gite }) => s
    ? `<button class="kpi link" data-go="${go}"><span class="l">${esc(l)}</span><span class="v" style="font-size:20px">${dayLabel(s.arr)}</span><span class="s"><b>${dans(s)}</b> · ${esc(s.client || "")} · ${pers(s)} pers. · ${Math.round((Date.parse(s.dep) - Date.parse(s.arr)) / 864e5)} nuit(s) · ${esc(s.canal || "")}</span>${gite ? `<span>${pillEtape(etapeDe(S, s))}</span>` : ""}</button>`
    : `<div class="kpi"><span class="l">${esc(l)}</span><span class="s">Aucune arrivée prévue.</span></div>`).join("");
}
