/* Onglet Chiffre d'affaires : import des exports eviivo, réservations par logement, tableau de bord, remplissage, caisse (les contrats ont leur propre onglet).
   Calculs : js/ca/calc.js (mêmes règles que le classeur « CA automatisé »). */
import { $, esc, eur, eur0, dateShort, todayS, addDays, toast, download, csv } from "../util.js";
import { presencesTaxe, caPeriode, calc, carteInfo, fraisConnus, fraisDe, indexPaiements, parCanal, r2, parseNum, CANAUX, modeSpa, mergeParams, moisComptable, tauxTaxe } from "../ca/calc.js";
import { detect, parseResa, parseOta, parsePaie, parseCharges, parseClients, parseSumup, lireRecapBanque, parseCSV, planImport, caisseCat, KIND_LABEL } from "../ca/eviivo.js";
import { estClasseur, lireClasseur } from "../ca/classeur.js";
import { COL_SEJ, COL_PAY, COL_PAR, params, objectifs, totauxAnnee, tauxAnnee, caParMois } from "../ca/data.js";
import { COL_FC, avecContrat, ouvrirFiche, majFiche } from "../contrat/fiche.js";
import { drawFactures, clicFacture, changeFacture, champsFacture, lireChampsFacture } from "../facture/vue.js";
import { COL_FA } from "../facture/calc.js";
export { caParMois };

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MC = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const VUES = [["tdb", "Tableau de bord"], ["resas", "Réservations"], ["remp", "Remplissage"], ["caisse", "Caisse"], ["reglages", "Réglages"]];
const pct = x => x == null || !isFinite(x) ? "—" : Math.round(x * 100) + " %";
const pct1 = x => x == null || !isFinite(x) ? "—" : (Math.round(x * 1000) / 10).toLocaleString("fr-FR") + " %";
const n2 = v => { const x = parseNum(v); return x == null ? "" : x; };
const taux2 = x => r2(x * 100).toLocaleString("fr-FR") + " %";
const sum = a => a.reduce((s, x) => s + (Number(x) || 0), 0);
let ctx, root, st, P;
/* Comptable : tout est consultable (rapports, filtres, tri, export), rien n'est modifiable */
const RO = () => ctx.store.readOnly;
const vues = () => ctx.seul ? [[ctx.seul]] : VUES; // « seul » : onglets Factures et Importer eviivo du menu
const ECRITURE = new Set(["resetM", "mvNew", "mvEdit", "ccDebut", "impSave", "clSave", "ancSave", "saveParams", "saveObj", "objReprise"]);
function lectureSeule(el) {
  if (!RO() || !el) return;
  el.querySelectorAll('[data-act="ct"], [data-mixte], [data-tx], [data-ouv], [data-obj], #rgTva, #rgTvaSpa, #rgPrev').forEach(i => i.disabled = true);
  el.querySelectorAll('[data-act="mvNew"], [data-act="ccDebut"], [data-act="saveParams"], [data-act="saveObj"]').forEach(b => b.remove());
  el.querySelector("#rgReprise")?.remove();
  el.querySelectorAll('[data-act="mvEdit"]').forEach(r => { r.classList.remove("click"); delete r.dataset.act; });
}

export default {
  mount(el, c) {
    ctx = c; root = el;
    const y = new Date().getFullYear();
    st = { vue: ctx.seul || "tdb", year: y, ent: "grange", resYear: String(y), q: "", filtre: "tout", f: { du: "", au: "", canal: "", ch: "" }, fOpen: false, sort: ["arr", 1], detEnt: "grange", imp: null, editing: null };
    el.innerHTML = `
      <div class="page-head"><div>${ctx.seul ? `<h1>${ctx.titre}</h1><p class="sub">${ctx.sous}</p>` : `<h1>Chiffre d'affaires</h1><p class="sub">Hébergements (exports eviivo), Day Spa et bons cadeaux de l'appli.</p>`}</div>
        <div class="mnav" id="caNav"><button class="iconbtn" data-act="y" data-d="-1" aria-label="Année précédente">‹</button><span class="lbl" id="caY"></span><button class="iconbtn" data-act="y" data-d="1" aria-label="Année suivante">›</button></div></div>
      <div class="subtabs" id="caTabs" ${ctx.seul ? "hidden" : ""}>${vues().map(([k, l]) => `<button data-act="vue" data-k="${k}">${l}</button>`).join("")}</div>
      <div id="caV" style="margin-top:18px"></div>
      <dialog id="caDlg"></dialog><dialog id="caTx"></dialog><dialog id="caPer"></dialog>`;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    el.addEventListener("input", onInput);
    el.addEventListener("dragover", e => { if (st.vue === "import") { e.preventDefault(); $("#dz")?.classList.add("on"); } });
    el.addEventListener("dragleave", e => { if (e.target.id === "dz") e.target.classList.remove("on"); });
    el.addEventListener("drop", e => { if (st.vue !== "import") return; e.preventDefault(); $("#dz")?.classList.remove("on"); lireFichiers([...e.dataTransfer.files]); });
  },
  update(cols) {
    majFiche(cols);
    if (cols && !cols.has("*") && ![COL_SEJ, COL_PAY, COL_PAR, "dayspa", "bons", "ca_caisse", COL_FC, COL_FA].some(c => cols.has(c))) return;
    if ($("#caDlg")?.open && st.editing) return; // ne pas redessiner pendant une saisie
    draw();
  }
};

/* ---------- rendu ---------- */
function draw() {
  if (!$("#caV")) return;
  P = params(ctx.store);
  $("#caY").textContent = st.year;
  $("#caNav").hidden = !["tdb", "remp", "caisse"].includes(st.vue);
  root.querySelectorAll("#caTabs button").forEach(b => b.setAttribute("aria-current", b.dataset.k === st.vue ? "page" : "false"));
  if (!vues().some(([k]) => k === st.vue)) st.vue = vues()[0][0];
  ({ tdb: drawTdb, resas: drawResas, factures: () => drawFactures(ctx, P, $("#caV")), remp: drawRemp, caisse: drawCaisse, import: drawImport, reglages: drawReglages })[st.vue]();
  lectureSeule($("#caV"));
}
const sejours = () => ctx.store.list(COL_SEJ);
const entNom = id => P.ents.find(e => e.id === id)?.nom || id;
const entsActifs = year => P.ents.filter(e => {
  const ouv = e.ouverture || (e.chambres || []).map(c => c.ouverture).sort()[0] || "";
  return !ouv || ouv.slice(0, 4) <= String(year);
});
/* Les nouveaux logements n'apparaissent qu'une fois qu'ils ont des chiffres */
const nouveau = e => !["grange", "inspiration"].includes(e.id);
const chNom = ch => ch === "Gite" ? "Gîte entier" : (P.ents.find(e => e.id === "inspiration")?.chambres || []).find(c => c.id === ch)?.nom || ch || "";

/* ===== Tableau de bord ===== */
function drawTdb() {
  const y = st.year, T = totauxAnnee(ctx.store, y, P), N1 = totauxAnnee(ctx.store, y - 1, P), O = objectifs(ctx.store)[y] || {};
  const ents = entsActifs(y).filter(e => !nouveau(e) || T.mois.some(m => m.ents[e.id]));
  const now = new Date(), ecoules = y < now.getFullYear() ? 12 : y === now.getFullYear() ? now.getMonth() + 1 : 0;
  const tot = r2(sum(T.mois.map(m => m.total))), totN1 = r2(sum(N1.mois.map(m => m.total)));
  const aDate = r2(sum(T.mois.slice(0, ecoules).map(m => m.total))), aDateN1 = r2(sum(N1.mois.slice(0, ecoules).map(m => m.total)));
  const prev = Number(O.prev) || 0;
  const hasBons = T.mois.some(m => m.bons) || N1.mois.some(m => m.bons);
  const srcNote = Object.entries(T.src).filter(([, v]) => v === "historique").map(([k]) => k === "spa" ? "Day Spa" : entNom(k));
  let h = `<div class="kpis">
    <div class="kpi"><span class="l">CA net ${y}</span><span class="v num">${eur0(tot)}</span><span class="s">${prev ? `${pct(tot / prev)} du prévisionnel (${eur0(prev)})` : "pas de prévisionnel saisi"}</span></div>
    <div class="kpi"><span class="l">${ecoules && ecoules < 12 ? `Janvier à ${MOIS[ecoules - 1].toLowerCase()}` : "Sur l'année"}</span><span class="v num">${eur0(ecoules < 12 ? aDate : tot)}</span><span class="s">${(ecoules < 12 ? aDateN1 : totN1) ? `${(ecoules < 12 ? aDate - aDateN1 : tot - totN1) >= 0 ? "+" : ""}${eur0((ecoules < 12 ? aDate - aDateN1 : tot - totN1))} par rapport à ${y - 1}` : `pas de chiffres ${y - 1}`}</span></div>
    <div class="kpi"><span class="l">Moyenne mensuelle</span><span class="v num">${ecoules ? eur0(aDate / ecoules) : "—"}</span><span class="s">${ecoules ? `sur ${ecoules} mois écoulé${ecoules > 1 ? "s" : ""}` : "année à venir"}</span></div>
    <div class="kpi"><span class="l">Pénalités d'annulation</span><span class="v num">${eur0(T.mois[12].total)}</span><span class="s">comptées à part, sur l'année</span></div></div>
    ${srcNote.length ? `<p class="note info">${esc(srcNote.join(", "))} : chiffres mensuels repris des anciens tableaux pour ${y}.</p>` : ""}
    <div class="tablewrap card" style="padding:0;margin-top:14px"><table class="t"><thead><tr><th>Mois</th>${ents.map(e => `<th class="r">${esc(e.nom)}</th>`).join("")}<th class="r">Day Spa net</th>${hasBons ? `<th class="r">Bons cadeaux</th>` : ""}<th class="r">Total</th><th class="r">${y - 1}</th><th class="r">Écart</th><th class="r">Objectif</th><th class="r">Reste à faire</th></tr></thead><tbody>`;
  const ligne = (lbl, m, n1, obj, cls = "") => `<tr class="${cls}"><td>${lbl}</td>${ents.map(e => `<td class="r num">${eur(m.ents[e.id] || 0)}</td>`).join("")}<td class="r num">${eur(m.spa)}</td>${hasBons ? `<td class="r num">${eur(m.bons)}</td>` : ""}<td class="r num"><b>${eur(m.total)}</b></td><td class="r num muted">${eur(n1)}</td><td class="r num" style="color:${m.total - n1 >= 0 ? "var(--ok)" : "var(--danger)"}">${m.total - n1 >= 0 ? "+" : ""}${eur(m.total - n1)}</td><td class="r num">${obj ? eur0(obj) : "—"}</td><td class="r num">${obj ? (m.total >= obj ? `<span style="color:var(--ok);font-weight:600">+${eur0(m.total - obj)}</span>` : eur0(obj - m.total)) : "—"}</td></tr>`;
  T.mois.slice(0, 12).forEach((m, i) => h += ligne(MOIS[i], m, N1.mois[i].total, Number(O.obj?.[i]) || 0));
  h += ligne("Pénalités d'annulation", T.mois[12], N1.mois[12].total, 0, "muted");
  const totRow = { ents: Object.fromEntries(ents.map(e => [e.id, sum(T.mois.map(m => m.ents[e.id]))])), spa: sum(T.mois.map(m => m.spa)), bons: sum(T.mois.map(m => m.bons)), total: tot };
  const objT = sum(O.obj || []);
  h += `</tbody><tfoot>${ligne("Total", totRow, totN1, objT).replace(/<tr class="">/, "<tr>")}</tfoot></table></div>
    <p class="muted small">Net = montant facturé − commissions des plateformes − frais de carte − taxe de séjour − TVA. Un séjour compte dans le mois de sa dernière nuit. Depuis janvier 2027, « Formule Express » et crémant ajoutés à un séjour : TVA à 20 %, une fois le rapport eviivo des suppléments importé. Day Spa : hors TVA (÷ 1,20). Bons prestation : au mois de la vente, hors TVA (÷ 1,20), et pas recomptés au Day Spa. Cartes cadeaux montant : comptées quand elles servent (dans le Day Spa ou le séjour), et le reste jamais utilisé au mois de l'expiration. Depuis décembre 2026, les frais SumUp des Day Spa et des bons sont déduits, ceux d'un bon au mois de sa vente.</p>`;
  /* détail par logement */
  const de = P.ents.find(e => e.id === st.detEnt) || P.ents[0], D = T.detail[de.id], D1 = N1.detail[de.id];
  h += `<section class="sec" style="margin-top:22px"><div class="sec-head" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Détail par logement</h2>
    <div class="seg">${entsActifs(y).map(e => `<button data-act="detEnt" data-k="${e.id}" aria-pressed="${e.id === de.id}">${esc(e.nom)}</button>`).join("")}</div></div>
    ${T.src[de.id] === "historique" ? `<p class="note info">Pour ${y}, seuls les totaux mensuels de ${esc(de.nom)} sont connus (anciens tableaux).</p>` : ""}
    <div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Mois</th><th class="r">Résas</th><th class="r">Nuits</th><th class="r">Nuitées</th><th class="r">Facturé</th><th class="r">Commissions</th><th class="r">Frais carte</th><th class="r">Taxe séjour</th><th class="r">TVA</th><th class="r">Net</th><th class="r">% charges</th><th class="r">Net / nuit</th><th class="r">Net ${y - 1}</th></tr></thead><tbody>`;
  const dl = (lbl, r, n1) => `<tr><td>${lbl}</td><td class="r num">${r.n || ""}</td><td class="r num">${r.nuits || ""}</td><td class="r num">${r.nuitees || ""}</td><td class="r num">${eur(r.montant)}</td><td class="r num">${eur(r.fraisSite)}</td><td class="r num">${eur(r.fraisCarte)}</td><td class="r num">${eur(r.taxe)}</td><td class="r num">${eur(r.tva)}</td><td class="r num"><b>${eur(r.net)}</b></td><td class="r num">${r.montant ? pct(1 - r.net / r.montant) : "—"}</td><td class="r num">${r.nuits ? eur(r.net / r.nuits) : "—"}</td><td class="r num muted">${eur(n1)}</td></tr>`;
  D.slice(0, 12).forEach((r, i) => h += dl(MOIS[i], r, D1[i].net));
  h += dl("Pénalités", D[12], D1[12].net);
  const DT = D.reduce((a, r) => { for (const k in r) a[k] = (a[k] || 0) + r[k]; return a; }, {});
  h += `</tbody><tfoot>${dl("Total", DT, sum(D1.map(r => r.net)))}</tfoot></table></div></section>`;
  /* sources */
  const pc = parCanal(sejours(), P, y), keys = [...new Set([...CANAUX, ...Object.keys(pc)])].filter(k => pc[k]);
  const table = (titre, get) => {
    const rows = keys.map(k => ({ k, ...get(k) })).filter(r => r.n), N = sum(rows.map(r => r.n)), NET = sum(rows.map(r => r.net));
    if (!N) return "";
    return `<div><h3 style="margin:0 0 8px">${esc(titre)}</h3><div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Source</th><th class="r">Séjours</th><th class="r">%</th><th class="r">Net</th><th class="r">% du net</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${esc(r.k)}</td><td class="r num">${r.n}</td><td class="r num">${pct(r.n / N)}</td><td class="r num">${eur0(r.net)}</td><td class="r num">${pct(r.net / NET)}</td></tr>`).join("")}
      </tbody><tfoot><tr><td>Total</td><td class="r num">${N}</td><td class="r num">100 %</td><td class="r num">${eur0(NET)}</td><td class="r num">100 %</td></tr></tfoot></table></div></div>`;
  };
  const parEnt = P.ents.map(e => table(e.nom, k => pc[k][e.id] || { n: 0, net: 0 })).filter(Boolean);
  if (parEnt.length) {
    const tous = parEnt.length > 1 ? table("Tous les logements", k => ({ n: sum(Object.values(pc[k]).map(v => v.n)), net: sum(Object.values(pc[k]).map(v => v.net)) })) : "";
    h += `<section class="sec" style="margin-top:22px"><h2>Sources des réservations</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:18px">${parEnt.join("")}${tous}</div></section>`;
  }
  $("#caV").innerHTML = h;
}

