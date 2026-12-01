/* Onglet Bons cadeaux : création avec code unique, impression au modèle « Carte cadeau Domaine La Grange », suivi */
import { $, esc, todayS, addMonths, dateFr, dateShort, eur, num, toast, download, csv } from "../util.js";
import { settings, saveSettings } from "../settings.js";
import { uid } from "../util.js";

const C = "bons";
const PAIEMENTS = ["CB", "Espèces", "Chèque", "Virement", "Chèque ANCV", "Boutique en ligne", "Offert"];
let ctx, root, st;

const used = b => (b.utilisations || []).reduce((s, u) => s + (Number(u.montant) || 0), 0);
const remaining = b => b.type === "montant" ? Math.max(0, (Number(b.montant) || 0) - used(b)) : null;
function status(b) {
  if (b.statut === "annule") return ["annule", "Annulé", "off"];
  if (b.statut === "utilise" || (b.type === "montant" && remaining(b) <= 0 && used(b) > 0)) return ["utilise", "Utilisé", "off"];
  if (b.validJusquau && b.validJusquau < todayS()) return ["expire", "Expiré", "bad"];
  if (used(b) > 0) return ["actif", "Entamé", "wait"];
  return ["actif", "Actif", "ok"];
}
const valeur = b => b.type === "montant" ? eur(b.montant) : (b.prestation || "Prestation");

function newCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", y = new Date().getFullYear();
  const existing = new Set(ctx.store.list(C).map(b => b.code));
  for (; ;) {
    let s = ""; const r = crypto.getRandomValues(new Uint8Array(4)); r.forEach(x => s += A[x % A.length]);
    const code = `${settings().bons.prefixe || "LG"}-${y}-${s}`;
    if (!existing.has(code)) return code;
  }
}

export default {
  mount(el, c) {
    ctx = c; root = el; st = { q: "", filtre: "actif", editing: null };
    el.innerHTML = `
      <div class="page-head"><div><h1>Bons cadeaux</h1><p class="sub">Chaque bon a un code unique. Retrouvez-le, imprimez-le, déduisez ce qui a été consommé.</p></div>
        <div class="actions"><button class="btn line" data-act="export">Exporter (tableur)</button><button class="btn ghost" data-act="catalogue">Catalogue des prestations</button><button class="btn" data-act="new">Nouveau bon cadeau</button></div></div>
      <div class="kpis" id="bKpis"></div>
      <div class="toolbar">
        <input type="search" id="bQ" placeholder="Rechercher un code, un nom…" aria-label="Rechercher">
        <div class="seg" id="bSeg">${[["actif", "Valables"], ["expire", "Expirés"], ["utilise", "Utilisés"], ["tous", "Tous"]].map(([k, l]) => `<button data-act="filtre" data-k="${k}" aria-pressed="${k === "actif"}">${l}</button>`).join("")}</div>
      </div>
      <div id="bList"></div>
      <dialog id="bDlg"></dialog>`;
    $("#bQ").addEventListener("input", e => { st.q = e.target.value.trim().toLowerCase(); draw(); });
    el.addEventListener("click", onClick);
    if (c.opts?.new) openForm();
  },
  update(cols) { if (cols.has("*") || cols.has(C)) { draw(); if ($("#bDlg")?.open && st.viewing) openView(st.viewing, true); } }
};

