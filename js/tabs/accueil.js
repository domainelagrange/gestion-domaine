/* Tableau de bord : le CA du mois en deux chiffres, puis la semaine en calendrier
   (arrivées des logements, Day Spa, espace détente des clients des chambres, ménage).
   Onglet réservé au rôle gestion (voir TABS dans app.js). */
import { $, esc, eur, todayS, monthLabel, dayLabel, toast } from "../util.js";
import { settings } from "../settings.js";
import { caParMois, params } from "../ca/data.js";
import { COL_CARNET, ouverte, aRappeler, titre, etiquettes, objetDemande, statutTxt } from "../carnet/regles.js";
import { nuitsDe } from "../ca/calc.js";
import { mn } from "../spa/creneaux.js";
import { grilleSemaine, evSpa, plusJ, semaineLbl } from "../cal/semaine.js";

/* 7 jours à partir d'aujourd'hui (plus utile qu'une semaine du lundi, surtout en fin de semaine) */
let ctx, root, wk = todayS();

export default {
  mount(el, c) {
    ctx = c; root = el; wk = todayS();
    const h = new Date().getHours();
    el.innerHTML = `
      <div class="page-head"><div><h1>${h < 18 ? "Bonjour" : "Bonsoir"}</h1><p class="sub" style="text-transform:capitalize">${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
        <div class="actions"><button class="btn ghost" data-go="carnet" data-new="1">Nouvelle note</button><button class="btn ghost" data-go="dayspa">Nouvelle réservation Day Spa</button><button class="btn" data-go="bons" data-new="1">Nouveau bon cadeau</button></div></div>
      ${ctx.store.shared ? "" : `<div class="note">Mode local : les données sont enregistrées sur ce PC uniquement. La synchronisation entre PC sera activée à la mise en ligne.</div>`}
      <div class="kpis" id="aK"></div>
      <div id="aCn"></div>
      <div class="wkbar" style="margin-top:22px">
        <h3 style="margin:0">Les 7 jours</h3>
        <div class="mnav"><button class="iconbtn" data-act="wprev" aria-label="Semaine précédente">‹</button><span class="lbl" id="aWkLbl"></span><button class="iconbtn" data-act="wnext" aria-label="Semaine suivante">›</button></div>
        <button class="btn sm ghost" type="button" data-act="wtoday">Aujourd'hui</button>
      </div>
      <div id="aWeek"></div>`;
    el.addEventListener("click", onClick);
  },
  update() { draw(); }
};

function onClick(e) {
  const b = e.target.closest("[data-go],[data-act]"); if (!b || !root.contains(b)) return;
  if (b.dataset.go) return ctx.go(b.dataset.go, b.dataset.new ? { new: true, nouveau: true } : {});
  const a = b.dataset.act, id = b.dataset.id;
  if (a === "wprev" || a === "wnext") { wk = plusJ(wk, a === "wprev" ? -7 : 7); drawWeek(); }
  if (a === "wtoday") { wk = todayS(); drawWeek(); }
  if (a === "open") ctx.go("dayspa", { fiche: id });
  if (a === "wkres" || a === "wkferme") ctx.go("dayspa", { cal: true, resa: a === "wkres" ? id : null });
  if (a === "dem") ctx.go("carnet", { fiche: id });
  if (a === "fait") ctx.store.patch(COL_CARNET, id, { closLe: todayS() }).then(() => toast("Fait, rangé dans les archives du carnet")).catch(er => toast("Erreur : " + er.message));
  if (a === "men") ctx.go("menage");
  if (a === "arr") ctx.go(b.dataset.gite ? "contrats" : "ca");
}

function draw() {
  if (!$("#aK")) return;
  const now = new Date(), ca = caParMois(ctx.store, now.getFullYear())[now.getMonth()], mois = monthLabel(now);
  $("#aK").innerHTML = `
    <button class="kpi link" data-go="ca"><span class="l">CA net · ${esc(mois)}</span><span class="v num">${eur(ca.total)}</span><span class="s">hébergements, Day Spa et bons, hors taxes</span></button>
    <button class="kpi link" data-go="dayspa"><span class="l">CA net Day Spa · ${esc(mois)}</span><span class="v num">${eur(ca.dayspa)}</span><span class="s">hors taxes et frais SumUp</span></button>`;
  drawCarnet();
  drawWeek();
}

