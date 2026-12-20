/* Onglet Contrats (gîtes) : suivi formulaire → contrat → signature → remerciements, un sous-onglet par gîte.
   Fiche client, formulaire et contrat automatique : js/contrat/fiche.js (La Grange pour l'instant). */
import { $, esc, dateShort, todayS, addDays, toast } from "../util.js";
import { COL_SEJ, params } from "../ca/data.js";
import { COL_FC, ficheDe, avecContrat, ouvrirFiche, majFiche, nomClient } from "../contrat/fiche.js";

let ctx, root, st, P;
const ETAPES = [
  ["form_a", "wait", "formulaire à envoyer"], ["form_e", "off", "formulaire envoyé"], ["rep", "open", "réponses reçues, contrat à faire"],
  ["pret", "ok", "contrat prêt à envoyer"], ["env", "open", "contrat envoyé"], ["signe", "ok", "contrat signé"],
  ["merci_a", "wait", "remerciements à envoyer"], ["fini", "ok", "✓ tout est fait"]
];
/* étape où en est la réservation : ce qu'il reste à faire, ou une coche verte quand tout est fait */
/* « formulaire envoyé » : coché automatiquement par « Envoyer le lien par e-mail », décochable (ct.form = false) */
export const formEnvoye = (s, f) => s.ct?.form ?? !!f?.envoyeLe;
export function etapeDe(store, s) {
  const ct = s.ct || {}, f = avecContrat(s) ? ficheDe(store, s.id) : null, t = todayS();
  const k = ct.merci ? "fini" : s.dep <= t ? "merci_a" : ct.signe ? "signe" : ct.envoye ? "env" : f?.contratLe ? "pret" : f?.reponses ? "rep" : formEnvoye(s, f) ? "form_e" : "form_a";
  const i = ETAPES.findIndex(e => e[0] === k);
  return { k, i, cls: ETAPES[i][1], txt: ETAPES[i][2] };
}
export const pillEtape = e => `<span class="pill ${e.cls}">${esc(e.txt)}</span>`;

const pers = s => (Number(s.m?.ad ?? s.ad) || 0) + (Number(s.m?.enf ?? s.enf) || 0);
const SORTS = { arr: s => s.arr || "", client: s => (s._nom || "").toLowerCase(), pers, canal: s => (s.canal || "").toLowerCase(), etape: s => s._e.i };