/* ===== Réservations ===== */
const SORTS = { arr: s => s.arr || "", client: s => (s.client || "").toLowerCase(), montant: s => s._c.montant, net: s => s._c.net, canal: s => s.canal || "", nuits: s => s._c.nuits };
function listeResas() {
  const idx = indexPaiements(ctx.store.list(COL_PAY)), q = st.q.trim().toLowerCase();
  let L = sejours().filter(s => s.ent === st.ent && !s.ical);
  const F = st.f, periode = F.du || F.au;
  if (st.resYear !== "tout" && !periode) L = L.filter(s => (s.arr || "").startsWith(st.resYear) || (calc(s, P).mois || "").startsWith(st.resYear));
  if (F.du) L = L.filter(s => (s.arr || "") >= F.du);
  if (F.au) L = L.filter(s => s.arr && s.arr <= F.au);
  if (F.canal) L = L.filter(s => (s.canal || "(sans canal)") === F.canal);
  if (F.ch && st.ent === "inspiration") L = L.filter(s => (s.ch || "") === F.ch);
  L.forEach(s => { s._c = calc(s, P); s._k = carteInfo(s, idx); });
  if (q) L = L.filter(s => [s.client, s.id, s.canal, s.m?.comment, chNom(s.ch)].some(v => String(v || "").toLowerCase().includes(q)));
  if (st.filtre === "averifier") L = L.filter(s => s._k.aVerifier);
  else if (st.filtre === "annulees") L = L.filter(s => s._c.type !== "Séjour");
  else if (st.filtre === "corrigees") L = L.filter(s => s.m && Object.keys(s.m).some(k => k !== "verif" && k !== "fcAuto" && !(k === "fraisCarte" && s.m.fcAuto) && s.m[k] !== "" && s.m[k] != null));
  else L = L.filter(s => s._c.type !== "Annulée");
  const [k, d] = st.sort, f = SORTS[k] || SORTS.arr;
  return L.sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * d || (a.arr || "").localeCompare(b.arr || ""); });
}
function drawResas() {
  const all = sejours(), years = [...new Set(all.filter(s => s.ent === st.ent).map(s => (s.arr || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  if (!years.includes(String(new Date().getFullYear()))) years.unshift(String(new Date().getFullYear()));
  const L = listeResas(), idx = indexPaiements(ctx.store.list(COL_PAY));
  const nbVerif = all.filter(s => s.ent === st.ent && !s.ical && carteInfo(s, idx).aVerifier).length;
  const insp = st.ent === "inspiration", F = st.f;
  const canaux = [...new Set(all.filter(s => s.ent === st.ent && !s.ical).map(s => s.canal || "(sans canal)"))].sort((a, b) => a.localeCompare(b, "fr"));
  const chambres = insp ? [...(P.ents.find(e => e.id === "inspiration")?.chambres || []).map(c => c.id), ...new Set(all.filter(s => s.ent === "inspiration" && s.ch).map(s => s.ch))].filter((v, i, a) => a.indexOf(v) === i) : [];
  const nbF = [F.du || F.au, F.canal, insp && F.ch].filter(Boolean).length;
  const th = (k, l, r) => `<th class="${r ? "r " : ""}${SORTS[k] ? "sortable" : ""}" ${SORTS[k] ? `data-act="sort" data-k="${k}"` : ""}>${l}${st.sort[0] === k ? ` <span class="arr">${st.sort[1] > 0 ? "▲" : "▼"}</span>` : ""}</th>`;
  const T = L.reduce((a, s) => { a.m += s._c.montant; a.fs += s._c.fraisSite; a.fc += s._c.fraisCarte; a.t += s._c.taxe; a.v += s._c.tva; a.n += s._c.net; a.nu += s._c.nuits; return a; }, { m: 0, fs: 0, fc: 0, t: 0, v: 0, n: 0, nu: 0 });
  $("#caV").innerHTML = `
    <div class="toolbar" style="margin-bottom:12px">
      <div class="seg">${P.ents.map(e => `<button data-act="ent" data-k="${e.id}" aria-pressed="${e.id === st.ent}">${esc(e.nom)}</button>`).join("")}</div>
      <select id="resYear" aria-label="Année" style="width:auto" ${F.du || F.au ? 'disabled title="Une période est choisie dans les filtres"' : ""}>${years.map(y => `<option ${y === st.resYear ? "selected" : ""}>${y}</option>`).join("")}<option value="tout" ${st.resYear === "tout" ? "selected" : ""}>Toutes les années</option></select>
      <input type="search" id="resQ" placeholder="Client, N°, canal…" value="${esc(st.q)}">
      <button class="btn ${nbF ? "" : "ghost "}sm" data-act="fToggle" aria-expanded="${st.fOpen}">Filtres${nbF ? ` (${nbF})` : ""} ${st.fOpen ? "▴" : "▾"}</button>
      <div class="seg">${[["tout", "Séjours"], ["averifier", `Carte à vérifier${nbVerif ? ` (${nbVerif})` : ""}`], ["annulees", "Annulations"], ["corrigees", "Corrigées"]].map(([k, l]) => `<button data-act="filtre" data-k="${k}" aria-pressed="${k === st.filtre}">${l}</button>`).join("")}</div>
      <button class="btn ghost sm" data-act="exportCsv">Exporter (tableur)</button>
      <button class="btn ghost sm" data-act="taxeOpen">Rapport taxe de séjour</button>
      <button class="btn ghost sm" data-act="perOpen">CA TTC d'une période</button>
      ${RO() ? "" : `<button class="btn ghost sm" data-act="versFactures">Factures du mois</button>`}
    </div>
    ${st.fOpen ? `<div class="card filtres">
      <label class="f">Arrivée du<input type="date" id="fDu" value="${esc(F.du)}"></label>
      <label class="f">au<input type="date" id="fAu" value="${esc(F.au)}"></label>
      <label class="f">Canal<select id="fCanal"><option value="">Tous les canaux</option>${canaux.map(c => `<option ${c === F.canal ? "selected" : ""}>${esc(c)}</option>`).join("")}${F.canal && !canaux.includes(F.canal) ? `<option selected>${esc(F.canal)}</option>` : ""}</select></label>
      ${insp ? `<label class="f">Chambre<select id="fCh"><option value="">Toutes les chambres</option>${chambres.map(c => `<option value="${esc(c)}" ${c === F.ch ? "selected" : ""}>${esc(chNom(c))}</option>`).join("")}</select></label>` : ""}
      <button class="btn ghost sm" data-act="fReset" ${nbF ? "" : "disabled"}>Réinitialiser</button>
      <p class="muted small" style="flex-basis:100%;margin:0">Les filtres s'ajoutent à la recherche et aux boutons Séjours, Annulations… Le total en bas du tableau et l'export suivent les filtres. Une période remplace le choix de l'année.</p>
    </div>` : ""}
    ${L.length ? `<div class="tablewrap card" style="padding:0"><table class="t"><thead><tr>${th("arr", "Arrivée")}<th>Départ</th>${th("nuits", "Nuits", 1)}${th("client", "Client")}${insp ? "<th>Chambre</th>" : ""}${th("canal", "Canal")}${th("montant", "Montant", 1)}<th class="r">Commission</th><th class="r">Frais carte</th><th class="r">Taxe séjour</th><th class="r">TVA</th>${th("net", "Net", 1)}</tr></thead><tbody>
      ${L.map(s => `<tr class="click" data-act="open" data-id="${esc(s.id)}" ${s._c.type !== "Séjour" ? 'style="opacity:.75"' : ""}><td>${dateShort(s.arr)}</td><td>${dateShort(s.dep)}</td><td class="r num">${s._c.nuits}</td><td class="wrap">${esc(s.client || "")}<span class="badges">${s._c.type === "Pénalité" ? `<span class="pill off">Pénalité</span>` : s._c.type === "Correction" ? `<span class="pill off">Correction</span>` : s._c.type === "Annulée" ? `<span class="pill off">Annulée</span>` : ""}${s._k.aVerifier ? ` <span class="pill wait" title="Paiement par carte de ${eur(s._k.carte)} : frais à vérifier">Carte à vérifier</span>` : ""}${s.fx ? ` <span class="pill off">Ancien tableau</span>` : ""}${s.m?.comment ? ` <span title="${esc(s.m.comment)}">💬</span>` : ""}</span></td>${insp ? `<td>${esc(chNom(s.ch))}</td>` : ""}<td>${esc(s.canal || "")}</td><td class="r num">${eur(s._c.montant)}</td><td class="r num">${eur(s._c.fraisSite)}</td><td class="r num">${eur(s._c.fraisCarte)}</td><td class="r num">${eur(s._c.taxe)}</td><td class="r num">${eur(s._c.tva)}</td><td class="r num"><b>${eur(s._c.net)}</b></td>
        </tr>`).join("")}
      </tbody><tfoot><tr><td colspan="2">${L.length} réservation${L.length > 1 ? "s" : ""}</td><td class="r num">${T.nu}</td><td colspan="${insp ? 3 : 2}"></td><td class="r num">${eur(T.m)}</td><td class="r num">${eur(T.fs)}</td><td class="r num">${eur(T.fc)}</td><td class="r num">${eur(T.t)}</td><td class="r num">${eur(T.v)}</td><td class="r num">${eur(T.n)}</td><td></td></tr></tfoot></table></div>`
      : `<div class="card empty">${all.some(s => s.ent === st.ent) ? "Aucune réservation ne correspond." : `Aucune réservation pour ${esc(entNom(st.ent))} pour l'instant. Elles apparaîtront après un import eviivo.`}</div>`}
    <p class="muted small">${RO() ? "Cliquez sur une réservation pour voir son détail." : "Cliquez sur une réservation pour corriger les frais de carte, le montant, le nombre de personnes, le mois comptable…"}</p>`;
}

/* Rapport taxe de séjour : adultes et enfants présents nuit par nuit, sur une période */
function openTaxe() {
  const d = $("#caTx"), now = new Date(), m0 = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)), m1 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0));
  st.tx = st.tx || { du: m0.toISOString().slice(0, 10), au: m1.toISOString().slice(0, 10), ents: [st.ent] };
  d.innerHTML = `<div class="dh"><h2>Rapport taxe de séjour</h2><button class="iconbtn" type="button" data-act="taxeClose" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <div class="grid2"><label class="f">Du<input type="date" id="txDu" value="${st.tx.du}"></label><label class="f">Au (dernière nuit incluse)<input type="date" id="txAu" value="${st.tx.au}"></label></div>
      <div style="display:flex;gap:14px;flex-wrap:wrap">${P.ents.map(e => `<label class="check"><input type="checkbox" data-txent="${e.id}" ${st.tx.ents.includes(e.id) ? "checked" : ""}> ${esc(e.nom)}</label>`).join("")}</div>
      <div id="txRes"></div>
    </div>
    <div class="df"><button class="btn ghost" type="button" data-act="taxeClose">Fermer</button><button class="btn" type="button" data-act="taxeCsv">Télécharger (tableur)</button></div>`;
  d.querySelectorAll("input").forEach(i => i.addEventListener("change", () => { lireTaxe(); drawTaxe(); }));
  d.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => b.dataset.act === "taxeCsv" ? csvTaxe() : d.close()));
  drawTaxe(); d.showModal();
}
function lireTaxe() {
  st.tx = { du: $("#txDu").value, au: $("#txAu").value, ents: [...$("#caTx").querySelectorAll("[data-txent]")].filter(i => i.checked).map(i => i.dataset.txent) };
}
function rapportTaxe() {
  const { du, au, ents } = st.tx; if (!du || !au || au < du || !ents.length) return null;
  return presencesTaxe(sejours(), P, du, au, ents);
}
function drawTaxe() {
  const R = rapportTaxe(), el = $("#txRes"); if (!el) return;
  if (!R) { el.innerHTML = `<p class="muted">Choisissez une période et au moins un logement.</p>`; return; }
  const E = st.tx.ents, tot = e => R.jours.reduce((a, j) => ({ u: a.u + j.ents[e].u, ad: a.ad + j.ents[e].ad, enf: a.enf + j.ents[e].enf, taxe: r2(a.taxe + j.ents[e].taxe) }), { u: 0, ad: 0, enf: 0, taxe: 0 });
  el.innerHTML = `<div class="tablewrap" style="max-height:46vh"><table class="t"><thead><tr><th>Nuit du</th>${E.map(e => `<th class="r">${esc(entNom(e))}<br>unités</th><th class="r">adultes</th><th class="r">enfants</th><th class="r">taxe</th>`).join("")}</tr></thead><tbody>
    ${R.jours.map(j => `<tr><td>${dateShort(j.date)}</td>${E.map(e => `<td class="r num">${j.ents[e].u || ""}</td><td class="r num">${j.ents[e].ad || ""}</td><td class="r num">${j.ents[e].enf || ""}</td><td class="r num muted">${j.ents[e].taxe ? eur(j.ents[e].taxe) : ""}</td>`).join("")}</tr>`).join("")}
    </tbody><tfoot><tr><td>Total</td>${E.map(e => { const t = tot(e); return `<td class="r num">${t.u}</td><td class="r num">${t.ad}</td><td class="r num">${t.enf}</td><td class="r num">${eur(t.taxe)}</td>`; }).join("")}</tr></tfoot></table></div>
    <p class="muted small">${R.sejours.length} séjour(s) confirmé(s) sur la période${R.exclus.length ? `, sans les ${R.exclus.length} séjour(s) Airbnb (${R.exclus.reduce((a, s) => a + s.ad * s.nuits, 0)} nuits d'adultes), dont Airbnb reverse lui-même la taxe` : ""}. Unités = chambres ou gîtes occupés cette nuit-là (L'Inspiration louée en gîte entier = 1 unité). Adultes et enfants = personnes présentes la nuit qui commence ce jour-là. Taxe = adultes × taux du logement (Réglages). Le fichier contient aussi le détail par séjour.</p>`;
}
function csvTaxe() {
  lireTaxe(); const R = rapportTaxe(); if (!R) return toast("Choisissez une période et au moins un logement");
  const E = st.tx.ents, n = v => typeof v === "number" ? String(v).replace(".", ",") : v;
  const rows = [["Nuit du", ...E.flatMap(e => [`${entNom(e)} unités`, `${entNom(e)} adultes`, `${entNom(e)} enfants`, `${entNom(e)} taxe`])],
    ...R.jours.map(j => [j.date, ...E.flatMap(e => [j.ents[e].u, j.ents[e].ad, j.ents[e].enf, j.ents[e].taxe])].map(n)),
    ["Total", ...E.flatMap(e => { const a = R.jours.map(j => j.ents[e]); return [a.reduce((x, o) => x + o.u, 0), a.reduce((x, o) => x + o.ad, 0), a.reduce((x, o) => x + o.enf, 0), r2(a.reduce((x, o) => x + o.taxe, 0))]; })].map(n),
    [], ["Détail par séjour"], ["N°", "Logement", "Chambre", "Client", "Arrivée", "Départ", "Nuits sur la période", "Adultes", "Enfants", "Taxe", "Canal"],
    ...R.sejours.map(s => [s.id, entNom(s.ent), chNom(s.ch), s.client, s.arr, s.dep, s.nuits, s.ad, s.enf, s.taxe, s.canal].map(n)),
    ...(R.exclus.length ? [[], ["Non comptés : taxe collectée et reversée par Airbnb"], ["N°", "Logement", "Chambre", "Client", "Arrivée", "Départ", "Nuits sur la période", "Adultes", "Enfants", "", "Canal"],
      ...R.exclus.map(s => [s.id, entNom(s.ent), chNom(s.ch), s.client, s.arr, s.dep, s.nuits, s.ad, s.enf, "", s.canal].map(n))] : [])];
  download(`taxe-sejour-${st.tx.du}-au-${st.tx.au}.csv`, csv(rows), "text/csv");
}

/* CA TTC d'une période, pour comparer avec le rapport « Chiffres clés » d'eviivo */
function openPeriode() {
  const d = $("#caPer"), now = new Date(), m0 = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)), m1 = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 0));
  st.per = st.per || { du: m0.toISOString().slice(0, 10), au: m1.toISOString().slice(0, 10), ents: [st.ent] };
  d.innerHTML = `<div class="dh"><h2>CA TTC d'une période</h2><button class="iconbtn" type="button" data-x="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <div class="grid2"><label class="f">Du<input type="date" id="pDu" value="${st.per.du}"></label><label class="f">Au (dernière nuit incluse)<input type="date" id="pAu" value="${st.per.au}"></label></div>
      <div style="display:flex;gap:14px;flex-wrap:wrap">${P.ents.map(e => `<label class="check"><input type="checkbox" data-pent="${e.id}" ${st.per.ents.includes(e.id) ? "checked" : ""}> ${esc(e.nom)}</label>`).join("")}</div>
      <div id="pRes"></div>
    </div>
    <div class="df"><button class="btn ghost" type="button" data-x="close">Fermer</button><button class="btn" type="button" data-x="csv">Télécharger (tableur)</button></div>`;
  d.querySelectorAll("input").forEach(i => i.addEventListener("change", () => { st.per = { du: $("#pDu").value, au: $("#pAu").value, ents: [...d.querySelectorAll("[data-pent]")].filter(i => i.checked).map(i => i.dataset.pent) }; drawPeriode(); }));
  d.querySelectorAll("[data-x]").forEach(b => b.addEventListener("click", () => b.dataset.x === "csv" ? csvPeriode() : d.close()));
  drawPeriode(); d.showModal();
}
const perOk = () => st.per.du && st.per.au && st.per.au >= st.per.du && st.per.ents.length;
function drawPeriode() {
  const el = $("#pRes"); if (!el) return;
  if (!perOk()) { el.innerHTML = `<p class="muted">Choisissez une période et au moins un logement.</p>`; return; }
  const R = caPeriode(sejours(), P, st.per.du, st.per.au, st.per.ents), E = st.per.ents;
  const T = k => r2(sum(E.map(e => R[e][k])));
  el.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Logement</th><th class="r">Séjours arrivés</th><th class="r">Nuits</th><th class="r">CA TTC</th><th class="r">dont taxe de séjour</th></tr></thead><tbody>
    ${E.map(e => `<tr><td>${esc(entNom(e))}</td><td class="r num">${R[e].nArr}</td><td class="r num">${R[e].nuitsA}</td><td class="r num"><b>${eur(R[e].arrivee)}</b></td><td class="r num muted">${eur(R[e].taxeA)}</td></tr>`).join("")}
    </tbody>${E.length > 1 ? `<tfoot><tr><td>Total</td><td class="r num">${T("nArr")}</td><td class="r num">${T("nuitsA")}</td><td class="r num">${eur(T("arrivee"))}</td><td class="r num">${eur(T("taxeA"))}</td></tr></tfoot>` : ""}</table></div>
    <p class="muted small">Séjours confirmés arrivés dans la période, comptés en entier (même s'ils se terminent après), montant facturé TTC avec vos corrections. Le détail séjour par séjour est dans le fichier.</p>`;
}
function csvPeriode() {
  if (!perOk()) return toast("Choisissez une période et au moins un logement");
  const R = caPeriode(sejours(), P, st.per.du, st.per.au, st.per.ents), n = v => typeof v === "number" ? String(v).replace(".", ",") : v;
  const rows = [["Logement", "N°", "Client", "Chambre", "Arrivée", "Départ", "Canal", "Nuits", "Montant TTC", "dont taxe de séjour"]];
  st.per.ents.forEach(e => R[e].lignes.forEach(l => rows.push([entNom(e), l.id, l.client, chNom(l.ch), l.arr, l.dep, l.canal, l.nuits, l.montant, l.taxe].map(n))));
  download(`ca-ttc-${st.per.du}-au-${st.per.au}.csv`, csv(rows), "text/csv");
}