/* carnet : rappels du jour et demandes pas encore validées */
function drawCarnet() {
  const t = todayS(), P = params(ctx.store), L = ctx.store.list(COL_CARNET).filter(r => ouverte(r) && (r.type === "demande" || aRappeler(r, t)))
    .sort((a, b) => (a.type === "demande") - (b.type === "demande") || (a.date || "9").localeCompare(b.date || "9") || (a.creeA || 0) - (b.creeA || 0));
  $("#aCn").innerHTML = !L.length ? "" : `<div class="sec-head" style="margin:0 0 10px"><h3>Carnet : à faire et demandes en attente (${L.length})</h3><button class="linkbtn" data-go="carnet">Ouvrir le carnet</button></div>
    <div class="list">${L.slice(0, 6).map(r => { const dem = r.type === "demande";
      const s = [dem && objetDemande(r, P), r.date && dayLabel(r.date) + (dem && r.quoi === "dayspa" && r.h1 ? " à " + r.h1.replace(":", "h") : ""), r.nom !== titre(r) && r.nom, r.tel].filter(Boolean).join(" · ");
      return `<div class="item cn-item"><span class="stripe" style="--cc:${dem ? "var(--c-rep)" : "var(--c-we)"}"></span><div class="main"><button class="cn-t" data-act="dem" data-id="${esc(r.id)}">${esc(titre(r))}</button>${s ? `<span class="s">${esc(s)}</span>` : ""}</div>
        <div class="side2">${dem ? `<span class="pill wait">${esc(statutTxt(r))}</span>` : `<button class="btn sm ghost" data-act="fait" data-id="${esc(r.id)}">✓ Fait</button>`}</div></div>`; }).join("")}</div>
    ${L.length > 6 ? `<p class="muted small" style="margin:8px 0 0">et ${L.length - 6} de plus dans le carnet</p>` : ""}`;
}

/* arrivées du jour : séjours eviivo confirmés (pas les blocages iCal) */
function arrivees(d) {
  const P = params(ctx.store), ents = Object.fromEntries(P.ents.map(e => [e.id, e]));
  const nomLog = s => { const e = ents[s.ent]; if (!e) return s.ent || "Logement"; const c = e.chambres?.find(x => x.id === s.ch); return c ? `Ch. ${c.nom}` : s.ch === "Gite" ? `${e.nom} · gîte entier` : e.nom; };
  const pers = s => (Number(s.m?.ad ?? s.ad) || 0) + (Number(s.m?.enf ?? s.enf) || 0);
  return ctx.store.list("sejours").filter(s => s.arr === d && s.statut === "Confirmée" && !s.ical)
    .sort((a, b) => nomLog(a).localeCompare(nomLog(b), "fr"))
    .map(s => { const g = ents[s.ent]?.gite, n = nuitsDe(s), p = pers(s);
      const det = [s.client, p ? p + " pers." : "", n ? n + " nuit" + (n > 1 ? "s" : "") : "", s.canal].filter(Boolean).join(" · ");
      return `<button type="button" class="wkarr ${g ? "gite" : "ch"}" data-act="arr" ${g ? 'data-gite="1"' : ""} title="${esc(nomLog(s) + " · " + det)}"><b>${esc(nomLog(s))}</b><span>${esc(det)}</span></button>`; }).join("");
}

/* ménage : prestations du planning (heure + durée prévue, 2 h par défaut) */
function menage(d) {
  return ctx.store.list("menage_demandes").filter(r => r.date === d && r.time).map(r => {
    const s = mn(r.time), dur = Number(r.dur) || 2;
    return { s, e: s + Math.round(dur * 60), k: "me" + (r.takenName ? "" : " libre-men"), act: "men", id: r.id, t: r.task || "Ménage",
      st: [r.gite, r.takenName || "pas encore pris"].filter(Boolean).join(" · ") };
  });
}

function drawWeek() {
  if (!$("#aWeek")) return;
  $("#aWkLbl").textContent = semaineLbl(wk);
  const dur = Object.fromEntries(Object.entries(settings().dayspa?.dur || {}).map(([k, v]) => [k, Number(String(v).replace(",", "."))]));
  $("#aWeek").innerHTML = grilleSemaine({ wk, bandeauLbl: "Arrivées", bandeau: d => arrivees(d) + etiquettes(ctx.store, d, params(ctx.store)),
      evenements: d => [...evSpa(ctx.store, d, { dur }), ...menage(d)] })
    + `<p class="wkleg muted small"><span><i class="arr-g"></i>Arrivée gîte</span><span><i class="arr-c"></i>Arrivée chambre</span><span><i class="gr"></i>Day Spa gîte La Grange</span><span><i class="in"></i>Day Spa L'Inspiration</span><span><i class="cl"></i>Espace détente, clients des chambres</span><span><i class="fe"></i>Espace détente fermé</span><span><i class="me"></i>Ménage</span><span><i class="dm"></i>Demande en attente (carnet)</span></p>`;
}