export default {
  mount(el, c) {
    ctx = c; root = el;
    st = { ent: "grange", vue: "avenir", q: "", f: { du: "", au: "", canal: "", etape: "" }, fOpen: false, sort: ["arr", 1] };
    el.innerHTML = `<div class="page-head"><div><h1>Contrats</h1><p class="sub">Formulaire client, contrat de location, signature et remerciements, par gîte.</p></div></div>
      <div class="subtabs" id="ctTabs"></div><div id="ctV" style="margin-top:18px"></div>`;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    el.addEventListener("input", e => {
      if (e.target.id !== "ctQ" || !$("#ctV")) return;
      st.q = e.target.value; clearTimeout(onChange.t);
      onChange.t = setTimeout(() => { const pos = e.target.selectionStart; draw(); const i = $("#ctQ"); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 200);
    });
  },
  update(cols) {
    majFiche(cols);
    if (cols && !cols.has("*") && ![COL_SEJ, COL_FC, "ca_params"].some(c => cols.has(c))) return;
    draw();
  }
};

const gites = () => P.ents.filter(e => e.gite);
function liste(all) {
  const t = todayS(), F = st.f, q = st.q.trim().toLowerCase();
  let L = all;
  if (st.vue === "avenir") L = L.filter(s => s.dep >= t && s.statut === "Confirmée");
  else if (st.vue === "afaire") L = L.filter(s => s.statut === "Confirmée" && s._e.k !== "fini");
  if (F.du) L = L.filter(s => s.arr >= F.du);
  if (F.au) L = L.filter(s => s.arr <= F.au);
  if (F.canal) L = L.filter(s => (s.canal || "(sans canal)") === F.canal);
  if (F.etape) L = L.filter(s => s.statut === "Confirmée" && s._e.k === F.etape);
  if (q) L = L.filter(s => {
    const f = ficheDe(ctx.store, s.id), r = f?.reponses || {};
    return [s._nom, s.client, s.id, s.canal, s.m?.comment, s.ct?.comment, r.nom, r.email, r.tel, r.adresse].some(v => String(v || "").toLowerCase().includes(q));
  });
  const [k, d] = st.sort, fn = SORTS[k] || SORTS.arr;
  return L.sort((a, b) => { const x = fn(a), y = fn(b); return (x < y ? -1 : x > y ? 1 : 0) * d || a.arr.localeCompare(b.arr); });
}

function draw() {
  if (!$("#ctV")) return;
  P = params(ctx.store);
  if (!gites().some(g => g.id === st.ent)) st.ent = "grange";
  $("#ctTabs").innerHTML = gites().map(g => `<button data-act="ent" data-k="${g.id}" aria-current="${g.id === st.ent ? "page" : "false"}">${esc(g.nom)}</button>`).join("");
  const t = todayS(), ent = gites().find(g => g.id === st.ent);
  const all = ctx.store.list(COL_SEJ).filter(s => s.ent === st.ent && !s.ical && !s.fx && s.arr && s.arr >= (P.debutEviivo || "") && (s.statut === "Confirmée" || s.statut === "Annulée"));
  all.forEach(s => { s._nom = nomClient(ctx.store, s); s._e = s.statut === "Confirmée" ? etapeDe(ctx.store, s) : { k: "annulee", i: 99, cls: "off", txt: "annulée" }; });
  const conf = all.filter(s => s.statut === "Confirmée" && s.dep >= t).sort((a, b) => a.arr.localeCompare(b.arr));
  const next = conf.find(s => s.arr >= t) || conf[0];
  const alerte = s => {
    if (s.statut !== "Confirmée" || s.dep < t) return "";
    if (!s.ct?.signe && s.arr <= addDays(t, 7)) return "bad";
    if (!s.ct?.envoye && s.arr <= addDays(t, 21)) return "wait";
    return "";
  };
  const urg = conf.filter(alerte), L = liste(all), F = st.f, auto = avecContrat({ ent: st.ent });
  const canaux = [...new Set(all.map(s => s.canal || "(sans canal)"))].sort((a, b) => a.localeCompare(b, "fr"));
  const nbF = [F.du || F.au, F.canal, F.etape].filter(Boolean).length;
  const th = (k, l, r) => `<th class="${r ? "r " : ""}sortable" data-act="sort" data-k="${k}">${l}${st.sort[0] === k ? ` <span class="arr">${st.sort[1] > 0 ? "▲" : "▼"}</span>` : ""}</th>`;
  const box = (s, k) => `<td class="c"><input type="checkbox" data-act="ct" data-id="${esc(s.id)}" data-k="${k}" ${(k === "form" ? formEnvoye(s, ficheDe(ctx.store, s.id)) : s.ct?.[k]) ? "checked" : ""} aria-label="${k}" ${s.statut !== "Confirmée" ? "disabled" : ""}></td>`;
  $("#ctV").innerHTML = `
    ${!all.length ? `<div class="card empty">Aucune réservation pour ${esc(ent?.nom || "")} pour l'instant${ent?.ouverture > t ? ` (ouverture prévue le ${dateShort(ent.ouverture)})` : ""}. Elles apparaîtront ici après un import eviivo.${auto ? "" : " Le formulaire client et le contrat automatique viendront quand le contrat de ce gîte sera prêt."}</div>` : `
    ${next ? `<div class="kpis"><div class="kpi" style="border-color:var(--ok)"><span class="l">Prochaine arrivée</span><span class="v">${esc(next._nom)}</span><span class="s">${dateShort(next.arr)} → ${dateShort(next.dep)} · ${pers(next)} pers. · ${esc(next.canal || "")} · ${esc(next._e.txt)}</span></div>
      <div class="kpi"><span class="l">À traiter</span><span class="v num">${urg.length}</span><span class="s">${urg.length ? "contrat à envoyer (moins de 3 semaines) ou à faire signer (moins d'une semaine)" : "rien d'urgent"}</span></div></div>` : ""}
    <div class="toolbar" style="margin:14px 0 12px">
      <div class="seg">${[["avenir", "À venir"], ["afaire", "Pas terminées"], ["tout", "Toutes"]].map(([k, l]) => `<button data-act="vue" data-k="${k}" aria-pressed="${k === st.vue}">${l}</button>`).join("")}</div>
      <input type="search" id="ctQ" placeholder="Client, N°, e-mail, téléphone…" value="${esc(st.q)}">
      <button class="btn ${nbF ? "" : "ghost "}sm" data-act="fToggle" aria-expanded="${st.fOpen}">Recherche avancée${nbF ? ` (${nbF})` : ""} ${st.fOpen ? "▴" : "▾"}</button>
      <span class="muted small"><span class="pill wait">orange</span> contrat pas envoyé à moins de 3 semaines · <span class="pill bad">rouge</span> pas signé à moins d'une semaine</span>
    </div>
    ${st.fOpen ? `<div class="card filtres">
      <label class="f">Arrivée du<input type="date" id="cfDu" value="${esc(F.du)}"></label>
      <label class="f">au<input type="date" id="cfAu" value="${esc(F.au)}"></label>
      <label class="f">Canal<select id="cfCanal"><option value="">Tous les canaux</option>${canaux.map(c => `<option ${c === F.canal ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label class="f">Étape<select id="cfEtape"><option value="">Toutes les étapes</option>${ETAPES.map(([k, , l]) => `<option value="${k}" ${k === F.etape ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      <button class="btn ghost sm" data-act="fReset" ${nbF ? "" : "disabled"}>Réinitialiser</button>
      <p class="muted small" style="flex-basis:100%;margin:0">Les critères s'ajoutent à la recherche et aux boutons À venir / Pas terminées / Toutes. La recherche porte aussi sur les réponses du client (e-mail, téléphone, adresse).</p>
    </div>` : ""}
    ${L.length ? `<div class="tablewrap card" style="padding:0"><table class="t ct"><thead><tr>${th("arr", "Séjour")}${th("client", "Client")}${th("pers", "Pers.", 1)}${th("canal", "Canal")}${th("etape", "Étape")}<th class="c" title="Formulaire envoyé au client">Formulaire</th><th class="c" title="Contrat envoyé (DocuSign)">Contrat<br>envoyé</th><th class="c" title="Contrat signé">Contrat<br>signé</th><th class="c" title="Remerciements envoyés">Remer&shy;ciements</th><th>Commentaire</th></tr></thead><tbody>
      ${L.map(s => { const a = alerte(s), nx = next && s.id === next.id, ok = auto && s.statut === "Confirmée"; return `<tr style="${s.statut !== "Confirmée" ? "opacity:.5;text-decoration:line-through" : ""}${a === "bad" ? ";background:var(--danger-soft)" : a === "wait" ? ";background:var(--warn-soft)" : nx ? ";background:var(--ok-soft)" : ""}">
        <td>${s.arr.slice(0, 4) === s.dep.slice(0, 4) ? dateShort(s.arr).slice(0, 5) : dateShort(s.arr)} → ${dateShort(s.dep)}</td><td class="wrap">${ok ? `<button class="linkbtn" data-act="fiche" data-id="${esc(s.id)}" title="Ouvrir la fiche client">${esc(s._nom)}</button>` : esc(s._nom)}</td><td class="r num">${pers(s)}</td><td>${esc(s.canal || "")}</td><td>${pillEtape(s._e)}</td>${box(s, "form")}${box(s, "envoye")}${box(s, "signe")}${box(s, "merci")}<td class="muted wrap" style="min-width:90px;max-width:200px" title="${esc(s.m?.comment || s.ct?.comment || "")}">${esc(s.m?.comment || s.ct?.comment || "")}</td></tr>`; }).join("")}
      </tbody><tfoot><tr><td colspan="10">${L.length} réservation${L.length > 1 ? "s" : ""}</td></tr></tfoot></table></div>` : `<div class="card empty">Aucune réservation ne correspond.</div>`}
    ${auto ? `<p class="muted small">Cliquez sur le nom du client pour ouvrir sa fiche (formulaire, réponses, contrat).</p>` : `<p class="muted small">Le formulaire client et le contrat automatique viendront pour ${esc(ent?.nom || "ce gîte")} quand son contrat sera prêt. Le suivi par cases à cocher fonctionne déjà.</p>`}`}`;
}

async function onClick(e) {
  /* le conteneur est partagé entre onglets : on n'agit que si l'onglet Contrats est affiché */
  const b = e.target.closest("[data-act]"); if (!b || !root.contains(b) || !$("#ctV")) return;
  switch (b.dataset.act) {
    case "ent": st.ent = b.dataset.k; draw(); break;
    case "vue": st.vue = b.dataset.k; draw(); break;
    case "fToggle": st.fOpen = !st.fOpen; draw(); break;
    case "fReset": st.f = { du: "", au: "", canal: "", etape: "" }; draw(); break;
    case "sort": st.sort = st.sort[0] === b.dataset.k ? [b.dataset.k, -st.sort[1]] : [b.dataset.k, 1]; draw(); break;
    case "fiche": ouvrirFiche(ctx, b.dataset.id); break;
  }
}
async function onChange(e) {
  const t = e.target; if (!$("#ctV")) return;
  const fk = { cfDu: "du", cfAu: "au", cfCanal: "canal", cfEtape: "etape" }[t.id];
  if (fk) { st.f = { ...st.f, [fk]: t.value }; draw(); return; }
  if (t.dataset.act === "ct") {
    const s = ctx.store.get(COL_SEJ, t.dataset.id); if (!s) return;
    const ct = { ...(s.ct || {}) }; if (t.checked) ct[t.dataset.k] = true; else if (t.dataset.k === "form") ct.form = false; else delete ct[t.dataset.k];
    const data = { ...s, ct }; delete data.id; delete data.owner; delete data._e; delete data._nom;
    try { await ctx.store.put(COL_SEJ, s.id, data); } catch (err) { toast("Erreur : " + err.message); }
  }
}