/* Fiche d'une réservation */
function openFiche(id) {
  const s = ctx.store.get(COL_SEJ, id); if (!s) return;
  st.editing = id;
  const idx = indexPaiements(ctx.store.list(COL_PAY)), k = carteInfo(s, idx), c = calc(s, P), m = s.m || {}, ct = s.ct || {};
  const c0 = calc({ ...s, m: { ...m, taxe: null, tva: null, fraisCarte: null } }, P);
  const gite = P.ents.find(e => e.id === s.ent)?.gite;
  const v = x => x == null ? "" : esc(String(x));
  const caisse = ctx.store.list(COL_PAY).filter(p => p.resa === s.id && p.caisse);
  const pays = [...k.paiements.filter(p => p.carte), ...caisse.filter(p => !p.carte)].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const parCarte = k.paiements.filter(p => p.carte), connus = parCarte.filter(fraisConnus);
  const d = $("#caDlg");
  d.innerHTML = `<form method="dialog" id="fSej">
    <div class="dh"><h2>${esc(s.client || "Réservation")} <span class="muted small" style="font-weight:500">N° ${esc(s.id)}</span></h2><button class="iconbtn" type="button" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <dl class="kv">
        <dt>Logement</dt><dd>${esc(entNom(s.ent))}${s.ch ? " · " + esc(chNom(s.ch)) : ""}</dd>
        <dt>Séjour</dt><dd>${dateShort(s.arr)} → ${dateShort(s.dep)} · ${c.nuits} nuit${c.nuits > 1 ? "s" : ""}</dd>
        <dt>Personnes (export)</dt><dd>${s.ad || 0} adulte${s.ad > 1 ? "s" : ""}${s.enf ? `, ${s.enf} enfant${s.enf > 1 ? "s" : ""}` : ""}</dd>
        <dt>Canal · statut</dt><dd>${esc(s.canal || "")} · ${esc(s.statut || (s.fx ? "Ancien tableau" : ""))}${s.resaLe ? ` · réservé le ${dateShort(s.resaLe)}` : ""}</dd>
        ${s.fx ? "" : `<dt>Montant (export)</dt><dd class="num">${eur(s.montant)}${s.com != null ? ` · commission OTA ${eur(s.com)}` : ""}${s.fcb ? ` · frais carte Booking ${eur(s.fcb)}` : ""}</dd>`}
      </dl>
      ${s.fx ? `<p class="note info">Réservation reprise des anciens tableaux : ses montants sont figés.</p>` : `
      <h3 style="margin:6px 0 0">Corrections <span class="muted small" style="font-weight:500">(laisser vide = valeur de l'export)</span></h3>
      <div class="grid3">
        <label class="f">Montant facturé<input type="text" inputmode="decimal" id="fxMontant" value="${m.ajust ? v(r2((Number(s.montant) || 0) + (Number(m.ajust) || 0))) : ""}" placeholder="${v(s.montant)}"></label>
        <label class="f">Adultes<input type="number" min="0" id="fxAd" value="${v(m.ad)}" placeholder="${v(s.ad)}"></label>
        <label class="f">Enfants<input type="number" min="0" id="fxEnf" value="${v(m.enf)}" placeholder="${v(s.enf)}"></label>
        <label class="f">Commission / frais de site<input type="text" inputmode="decimal" id="fxSite" value="${v(m.fraisSite)}" placeholder="${v(s.com ?? 0)}"></label>
        <label class="f">Frais de carte${s.fcb ? " en plus de Booking" : ""}<input type="text" inputmode="decimal" id="fxCarte" value="${v(m.fraisCarte)}" placeholder="0"></label>
        <label class="f">Mois comptable<input type="month" id="fxMois" value="${v(m.mois)}" placeholder="${v(moisComptable(s.arr, s.dep))}"></label>
        <label class="f">Taxe de séjour<input type="text" inputmode="decimal" id="fxTaxe" value="${v(m.taxe)}" placeholder="${v(c0.taxe)}"></label>
        <label class="f">TVA<input type="text" inputmode="decimal" id="fxTva" value="${v(m.tva)}" placeholder="${v(c0.tva)}"></label>
        ${m.pers != null && m.pers !== "" ? `<label class="f">Personnes (stats)<input type="number" min="0" id="fxPers" value="${v(m.pers)}"></label>` : ""}
      </div>
      <div class="card" style="background:var(--sunk);padding:12px 14px" id="fxCalc"></div>
      ${pays.length ? `<h3 style="margin:6px 0 0">Paiements reçus</h3><div class="tablewrap"><table class="t"><tbody>${pays.map(p => `<tr><td>${dateShort(p.date)}</td><td>${esc(p.meth)}${p.typeCarte ? ` · ${esc(p.typeCarte)}` : ""}</td><td class="muted">${esc(p.desc || "")}</td><td class="r num">${eur(p.carte || p.caisse)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${k.carte ? `<label class="check"><input type="checkbox" id="fxVerif" ${!k.aVerifier ? "checked" : ""}> Frais de carte vérifiés pour ${eur(k.carte)} payés par carte${m.verif && m.verif !== "x" && Math.abs(m.verif - k.carte) > 0.005 ? ` <span class="pill wait">nouveau paiement depuis la vérification (${eur(m.verif)})</span>` : ""}</label>${m.fcAuto ? `<p class="muted small" style="margin:0">Frais remplis par l'appli.</p>` : connus.length ? `<p class="muted small" style="margin:0">Frais connus : ${eur(fraisDe(connus, P))} pour ${eur(sum(connus.map(p => Number(p.carte))))}.</p>` : ""}${connus.length < parCarte.length ? `<p class="muted small" style="margin:0">${eur(sum(parCarte.filter(p => !fraisConnus(p)).map(p => Number(p.carte))))} passés par le TPE virtuel : frais connus avec le récap de la banque du mois.</p>` : ""}` : ""}`}
      ${gite ? `<h3 style="margin:6px 0 0">Contrat</h3><div class="chips" style="display:flex;gap:14px;flex-wrap:wrap">
        ${[["form", "Formulaire envoyé"], ["envoye", "Contrat envoyé"], ["signe", "Contrat signé"], ["merci", "Remerciements"]].map(([k2, l]) => `<label class="check"><input type="checkbox" id="ct_${k2}" ${ct[k2] ? "checked" : ""}> ${l}</label>`).join("")}</div>
        ${avecContrat(s) && !RO() ? `<div><button class="btn line sm" type="button" data-act="fiche" data-id="${esc(s.id)}">Fiche client, formulaire et contrat</button></div>` : ""}` : ""}
      ${s.fx || RO() ? "" : champsFacture(ctx, P, s)}
      <label class="f">Commentaire<input type="text" id="fxCom" maxlength="300" value="${v(m.comment)}"></label>
    </div>
    <div class="df">${s.m && !s.fx ? `<button class="btn ghost" type="button" data-act="resetM" style="margin-right:auto">Revenir aux valeurs de l'export</button>` : ""}<button class="btn ghost" type="button" data-act="close">Annuler</button><button class="btn" type="submit">Enregistrer</button></div>
  </form>`;
  if (RO()) {
    d.querySelectorAll("#fSej input").forEach(i => i.disabled = true);
    d.querySelectorAll('#fSej [type="submit"], #fSej [data-act="resetM"]').forEach(b => b.remove());
    d.querySelector('#fSej .df [data-act="close"]').textContent = "Fermer";
  }
  $("#fSej").addEventListener("submit", e => { e.preventDefault(); saveFiche(); });
  $("#fSej").addEventListener("input", () => recalcFiche());
  recalcFiche();
  d.showModal();
  d.addEventListener("close", () => { st.editing = null; draw(); }, { once: true });
}
function lireFiche(s) {
  const m = { ...(s.m || {}) }, val = id => $("#" + id)?.value.trim() ?? "";
  if (!s.fx) {
    const mt = parseNum(val("fxMontant")); m.ajust = mt == null ? null : r2(mt - (Number(s.montant) || 0));
    for (const [k, id] of [["ad", "fxAd"], ["enf", "fxEnf"], ["fraisSite", "fxSite"], ["fraisCarte", "fxCarte"], ["taxe", "fxTaxe"], ["tva", "fxTva"], ["pers", "fxPers"]]) {
      if (!$("#" + id)) continue; const x = parseNum(val(id)); m[k] = x;
    }
    m.mois = val("fxMois") || null;
    if (m.fraisCarte !== parseNum(s.m?.fraisCarte)) delete m.fcAuto; // frais repris à la main : l'appli n'y touche plus
    const cb = $("#fxVerif");
    if (cb) { const k = carteInfo(s, indexPaiements(ctx.store.list(COL_PAY))); m.verif = cb.checked ? (s.m?.verif === "x" ? "x" : k.carte) : null; if (!cb.checked) delete m.fcAuto; }
  }
  m.comment = val("fxCom") || null;
  for (const k in m) if (m[k] == null || m[k] === "" || (k === "ajust" && !m[k])) delete m[k];
  return m;
}
function recalcFiche() {
  const s = ctx.store.get(COL_SEJ, st.editing); if (!s || s.fx || !$("#fxCalc")) return;
  const c = calc({ ...s, m: lireFiche(s) }, P);
  $("#fxCalc").innerHTML = `<div class="num" style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:baseline">
    <span>${eur(c.montant)}</span><span class="muted">− commission ${eur(c.fraisSite)}</span><span class="muted">− frais carte ${eur(c.fraisCarte)}</span><span class="muted">− taxe ${eur(c.taxe)}</span><span class="muted">− TVA ${eur(c.tva)}</span><span>= <b>${eur(c.net)}</b> net</span>
    <span class="muted small" style="flex-basis:100%">${c.type === "Séjour" ? `Compté en ${MOIS[+c.mois.slice(5, 7) - 1].toLowerCase()} ${c.mois.slice(0, 4)}` : c.type === "Pénalité" ? `Pénalité d'annulation ${c.mois.slice(0, 4)}` : c.type === "Correction" ? `Correction déduite de ${MOIS[+c.mois.slice(5, 7) - 1].toLowerCase()} ${c.mois.slice(0, 4)}` : "Annulée : non comptée"}${c.type === "Séjour" && !s.m?.taxe ? ` · taxe de séjour ${eur(tauxTaxe(P, +s.arr.slice(0, 4), s.ent))} par adulte et par nuit` : ""}</span></div>`;
}
async function saveFiche() {
  if (RO()) return;
  const s = ctx.store.get(COL_SEJ, st.editing); if (!s) return;
  const m = lireFiche(s), ct = { ...(s.ct || {}) };
  ["form", "envoye", "signe", "merci"].forEach(k => { const cb = $("#ct_" + k); if (cb) { if (cb.checked) ct[k] = true; else delete ct[k]; } });
  const data = { ...s }; delete data.id; delete data.owner;
  if (Object.keys(m).length) data.m = m; else delete data.m;
  if (Object.keys(ct).length) data.ct = ct; else delete data.ct;
  const fa = lireChampsFacture(s); if (fa && Object.keys(fa).length) data.fa = fa; else delete data.fa;
  try { await ctx.store.put(COL_SEJ, s.id, data); toast("Réservation enregistrée"); $("#caDlg").close(); }
  catch (e) { toast("Erreur : " + e.message); }
}

/* ===== Remplissage ===== */
function drawRemp() {
  const y = st.year, R = tauxAnnee(ctx.store, y, P), R1 = tauxAnnee(ctx.store, y - 1, P);
  const insp = P.ents.find(e => e.id === "inspiration"), rooms = (insp?.chambres || []).filter(c => !c.ouverture || c.ouverture.slice(0, 4) <= String(y));
  const gites = P.ents.filter(e => e.gite && e.id !== "grange" && (!e.ouverture || e.ouverture.slice(0, 4) <= String(y)));
  const moy = a => { const v = a.filter(x => x != null); return v.length ? sum(v) / v.length : null; };
  let h = `<div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Mois</th><th class="r">La Grange</th><th class="r">${y - 1}</th>${gites.map(g => `<th class="r">${esc(g.nom)}</th>`).join("")}${rooms.map(c => `<th class="r">Ch. ${esc(c.nom)}</th>`).join("")}<th class="r">Chambres</th><th class="r">${y - 1}</th></tr></thead><tbody>`;
  for (let i = 0; i < 12; i++) h += `<tr><td>${MOIS[i]}</td><td class="r num"><b>${pct(R.grange.taux[i])}</b></td><td class="r num muted">${pct(R1.grange.taux[i])}</td>${gites.map(g => `<td class="r num">${pct(R[g.id]?.taux[i])}</td>`).join("")}${rooms.map(c => `<td class="r num">${pct(R[c.id]?.taux[i])}</td>`).join("")}<td class="r num"><b>${pct(R.chambres.taux[i])}</b></td><td class="r num muted">${pct(R1.chambres.taux[i])}</td></tr>`;
  h += `</tbody><tfoot><tr><td>Moyenne</td><td class="r num">${pct(moy(R.grange.taux))}</td><td class="r num">${pct(moy(R1.grange.taux))}</td>${gites.map(g => `<td class="r num">${pct(moy(R[g.id]?.taux || []))}</td>`).join("")}${rooms.map(c => `<td class="r num">${pct(moy(R[c.id]?.taux || []))}</td>`).join("")}<td class="r num">${pct(moy(R.chambres.taux))}</td><td class="r num">${pct(moy(R1.chambres.taux))}</td></tr></tfoot></table></div>
    <p class="muted small">Nuits réservées ÷ jours du mois (chambres : ÷ jours d'ouverture de chaque chambre). Le gîte entier L'Inspiration compte pour toutes les chambres. Moyenne de l'année = moyenne des mois.</p>`;
  const annees = (key, from) => {
    const ys = []; for (let a = from; a <= new Date().getFullYear() + 1; a++) ys.push(a);
    const rows = ys.map(a => ({ a, t: tauxAnnee(ctx.store, a, P)[key]?.taux || [] })).filter(r => r.t.some(x => x));
    return `<div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Année</th>${MC.map(m => `<th class="r">${m}</th>`).join("")}<th class="r">Moyenne</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${r.a}</td>${r.t.map(x => `<td class="r num">${pct(x)}</td>`).join("")}<td class="r num"><b>${pct(moy(r.t))}</b></td></tr>`).join("")}</tbody></table></div>`;
  };
  h += `<section class="sec" style="margin-top:22px"><h2>La Grange, année par année</h2>${annees("grange", 2019)}</section>
    <section class="sec" style="margin-top:22px"><h2>Chambres L'Inspiration, année par année</h2>${annees("chambres", 2023)}</section>`;
  $("#caV").innerHTML = h;
}

/* ===== Caisse ===== */
const COL_CAISSE = "ca_caisse";
const MVT = { depot: ["Dépôt en banque", -1], facture: ["Facture payée en espèces", -1], rembt: ["Remboursement en espèces", -1], entree: ["Autre entrée d'espèces", 1], sortie: ["Autre sortie d'espèces", -1] };
/* Ancien spa réglé en partie en espèces (« cb+esp », « SumUp + espèce »…) : part espèces à indiquer */
const spaMixte = r => !r.paiements?.length && /esp/i.test(r.reglement || "") && modeSpa(r.reglement) !== "especes";
const cfgCaisse = () => ({ debut: "2025-01-01", solde: 0, mixtes: {}, ...(ctx.store.get(COL_PAR, "ca:caisse") || {}) });
/* Tous les mouvements d'espèces, datés : eviivo (logements), Day Spa, bons cadeaux, saisies manuelles */
function mouvementsCaisse() {
  const cfg = cfgCaisse(), sejMap = new Map(sejours().map(s => [s.id, s])), L = [];
  for (const p of ctx.store.list(COL_PAY)) if (p.caisse && p.date && caisseCat(p.meth) === "especes") L.push({ date: p.date, k: "log", m: p.caisse, ent: sejMap.get(p.resa)?.ent || p.ent });
  for (const r of ctx.store.list("dayspa")) {
    if (r.paiements?.length) { r.paiements.forEach(p => { if (/esp[eè]ce/i.test(p.mode || "") && p.date) L.push({ date: p.date, k: "spa", m: Number(p.montant) || 0 }); }); continue; }
    if (r.statut === "annule" || !r.date) continue;
    const md = modeSpa(r.reglement), part = parseNum(cfg.mixtes?.[r.id]);
    if (part != null && spaMixte(r)) L.push({ date: r.date, k: "spa", m: part });
    else if (md === "especes") L.push({ date: r.date, k: "spa", m: Number(r.total) || 0 });
  }
  for (const b of ctx.store.list("bons")) if (b.statut !== "annule" && b.achatLe && /esp[eè]ce/i.test(b.paiement || "")) L.push({ date: b.achatLe, k: "spa", m: Number(b.prix ?? b.montant) || 0 });
  for (const x of ctx.store.list(COL_CAISSE)) if (x.date && MVT[x.type]) L.push({ date: x.date, k: x.type, m: (Number(x.montant) || 0) * MVT[x.type][1], x });
  return { cfg, L: L.filter(e => e.date >= cfg.debut) };
}
function drawCaisse() {
  const y = String(st.year), pays = ctx.store.list(COL_PAY).filter(p => (p.date || "").startsWith(y) && p.caisse);
  const sejMap = new Map(sejours().map(s => [s.id, s]));
  const ents = entsActifs(st.year).filter(e => !nouveau(e) || pays.some(p => (sejMap.get(p.resa)?.ent || p.ent) === e.id));
  /* 1. Espèces (et autres règlements) reçus pour les réservations logement */
  const rows = MOIS.map(() => ({ esp: {}, cheque: 0, ancv: 0, vir: 0 }));
  for (const p of pays) {
    const i = +p.date.slice(5, 7) - 1, cat = caisseCat(p.meth), e = sejMap.get(p.resa)?.ent || p.ent;
    if (cat === "especes") rows[i].esp[e] = (rows[i].esp[e] || 0) + p.caisse;
    else if (cat === "cheque") rows[i].cheque += p.caisse; else if (cat === "ancv") rows[i].ancv += p.caisse; else if (cat === "virement") rows[i].vir += p.caisse;
  }
  const T = { esp: Object.fromEntries(ents.map(e => [e.id, sum(rows.map(r => r.esp[e.id]))])), cheque: sum(rows.map(r => r.cheque)), ancv: sum(rows.map(r => r.ancv)), vir: sum(rows.map(r => r.vir)) };
  const ligne = (lbl, r) => `<tr><td>${lbl}</td>${ents.map(e => `<td class="r num">${eur(r.esp[e.id] || 0)}</td>`).join("")}<td class="r num"><b>${eur(sum(Object.values(r.esp)))}</b></td><td class="r num">${eur(r.cheque)}</td><td class="r num">${eur(r.ancv)}</td><td class="r num muted">${eur(r.vir)}</td></tr>`;
  /* 2. Compte caisse */
  const { cfg, L } = mouvementsCaisse(), today = todayS();
  const soldeA = d => r2(cfg.solde + sum(L.filter(e => e.date <= d).map(e => e.m)));
  let report = r2(cfg.solde + sum(L.filter(e => e.date < y + "-01-01").map(e => e.m)));
  const K = ["log", "spa", "facture", "rembt", "depot"], cc = MOIS.map((_, i) => {
    const mo = `${y}-${String(i + 1).padStart(2, "0")}`, E = L.filter(e => e.date.startsWith(mo));
    const r = { avant: `${mo}-31` < cfg.debut, report, aut: sum(E.filter(e => e.k === "entree" || e.k === "sortie").map(e => e.m)) };
    K.forEach(k => r[k] = sum(E.filter(e => e.k === k).map(e => e.m)));
    r.fin = r2(report + sum(E.map(e => e.m))); report = r.fin; return r;
  });
  const TC = Object.fromEntries([...K, "aut"].map(k => [k, sum(cc.map(r => r[k]))]));
  const z = v => v ? eur(v) : `<span class="muted">—</span>`;
  const futur = i => `${y}-${String(i + 1).padStart(2, "0")}` > today.slice(0, 7);
  const mvts = ctx.store.list(COL_CAISSE).filter(x => (x.date || "").startsWith(y)).sort((a, b) => b.date.localeCompare(a.date));
  const dernierDepot = ctx.store.list(COL_CAISSE).filter(x => x.type === "depot" && x.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  const mixtes = ctx.store.list("dayspa").filter(r => r.statut !== "annule" && (r.date || "").startsWith(y) && spaMixte(r)).sort((a, b) => a.date.localeCompare(b.date));
  const soldeAuj = soldeA(today);
  $("#caV").innerHTML = `
    <div class="kpis" style="margin-bottom:18px">
      <div class="kpi"><span class="l">Solde du compte caisse aujourd'hui</span><span class="v num">${eur(soldeAuj)}</span><span class="s">à comparer avec la caisse physique</span></div>
      <div class="kpi"><span class="l">Espèces reçues pour les logements en ${y}</span><span class="v num">${eur(sum(Object.values(T.esp)))}</span><span class="s">à comparer avec le rapport de paiements eviivo</span></div>
      <div class="kpi"><span class="l">Dernier dépôt en banque</span><span class="v num">${dernierDepot ? eur(dernierDepot.montant) : "—"}</span><span class="s">${dernierDepot ? "le " + dateShort(dernierDepot.date) : "aucun saisi"}</span></div>
      <div class="kpi"><label class="l" for="ccCompte">Caisse comptée (facultatif)</label><input type="text" inputmode="decimal" id="ccCompte" placeholder="ex. 412,50" style="margin:4px 0"><span class="s" id="ccEcart">l'écart s'affiche ici</span><button class="btn ghost sm" data-act="calcToggle" style="align-self:flex-start;margin-top:4px">${st.calc ? "Fermer le calculateur" : "Calculateur de caisse"}</button></div>
    </div>
    ${st.calc ? `<section class="card calc" style="margin-bottom:18px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Calculateur de caisse</h3><button class="btn ghost sm" data-act="calcZero">Remettre à zéro</button></div>
      <div class="calc-cols">${[["Billets", BILLETS], ["Pièces", PIECES]].map(([t, V]) => `<div><h4>${t}</h4><table class="t"><tbody>${V.map(v => `<tr><td class="num" style="width:80px">${eur(v)}</td><td style="width:40px" class="muted">×</td><td><input type="number" min="0" step="1" inputmode="numeric" data-cnt="${v}" value="${comptage()[v] || ""}" placeholder="0" style="width:90px;text-align:right"></td><td class="r num" data-sub="${v}">${eur(r2(v * (comptage()[v] || 0)))}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="3">Total ${t.toLowerCase()}</td><td class="r num" data-subt="${t}"></td></tr></tfoot></table></div>`).join("")}</div>
      <p style="margin:10px 0 0;font-size:18px">Total compté : <b class="num" id="calcTot"></b></p>
      <p class="muted small" style="margin:4px 0 0">Le total remplit la case « Caisse comptée » et l'écart avec le compte caisse s'affiche. Le comptage reste sur ce poste jusqu'à la remise à zéro.</p></section>` : ""}
    <section class="sec"><h3>Espèces reçues pour les réservations logement</h3>
    <div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Mois</th>${ents.map(e => `<th class="r">Espèces ${esc(e.nom)}</th>`).join("")}<th class="r">Total espèces logements</th><th class="r">Chèques</th><th class="r">ANCV</th><th class="r">Virements</th></tr></thead><tbody>
    ${rows.map((r, i) => ligne(MOIS[i], r)).join("")}</tbody><tfoot>${ligne("Total", T)}</tfoot></table></div>
    <p class="muted small">Paiements eviivo à leur date de paiement (remboursements eviivo déduits). Le Day Spa et les bons cadeaux sont dans le compte caisse ci-dessous.</p></section>

    <section class="sec" style="margin-top:22px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Compte caisse ${y}</h3>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="mvNew" data-k="depot">+ Dépôt en banque</button><button class="btn ghost sm" data-act="mvNew" data-k="facture">+ Facture payée en espèces</button><button class="btn ghost sm" data-act="mvNew" data-k="rembt">+ Remboursement</button><button class="btn ghost sm" data-act="mvNew" data-k="entree">+ Autre mouvement</button></div></div>
    <div class="tablewrap card" style="padding:0;margin-top:10px"><table class="t"><thead><tr><th>Mois</th><th class="r">Report</th><th class="r">+ Espèces logements</th><th class="r">+ Day Spa et bons</th><th class="r">± Autres</th><th class="r">− Factures</th><th class="r">− Remboursements</th><th class="r">− Dépôts banque</th><th class="r">Solde fin de mois</th></tr></thead><tbody>
      ${cc.map((r, i) => r.avant ? `<tr class="muted"><td>${MOIS[i]}</td><td colspan="8">avant le point de départ du compte caisse</td></tr>` : `<tr ${futur(i) ? 'class="muted"' : ""}><td>${MOIS[i]}</td><td class="r num">${eur(r.report)}</td><td class="r num">${z(r.log)}</td><td class="r num">${z(r.spa)}</td><td class="r num">${z(r.aut)}</td><td class="r num">${z(-r.facture)}</td><td class="r num">${z(-r.rembt)}</td><td class="r num">${z(-r.depot)}</td><td class="r num"><b>${futur(i) ? "" : eur(r.fin)}</b></td></tr>`).join("")}
    </tbody><tfoot><tr><td>Total ${y}</td><td></td><td class="r num">${eur(TC.log)}</td><td class="r num">${eur(TC.spa)}</td><td class="r num">${eur(TC.aut)}</td><td class="r num">${eur(-TC.facture)}</td><td class="r num">${eur(-TC.rembt)}</td><td class="r num">${eur(-TC.depot)}</td><td></td></tr></tfoot></table></div>
    <p class="muted small">Point de départ : ${eur(cfg.solde)} en caisse le ${dateShort(cfg.debut)} <button class="btn ghost sm" data-act="ccDebut">Modifier</button> · Day Spa : paiements en espèces notés dans la fiche (à leur date), ou règlement noté pour les anciens spas (à la date du spa) ; bons cadeaux payés en espèces à la date d'achat. Un remboursement déjà passé dans eviivo est déjà compté dans les espèces logements : ne le saisissez pas une deuxième fois.</p></section>

    <section class="sec" style="margin-top:18px"><h3>Mouvements saisis en ${y}</h3>
    ${mvts.length ? `<div class="tablewrap card" style="padding:0"><table class="t"><tbody>${mvts.map(x => `<tr class="click" data-act="mvEdit" data-id="${esc(x.id)}"><td>${dateShort(x.date)}</td><td>${esc(MVT[x.type]?.[0] || x.type)}</td><td class="wrap">${esc(x.libelle || "")}</td><td class="r num">${MVT[x.type]?.[1] > 0 ? "+" : "−"} ${eur(x.montant)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty">Aucun dépôt, facture ou remboursement saisi pour ${y}.</div>`}</section>

    ${mixtes.length ? `<section class="sec" style="margin-top:18px"><h3>Day Spa payés en partie en espèces</h3><p class="muted small" style="margin-top:0">Indiquez la part payée en espèces pour qu'elle entre dans le compte caisse.</p><div class="tablewrap card" style="padding:0"><table class="t"><tbody>${mixtes.map(r => `<tr><td>${dateShort(r.date)}</td><td>${esc(r.nom || "")}</td><td>${esc(r.reglement || "")}</td><td class="r num">${eur(r.total)}</td><td class="r" style="width:150px"><input type="text" inputmode="decimal" data-mixte="${esc(r.id)}" value="${esc(cfg.mixtes?.[r.id] ?? "")}" placeholder="dont espèces" style="width:120px;text-align:right"></td></tr>`).join("")}</tbody></table></div></section>` : ""}`;
  const inp = $("#ccCompte"), ec = $("#ccEcart");
  const ecart = () => { const v = parseNum(inp.value); if (v == null) { ec.textContent = "l'écart s'affiche ici"; return; } const d = r2(v - soldeAuj); ec.textContent = d === 0 ? "la caisse est juste ✓" : `${d > 0 ? "excédent" : "manque"} de ${eur(Math.abs(d))}`; };
  inp.addEventListener("input", ecart);
  if (st.calc) {
    const maj = () => {
      const c = comptage(), tb = r2(sum(BILLETS.map(v => v * (c[v] || 0)))), tp = r2(sum(PIECES.map(v => v * (c[v] || 0))));
      [...BILLETS, ...PIECES].forEach(v => { const e = $(`[data-sub="${v}"]`); if (e) e.textContent = eur(r2(v * (c[v] || 0))); });
      $('[data-subt="Billets"]').textContent = eur(tb); $('[data-subt="Pièces"]').textContent = eur(tp); $("#calcTot").textContent = eur(r2(tb + tp));
      inp.value = String(r2(tb + tp)).replace(".", ","); ecart();
    };
    $("#caV").querySelectorAll("[data-cnt]").forEach(i => i.addEventListener("input", () => {
      const c = comptage(), n = Math.max(0, Math.floor(Number(i.value) || 0)); if (n) c[i.dataset.cnt] = n; else delete c[i.dataset.cnt]; setComptage(c); maj();
    }));
    maj();
  }
}
/* Calculateur de caisse : nombre de billets et de pièces, gardé sur ce poste */
const BILLETS = [500, 200, 100, 50, 20, 10, 5], PIECES = [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01], CPT = "lagrange-comptage-caisse";
function comptage() { if (!st.cnt) { try { st.cnt = JSON.parse(localStorage.getItem(CPT) || "{}") || {}; } catch { st.cnt = {}; } } return st.cnt; }
function setComptage(c) { st.cnt = c; try { localStorage.setItem(CPT, JSON.stringify(c)); } catch {} }
function openMvt(id, type) {
  const x = id ? ctx.store.get(COL_CAISSE, id) : { date: todayS(), type: type || "depot", montant: "", libelle: "" }, d = $("#caDlg");
  if (!x) return;
  d.innerHTML = `<div class="dh"><h2>${id ? "Modifier le mouvement" : "Nouveau mouvement de caisse"}</h2><button class="iconbtn" type="button" data-x="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <label class="f">Type<select id="mvType">${Object.entries(MVT).map(([k, [l]]) => `<option value="${k}" ${k === x.type ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <div class="grid2"><label class="f">Date<input type="date" id="mvDate" value="${esc(x.date)}"></label><label class="f">Montant (€)<input type="text" inputmode="decimal" id="mvMt" value="${esc(x.montant)}"></label></div>
      <label class="f">Libellé<input type="text" id="mvLib" value="${esc(x.libelle || "")}" placeholder="Fournisseur, client, n° de bordereau…"></label>
    </div>
    <div class="df">${id ? `<button class="btn ghost" type="button" data-x="del" style="margin-right:auto">Supprimer</button>` : ""}<button class="btn ghost" type="button" data-x="close">Annuler</button><button class="btn" type="button" data-x="save">Enregistrer</button></div>`;
  d.querySelectorAll("[data-x]").forEach(b => b.addEventListener("click", async ev => {
    ev.stopPropagation(); const a = b.dataset.x;
    if (a === "close") return d.close();
    try {
      if (a === "del") { if (!confirm("Supprimer ce mouvement ?")) return; await ctx.store.del(COL_CAISSE, id); toast("Mouvement supprimé"); return d.close(); }
      const mt = parseNum($("#mvMt").value), date = $("#mvDate").value;
      if (!date || !mt || mt <= 0) return toast("Indiquez une date et un montant positif");
      await ctx.store.put(COL_CAISSE, id || "cx:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { date, type: $("#mvType").value, montant: r2(mt), libelle: $("#mvLib").value.trim() });
      toast("Mouvement enregistré"); d.close();
    } catch (err) { toast("Erreur : " + err.message); }
  }));
  d.showModal();
}
function openDebut() {
  const c = cfgCaisse(), d = $("#caDlg");
  d.innerHTML = `<div class="dh"><h2>Point de départ du compte caisse</h2><button class="iconbtn" type="button" data-x="close" aria-label="Fermer">✕</button></div>
    <div class="db form"><p class="muted small" style="margin-top:0">Le montant en caisse à une date donnée. Tout ce qui précède cette date est ignoré.</p>
      <div class="grid2"><label class="f">Date<input type="date" id="cdDate" value="${esc(c.debut)}"></label><label class="f">Montant en caisse ce jour-là (€)<input type="text" inputmode="decimal" id="cdMt" value="${esc(c.solde)}"></label></div></div>
    <div class="df"><button class="btn ghost" type="button" data-x="close">Annuler</button><button class="btn" type="button" data-x="save">Enregistrer</button></div>`;
  d.querySelectorAll("[data-x]").forEach(b => b.addEventListener("click", async ev => {
    ev.stopPropagation(); if (b.dataset.x === "close") return d.close();
    const debut = $("#cdDate").value, solde = parseNum($("#cdMt").value);
    if (!debut || solde == null) return toast("Indiquez une date et un montant");
    await saveCfgCaisse({ debut, solde: r2(solde) }); d.close();
  }));
  d.showModal();
}
async function saveCfgCaisse(f) {
  const cur = ctx.store.get(COL_PAR, "ca:caisse") || {}; delete cur.id; delete cur.owner;
  try { await ctx.store.put(COL_PAR, "ca:caisse", { ...cfgCaisse(), ...cur, ...f }); } catch (e) { toast("Erreur : " + e.message); }
}

/* ===== Import eviivo ===== */
function drawImport() {
  const I = st.imp, log = (ctx.store.get(COL_PAR, "ca:imports") || {}).list || [];
  let h = `<div class="cols" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)">
    <section class="card">
      <label id="dz" class="dropzone" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:2px dashed var(--line);border-radius:14px;padding:34px 18px;text-align:center;cursor:pointer;min-height:170px">
        <b style="font-size:17px">Déposez ici les exports eviivo, SumUp et banque</b><span class="muted">tous en même temps, ou cliquez pour les choisir (CSV, Excel ou PDF)</span>
        <input type="file" id="dzFile" multiple accept=".csv,.xls,.xlsx,.txt,.json,.pdf" hidden></label>
      <div id="impRes" style="margin-top:14px"></div>
    </section>
    <section class="card"><h3 style="margin-top:0">Les exports à faire dans eviivo</h3>
      <p class="muted small">Pour chaque logement (La Grange, les chambres, L'Onirique, L'Authentique) :</p>
      <ol class="small" style="padding-left:18px;line-height:1.55">
        <li><b>Toutes les réservations</b> (CSV) : dates d'arrivée, annulées incluses.</li>
        <li><b>Rapport OTA</b> : Check In From / To, tous les canaux, export Excel.</li>
        <li><b>Paiements et remboursements</b> : dates de paiement, avec la colonne « Réservation ».</li>
        <li><b>Guest and Owner Charges</b> (pour les factures) : suppléments et remises du mois, export Excel.</li>
        <li><b>Guests</b> (pour les factures) : pays et adresses des clients du mois, export Excel.</li></ol>
      <p class="muted small"><b>SumUp</b> (facultatif) : l'export des transactions du mois, en CSV. Il met les frais exacts sur les paiements par lecteur de carte. Sans lui, ils sont calculés au taux des réglages.</p>
      <p class="muted small"><b>Banque</b> : le récapitulatif mensuel des frais d'encaissement, en PDF. Ses frais sont répartis entre les réservations payées par le TPE virtuel ce mois-là.</p>
      <p class="muted small">Il suffit de couvrir les derniers mois et les réservations à venir : les réservations déjà connues sont mises à jour, les nouvelles s'ajoutent, et vos corrections sont gardées.</p>
      ${log.length ? `<h3>Derniers imports</h3><ul class="small" style="padding-left:18px">${log.slice(0, 5).map(l => `<li>${new Date(l.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · ${esc(l.by || "")} : ${l.nouvelles} nouvelle(s), ${l.modifiees} mise(s) à jour, ${l.paiements} paiement(s)</li>`).join("")}</ul>` : ""}
    </section></div>`;
  $("#caV").innerHTML = h;
  if (I) drawImpRes();
}
/* Texte d'un PDF, morceaux séparés par « | » (lu dans le navigateur, rien n'est envoyé) */
async function textePdf(f) {
  const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/", lib = await import(base + "pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  const doc = await lib.getDocument({ data: await f.arrayBuffer() }).promise, out = [];
  for (let i = 1; i <= doc.numPages; i++) out.push(...(await (await doc.getPage(i)).getTextContent()).items.map(x => x.str));
  return out.join("|");
}
async function lireFichiers(files) {
  if (!files.length) return;
  $("#impRes").innerHTML = `<p class="muted">Lecture de ${files.length} fichier(s)…</p>`;
  const lus = [];
  for (const f of files) {
    try {
      let sheets = [];
      if (/\.json$/i.test(f.name)) {
        const j = JSON.parse(await f.text());
        if (j?.kind === "ca-ancien" && Array.isArray(j.records)) lus.push({ name: f.name, ancien: j.records.filter(r => r.col === COL_SEJ && String(r.id).startsWith("h:")) });
        else lus.push({ name: f.name, err: "Ce fichier JSON n'est pas une reprise des anciens tableaux." });
        continue;
      }
      if (/\.pdf$/i.test(f.name)) {
        const banque = lireRecapBanque(await textePdf(f));
        lus.push(banque ? { name: f.name, banque } : { name: f.name, err: "Ce PDF n'est pas reconnu comme le récapitulatif mensuel des frais d'encaissement de la banque." }); continue;
      }
      if (/\.(csv|txt)$/i.test(f.name)) {
        const buf = await f.arrayBuffer(), b = new Uint8Array(buf); let txt;
        const nul = b.slice(0, 400).filter(x => x === 0).length;
        if ((b[0] === 0xFF && b[1] === 0xFE) || (nul > 50 && b[1] === 0)) txt = new TextDecoder("utf-16le").decode(buf);
        else if ((b[0] === 0xFE && b[1] === 0xFF) || (nul > 50 && b[0] === 0)) txt = new TextDecoder("utf-16be").decode(buf);
        else try { txt = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { txt = new TextDecoder("windows-1252").decode(buf); }
        sheets = [parseCSV(txt)];
      } else {
        const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
        const wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true });
        const byName = {}; wb.SheetNames.forEach(n => byName[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }));
        if (estClasseur(byName)) { lus.push({ name: f.name, classeur: byName }); continue; }
        sheets = Object.values(byName);
      }
      let found = false;
      for (const rows of sheets) { const det = detect(rows); if (det) { lus.push({ name: f.name, rows, det }); found = true; break; } }
      if (!found) { const t = (sheets[0]?.slice(0, 3) || []).map(r => (r || []).filter(Boolean).slice(0, 8).join(" | ")).filter(Boolean).join(" / ").slice(0, 300);
        lus.push({ name: f.name, err: "Ce fichier n'est pas reconnu comme un export eviivo (réservations, rapport OTA, paiements ou suppléments) ou SumUp (transactions)." + (t ? ` Début du fichier : « ${t} »` : "") }); }
    } catch (e) { lus.push({ name: f.name, err: "Lecture impossible : " + e.message }); }
  }
  st.imp = { files: lus }; analyser();
}
function analyser() {
  const I = st.imp; P = params(ctx.store);
  const resas = [], otaMaps = [], pays = [], txs = [], banques = [], charges = [], clients = []; let unknown = new Set();
  const existing = new Map(sejours().map(s => { const { owner, ...d } = s; return [s.id, d]; }));
  const cl = I.files.find(f => f.classeur);
  const an = I.files.find(f => f.ancien);
  if (an) {
    const par = {}; an.ancien.forEach(r => { const k = `${entNom(r.data.ent)} ${r.data.fx?.mois?.slice(0, 4) || ""}`; par[k] = (par[k] || 0) + 1; });
    I.ancien = { records: an.ancien, par }; I.plan = null; I.unknown = []; I.classeur = null; return drawImpRes();
  }
  if (cl) { I.classeur = lireClasseur(cl.classeur, P, existing); cl.info = "classeur complet"; I.plan = null; I.unknown = []; return drawImpRes(); }
  for (const f of I.files) {
    if (f.err || f.ancien) continue;
    if (f.banque) { banques.push(f.banque); continue; }
    if (f.det.kind === "resa") { const r = parseResa(f.rows, f.det, P); resas.push(...r.items); r.unknownEtabs.forEach(u => unknown.add(u)); f.info = `${r.items.length} réservation(s) · ${[...new Set(r.items.map(x => x.ent ? entNom(x.ent) : "logement inconnu"))].join(", ")}`; }
    else if (f.det.kind === "ota") { const o = parseOta(f.rows, f.det); otaMaps.push(o.map); f.info = `${o.lignes} ligne(s) de commission`; }
    else if (f.det.kind === "clients") { const x = parseClients(f.rows, f.det); clients.push(x); f.info = `${x.lignes} client(s)${x.du && x.au ? "" : ", période introuvable dans le titre : non utilisé"}`; }
    else if (f.det.kind === "charges") { const x = parseCharges(f.rows, f.det); charges.push(x); f.info = `${x.lignes} supplément(s) ou remise(s), ${x.map.size} réservation(s)`; }
    else if (f.det.kind === "sumup") { const x = parseSumup(f.rows, f.det); txs.push(...x); f.info = `${x.length} paiement(s), ${eur(r2(sum(x.map(y => y.frais))))} de frais`; }
    else { const p = parsePaie(f.rows, f.det, P); pays.push(...p); p.filter(x => !x.ent).forEach(x => unknown.add(x.etab)); f.info = `${p.length} paiement(s) par carte ou en caisse`; }
  }
  const oldPays = ctx.store.list(COL_PAY);
  I.unknown = [...unknown].filter(Boolean);
  I.plan = planImport({ existing, resas, otaMaps, charges, clients, pays, oldPays, txs, banques, P });
  drawImpRes();
}
function drawImpRes() {
  const I = st.imp, el = $("#impRes"); if (!el || !I) return;
  const S = I.plan?.stats;
  el.innerHTML = `<div class="tablewrap"><table class="t"><tbody>${I.files.map(f => `<tr><td style="white-space:normal"><b>${esc(f.name)}</b><br><span class="muted small">${f.err ? `<span style="color:var(--danger)">${esc(f.err)}</span>` : f.classeur ? "Classeur « CA automatisé »" : f.ancien ? "Anciens tableaux 2019-2024" : f.banque ? `Récap de la banque, ${MOIS[+f.banque.mois.slice(5) - 1].toLowerCase()} ${f.banque.mois.slice(0, 4)} · ${f.banque.n} paiement(s), ${eur(f.banque.frais)} de frais` : `${KIND_LABEL[f.det.kind]} · ${esc(f.info || "")}`}</span></td></tr>`).join("")}</tbody></table></div>
    ${I.classeur ? `<div class="note info" style="margin-top:12px"><b>Reprise du classeur Excel.</b> ${I.classeur.stats.reservations} réservations, ${I.classeur.stats.corrections} lignes de corrections (frais, pointage carte…), ${I.classeur.stats.contrats} suivis de contrat, ${I.classeur.stats.paiements} paiements, les objectifs, l'historique avant 2025 et les taux de taxe de séjour.</div>
      <div class="actions" style="margin-top:12px"><button class="btn" data-act="clSave">Reprendre ces données</button><button class="btn ghost" data-act="impCancel">Annuler</button></div>` : ""}
    ${I.ancien ? `<div class="note info" style="margin-top:12px"><b>Réservations des anciens tableaux.</b> ${I.ancien.records.length} lignes, avec leurs montants tels qu'ils figuraient dans les tableaux : ${Object.entries(I.ancien.par).map(([k, n]) => `${esc(k)} (${n})`).join(", ")}. Si elles ont déjà été reprises, elles sont simplement remplacées.</div>
      <div class="actions" style="margin-top:12px"><button class="btn" data-act="ancSave">Reprendre ces réservations</button><button class="btn ghost" data-act="impCancel">Annuler</button></div>` : ""}
    ${I.unknown?.length ? `<div class="note" style="margin-top:12px"><b>Établissement inconnu.</b> À quel logement correspond-il ?${I.unknown.map(u => `<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><span>« ${esc(u)} »</span><select data-etab="${esc(u)}"><option value="">Choisir…</option>${P.ents.map(e => `<option value="${e.id}">${esc(e.nom)}</option>`).join("")}</select></div>`).join("")}</div>` : ""}
    ${S ? `<div class="kpis" style="margin-top:14px"><div class="kpi"><span class="l">Nouvelles réservations</span><span class="v num">${S.nouvelles}</span></div><div class="kpi"><span class="l">Mises à jour</span><span class="v num">${S.modifiees}</span><span class="s">${S.inchangees} sans changement</span></div><div class="kpi"><span class="l">Paiements</span><span class="v num">${S.paiementsNouveaux}</span><span class="s">nouveaux · ${S.paiementsConnus} déjà connus</span></div></div>
      ${S.fraisAuto ? `<p class="note info">Frais de carte remplis pour ${S.fraisAuto} réservation${S.fraisAuto > 1 ? "s" : ""} : ${eur(r2(S.fraisAutoTotal))} au total. Vos frais déjà saisis ne changent pas.</p>` : ""}
      ${S.banques.map(b => `<p class="${b.ok ? "muted small" : "note"}">Banque, ${MOIS[+b.mois.slice(5) - 1].toLowerCase()} ${b.mois.slice(0, 4)} : ${b.ok ? `les ${b.n} ${b.rendus.length ? "opérations" : "paiements"} (${eur(b.total)}) sont ${b.rendus.length ? "toutes" : "tous"} dans l'appli, ${eur(b.frais)} de frais répartis.${b.rendus.length ? ` Remboursement déduit : ${b.rendus.map(p => `${eur(-p.carte)} le ${dateShort(p.date)}`).join(", ")}.` : ""}${[...b.avant.map(p => ` Le paiement du ${dateShort(p.date)} (${eur(p.carte)}) est passé à la banque ce mois-ci.`), ...b.apres.map(p => ` Le paiement du ${dateShort(p.date)} (${eur(p.carte)}) est compté à la banque le mois suivant.`)].join("")}` : `${b.n} paiement(s) pour ${eur(b.total)} sur le récap, mais ${b.appliN} pour ${eur(b.appliTotal)} dans l'appli. ${b.appliN < b.n ? "Importez les paiements eviivo de ce mois ; en attendant," : "Un paiement a pu être refusé ou passer un autre mois ;"} ${eur(b.reparti)} de frais sont répartis.`}</p>`).join("")}
      ${S.sumupLus ? `<p class="muted small">SumUp : ${S.sumupRattaches} paiement(s) sur ${S.sumupLus} rattachés à une réservation. Les autres sont en général des Day Spa ou des bons cadeaux.</p>` : ""}
      ${S.sumupAbsents.length ? `<p class="note">Paiements par lecteur notés dans eviivo mais introuvables dans l'export SumUp, frais calculés au taux habituel :${S.sumupAbsents.map(a => `<br>${esc(a.client)} N° ${esc(a.id)}, ${eur(a.montant)} le ${dateShort(a.date)}`).join("")}</p>` : ""}
      ${S.sumupEcarts.length ? `<div class="note"><b>Frais saisis à la main différents de SumUp</b> (non modifiés, à corriger dans la fiche si besoin) :${S.sumupEcarts.map(e => `<br>${esc(e.client)} N° ${esc(e.id)} : ${eur(e.saisi)} saisis, ${eur(e.exact)} chez SumUp`).join("")}</div>` : ""}
      ${S.otaSansResa ? `<p class="note">${S.otaSansResa} commission(s) OTA sans réservation correspondante : importez aussi l'export des réservations du même logement.</p>` : ""}
      ${S.chargesResas ? `<p class="muted small">Suppléments et remises trouvés pour ${S.chargesResas} réservation(s) : leurs libellés iront sur les factures.</p>` : ""}
      ${S.clientsResas ? `<p class="muted small">Pays et adresses lus dans eviivo pour ${S.clientsResas} séjour(s). Vos saisies ne changent pas.</p>` : ""}
      ${S.clientsDoubles.length ? `<p class="note">Même nom pour plusieurs clients, à remplir à la main : ${S.clientsDoubles.map(esc).join(", ")}.</p>` : ""}
      ${S.clientsSans.length ? `<p class="muted small">Clients sans séjour confirmé à ce nom sur la période : ${S.clientsSans.map(esc).join(", ")}.</p>` : ""}
      ${S.chargesSansResa ? `<p class="note">Suppléments de ${S.chargesSansResa} réservation(s) inconnue(s) de l'appli : importez aussi l'export des réservations.</p>` : ""}
      ${S.ignorees ? `<p class="muted small">${S.ignorees} réservation(s) arrivées avant le ${dateShort(P.debutEviivo)} ignorées (déjà dans l'historique).</p>` : ""}
      <div class="actions" style="margin-top:12px"><button class="btn" data-act="impSave" ${S.nouvelles + S.modifiees + S.paiementsNouveaux + I.plan.paiements.length === 0 || I.unknown?.length ? "disabled" : ""}>Enregistrer l'import</button><button class="btn ghost" data-act="impCancel">Annuler</button></div>` : ""}`;
}
async function enregistrerImport() {
  const I = st.imp; if (!I?.plan) return;
  const btn = root.querySelector('[data-act="impSave"]'); if (btn) btn.disabled = true;
  try {
    await ctx.store.putMany(COL_SEJ, I.plan.sejours);
    await ctx.store.putMany(COL_PAY, I.plan.paiements);
    const log = (ctx.store.get(COL_PAR, "ca:imports") || {}).list || [];
    log.unshift({ at: new Date().toISOString(), by: ctx.store.user?.name || ctx.store.user?.email || "", nouvelles: I.plan.stats.nouvelles, modifiees: I.plan.stats.modifiees, paiements: I.plan.stats.paiementsNouveaux });
    await ctx.store.put(COL_PAR, "ca:imports", { list: log.slice(0, 30) });
    toast(`Import enregistré : ${I.plan.stats.nouvelles} nouvelle(s), ${I.plan.stats.modifiees} mise(s) à jour`);
    st.imp = null; draw();
  } catch (e) { toast("Erreur : " + e.message); if (btn) btn.disabled = false; }
}

async function enregistrerClasseur() {
  const R = st.imp?.classeur; if (!R) return;
  const btn = root.querySelector('[data-act="clSave"]'); if (btn) btn.disabled = true;
  try {
    await ctx.store.putMany(COL_SEJ, R.sejours);
    await ctx.store.putMany(COL_PAY, R.paiements);
    const O = { ...objectifs(ctx.store) }; delete O.id; delete O.owner;
    await ctx.store.put(COL_PAR, "ca:objectifs", { ...R.objectifs, ...Object.fromEntries(Object.entries(O).filter(([y]) => !R.objectifs[y])) });
    await ctx.store.put(COL_PAR, "ca:historique", { rows: R.historique });
    const cur = ctx.store.get(COL_PAR, "ca:main") || {}; delete cur.id; delete cur.owner;
    const taxe = { ...(cur.taxe || {}) }, maxY = new Date().getFullYear() + 1;
    for (const y in R.taxe) if (+y <= maxY) taxe[y] = { ...(taxe[y] || {}), ...R.taxe[y] };
    await ctx.store.put(COL_PAR, "ca:main", { ...cur, taxe });
    toast(`Classeur repris : ${R.sejours.length} réservations`); st.imp = null; st.vue = "tdb"; draw();
  } catch (e) { toast("Erreur : " + e.message); if (btn) btn.disabled = false; }
}

async function enregistrerAncien() {
  const R = st.imp?.ancien; if (!R) return;
  const btn = root.querySelector('[data-act="ancSave"]'); if (btn) btn.disabled = true;
  try {
    await ctx.store.putMany(COL_SEJ, R.records.map(r => ({ id: r.id, data: r.data })));
    toast(`${R.records.length} réservations des anciens tableaux reprises`); st.imp = null; st.vue = "resas"; draw();
  } catch (e) { toast("Erreur : " + e.message); if (btn) btn.disabled = false; }
}

/* ===== Réglages ===== */
function drawReglages() {
  const O = objectifs(ctx.store), y = st.year, Oy = O[y] || {};
  const years = [...new Set([...Object.keys(P.taxe).map(Number), new Date().getFullYear(), new Date().getFullYear() + 1])].sort();
  const inp = (attr, v, w = 90) => `<input type="text" inputmode="decimal" ${attr} value="${v ?? ""}" style="width:${w}px;text-align:right">`;
  const lastTx = yy => Object.fromEntries(P.ents.map(e => [e.id, tauxTaxe(P, yy, e.id)]));
  $("#caV").innerHTML = `<div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
    <section class="card form"><h3 style="margin:0">Taxe de séjour (€ par adulte et par nuit)</h3>
      <div class="tablewrap"><table class="t"><thead><tr><th>Année</th>${P.ents.map(e => `<th class="r">${esc(e.nom)}</th>`).join("")}</tr></thead><tbody>
      ${years.map(yy => { const t = lastTx(yy); return `<tr><td>${yy}</td>${P.ents.map(e => `<td class="r">${inp(`data-tx="${yy}|${e.id}"`, P.taxe[yy]?.[e.id] ?? t[e.id])}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>
      <p class="muted small">Une année sans taux reprend celui de l'année d'avant.</p>
      <div class="grid2"><label class="f">TVA hébergement (%)${inp('id="rgTva"', r2(P.tva * 100))}</label><label class="f">TVA Day Spa et bons cadeaux (%)${inp('id="rgTvaSpa"', r2(P.tvaSpa * 100))}</label><label class="f">Frais SumUp, lecteur de carte (%)${inp('id="rgTpe"', r2(P.fraisTpe * 100))}</label><label class="f">Frais SumUp, lien et boutique (%)${inp('id="rgLien"', r2(P.fraisLien * 100))}</label></div>
      <h3 style="margin:8px 0 0">Ouverture des logements</h3>
      <div class="grid2">${P.ents.flatMap(e => e.chambres ? e.chambres.map(c => [`${e.id}|${c.id}`, `Chambre ${c.nom}`, c.ouverture]) : [[e.id, e.nom, e.ouverture]]).map(([k, l, d]) => `<label class="f">${esc(l)}<input type="date" data-ouv="${k}" value="${d || ""}"></label>`).join("")}</div>
      <p class="muted small">Sert au taux de remplissage (une chambre compte à partir de son ouverture).</p>
      <button class="btn" data-act="saveParams" type="button">Enregistrer</button></section>
    <section class="card form"><h3 style="margin:0">Objectifs ${y} <span class="muted small" style="font-weight:500">(changer d'année avec les flèches, onglet Tableau de bord)</span></h3>
      ${repriseObj(O[y - 1], y)}
      <label class="f">Prévisionnel annuel (€)${inp('id="rgPrev"', Oy.prev, 140)}</label>
      <div class="tablewrap"><table class="t"><thead><tr><th>Mois</th><th class="r">Objectif</th><th class="r">Objectif fort</th><th class="r">Objectif chambres</th></tr></thead><tbody>
      ${MOIS.map((mo, i) => `<tr><td>${mo}</td><td class="r">${inp(`data-obj="obj|${i}"`, Oy.obj?.[i])}</td><td class="r">${inp(`data-obj="fort|${i}"`, Oy.fort?.[i])}</td><td class="r">${inp(`data-obj="ch|${i}"`, Oy.ch?.[i])}</td></tr>`).join("")}</tbody></table></div>
      <div class="actions"><button class="btn ghost" data-act="y" data-d="-1" type="button">‹ ${y - 1}</button><button class="btn" data-act="saveObj" type="button">Enregistrer ${y}</button><button class="btn ghost" data-act="y" data-d="1" type="button">${y + 1} ›</button></div></section>
  </div>`;
}
async function saveParams() {
  const cur = ctx.store.get(COL_PAR, "ca:main") || {}; delete cur.id; delete cur.owner;
  const taxe = structuredClone(cur.taxe || {});
  root.querySelectorAll("[data-tx]").forEach(i => { const [yy, e] = i.dataset.tx.split("|"), x = parseNum(i.value); taxe[yy] ??= {}; taxe[yy][e] = x; });
  const ents = structuredClone(P.ents);
  root.querySelectorAll("[data-ouv]").forEach(i => { const [e, c] = i.dataset.ouv.split("|"), E = ents.find(x => x.id === e); if (c) E.chambres.find(x => x.id === c).ouverture = i.value; else E.ouverture = i.value; });
  const tva = parseNum($("#rgTva").value), tvaSpa = parseNum($("#rgTvaSpa").value), tpe = parseNum($("#rgTpe").value), lien = parseNum($("#rgLien").value);
  try { await ctx.store.put(COL_PAR, "ca:main", { ...cur, taxe, ents, tva: tva == null ? 0.1 : tva / 100, tvaSpa: tvaSpa == null ? 0.2 : tvaSpa / 100, fraisTpe: tpe == null ? 0.0149 : tpe / 100, fraisLien: lien == null ? 0.025 : lien / 100 }); toast("Réglages enregistrés"); }
  catch (e) { toast("Erreur : " + e.message); }
}
/* Reprise des objectifs de l'année d'avant, avec un pourcentage en plus ou en moins */
const objRempli = o => !!o && (o.prev != null || ["obj", "fort", "ch"].some(k => o[k]?.some(v => v != null)));
function repriseObj(avant, y) {
  if (!objRempli(avant)) return `<p class="muted small" id="rgReprise" style="margin:0">Pas d'objectifs saisis en ${y - 1} : rien à reprendre pour ${y}.</p>`;
  return `<div class="note info" id="rgReprise"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <label for="rgPct">Reprendre ${y - 1} avec</label><input type="text" id="rgPct" value="${esc(st.objPct ?? "+3")}" style="width:70px;text-align:right"><span>%</span>
      <button class="btn ghost" data-act="objReprise" type="button">Remplir ${y}</button></div>
      <div class="small" id="rgRepriseMsg" role="status" style="margin-top:6px">Remplit les cases ci-dessous, modifiables ensuite. Rien n'est gardé avant « Enregistrer ${y} ».</div></div>`;
}
function reprendreObj() {
  const y = st.year, B = objectifs(ctx.store)[y - 1], saisi = $("#rgPct").value.trim().replace("%", "").replace(/[−–]/, "-");
  const p = saisi === "" ? 0 : parseNum(saisi);
  if (!objRempli(B)) return;
  if (p == null || p < -100) { toast("Pourcentage non reconnu (exemples : 3, 5,5 ou -2)"); return; }
  st.objPct = $("#rgPct").value.trim();
  const calcule = v => Math.round(r2(v * (100 + p) / 100));
  root.querySelectorAll("[data-obj]").forEach(i => { const [k, m] = i.dataset.obj.split("|"), v = B[k]?.[+m]; if (v != null) i.value = calcule(v); });
  /* Prévisionnel annuel égal à la somme des mois : il le reste après l'arrondi à l'euro */
  const mois = (B.obj || []).filter(v => v != null);
  if (B.prev != null) $("#rgPrev").value = mois.length && r2(sum(mois)) === r2(B.prev) ? sum(mois.map(calcule)) : calcule(B.prev);
  $("#rgRepriseMsg").innerHTML = `<b>${y} rempli avec ${y - 1} ${p < 0 ? "−" : "+"} ${Math.abs(p).toLocaleString("fr-FR")} %.</b> Ajustez si besoin, puis « Enregistrer ${y} ».`;
}
async function saveObj() {
  const O = structuredClone(objectifs(ctx.store)); delete O.id; delete O.owner;
  const y = st.year, o = { obj: Array(12).fill(null), fort: Array(12).fill(null), ch: Array(12).fill(null), prev: parseNum($("#rgPrev").value) };
  root.querySelectorAll("[data-obj]").forEach(i => { const [k, m] = i.dataset.obj.split("|"); o[k][+m] = parseNum(i.value); });
  O[y] = o;
  try { await ctx.store.put(COL_PAR, "ca:objectifs", O); toast(`Objectifs ${y} enregistrés`); } catch (e) { toast("Erreur : " + e.message); }
}

/* ---------- évènements ---------- */
async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act;
  if (a === "ct") return; // géré par onChange
  if (RO() && ECRITURE.has(a)) return;
  if (a.startsWith("fa-")) return clicFacture(ctx, P, a, b);
  switch (a) {
    case "versFactures": ctx.go("factures"); break;
    case "vue": st.vue = b.dataset.k; draw(); break;
    case "y": st.year += +b.dataset.d; draw(); break;
    case "ent": st.ent = b.dataset.k; draw(); break;
    case "detEnt": st.detEnt = b.dataset.k; draw(); break;
    case "filtre": st.filtre = b.dataset.k; draw(); break;
    case "calcToggle": st.calc = !st.calc; draw(); break;
    case "calcZero": setComptage({}); draw(); break;
    case "mvNew": openMvt(null, b.dataset.k); break;
    case "mvEdit": openMvt(b.dataset.id); break;
    case "ccDebut": openDebut(); break;
    case "fToggle": st.fOpen = !st.fOpen; draw(); break;
    case "fReset": st.f = { du: "", au: "", canal: "", ch: "" }; draw(); break;
    case "sort": st.sort = st.sort[0] === b.dataset.k ? [b.dataset.k, -st.sort[1]] : [b.dataset.k, b.dataset.k === "arr" ? 1 : -1]; draw(); break;
    case "open": openFiche(b.dataset.id); break;
    case "fiche": if (!RO() && $("#caV")) { if ($("#caDlg")?.open) $("#caDlg").close(); ouvrirFiche(ctx, b.dataset.id); } break;
    case "taxeOpen": openTaxe(); break;
    case "perOpen": openPeriode(); break;
    case "close": $("#caDlg").close(); break;
    case "resetM": {
      const s = ctx.store.get(COL_SEJ, st.editing); if (!s || !confirm("Effacer toutes les corrections de cette réservation (sauf le commentaire et le contrat) ?")) break;
      const data = { ...s }; delete data.id; delete data.owner; data.m = s.m?.comment ? { comment: s.m.comment } : undefined; if (!data.m) delete data.m;
      await ctx.store.put(COL_SEJ, s.id, data); $("#caDlg").close(); toast("Valeurs de l'export rétablies"); break;
    }
    case "exportCsv": {
      const L = listeResas();
      download(`reservations-${st.ent}-${st.f.du || st.f.au ? `${st.f.du || "debut"}_${st.f.au || "fin"}` : st.resYear}${st.f.canal ? "-" + st.f.canal.replace(/[^\w-]+/g, "_") : ""}.csv`, csv([["N°", "Logement", "Chambre", "Client", "Arrivée", "Départ", "Nuits", "Canal", "Statut", "Montant", "Commission", "Frais carte", "Taxe séjour", "TVA", "Net", "Mois comptable", "Commentaire"],
        ...L.map(s => [s.id, entNom(s.ent), chNom(s.ch), s.client, s.arr, s.dep, s._c.nuits, s.canal, s.statut || "", s._c.montant, s._c.fraisSite, s._c.fraisCarte, s._c.taxe, s._c.tva, s._c.net, s._c.mois, s.m?.comment || ""].map(v => typeof v === "number" ? String(v).replace(".", ",") : v))]), "text/csv");
      break;
    }
    case "impSave": enregistrerImport(); break;
    case "clSave": enregistrerClasseur(); break;
    case "ancSave": enregistrerAncien(); break;
    case "impCancel": st.imp = null; draw(); break;
    case "saveParams": saveParams(); break;
    case "saveObj": saveObj(); break;
    case "objReprise": reprendreObj(); break;
  }
}
async function onChange(e) {
  const t = e.target;
  if (t.id === "dzFile") { lireFichiers([...t.files]); t.value = ""; return; }
  if (t.dataset.fad != null) return changeFacture(ctx, t);
  if (t.id === "resYear") { st.resYear = t.value; draw(); return; }
  if (RO() && (t.dataset.mixte != null || t.dataset.etab != null || t.dataset.act === "ct")) return;
  if (t.dataset.mixte != null) { const v = parseNum(t.value); const mixtes = { ...(cfgCaisse().mixtes || {}) }; if (v) mixtes[t.dataset.mixte] = r2(v); else delete mixtes[t.dataset.mixte]; await saveCfgCaisse({ mixtes }); return; }
  const fk = { fDu: "du", fAu: "au", fCanal: "canal", fCh: "ch" }[t.id];
  if (fk) { st.f = { ...st.f, [fk]: t.value }; draw(); return; }
  if (t.dataset.etab != null && t.value) {
    const cur = ctx.store.get(COL_PAR, "ca:main") || {}; delete cur.id; delete cur.owner;
    await ctx.store.put(COL_PAR, "ca:main", { ...cur, etabs: { ...(cur.etabs || {}), [t.dataset.etab]: t.value } });
    analyser(); return;
  }
  if (t.dataset.act === "ct") {
    const s = ctx.store.get(COL_SEJ, t.dataset.id); if (!s) return;
    const ct = { ...(s.ct || {}) }; if (t.checked) ct[t.dataset.k] = true; else delete ct[t.dataset.k];
    const data = { ...s, ct }; delete data.id; delete data.owner;
    try { await ctx.store.put(COL_SEJ, s.id, data); } catch (err) { toast("Erreur : " + err.message); }
  }
}
function onInput(e) {
  if (e.target.id === "resQ") { st.q = e.target.value; clearTimeout(onInput.t); onInput.t = setTimeout(() => { const pos = e.target.selectionStart; draw(); const i = $("#resQ"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 200); }
}