function draw() {
  const all = ctx.store.list(C).sort((a, b) => (b.achatLe || "").localeCompare(a.achatLe || "") || (b.createdAt || 0) - (a.createdAt || 0));
  const act = all.filter(b => status(b)[0] === "actif");
  const soon = act.filter(b => b.validJusquau && b.validJusquau <= addMonths(todayS(), 1));
  const y = String(new Date().getFullYear());
  const venteAn = all.filter(b => (b.achatLe || "").startsWith(y) && b.statut !== "annule" && b.paiement !== "Offert").reduce((s, b) => s + (Number(b.prix ?? b.montant) || 0), 0);
  const encours = act.reduce((s, b) => s + (b.type === "montant" ? remaining(b) : Number(b.prix) || 0), 0);
  $("#bKpis").innerHTML = `
    <div class="kpi"><span class="l">Bons valables</span><span class="v num">${act.length}</span><span class="s">${eur(encours)} encore à consommer</span></div>
    <div class="kpi"><span class="l">Expirent dans le mois</span><span class="v num">${soon.length}</span><span class="s">${soon.slice(0, 3).map(b => esc(b.code)).join(", ") || "aucun"}</span></div>
    <div class="kpi"><span class="l">Vendus en ${y}</span><span class="v num">${eur(venteAn)}</span><span class="s">hors bons offerts et annulés</span></div>`;
  let list = all;
  if (st.filtre !== "tous") list = list.filter(b => status(b)[0] === st.filtre);
  if (st.q) list = all.filter(b => [b.code, b.pour, b.de, b.acheteur, b.prestation, b.acheteurContact].join(" ").toLowerCase().includes(st.q));
  $("#bList").innerHTML = list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Code</th><th>Pour</th><th>Offert par</th><th>Valeur</th><th class="r">Prix</th><th class="r">Reste</th><th>Valable jusqu'au</th><th>Statut</th></tr></thead><tbody>
    ${list.map(b => { const s = status(b); return `<tr class="click" data-act="view" data-id="${b.id}"><td class="code">${esc(b.code)}</td><td>${esc(b.pour || "")}</td><td>${esc(b.de || b.acheteur || "")}</td><td>${esc(valeur(b))}</td><td class="r num">${b.prix != null ? eur(b.prix) : "—"}</td><td class="r num">${b.type === "montant" ? eur(remaining(b)) : "—"}</td><td>${dateShort(b.validJusquau)}</td><td><span class="pill ${s[2]}">${s[1]}</span></td></tr>`; }).join("")}
    </tbody></table></div>` : `<div class="card empty">${st.q ? "Aucun bon ne correspond." : "Aucun bon dans cette liste. Créez-en un avec « Nouveau bon cadeau »."}</div>`;
}

/* ---------- création / modification ---------- */
function openForm(id) {
  const b = id ? ctx.store.get(C, id) : null; st.editing = id || null; st.viewing = null;
  const d = $("#bDlg"), today = todayS();
  d.innerHTML = `<form method="dialog" id="bForm">
    <div class="dh"><h2>${b ? "Modifier le bon " + esc(b.code) : "Nouveau bon cadeau"}</h2><button class="iconbtn" type="button" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <div class="seg" role="group" aria-label="Type de bon"><button type="button" data-act="type" data-k="montant" aria-pressed="${(b?.type || "montant") === "montant"}">Montant</button><button type="button" data-act="type" data-k="prestation" aria-pressed="${b?.type === "prestation"}">Prestation</button></div>
      <input type="hidden" id="fType" value="${b?.type || "montant"}">
      <div class="grid2">
        <label class="f" id="wMontant">Montant du bon (€)<input type="text" inputmode="decimal" id="fMontant" value="${esc(b?.montant ?? "")}"></label>
        <label class="f" id="wCat" hidden>Prestation du catalogue<select id="fCat"><option value="">— Autre (saisie libre) —</option>${catalogue().filter(p => p.actif !== false || p.nom === b?.prestation).map(p => `<option value="${esc(p.id)}" ${p.nom === b?.prestation ? "selected" : ""}>${esc(p.nom)}${p.prix != null ? " · " + eur(p.prix) : ""}</option>`).join("")}</select></label>
        <label class="f">Prix (€) · compta et récaps, jamais imprimé<input type="text" inputmode="decimal" id="fPrix" value="${esc(b?.prix ?? "")}" placeholder="vide = montant du bon"></label>
      </div>
      <label class="f" id="wPresta" hidden>Prestation imprimée sur le bon<input type="text" id="fPresta" maxlength="120" value="${esc(b?.prestation || "")}" placeholder="ex. Day Spa Détente pour 2"></label>
      <div class="grid2">
        <label class="f">Pour (bénéficiaire)<input type="text" id="fPour" maxlength="60" value="${esc(b?.pour || "")}"></label>
        <label class="f">De la part de<input type="text" id="fDe" maxlength="80" value="${esc(b?.de || "")}"></label>
      </div>
      <label class="f">Petit mot imprimé sur la carte (facultatif)<textarea id="fMsg" maxlength="400">${esc(b?.message || "")}</textarea></label>
      <div class="grid3">
        <label class="f">Date d'achat<input type="date" id="fAchat" value="${b?.achatLe || today}"></label>
        <label class="f">Valable jusqu'au<input type="date" id="fValid" value="${b?.validJusquau || addMonths(today, settings().bons.validiteMois)}"></label>
        <label class="f">Paiement<select id="fPay">${PAIEMENTS.map(p => `<option ${p === (b?.paiement || "CB") ? "selected" : ""}>${p}</option>`).join("")}</select></label>
      </div>
      <div class="grid2">
        <label class="f">Acheteur<input type="text" id="fAch" maxlength="80" value="${esc(b?.acheteur || "")}"></label>
        <label class="f">Téléphone ou e-mail de l'acheteur<input type="text" id="fAchC" maxlength="120" value="${esc(b?.acheteurContact || "")}"></label>
      </div>
      <label class="f">Note interne<input type="text" id="fNote" maxlength="200" value="${esc(b?.note || "")}"></label>
    </div>
    <div class="df"><button class="btn ghost" type="button" data-act="close">Annuler</button><button class="btn" type="submit">${b ? "Enregistrer" : "Créer le bon"}</button></div>
  </form>`;
  syncType();
  $("#fCat").addEventListener("change", () => {
    const p = catalogue().find(x => x.id === $("#fCat").value); if (!p) return;
    $("#fPresta").value = p.nom; if (p.prix != null) $("#fPrix").value = String(p.prix).replace(".", ",");
  });
  $("#bForm").addEventListener("submit", saveForm);
  d.showModal();
}
function syncType() {
  const t = $("#fType").value;
  $("#wMontant").hidden = t !== "montant"; $("#wPresta").hidden = t !== "prestation"; $("#wCat").hidden = t !== "prestation";
  $("#fPrix").placeholder = t === "montant" ? "vide = montant du bon" : "prix de vente de la prestation";
  root.querySelectorAll('#bForm [data-act="type"]').forEach(x => x.setAttribute("aria-pressed", x.dataset.k === t));
}
async function saveForm(ev) {
  ev.preventDefault();
  const type = $("#fType").value, montant = num($("#fMontant").value), prix = num($("#fPrix").value);
  if (type === "montant" && !(montant > 0)) return toast("Indiquez le montant du bon.");
  if (type === "prestation" && !$("#fPresta").value.trim()) return toast("Indiquez la prestation offerte.");
  const old = st.editing ? ctx.store.get(C, st.editing) : null;
  const body = { ...(old || {}), type, montant: type === "montant" ? montant : null, prestation: type === "prestation" ? $("#fPresta").value.trim() : "",
    prix: prix ?? (type === "montant" ? montant : null), pour: $("#fPour").value.trim(), de: $("#fDe").value.trim(), message: $("#fMsg").value.trim(),
    achatLe: $("#fAchat").value, validJusquau: $("#fValid").value, paiement: $("#fPay").value, acheteur: $("#fAch").value.trim(),
    acheteurContact: $("#fAchC").value.trim(), note: $("#fNote").value.trim() };
  if (!old) Object.assign(body, { code: newCode(), statut: "actif", utilisations: [], createdAt: Date.now() });
  try {
    const id = await ctx.store.put(C, st.editing, body);
    toast(old ? "Bon modifié" : `Bon ${body.code} créé`);
    openView(id);
  } catch (e) { toast("Enregistrement impossible : " + e.message); }
}

/* ---------- fiche d'un bon ---------- */
function openView(id, keepOpen) {
  const b = ctx.store.get(C, id); if (!b) { $("#bDlg").close(); return; }
  st.viewing = id; const s = status(b), d = $("#bDlg");
  d.innerHTML = `<div class="dh"><div><h2 class="code">${esc(b.code)}</h2><span class="pill ${s[2]}">${s[1]}</span></div><button class="iconbtn" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db sec">
      <dl class="kv">
        <dt>Valeur</dt><dd><b>${esc(valeur(b))}</b>${b.type === "montant" ? ` · reste <b>${eur(remaining(b))}</b>` : ""}</dd>
        <dt>Pour</dt><dd>${esc(b.pour || "—")}</dd><dt>De la part de</dt><dd>${esc(b.de || "—")}</dd>
        <dt>Acheté le</dt><dd>${dateFr(b.achatLe)} · ${esc(b.paiement || "")}</dd>
        <dt>Prix (compta)</dt><dd>${b.prix != null ? eur(b.prix) : "—"} <span class="muted small">non imprimé</span></dd>
        <dt>Valable jusqu'au</dt><dd>${dateFr(b.validJusquau)}</dd>
        <dt>Acheteur</dt><dd>${esc([b.acheteur, b.acheteurContact].filter(Boolean).join(" · ") || "—")}</dd>
        ${b.message ? `<dt>Petit mot</dt><dd>${esc(b.message)}</dd>` : ""}${b.note ? `<dt>Note</dt><dd>${esc(b.note)}</dd>` : ""}
      </dl>
      <h3>Utilisations</h3>
      ${(b.utilisations || []).length ? `<div class="list">${b.utilisations.map((u, i) => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${dateFr(u.date)}${u.montant ? " · " + eur(u.montant) : ""}</span><span class="s">${esc(u.note || "")}</span></div><div class="actions"><button class="btn sm line" data-act="delUse" data-i="${i}" aria-label="Retirer">✕</button></div></div>`).join("")}</div>` : `<p class="muted small" style="margin:0">Pas encore utilisé.</p>`}
      ${s[0] === "actif" || s[0] === "expire" ? `<form class="card form" id="useForm" style="padding:14px">
        <div class="grid3"><label class="f">Date<input type="date" id="uDate" value="${todayS()}"></label>
        ${b.type === "montant" ? `<label class="f">Montant utilisé (€)<input type="text" inputmode="decimal" id="uMt" value="${remaining(b)}"></label>` : ""}
        <label class="f">Pour quoi<input type="text" id="uNote" maxlength="120" placeholder="ex. séjour du 12/12"></label></div>
        <button class="btn" type="submit">${b.type === "montant" ? "Déduire ce montant" : "Marquer comme utilisé"}</button></form>` : ""}
    </div>
    <div class="df">
      ${b.statut === "annule" ? `<button class="btn ghost" data-act="reactiver">Réactiver</button>` : `<button class="btn danger" data-act="annuler">Annuler le bon</button>`}
      <button class="btn ghost" data-act="edit">Modifier</button>
      <button class="btn" data-act="print">Imprimer la carte</button>
    </div>`;
  $("#useForm")?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const u = { date: $("#uDate").value, note: $("#uNote").value.trim() };
    if (b.type === "montant") { u.montant = num($("#uMt").value); if (!(u.montant > 0)) return toast("Indiquez le montant utilisé."); if (u.montant > remaining(b) + 0.001) return toast("C'est plus que le reste du bon (" + eur(remaining(b)) + ")."); }
    const patch = { utilisations: [...(b.utilisations || []), u] };
    if (b.type !== "montant") patch.statut = "utilise";
    try { await ctx.store.patch(C, b.id, patch); toast("Utilisation enregistrée"); } catch (e) { toast("Erreur : " + e.message); }
  });
  if (!keepOpen && !d.open) d.showModal();
}

