/* Onglet Bons cadeaux : création avec code unique, impression au modèle « Carte cadeau Domaine La Grange », suivi */
import { $, esc, todayS, addMonths, dateFr, dateShort, eur, num, toast, download, csv } from "../util.js";
import { settings } from "../settings.js";

const C = "bons";
/* Moyens de paiement d'un bon : mêmes valeurs que le Day Spa pour la carte (« CB » sur place, « SumUp (lien) ») */
const PAIEMENTS = ["CB", "SumUp (lien)", "Espèces", "Chèque", "Virement", "Chèque ANCV", "Boutique en ligne", "Offert"];
const PAY_LABEL = { "CB": "CB sur place", "SumUp (lien)": "Lien de paiement SumUp" };
const payLabel = p => PAY_LABEL[p] || p || "";
/* Liste du menu : garde la valeur d'un ancien bon si elle n'est plus dans la liste */
const payOptions = cur => (cur && !PAIEMENTS.includes(cur) ? [cur, ...PAIEMENTS] : PAIEMENTS)
  .map(p => `<option value="${esc(p)}" ${p === (cur || "CB") ? "selected" : ""}>${esc(payLabel(p))}</option>`).join("");
let ctx, root, st, LOGO_URI = new URL("img/logo-domaine.jpg", location.href).href;

const used = b => (b.utilisations || []).reduce((s, u) => s + (Number(u.montant) || 0), 0);
const remaining = b => b.type === "montant" ? Math.max(0, (Number(b.montant) || 0) - used(b)) : null;
function status(b) {
  if (b.statut === "annule") return ["annule", "Annulé", "off"];
  if (b.statut === "utilise" || (b.type === "montant" && remaining(b) <= 0 && used(b) > 0)) return ["utilise", "Utilisé", "off"];
  if (b.validJusquau && b.validJusquau < todayS()) return ["expire", "Expiré", "bad"];
  if (used(b) > 0) return ["actif", "Entamé", "wait"];
  return ["actif", "Actif", "ok"];
}
/* Format du bon : « print » = A4 paysage recto-verso à plier (modèle d'origine), « mail » = une page A4 portrait lisible à l'écran */
const fmtOf = b => b?.format === "mail" ? "mail" : "print";
const valeur = b => b.type === "montant" ? eur(b.montant) : (b.prestation || "Prestation");

/* Les 4 formules Day Spa : textes repris du modèle Canva « Version A4 Bon Cadeau dernière version » */
const GRANGE_TXT = "Réservation obligatoire du créneau selon disponibilités du gîte La Grange. L'accès au gîte est limité à l'espace Détente, la salle de jeux et les extérieurs. Piscine accessible selon la saison, en général de mars à novembre. Non cumulable avec d'autres bons. Le bon doit être présenté lors de son utilisation. Non remboursable - Valable {V}.";
export const FORMULES = {
  express: { nom: "Express", min: 1, max: 4, photo: "img/photo-express.jpg", lieu: "L'Inspiration", accroche: "Juste une envie de se détendre",
    inclus: ["1h00<br>SPA et SAUNA", "Accès entièrement Privatif", "Serviettes de bain fournies"],
    cond: n => `Offre valable pour ${pers(n)} uniquement, pour une durée d'une heure seulement - Réservation obligatoire du créneau selon disponibilités de l'Espace Détente L'Inspiration - Cumulable avec d'autres bons Formule Express dans la limite de 4 personnes par créneau - Bon à présenter lors de l'utilisation – valable {V} – non remboursable.` },
  relaxation: { nom: "Relaxation", min: 1, max: 4, photo: "img/photo-relaxation.jpg", lieu: "L'Inspiration", accroche: "Prolonger votre moment Détente",
    inclus: ["2h30<br>SPA et SAUNA", "Accès entièrement Privatif", "Peignoirs, chaussons et serviettes de bain fournis"],
    cond: n => `Offre valable pour ${pers(n)} uniquement, pour une durée de 2h30 seulement - Réservation obligatoire du créneau selon disponibilités de l'Espace Détente L'Inspiration - Cumulable avec d'autres bons Formule Relaxation dans la limite de 4 personnes par créneau - Bon à présenter lors de l'utilisation – valable {V} – non remboursable.` },
  detente: { nom: "Détente", min: 2, max: 6, photo: "img/photo-detente.jpg", lieu: "Gîte La Grange", accroche: "Plus qu'une simple pause,<br>une véritable évasion !",
    inclus: ["Accès entièrement privatif<br>de 14h à 18h", "Spa-Sauna-Salle de jeux<br>Piscine selon saison", "Peignoirs, chaussons et serviettes de bain fournis", "Café et thé offerts"],
    cond: n => `Offre valable pour ${pers(n)} pour un accès de 14h à 18h du lundi au jeudi uniquement. ` + GRANGE_TXT },
  privilege: { nom: "Privilège", min: 2, max: 6, photo: "img/photo-privilege.jpg", lieu: "Gîte La Grange", accroche: "Plus qu'un moment détente,<br>une philosophie !",
    inclus: ["Accès entièrement privatif<br>de 14h à 20h", "Spa-Sauna-Salle de jeux<br>Piscine selon saison", "Peignoirs, chaussons et serviettes de bain fournis", "1 bouteille de Crémant<br>Café et thé offerts"],
    cond: n => `Offre valable pour ${pers(n)} pour un accès de 14h à 20h du lundi au jeudi uniquement. ` + GRANGE_TXT }
};
const pers = n => `${n} personne${n > 1 ? "s" : ""}`;
const titreFormule = (f, n) => `Formule ${FORMULES[f].nom} ${pers(n)}`;
/* Tarif d'après les réglages Day Spa (€/pers. pour Express et Relaxation, prix pour 2 + supplément pour Détente et Privilège) */
export function tarif(f, n) {
  const p = settings().dayspa.prix[f] || {};
  if (p.pp != null) return (num(p.pp) || 0) * n;
  return (num(p.base) || 0) + (num(p.supp) || 0) * Math.max(0, n - 2);
}
const dureeTxt = () => { const m = Number(settings().bons.validiteMois) || 12; return m % 12 === 0 ? (m === 12 ? "1 an" : m / 12 + " ans") : m + " mois"; };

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
    // logo intégré au mail copié (Gmail ne peut pas lire une image locale)
    fetch("img/logo-domaine.jpg").then(r => r.blob()).then(bl => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(bl); })).then(u => { LOGO_URI = u; }).catch(() => { });
    el.innerHTML = `
      <div class="page-head"><div><h1>Bons cadeaux</h1><p class="sub">Chaque bon a un code unique. Retrouvez-le, imprimez-le, déduisez ce qui a été consommé.</p></div>
        <div class="actions"><button class="btn line" data-act="export">Exporter (tableur)</button><button class="btn" data-act="new">Nouveau bon cadeau</button></div></div>
      <div class="kpis" id="bKpis"></div>
      <div class="toolbar">
        <input type="search" id="bQ" placeholder="Rechercher un code, un nom…" aria-label="Rechercher">
        <div class="seg" id="bSeg">${[["actif", "Valables"], ["expire", "Expirés"], ["utilise", "Utilisés"], ["annule", "Annulés"], ["tous", "Tous"]].map(([k, l]) => `<button data-act="filtre" data-k="${k}" aria-pressed="${k === "actif"}">${l}</button>`).join("")}</div>
      </div>
      <div id="bList"></div>
      <dialog id="bDlg"></dialog>`;
    $("#bQ").addEventListener("input", e => { st.q = e.target.value.trim().toLowerCase(); draw(); });
    el.addEventListener("click", onClick);
    if (c.opts?.new) openForm();
  },
  update(cols) { if (cols.has("*") || cols.has(C)) { draw(); if ($("#bDlg")?.open && st.viewing) openView(st.viewing, true); } }
};