/* ---------- catalogue des prestations (prix jamais imprimé) ---------- */
function catalogue() { return [...(settings().bons.prestations || [])].sort((a, b) => (a.actif === false) - (b.actif === false) || a.nom.localeCompare(b.nom)); }
async function saveCatalogue(list) { const cur = settings().bons; await saveSettings({ bons: { ...cur, prestations: list } }); }
function openCatalogue() {
  st.viewing = null; st.catEdit = st.catEdit ?? null;
  const d = $("#bDlg"), list = catalogue(), ed = list.find(p => p.id === st.catEdit);
  d.innerHTML = `<div class="dh"><h2>Catalogue des prestations</h2><button class="iconbtn" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db sec">
      <p class="muted small" style="margin:0">Le nom est imprimé sur le bon ; le prix sert uniquement à la compta et aux récaps.</p>
      ${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Prestation</th><th class="r">Prix</th><th></th></tr></thead><tbody>
        ${list.map(p => `<tr><td>${esc(p.nom)}${p.description ? `<div class="muted small" style="white-space:normal">${esc(p.description)}</div>` : ""}${p.actif === false ? ` <span class="pill off">Retirée</span>` : ""}</td><td class="r num">${p.prix != null ? eur(p.prix) : "—"}</td>
        <td class="r"><div class="actions"><button class="btn sm ghost" data-act="catEdit" data-id="${esc(p.id)}">Modifier</button><button class="btn sm line" data-act="catToggle" data-id="${esc(p.id)}">${p.actif === false ? "Remettre" : "Retirer"}</button></div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="card empty">Aucune prestation pour l'instant.</div>`}
      <form class="card form" id="catForm" style="padding:14px">
        <h3>${ed ? "Modifier la prestation" : "Ajouter une prestation"}</h3>
        <div class="grid2"><label class="f">Nom (imprimé sur le bon)<input type="text" id="cNom" maxlength="120" required value="${esc(ed?.nom || "")}"></label>
        <label class="f">Prix (€)<input type="text" inputmode="decimal" id="cPrix" value="${esc(ed?.prix ?? "")}"></label></div>
        <label class="f">Description interne (facultatif)<input type="text" id="cDesc" maxlength="300" value="${esc(ed?.description || "")}"></label>
        <div class="actions" style="justify-content:flex-start"><button class="btn" type="submit">${ed ? "Enregistrer" : "Ajouter"}</button>${ed ? `<button class="btn ghost" type="button" data-act="catCancel">Annuler</button>` : ""}</div>
      </form>
    </div>`;
  $("#catForm").addEventListener("submit", async ev => {
    ev.preventDefault();
    const nom = $("#cNom").value.trim(); if (!nom) return;
    const item = { id: ed?.id || uid(), nom, prix: num($("#cPrix").value), description: $("#cDesc").value.trim(), actif: ed?.actif ?? true };
    const all = settings().bons.prestations || [];
    try { await saveCatalogue(ed ? all.map(p => p.id === ed.id ? item : p) : [...all, item]); st.catEdit = null; toast(ed ? "Prestation modifiée" : "Prestation ajoutée"); openCatalogue(); }
    catch (e) { toast("Erreur : " + e.message); }
  });
  if (!d.open) d.showModal();
}

/* ---------- impression : modèle « Carte cadeau Domaine La Grange » (A4 paysage, recto + intérieur) ---------- */
function printCard(b) {
  const acc = "#95694B";
  const logo = (sz, sw) => `<svg width="${sz}" height="${sz}" viewBox="0 0 60 60"><g fill="none" stroke="${acc}" stroke-width="${sw}"><rect x="2" y="2" width="56" height="56"/><line x1="30" y1="2" x2="30" y2="58"/><line x1="2" y1="34" x2="58" y2="34"/><line x1="30" y1="2" x2="7" y2="58"/><line x1="30" y1="2" x2="53" y2="58"/></g></svg>`;
  const lines = "background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 49px,#e3d6cb 49px,#e3d6cb 50px)";
  const val = b.type === "montant" ? eur(b.montant) : esc(b.prestation);
  const w = window.open("", "_blank");
  if (!w) return toast("Autorisez les fenêtres pop-up pour imprimer.");
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carte cadeau ${esc(b.code)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600&display=swap" rel="stylesheet">
  <style>@page{size:A4 landscape;margin:0}body{margin:0;font-family:Quicksand,sans-serif;color:#2b2b2b;background:#eee}
  .p{width:297mm;height:210mm;position:relative;overflow:hidden;background:#fff;margin:0 auto 10px;page-break-after:always}
  .in{position:absolute;inset:0;transform-origin:0 0;transform:scale(calc(297 / 297))}
  .a{position:absolute}.fold{position:absolute;left:50%;width:1px;height:18px;background:#b9b9b9}
  @media print{body{background:#fff}.p{margin:0}.bar{display:none}}
  .bar{text-align:center;padding:12px;font-size:14px}.bar button{font:inherit;padding:8px 16px;border-radius:8px;border:0;background:${acc};color:#fff;cursor:pointer}</style></head><body>
  <div class="bar"><button onclick="print()">Imprimer</button> &nbsp; A4 paysage, recto-verso (bord court), sans marges</div>
  <div class="p"><svg class="a" style="left:0;top:0" width="100%" height="100%" viewBox="0 0 1123 794" preserveAspectRatio="none">
    <rect x="0" y="170" width="1123" height="14" fill="${acc}"/><rect x="0" y="640" width="1123" height="14" fill="${acc}"/><rect x="984" y="0" width="14" height="794" fill="${acc}"/></svg>
    <svg class="a" style="left:81.5%;top:17.1%" width="150" height="130" viewBox="0 0 150 130"><g fill="none" stroke="${acc}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M75 42 C 48 4, 8 8, 18 40 C 26 64, 56 56, 75 42 Z"/><path d="M75 42 C 102 4, 142 8, 132 40 C 124 64, 94 56, 75 42 Z"/><path d="M75 42 L 46 112"/><path d="M75 42 L 108 118"/></g><circle cx="75" cy="42" r="10" fill="${acc}"/></svg>
    <div class="fold" style="top:0"></div><div class="fold" style="bottom:0"></div>
    <div class="a" style="left:3.6%;top:23.2%;width:42.8%;height:57.4%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">${logo(54, 2.4)}<div style="font-size:20px;letter-spacing:2px;font-weight:500">DOMAINE LA GRANGE</div><div style="font-size:12px;letter-spacing:5px;color:#555">UNGERSHEIM</div></div>
    <div class="a" style="left:3.6%;top:86.9%;width:42.8%;text-align:center;font-size:14px;color:#555">www.la-grange.alsace - +33.7.83.35.44.66</div>
    <div class="a" style="left:54.2%;top:9.6%;font-size:38px;letter-spacing:4px;color:#1f1f1f">CARTE CADEAU</div>
    <div class="a" style="left:53.5%;top:23.2%;width:33%;height:57.4%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px">${logo(72, 2.2)}<div style="font-size:30px;letter-spacing:1.5px;font-weight:500;text-align:center;color:#1f1f1f">DOMAINE LA GRANGE</div><div style="font-size:13px;letter-spacing:6px;color:#444">UNGERSHEIM</div></div>
    <div class="a" style="left:53.5%;top:86.9%;width:33%;text-align:center;font-size:16px;color:${acc};font-weight:500">Un moment rien que pour vous</div>
  </div>
  <div class="p" style="display:grid;grid-template-columns:1fr 1fr"><div class="fold" style="top:0"></div><div class="fold" style="bottom:0"></div>
    <div style="padding:64px 56px 56px 64px;display:flex;flex-direction:column;gap:26px">
      <div><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600">POUR</div><div style="font-size:30px;font-weight:500;padding-bottom:8px;border-bottom:1.5px solid #d9c9bc;min-height:38px">${esc(b.pour || "")}</div></div>
      <div><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600">DE LA PART DE</div><div style="font-size:24px;font-weight:500;padding-bottom:8px;border-bottom:1.5px solid #d9c9bc;min-height:32px">${esc(b.de || "")}</div></div>
      <div style="display:flex;flex-direction:column;gap:10px;flex-grow:1"><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600">UN PETIT MOT</div>
        <div style="flex-grow:1;border:1.5px solid #d9c9bc;border-radius:10px;padding:4px 20px 0;${lines}"><div style="font-size:18px;line-height:50px;white-space:pre-line">${esc(b.message || "")}</div></div></div>
    </div>
    <div style="padding:64px 64px 56px 56px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center">
      <div style="display:flex;flex-direction:column;align-items:center;gap:12px">${logo(46, 2.4)}<div style="font-size:26px;letter-spacing:4px;color:#1f1f1f">CARTE CADEAU</div><div style="width:64px;height:3px;background:${acc}"></div></div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:30px;width:100%">
        <div style="width:100%"><div style="font-size:16px;color:${acc};font-weight:500;margin-bottom:10px">Votre code de carte cadeau</div><div style="border:2px solid ${acc};border-radius:10px;padding:16px 12px;font-size:26px;font-weight:600;letter-spacing:3px;color:#1f1f1f">${esc(b.code)}</div></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;width:100%">
          <div><div style="font-size:15px;color:${acc};font-weight:500">${b.type === "montant" ? "Montant" : "Prestation"}</div><div style="font-size:${b.type === "montant" ? 26 : 18}px;font-weight:600;color:#1f1f1f;line-height:1.3">${val}</div></div>
          <div><div style="font-size:15px;color:${acc};font-weight:500">Valable jusqu'au</div><div style="font-size:22px;font-weight:600;color:#1f1f1f;line-height:1.4">${dateFr(b.validJusquau)}</div></div>
        </div></div>
      <div style="display:flex;flex-direction:column;gap:14px;align-items:center"><div style="font-size:15px;line-height:1.6;color:#444;max-width:400px">À utiliser sur notre boutique en ligne, nos séjours et nos formules spa : il suffit d'indiquer ce code au moment de réserver.</div><div style="font-size:12px;letter-spacing:4px;color:#555">DOMAINE LA GRANGE · UNGERSHEIM</div></div>
    </div>
  </div></body></html>`);
  w.document.close();
}

async function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act, S = ctx.store, cur = st.viewing ? S.get(C, st.viewing) : null;
  try {
    switch (a) {
      case "new": openForm(); break;
      case "catalogue": st.catEdit = null; openCatalogue(); break;
      case "catEdit": st.catEdit = b.dataset.id; openCatalogue(); break;
      case "catCancel": st.catEdit = null; openCatalogue(); break;
      case "catToggle": { const all = settings().bons.prestations || []; await saveCatalogue(all.map(p => p.id === b.dataset.id ? { ...p, actif: p.actif === false } : p)); openCatalogue(); break; }
      case "close": $("#bDlg").close(); st.viewing = null; break;
      case "type": $("#fType").value = b.dataset.k; syncType(); break;
      case "filtre": st.filtre = b.dataset.k; root.querySelectorAll("#bSeg button").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); break;
      case "view": openView(b.dataset.id); break;
      case "edit": openForm(st.viewing); break;
      case "print": printCard(cur); break;
      case "annuler": await S.patch(C, cur.id, { statut: "annule" }); toast("Bon annulé"); break;
      case "reactiver": await S.patch(C, cur.id, { statut: "actif" }); toast("Bon réactivé"); break;
      case "delUse": { const u = [...(cur.utilisations || [])]; u.splice(+b.dataset.i, 1); await S.patch(C, cur.id, { utilisations: u, statut: cur.statut === "utilise" ? "actif" : cur.statut }); break; }
      case "export": {
        const rows = [["Code", "Type", "Valeur", "Prix payé", "Reste", "Pour", "De la part de", "Acheteur", "Contact", "Acheté le", "Paiement", "Valable jusqu'au", "Statut"]];
        S.list(C).forEach(x => rows.push([x.code, x.type, x.type === "montant" ? x.montant : x.prestation, x.prix ?? "", x.type === "montant" ? remaining(x) : "", x.pour, x.de, x.acheteur, x.acheteurContact, x.achatLe, x.paiement, x.validJusquau, status(x)[1]]));
        download(`bons-cadeaux-${todayS()}.csv`, csv(rows), "text/csv"); break;
      }
    }
  } catch (e) { toast("Erreur : " + e.message); }
}