/* tri par colonne : un clic = A→Z (ou du plus petit au plus grand), un 2e clic = Z→A, les cases vides restent en bas */
const COLS = [["code", "Code"], ["pour", "Pour"], ["de", "Offert par"], ["valeur", "Valeur"], ["prix", "Prix", 1], ["reste", "Reste", 1], ["valid", "Valable jusqu'au"], ["statut", "Statut"]];
const SORT = { code: b => b.code || "", pour: b => (b.pour || "").trim(), de: b => (b.de || b.acheteur || "").trim(), valeur: b => b.type === "montant" ? Number(b.montant) || 0 : (b.prestation || ""),
  prix: b => b.prix != null ? Number(b.prix) : null, reste: b => b.type === "montant" ? remaining(b) : null, valid: b => b.validJusquau || "", statut: b => status(b)[1] };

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
  if (st.sort) { const { k, dir } = st.sort, f = SORT[k], cmp = (a, b) => { const x = f(a), y = f(b); return typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { sensitivity: "base", numeric: true }); };
    list = [...all].sort((a, b) => { const ea = f(a) === "" || f(a) == null, eb = f(b) === "" || f(b) == null; return ea !== eb ? (ea ? 1 : -1) : dir * cmp(a, b); }); }
  if (st.filtre === "tous") list = list.filter(b => b.statut !== "annule");
  else list = list.filter(b => status(b)[0] === st.filtre);
  if (st.q) list = list.filter(b => [b.code, b.pour, b.de, b.acheteur, b.prestation, b.acheteurContact].join(" ").toLowerCase().includes(st.q));
  const purge = st.filtre === "annule" && !st.q && list.length ? `<div class="actions" style="justify-content:flex-end;margin-bottom:10px"><button class="btn danger" data-act="purge">Supprimer les ${list.length} bon${list.length > 1 ? "s" : ""} annulé${list.length > 1 ? "s" : ""}</button></div>` : "";
  $("#bList").innerHTML = list.length ? purge + `<div class="tablewrap"><table class="t"><thead><tr>${COLS.map(([k, l, r]) => `<th class="sortable${r ? " r" : ""}" data-act="sort" data-k="${k}" aria-sort="${st.sort?.k === k ? (st.sort.dir > 0 ? "ascending" : "descending") : "none"}">${l}<span class="arr">${st.sort?.k === k ? (st.sort.dir > 0 ? " ▲" : " ▼") : ""}</span></th>`).join("")}</tr></thead><tbody>
    ${list.map(b => { const s = status(b); return `<tr class="click" data-act="view" data-id="${b.id}"><td class="code">${esc(b.code)}</td><td>${esc(b.pour || "")}</td><td>${esc(b.de || b.acheteur || "")}</td><td>${esc(valeur(b))}</td><td class="r num">${b.prix != null ? eur(b.prix) : "—"}</td><td class="r num">${b.type === "montant" ? eur(remaining(b)) : "—"}</td><td>${dateShort(b.validJusquau)}</td><td><span class="pill ${s[2]}">${s[1]}</span></td></tr>`; }).join("")}
    </tbody></table></div>` : `<div class="card empty">${st.q ? "Aucun bon ne correspond." : "Aucun bon dans cette liste. Créez-en un avec « Nouveau bon cadeau »."}</div>`;
}

/* ---------- création / modification ---------- */
function openForm(id) {
  const b = id ? ctx.store.get(C, id) : null; st.editing = id || null; st.viewing = null;
  const d = $("#bDlg"), today = todayS(), fSel = b ? (b.formule || (b.type === "prestation" ? "autre" : "detente")) : "detente";
  d.innerHTML = `<form method="dialog" id="bForm">
    <div class="dh"><h2>${b ? "Modifier le bon " + esc(b.code) : "Nouveau bon cadeau"}</h2><button class="iconbtn" type="button" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <div class="seg" role="group" aria-label="Type de bon"><button type="button" data-act="type" data-k="montant" aria-pressed="${(b?.type || "montant") === "montant"}">Montant</button><button type="button" data-act="type" data-k="prestation" aria-pressed="${b?.type === "prestation"}">Prestation</button></div>
      <input type="hidden" id="fType" value="${b?.type || "montant"}">
      <div class="f"><span>Le bon est</span>
        <div class="seg" role="group" aria-label="Format du bon" style="flex-wrap:wrap"><button type="button" data-act="fmt" data-k="print" aria-pressed="${fmtOf(b) === "print"}">À imprimer (carte A4 à plier)</button><button type="button" data-act="fmt" data-k="mail" aria-pressed="${fmtOf(b) === "mail"}">À envoyer par mail (une page, sans pliage)</button></div>
        <input type="hidden" id="fFormat" value="${fmtOf(b)}"></div>
      <div class="grid2">
        <label class="f" id="wMontant">Montant du bon (€)<input type="text" inputmode="decimal" id="fMontant" value="${esc(b?.montant ?? "")}"></label>
        <label class="f" id="wCat" hidden>Formule<select id="fFormule">${Object.entries(FORMULES).map(([k, f]) => `<option value="${k}" ${k === fSel ? "selected" : ""}>${f.nom}</option>`).join("")}<option value="autre" ${fSel === "autre" ? "selected" : ""}>Autre prestation (saisie libre)</option></select></label>
        <label class="f" id="wNb" hidden>Nombre de personnes<input type="number" id="fNb" value="${b?.personnes || 2}" min="1" max="6" step="1"></label>
      </div>
      <div class="grid2">
        <label class="f">Prix (€) · compta et récaps, jamais imprimé<input type="text" inputmode="decimal" id="fPrix" value="${esc(b?.prix ?? "")}" placeholder="vide = montant du bon"></label>
        <p class="muted small" id="fTarif" style="margin:0;align-self:end;padding-bottom:10px"></p>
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
        <label class="f">Paiement<select id="fPay">${payOptions(b?.paiement)}</select></label>
      </div>
      <div class="grid2">
        <label class="f">Acheteur<input type="text" id="fAch" maxlength="80" value="${esc(b?.acheteur || "")}"></label>
        <label class="f">Téléphone ou e-mail de l'acheteur<input type="text" id="fAchC" maxlength="120" value="${esc(b?.acheteurContact || "")}"></label>
      </div>
      <label class="f">Note interne<input type="text" id="fNote" maxlength="200" value="${esc(b?.note || "")}"></label>
    </div>
    <div class="df"><button class="btn ghost" type="button" data-act="close">Annuler</button><button class="btn" type="submit">${b ? "Enregistrer" : "Créer le bon"}</button></div>
  </form>`;
  syncType(!b);
  $("#fFormule").addEventListener("change", () => syncType(true));
  $("#fNb").addEventListener("input", () => syncType(true));
  $("#fPrix").addEventListener("input", () => syncType(false));
  $("#bForm").addEventListener("submit", saveForm);
  d.showModal();
}
/* setPrix : recalcule le prix au tarif (changement de formule ou de nombre de personnes) ; sinon on garde la saisie (remise) */
function syncType(setPrix) {
  const t = $("#fType").value, f = $("#fFormule").value, F = FORMULES[f], presta = t === "prestation";
  $("#wMontant").hidden = t !== "montant"; $("#wCat").hidden = !presta; $("#wNb").hidden = !presta || !F; $("#wPresta").hidden = !presta || !!F;
  $("#fPrix").placeholder = t === "montant" ? "vide = montant du bon" : "prix de vente de la prestation";
  let info = "";
  if (presta && F) {
    const nb = $("#fNb"); nb.min = F.min; nb.max = F.max;
    const n = Math.min(F.max, Math.max(F.min, Math.round(Number(nb.value) || F.min)));
    if (String(n) !== nb.value && document.activeElement !== nb) nb.value = n;
    const tf = tarif(f, n);
    if (setPrix || !$("#fPrix").value.trim()) $("#fPrix").value = String(tf).replace(".", ",");
    const p = num($("#fPrix").value), remise = p != null ? Math.round((tf - p) * 100) / 100 : 0;
    info = `Tarif : <b>${eur(tf)}</b>` + (remise > 0 ? ` · remise de <b>${eur(remise)}</b>` : remise < 0 ? ` · ${eur(-remise)} au-dessus du tarif` : "") + `<br>Imprimé : « ${esc(titreFormule(f, n))} »`;
  }
  $("#fTarif").innerHTML = info;
  root.querySelectorAll('#bForm [data-act="type"]').forEach(x => x.setAttribute("aria-pressed", x.dataset.k === t));
}
async function saveForm(ev) {
  ev.preventDefault();
  const type = $("#fType").value, montant = num($("#fMontant").value), prix = num($("#fPrix").value);
  if (type === "montant" && !(montant > 0)) return toast("Indiquez le montant du bon.");
  const formule = type === "prestation" && FORMULES[$("#fFormule").value] ? $("#fFormule").value : null;
  const F = FORMULES[formule], personnes = F ? Math.min(F.max, Math.max(F.min, Math.round(Number($("#fNb").value) || F.min))) : null;
  if (type === "prestation" && !F && !$("#fPresta").value.trim()) return toast("Indiquez la prestation offerte.");
  const old = st.editing ? ctx.store.get(C, st.editing) : null;
  const body = { ...(old || {}), type, montant: type === "montant" ? montant : null, prestation: F ? titreFormule(formule, personnes) : type === "prestation" ? $("#fPresta").value.trim() : "",
    formule, personnes, tarif: F ? tarif(formule, personnes) : null,
    prix: prix ?? (type === "montant" ? montant : null), pour: $("#fPour").value.trim(), de: $("#fDe").value.trim(), message: $("#fMsg").value.trim(),
    achatLe: $("#fAchat").value, validJusquau: $("#fValid").value, paiement: $("#fPay").value, acheteur: $("#fAch").value.trim(),
    acheteurContact: $("#fAchC").value.trim(), note: $("#fNote").value.trim(), format: $("#fFormat").value };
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
        <dt>Acheté le</dt><dd>${dateFr(b.achatLe)} · ${esc(payLabel(b.paiement))}</dd>
        <dt>Prix (compta)</dt><dd>${b.prix != null ? eur(b.prix) : "—"}${b.tarif != null && Number(b.prix) < b.tarif ? ` <span class="muted small">tarif ${eur(b.tarif)}, remise ${eur(b.tarif - b.prix)}</span>` : ""} <span class="muted small">non imprimé</span></dd>
        <dt>Valable jusqu'au</dt><dd>${dateFr(b.validJusquau)}</dd>
        <dt>Format</dt><dd>${fmtOf(b) === "mail" ? "Par mail (une page, sans pliage)" : "À imprimer (carte A4 à plier)"} · <button class="linkbtn" data-act="print" data-f="${fmtOf(b) === "mail" ? "print" : "mail"}">ouvrir plutôt la version ${fmtOf(b) === "mail" ? "à imprimer" : "mail"}</button></dd>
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
      ${b.statut === "annule" ? `<button class="btn danger" data-act="supprimer">Supprimer définitivement</button><button class="btn ghost" data-act="reactiver">Réactiver</button>` : `<button class="btn danger" data-act="annuler">Annuler le bon</button>`}
      <button class="btn ghost" data-act="edit">Modifier</button>
      <button class="btn" data-act="print">${fmtOf(b) === "mail" ? "Ouvrir le bon et l'envoyer" : "Ouvrir le bon à imprimer"}</button>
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

/* ---------- mail au client : même mise en forme que la confirmation Day Spa (copié avec la mise en forme, collé dans Gmail) ---------- */
const titreBon = b => FORMULES[b.formule] ? titreFormule(b.formule, b.personnes || FORMULES[b.formule].min) : b.type === "montant" ? "Carte cadeau de " + eur(b.montant) : (b.prestation || "Carte cadeau");
const IMPR = [["Ouvrez le PDF joint et lancez l'impression.", ""], ["Format", "A4, orientation Paysage"], ["Recto verso", "oui, en retournant sur le bord court"], ["Échelle", "100 % (taille réelle), sans marges"], ["Pliez la feuille en deux", "la couverture avec le logo à l'extérieur"]];
function mailBon(b, fmt) {
  const titre = titreBon(b), presta = b.type !== "montant", qui = (b.acheteur || "").trim();
  const su = `Votre bon cadeau - ${titre} - Domaine La Grange Ungersheim`;
  const salut = qui ? `Bonjour ${qui},` : "Bonjour,";
  const intro = ["Merci pour votre achat et pour votre confiance.", "Vous trouverez en pièce jointe votre bon cadeau, au format PDF."];
  const kv = [["Bon cadeau", titre], ...(b.pour ? [["Pour", b.pour]] : []), ["Numéro du bon", b.code], ["Valable jusqu'au", dateFr(b.validJusquau)]];
  const usage = presta ? ["Contactez-nous en indiquant le numéro du bon :", "07.83.35.44.66 ou contact@la-grange.alsace", "Le bon est à présenter le jour de la venue."]
    : ["La carte s'utilise pour nos séjours, nos formules Day Spa et notre boutique en ligne :", "il suffit d'indiquer son numéro au moment de réserver.", "Pour toute question : 07.83.35.44.66 ou contact@la-grange.alsace"];
  const impr = fmt === "mail" ? ["Le bon tient sur une seule page : vous pouvez le transférer tel quel par mail à la personne à qui vous l'offrez, ou l'imprimer sur une feuille A4 ordinaire (orientation Portrait), sans pliage."]
    : null;
  const fin = "Au plaisir de vous accueillir au Domaine La Grange.", sign = "Roxane et Amaury";
  /* texte simple (repli) */
  const T = [salut, "", ...intro, "", ...kv.map(([k, v]) => `${k} : ${v}`), "", presta ? "POUR RÉSERVER" : "COMMENT L'UTILISER", ...usage, "", "POUR L'IMPRIMER"];
  if (impr) T.push(...impr); else T.push(IMPR[0][0], ...IMPR.slice(1).map(([k, v]) => `- ${k} : ${v}`));
  T.push("", fin, sign);
  /* HTML (tableaux et styles en ligne pour Gmail) */
  const B = "#a16c40", G = "Georgia,'Times New Roman',serif", LINE = "#e8d8c9";
  const P = (x, st = "") => `<p style="margin:0 0 14px;${st}">${x}</p>`;
  const H = x => `<p style="margin:30px 0 12px;font-weight:bold;letter-spacing:1px;font-size:17px">${x}</p>`;
  const HR = `<div style="border-top:1px solid ${LINE};margin:30px auto 0;width:70%;font-size:0;line-height:0">&nbsp;</div>`;
  const logo = `<img src="${LOGO_URI}" alt="Domaine La Grange Ungersheim" width="280" style="display:block;margin:0 auto;width:280px;max-width:100%;height:auto;border:0">`;
  let c = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#faf5f0;border:1px solid ${LINE};border-radius:8px;margin:0 0 4px"><tr><td style="padding:20px 22px;text-align:center">`
    + P(`<span style="font-size:20px">${esc(titre)}</span>`, "font-weight:bold")
    + P(kv.slice(1).map(([k, v]) => `<b>${esc(k)} :</b> ${esc(v)}`).join("<br>"), "margin:0") + `</td></tr></table>`;
  c += H(presta ? "POUR RÉSERVER" : "COMMENT L'UTILISER") + P(usage.map(esc).join("<br>"));
  c += HR + H("POUR L'IMPRIMER");
  c += impr ? P(esc(impr[0])) : P(esc(IMPR[0][0])) + `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 auto 14px;text-align:left">${IMPR.slice(1).map(([k, v], i) => `<tr><td style="padding:4px 10px 4px 0;vertical-align:top;font-weight:bold;color:${B}">${i + 1}.</td><td style="padding:4px 0"><b>${esc(k)}</b> : ${esc(v)}</td></tr>`).join("")}</table>`
    + P("Astuce : si votre imprimante ne fait pas le recto verso, imprimez la page 1, remettez la feuille dans le bac côté blanc, puis imprimez la page 2.", "font-size:14px;font-style:italic");
  c += HR + P(esc(fin), "margin-top:24px;font-weight:bold") + P(esc(sign), "margin:0");
  const html = `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #ebebed">
<tr><td style="padding:36px 32px 0;text-align:center;font-family:${G};font-size:32px;line-height:1.25;letter-spacing:1px;color:${B}">Votre bon cadeau</td></tr>
<tr><td style="padding:18px 32px 0"><div style="border-top:1px solid ${B};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 6px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${P(`<b style="font-size:18px">${esc(salut)}</b>`)}${P("<b>" + intro.map(esc).join("<br>") + "</b>", "margin:0")}</td></tr>
<tr><td style="padding:22px 32px 22px;text-align:center">${logo}</td></tr>
<tr><td style="padding:0 32px 30px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${c}</td></tr></table>`;
  return { su, html, txt: T.join("\n") };
}

/* Barre du haut de la page du bon : imprimer, PDF, e-mail (mail copié avec sa mise en forme + Gmail ouvert + PDF téléchargé à joindre) */
function barre(b, fmt) {
  const e = encodeURIComponent, g = settings().dayspa.gmail, to = /@/.test(b.acheteurContact || "") ? b.acheteurContact.trim() : "";
  const fichier = `Bon cadeau Domaine La Grange ${b.code}.pdf`, M = mailBon(b, fmt);
  const url = `https://mail.google.com/mail/?view=cm&fs=1${g ? "&authuser=" + e(g) : ""}&to=${e(to)}&su=${e(M.su)}`;
  const J = x => JSON.stringify(x).replace(/</g, "\\u003c");
  const aide = fmt === "mail"
    ? `<b>Pour l'envoyer par mail :</b> cliquez sur « Envoyer par e-mail ». Le PDF se télécharge, Gmail s'ouvre et le mail est copié. Dans Gmail, cliquez dans le message et faites <b>Ctrl + V</b>, puis cliquez sur le trombone et joignez <b>${esc(fichier)}</b> (dossier Téléchargements).${to ? "" : " Ajoutez l'adresse du client dans Gmail."}`
    : `<b>Pour l'imprimer ici :</b> cliquez sur « Imprimer » puis, dans la fenêtre d'impression, choisissez <b>A4</b>, <b>Paysage</b>, <b>Recto verso : retourner sur les bords courts</b>, <b>Marges : aucune</b>, <b>Échelle : 100 %</b>, et cochez <b>Graphiques d'arrière-plan</b> (dans « Plus de paramètres »). Pliez ensuite la feuille en deux, le logo à l'extérieur. Pas de recto verso ? Imprimez la page 1, remettez la feuille dans le bac côté blanc, puis la page 2.<br><b>Pour l'envoyer au client :</b> « Envoyer par e-mail » télécharge le PDF, ouvre Gmail et copie le mail (qui explique au client comment l'imprimer) : Ctrl + V dans le message, puis joignez le PDF avec le trombone.`;
  return `<div class="bar" id="bar"><button onclick="print()">Imprimer</button> <button onclick="pdf()">Télécharger le PDF</button> <button onclick="mail()">Envoyer par e-mail</button>
    <div class="aide">${aide}</div>
    <div id="msg" style="margin-top:8px;color:#555;font-weight:600"></div>
    <details class="apercu"><summary>Voir le mail qui sera copié</summary><div style="margin:10px 0 0;padding:12px;background:#f4eeea;border-radius:10px"><div style="font-size:13px;color:#555;margin-bottom:8px;text-align:left"><b>Objet :</b> ${esc(M.su)}</div>${M.html}</div>
      <p style="margin:8px 0 0"><a href="${esc(url + "&body=" + e(M.txt))}" target="_blank" rel="noopener">Ouvrir Gmail avec la version texte simple</a> (si le collage ne marche pas)</p></details></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
  <script>
  const MAIL = ${J({ html: M.html, txt: M.txt })};
  async function pdf() {
    const m = document.getElementById("msg"); m.textContent = "Création du PDF…";
    try {
      if (!window.jspdf || !window.html2canvas) throw new Error("bibliothèque PDF injoignable");
      await document.fonts.ready;
      const pages = [...document.querySelectorAll(".p")], port = pages[0].classList.contains("v");
      const doc = new jspdf.jsPDF({ orientation: port ? "portrait" : "landscape", unit: "mm", format: "a4", compress: true });
      for (let i = 0; i < pages.length; i++) {
        const c = await html2canvas(pages[i], { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
        if (i) doc.addPage();
        doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, port ? 210 : 297, port ? 297 : 210);
      }
      doc.save(${J(fichier)});
      m.textContent = "PDF téléchargé : « " + ${J(fichier)} + " » (dossier Téléchargements).";
      return true;
    } catch (err) { m.textContent = "Le PDF n'a pas pu être créé (" + err.message + "). Utilisez Imprimer puis « Enregistrer au format PDF »."; return false; }
  }
  async function copie() {
    try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([MAIL.html], { type: "text/html" }), "text/plain": new Blob([MAIL.txt], { type: "text/plain" }) })]); return true; } catch (e) { }
    const d = document.createElement("div"); d.contentEditable = "true"; d.style.cssText = "position:fixed;left:-9999px;top:0;background:#fff;color:#000"; d.innerHTML = MAIL.html;
    document.body.appendChild(d); const r = document.createRange(); r.selectNodeContents(d); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { } s.removeAllRanges(); d.remove(); return ok;
  }
  async function mail() {
    const ok = await copie();
    window.open(${J(url)}, "_blank");
    const p = await pdf();
    document.getElementById("msg").textContent = (ok ? "Mail copié : dans Gmail, cliquez dans le message et faites Ctrl + V." : "Copie impossible : utilisez « Voir le mail » puis la version texte simple.")
      + (p ? " Puis joignez le PDF « " + ${J(fichier)} + " » avec le trombone." : "");
  }
  </script>`;
}
const BAR_CSS = acc => `.bar{max-width:900px;margin:0 auto;text-align:center;padding:14px 12px;font-size:14px;line-height:1.55}.bar button{font:inherit;font-weight:600;padding:8px 16px;border-radius:8px;border:0;background:${acc};color:#fff;cursor:pointer;margin:0 3px 4px}
  .aide{margin-top:8px;color:#333;text-align:left;background:#fff;border:1px solid #e3d6cb;border-radius:10px;padding:10px 14px}.apercu{margin-top:8px;text-align:left}.apercu summary{cursor:pointer;color:${acc};font-weight:600}
  @media print{body{background:#fff}.p{margin:0}.bar{display:none}}`;
const LOGO_SVG = (sz, sw, acc) => `<svg width="${sz}" height="${sz}" viewBox="0 0 60 60"><g fill="none" stroke="${acc}" stroke-width="${sw}"><rect x="2" y="2" width="56" height="56"/><line x1="30" y1="2" x2="30" y2="58"/><line x1="2" y1="34" x2="58" y2="34"/><line x1="30" y1="2" x2="7" y2="58"/><line x1="30" y1="2" x2="53" y2="58"/></g></svg>`;
/* en-tête et titre des versions « mail » (une page A4 portrait) */
const enteteMail = (acc, titre) => `<div style="display:flex;align-items:center;gap:16px">${LOGO_SVG(56, 2.2, acc)}<div style="text-align:left"><div style="font-size:23px;letter-spacing:2px;font-weight:500;color:#1f1f1f">DOMAINE LA GRANGE</div><div style="font-size:12px;letter-spacing:8px;color:#555;margin-top:4px">UNGERSHEIM</div></div></div>
  <div style="display:flex;align-items:center;gap:18px;width:100%;margin:24px 0 20px"><span style="flex:1;height:2px;background:${acc}"></span><span style="font-size:30px;letter-spacing:4px;color:${acc}">${titre}</span><span style="flex:1;height:2px;background:${acc}"></span></div>`;
const piedMail = `<div style="font-size:12.5px;line-height:1.6;color:#555;margin-top:14px;white-space:nowrap">11, rue de Raedersheim 68190 Ungersheim · 07.83.35.44.66 · contact@la-grange.alsace</div>`;

/* La page du bon s'ouvre dans un nouvel onglet (page autonome, comme un vrai fichier) */
function ouvrir(html) {
  const u = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const w = window.open(u, "_blank");
  if (!w) toast("Autorisez les fenêtres pop-up pour imprimer.");
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}

/* ---------- impression d'un bon formule : modèle Canva (A4 paysage, couverture + intérieur) ---------- */
function printFormule(b, fmt) {
  const acc = "#95694B", F = FORMULES[b.formule], n = b.personnes || F.min, V = dureeTxt();
  const abs = u => new URL(u, location.href).href;
  const logo = `<svg width="150" height="150" viewBox="0 0 60 60"><g fill="none" stroke="${acc}" stroke-width="2.2"><rect x="2" y="2" width="56" height="56"/><line x1="30" y1="2" x2="30" y2="58"/><line x1="2" y1="34" x2="58" y2="34"/><line x1="30" y1="2" x2="7" y2="58"/><line x1="30" y1="2" x2="53" y2="58"/></g></svg>`;
  /* ruban : un trait horizontal et un nœud dessiné au trait */
  const noeud = (w, x) => `<svg width="${w}" height="${w * 0.3}" viewBox="0 0 1000 300" preserveAspectRatio="xMinYMin meet" style="display:block;overflow:visible"><g fill="none" stroke="${acc}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <line x1="0" y1="135" x2="1000" y2="135"/>
    <path d="M${x} 135 C ${x - 25} 60, ${x - 150} 0, ${x - 160} 60 C ${x - 168} 110, ${x - 60} 120, ${x} 135 C ${x - 90} 120, ${x - 175} 150, ${x - 160} 215 C ${x - 145} 260, ${x - 60} 210, ${x} 135 Z"/>
    <path d="M${x} 135 C ${x + 40} 70, ${x + 150} 0, ${x + 165} 60 C ${x + 175} 105, ${x + 70} 130, ${x} 135 C ${x + 80} 135, ${x + 160} 150, ${x + 150} 205 C ${x + 135} 250, ${x + 50} 200, ${x} 135 Z"/>
    <path d="M${x} 135 C ${x - 10} 190, ${x - 35} 250, ${x - 60} 290"/><path d="M${x} 135 C ${x + 25} 190, ${x + 20} 250, ${x - 10} 295"/></g></svg>`;
  const plusieurs = /\s(et|&)\s|,/.test(b.de || "");
  const offre = b.de ? `${esc(b.de)}, ${plusieurs ? "ont" : "a"} le plaisir de vous offrir un moment privilégié au Domaine La Grange à Ungersheim${b.message ? ` et ${plusieurs ? "ont" : "a"} tenu à vous passer ce message :` : "."}`
    : `Le Domaine La Grange a le plaisir de vous offrir un moment privilégié${b.message ? " et vous passe ce message :" : "."}`;
  const boxes = F.inclus.map(t => `<div class="box">${t}</div>`).join("");
  ouvrir(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bon cadeau ${esc(b.code)} - ${esc(titreFormule(b.formule, n))}</title>
  <link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>@page{size:A4 ${fmt === "mail" ? "portrait" : "landscape"};margin:0}*{box-sizing:border-box}body{margin:0;font-family:Quicksand,sans-serif;color:#1f1f1f;background:#eee;letter-spacing:.4px}
  .p{width:297mm;height:210mm;position:relative;overflow:hidden;background:#fff;margin:0 auto 10px;page-break-after:always;display:grid;grid-template-columns:1fr 1fr}
  .p.v{width:210mm;height:297mm;display:flex;flex-direction:column;align-items:center;text-align:center;padding:40px 54px 30px}
  .p:last-child{page-break-after:auto}.half{position:relative;display:flex;flex-direction:column}
  .fold{position:absolute;left:50%;width:1px;height:16px;background:#c9c9c9}
  .box{background:${acc};color:#fff;text-align:center;font-size:15.5px;line-height:1.5;padding:15px 18px;min-height:64px;display:flex;align-items:center;justify-content:center}
  ${BAR_CSS(acc)}</style></head><body>
${barre(b, fmt)}
  ${fmt === "mail" ? `<div class="p v">
    ${enteteMail(acc, "BON CADEAU")}
    <div style="width:100%;height:250px;flex:none;background:#ddd url('${abs(F.photo)}') center/cover no-repeat"></div>
    <div style="width:100%;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:18px;text-align:left">
      <div style="border-left:2px solid #1f1f1f;padding-left:12px;font-size:27px;font-weight:700;line-height:1.15">Formule ${F.nom}<br>${pers(n)}</div>
      <div style="text-align:right;font-size:13px;color:#555;line-height:1.4">Espace Détente<br><span style="font-size:19px;color:${acc};font-weight:600">${F.lieu}</span></div>
    </div>
    <div style="font-size:28px;color:${acc};margin-top:20px">Félicitations${b.pour ? " " + esc(b.pour) : ""} !</div>
    <div style="font-size:16px;line-height:1.55;margin-top:8px">${offre}</div>
    ${b.message ? `<div style="font-size:16px;line-height:1.55;white-space:pre-line;font-style:italic;margin-top:6px">${esc(b.message)}</div>` : ""}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;margin-top:16px">${F.inclus.map(t => `<div class="box" style="font-size:14px;padding:10px 12px;min-height:54px">${t}</div>`).join("")}</div>
    <div style="border:2px solid ${acc};border-radius:10px;padding:10px 22px;margin-top:16px;font-size:18px;color:#1f1f1f">Bon N° <b style="letter-spacing:2px">${esc(b.code)}</b> · valable jusqu'au <b>${b.validJusquau ? new Date(b.validJusquau + "T12:00").toLocaleDateString("fr-FR") : ""}</b></div>
    <div style="font-size:15px;line-height:1.5;margin-top:10px">Réservez votre moment au 07.83.35.44.66 ou contact@la-grange.alsace</div>
    <div style="flex:1"></div>
    <div style="font-size:10.5px;line-height:1.5;color:#2b2b2b">${F.cond(n).replace("{V}", V)}</div>
    ${piedMail}
  </div>` : `
  <div class="p"><div class="fold" style="top:0"></div><div class="fold" style="bottom:0"></div>
    <div class="half" style="align-items:center;justify-content:center;padding:40px 24px">
      ${logo}
      <div style="font-size:42px;letter-spacing:3px;font-weight:500;margin-top:34px;white-space:nowrap">DOMAINE LA GRANGE</div>
      <div style="font-size:19px;letter-spacing:11px;color:#444;margin-top:22px">UNGERSHEIM</div>
      <div style="position:absolute;bottom:62px;left:0;right:0;text-align:center;font-size:16px;line-height:1.7">11, rue de Raedersheim 68190 Ungersheim<br>07.83.35.44.66 - contact@la-grange.alsace</div>
    </div>
    <div class="half" style="padding:38px 38px 38px 34px">
      <div style="position:relative;height:118px">${noeud(420, 300)}<div style="position:absolute;right:0;top:12px;font-size:30px;letter-spacing:2px;color:${acc};background:#fff;padding-left:12px">BON CADEAU</div></div>
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:22px">
        <div style="height:330px;background:#ddd url('${abs(F.photo)}') center/cover no-repeat"></div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px">
          <div style="border-left:2px solid #1f1f1f;padding-left:12px;font-size:27px;font-weight:700;line-height:1.15">Formule ${F.nom}<br>${pers(n)}</div>
          <div style="text-align:right;font-size:13px;color:#555;line-height:1.4">Espace Détente<br><span style="font-size:19px;color:${acc};font-weight:600">${F.lieu}</span></div>
        </div>
      </div>
    </div>
  </div>
  <div class="p"><div class="fold" style="top:0"></div><div class="fold" style="bottom:0"></div>
    <div class="half" style="padding:26px 40px 40px 14px;align-items:center;text-align:center">
      <div style="position:relative;width:100%;height:130px">${noeud(470, 160)}<div style="position:absolute;left:150px;right:0;top:${F.accroche.includes("<br>") ? 78 : 86}px;font-size:17px;line-height:1.35">${F.accroche}</div></div>
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:0 30px">
        <div style="font-size:33px;color:${acc}">Félicitations${b.pour ? " " + esc(b.pour) : ""} !</div>
        <div style="font-size:19px;line-height:1.6">${offre}</div>
        ${b.message ? `<div style="font-size:18px;line-height:1.6;white-space:pre-line">${esc(b.message)}</div>` : ""}
      </div>
      <div style="font-size:21px;line-height:1.6;color:${acc}">Bon N° ${esc(b.code)}<br>Date d'expiration : ${b.validJusquau ? new Date(b.validJusquau + "T12:00").toLocaleDateString("fr-FR") : ""}</div>
    </div>
    <div class="half" style="padding:34px 40px 34px 34px;align-items:center;text-align:center">
      <div style="align-self:flex-start;margin-left:20px;border-left:2px solid #1f1f1f;padding-left:14px;text-align:left;font-size:36px;font-weight:700;line-height:1.12">Formule ${F.nom}<br>${pers(n)}</div>
      <div style="font-size:18px;margin:16px 0 14px">Comprenant</div>
      <div style="display:flex;flex-direction:column;gap:12px;width:82%">${boxes}</div>
      <div style="font-size:16px;line-height:1.6;margin-top:16px;${F.inclus.length > 3 ? "font-weight:700" : ""}">Réservez votre moment au<br>07.83.35.44.66 ou contact@la-grange.alsace</div>
      <div style="flex:1"></div>
      <div style="font-size:11.5px;line-height:1.6;color:#2b2b2b;padding:0 6px">${F.cond(n).replace("{V}", V)}</div>
    </div>
  </div>`}</body></html>`);
  
}

/* ---------- impression : modèle « Carte cadeau Domaine La Grange » (A4 paysage, recto + intérieur) ---------- */
function printCard(b, fmt) {
  const acc = "#95694B";
  const logo = (sz, sw) => `<svg width="${sz}" height="${sz}" viewBox="0 0 60 60"><g fill="none" stroke="${acc}" stroke-width="${sw}"><rect x="2" y="2" width="56" height="56"/><line x1="30" y1="2" x2="30" y2="58"/><line x1="2" y1="34" x2="58" y2="34"/><line x1="30" y1="2" x2="7" y2="58"/><line x1="30" y1="2" x2="53" y2="58"/></g></svg>`;
  const lines = "background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 49px,#e3d6cb 49px,#e3d6cb 50px)";
  const val = b.type === "montant" ? eur(b.montant) : esc(b.prestation);
  ouvrir(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carte cadeau ${esc(b.code)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600&display=swap" rel="stylesheet">
  <style>@page{size:A4 ${fmt === "mail" ? "portrait" : "landscape"};margin:0}*{box-sizing:border-box}body{margin:0;font-family:Quicksand,sans-serif;color:#2b2b2b;background:#eee}
  .p{width:297mm;height:210mm;position:relative;overflow:hidden;background:#fff;margin:0 auto 10px;page-break-after:always}
  .p.v{width:210mm;height:297mm;display:flex;flex-direction:column;align-items:center;text-align:center;padding:44px 60px 30px}
  .a{position:absolute}.fold{position:absolute;left:50%;width:1px;height:18px;background:#b9b9b9}
  ${BAR_CSS(acc)}</style></head><body>
${barre(b, fmt)}
  ${fmt === "mail" ? `<div class="p v">
    ${enteteMail(acc, "CARTE CADEAU")}
    <div style="width:100%;height:${b.message && b.message.length > 160 ? 200 : 260}px;flex:none;background:#ddd url('${new URL("img/photo-privilege.jpg", location.href).href}') center/cover no-repeat"></div>
    <div style="font-size:16px;color:${acc};font-weight:500;margin-top:18px">Un moment rien que pour vous</div>
    <div style="font-size:${b.type === "montant" ? 56 : 30}px;font-weight:600;color:#1f1f1f;line-height:1.2;margin:10px 0 0">${val}</div>
    <div style="width:64px;height:3px;background:${acc};margin:10px 0 20px"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;width:100%;text-align:left">
      <div><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600">POUR</div><div style="font-size:26px;font-weight:500;padding-bottom:6px;border-bottom:1.5px solid #d9c9bc;min-height:40px">${esc(b.pour || "")}</div></div>
      <div><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600">DE LA PART DE</div><div style="font-size:22px;font-weight:500;padding-bottom:6px;border-bottom:1.5px solid #d9c9bc;min-height:40px">${esc(b.de || "")}</div></div>
    </div>
    ${b.message ? `<div style="width:100%;text-align:left;margin-top:24px"><div style="font-size:13px;letter-spacing:3px;color:${acc};font-weight:600;margin-bottom:8px">UN PETIT MOT</div><div style="border:1.5px solid #d9c9bc;border-radius:10px;padding:12px 20px;font-size:18px;line-height:1.6;white-space:pre-line;max-height:230px;overflow:hidden">${esc(b.message)}</div></div>` : ""}
    <div style="flex:1;min-height:20px"></div>
    <div style="width:100%"><div style="font-size:16px;color:${acc};font-weight:500;margin-bottom:10px">Votre code de carte cadeau</div><div style="border:2px solid ${acc};border-radius:10px;padding:16px 12px;font-size:30px;font-weight:600;letter-spacing:3px;color:#1f1f1f">${esc(b.code)}</div></div>
    <div style="font-size:17px;margin-top:16px">Valable jusqu'au <b>${dateFr(b.validJusquau)}</b></div>
    <div style="font-size:15px;line-height:1.6;color:#444;max-width:560px;margin-top:10px">À utiliser sur notre boutique en ligne, nos séjours et nos formules spa : il suffit d'indiquer ce code au moment de réserver.</div>
    ${piedMail}
  </div>` : `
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
  </div>`}</body></html>`);
  
}

async function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act, S = ctx.store, cur = st.viewing ? S.get(C, st.viewing) : null;
  try {
    switch (a) {
      case "new": openForm(); break;
      case "close": $("#bDlg").close(); st.viewing = null; break;
      case "type": $("#fType").value = b.dataset.k; syncType(); break;
      case "fmt": $("#fFormat").value = b.dataset.k; root.querySelectorAll('#bForm [data-act="fmt"]').forEach(x => x.setAttribute("aria-pressed", x === b)); break;
      case "sort": { const k = b.dataset.k; st.sort = st.sort?.k === k ? { k, dir: -st.sort.dir } : { k, dir: 1 }; draw(); break; }
      case "filtre": st.filtre = b.dataset.k; root.querySelectorAll("#bSeg button").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); break;
      case "view": openView(b.dataset.id); break;
      case "edit": openForm(st.viewing); break;
      case "print": { const f = b.dataset.f || fmtOf(cur); FORMULES[cur.formule] ? printFormule(cur, f) : printCard(cur, f); break; }
      case "annuler": await S.patch(C, cur.id, { statut: "annule" }); toast("Bon annulé. Vous le retrouvez dans « Annulés », d'où vous pouvez le supprimer."); break;
      case "supprimer": if (!confirm(`Supprimer définitivement le bon ${cur.code} ? Il disparaîtra aussi des récaps.`)) break; await S.del(C, cur.id); $("#bDlg").close(); st.viewing = null; toast("Bon supprimé"); break;
      case "purge": {
        const ann = S.list(C).filter(x => x.statut === "annule");
        if (!ann.length || !confirm(`Supprimer définitivement ${ann.length} bon(s) annulé(s) ? Ils disparaîtront aussi des récaps.`)) break;
        for (const x of ann) await S.del(C, x.id);
        toast(`${ann.length} bon(s) supprimé(s)`); break;
      }
      case "reactiver": await S.patch(C, cur.id, { statut: "actif" }); toast("Bon réactivé"); break;
      case "delUse": { const u = [...(cur.utilisations || [])]; if (u[+b.dataset.i]?.dayspa) { toast("Cette utilisation vient d'un Day Spa : retirez le paiement depuis la fiche de la réservation Day Spa."); break; } u.splice(+b.dataset.i, 1); await S.patch(C, cur.id, { utilisations: u, statut: cur.statut === "utilise" ? "actif" : cur.statut }); break; }
      case "export": {
        const rows = [["Code", "Type", "Valeur", "Prix payé", "Reste", "Pour", "De la part de", "Acheteur", "Contact", "Acheté le", "Paiement", "Valable jusqu'au", "Statut"]];
        S.list(C).forEach(x => rows.push([x.code, x.type, x.type === "montant" ? x.montant : x.prestation, x.prix ?? "", x.type === "montant" ? remaining(x) : "", x.pour, x.de, x.acheteur, x.acheteurContact, x.achatLe, payLabel(x.paiement), x.validJusquau, status(x)[1]]));
        download(`bons-cadeaux-${todayS()}.csv`, csv(rows), "text/csv"); break;
      }
    }
  } catch (e) { toast("Erreur : " + e.message); }
}
