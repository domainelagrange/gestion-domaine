/* Onglet Petits-déjeuners : lien de commande à envoyer (FR / DE / EN), commandes reçues, et ce qu'il faut préparer chaque matin.
   - Gîte La Grange : formules payantes.  - L'Onirique et chambre Jouet : panier compris dans le séjour.
   Collection « commandes_pdj », id « pdj-<N° eviivo> » : { sejour, token, lang, envoyeLe, email, civ, nomSalut, commande, recuLe }
   Page publique : petitdej.html (js/petitdej.js), fonctions SQL : supabase/petitdej.sql. */
import { $, esc, dateShort, dayLong, todayS, addDays, toast, eur } from "../util.js";
import { settings } from "../settings.js";
import { COL_SEJ } from "../ca/data.js";
import { ficheDe, logoURI, copieMail } from "../contrat/fiche.js";
import { nomDeFamille, salutation } from "../contrat/questions.js";
import { civiliteDuPrenom, prenomDe } from "../contrat/prenoms.js";
import { LANGS, FORMULES, panierDe, heureDe, heureTotDe, heureTri, resumeHeures, qteLib, typePdj, nomLogement, matins, jourDe, totalFormules, mailPdj } from "../petitdej/catalogue.js";

export const COL_PDJ = "commandes_pdj";
const cmdId = sejId => "pdj-" + sejId;
const cmdDe = (store, sejId) => store.get(COL_PDJ, cmdId(sejId));
const jeton = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };
const lienPdj = (token, l) => new URL(`petitdej.html?t=${token}${l && l !== "fr" ? "&l=" + l : ""}`, location.href.split("#")[0]).href;
const maj = x => x.charAt(0).toUpperCase() + x.slice(1);
const pers = s => (Number(s.m?.ad ?? s.ad) || 0) + (Number(s.m?.enf ?? s.enf) || 0);
const logeCourt = s => s.ent === "grange" ? "La Grange" : s.ent === "onirique" ? "L'Onirique" : "Chambre Jouet";

let ctx, root, st, dlg, sejId;

export default {
  mount(el, c) {
    ctx = c; root = el;
    st = { vue: "resas", loge: "", tout: false };
    el.innerHTML = `<div class="page-head"><div><h1>Petits-déjeuners</h1><p class="sub">Gîte La Grange : formules à commander. L'Onirique et chambre Jouet : panier compris, composé par le client.</p></div></div>
      <div class="subtabs" id="pdTabs"></div><div id="pdV" style="margin-top:18px"></div>`;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
  },
  update(cols) {
    if (dlg?.open && (!cols || cols.has("*") || cols.has(COL_PDJ)) && !(dlg.contains(document.activeElement) && document.activeElement.matches("input,textarea"))) dessiner();
    if (cols && !cols.has("*") && ![COL_SEJ, COL_PDJ, "fiches_client", "pdj_qr"].some(c => cols.has(c))) return;
    draw();
  }
};

/* réservations concernées : confirmées, pas encore parties */
function sejours() {
  const t = todayS();
  return ctx.store.list(COL_SEJ).filter(s => typePdj(s) && !s.ical && !s.fx && s.statut === "Confirmée" && s.arr && (st.tout || s.dep >= t))
    .sort((a, b) => a.arr.localeCompare(b.arr));
}
function etat(s, c) {
  if (typePdj(s) === "panier") return c?.recuLe ? { k: "recu", h: `<span class="pill ok">commande reçue</span>` } : { k: "qr", h: `<span class="pill off">QR code dans le logement</span>` };
  if (c?.recuLe && c.commande?.sans) return { k: "sans", h: `<span class="pill ok">pas de petit-déjeuner</span>` };
  if (c?.recuLe) return { k: "recu", h: `<span class="pill ok">commande reçue</span>` };
  if (c?.envoyeLe) return { k: "env", h: `<span class="pill off">lien envoyé le ${dateShort(c.envoyeLe)}</span>` };
  const rep = s.ent === "grange" ? ficheDe(ctx.store, s.id)?.reponses?.pdj : null;
  if (rep === "non") return { k: "non", h: `<span class="pill off">pas intéressé (formulaire)</span>` };
  return { k: "aenv", h: `<span class="pill wait">lien à envoyer</span>${rep === "oui" ? ` <span class="muted small">a dit oui</span>` : rep === "deja" ? ` <span class="muted small">déjà commandé à la réservation</span>` : ""}` };
}
/* commande en une ligne */
function resumeCmd(s, cmd) {
  if (!cmd) return "";
  if (cmd.buffet) return `<b>buffet en salle</b> (${cmd.nbPers || pers(s)} pers.)`;
  if (cmd.sans) return `<b>le client ne prend pas de petit-déjeuner</b>`;
  const M = matins(s.arr, s.dep), type = typePdj(s);
  const jour = j => !j || j.off ? "—" : type === "formules"
    ? FORMULES.filter(f => +j.f?.[f[0]]).map(f => `${j.f[f[0]]} ${f[1]}`).join(", ") || "—"
    : `${(j.p || []).filter(p => Object.keys(p || {}).length).length} panier(s)`;
  const corps = cmd.memes ? `chaque matin : ${jour(cmd.jours?.["*"])}` : M.map(d => `${dateShort(d).slice(0, 5)} : ${jour(cmd.jours?.[d])}`).join(" · ");
  return `${esc(corps)} · ${esc(resumeHeures(cmd, M, "fr", d => dateShort(d).slice(0, 5)))}${type === "formules" && cmd.total ? ` · <b>${eur(cmd.total)}</b>` : ""}`;
}

function draw() {
  if (!$("#pdV")) return;
  $("#pdTabs").innerHTML = [["resas", "Réservations"], ["prep", "À préparer"], ["qr", "QR codes"]].map(([k, l]) => `<button data-act="vue" data-k="${k}" aria-current="${k === st.vue ? "page" : "false"}">${l}</button>`).join("");
  if (st.vue === "prep") return drawPrep();
  if (st.vue === "qr") return drawQR();
  let L = sejours();
  if (st.loge) L = L.filter(s => logeCourt(s) === st.loge);
  const apercus = `<span class="muted small">Aperçu de la page client : <a href="petitdej.html?t=apercu" target="_blank" rel="noopener">gîte</a> · <a href="petitdej.html?t=apercu-panier" target="_blank" rel="noopener">panier</a></span>`;
  $("#pdV").innerHTML = `
    <div class="toolbar" style="margin:0 0 12px">
      <div class="seg">${[["", "Tous"], ["La Grange", "La Grange"], ["L'Onirique", "L'Onirique"], ["Chambre Jouet", "Chambre Jouet"]].map(([k, l]) => `<button data-act="loge" data-k="${esc(k)}" aria-pressed="${k === st.loge}">${esc(l)}</button>`).join("")}</div>
      <label class="check" style="padding:6px 10px"><input type="checkbox" id="pdTout" ${st.tout ? "checked" : ""}> Séjours passés aussi</label>
      ${apercus}
    </div>
    ${L.length ? `<div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Séjour</th><th>Logement</th><th>Client</th><th class="r">Pers.</th><th>État</th><th>Commande</th></tr></thead><tbody>
      ${L.map(s => { const c = cmdDe(ctx.store, s.id), e = etat(s, c); return `<tr>
        <td>${dateShort(s.arr).slice(0, 5)} → ${dateShort(s.dep)}</td><td>${esc(logeCourt(s))}</td>
        <td class="wrap"><button class="linkbtn" data-act="fiche" data-id="${esc(s.id)}">${esc(s.client)}</button></td><td class="r num">${pers(s)}</td>
        <td>${e.h}</td><td class="wrap small" style="max-width:380px">${resumeCmd(s, c?.commande)}</td></tr>`; }).join("")}
      </tbody><tfoot><tr><td colspan="6">${L.length} réservation${L.length > 1 ? "s" : ""}</td></tr></tfoot></table></div>
      <p class="muted small">Cliquez sur le nom du client pour envoyer le lien de commande (français, allemand ou anglais) et voir sa commande.</p>`
    : `<div class="card empty">Aucune réservation à venir pour le gîte La Grange, L'Onirique ou la chambre Jouet. Elles apparaissent ici après un import eviivo.</div>`}`;
}

/* ---------- À préparer : matin par matin, sur 14 jours ---------- */
function drawPrep() {
  const t = todayS(), jours = Array.from({ length: 14 }, (_, i) => addDays(t, i));
  const S = sejours().map(s => ({ s, c: cmdDe(ctx.store, s.id)?.commande })).filter(x => x.c && !x.c.sans);
  const blocs = jours.map(d => {
    const items = S.filter(({ s }) => matins(s.arr, s.dep).includes(d)).map(({ s, c }) => ({ s, c, j: c.buffet ? { buffet: true } : jourDe(c, d) })).filter(x => x.j && !x.j.off)
      .sort((a, b) => heureTri(a.c, d).localeCompare(heureTri(b.c, d)));
    if (!items.length) return "";
    const achats = {};
    const add = (k, n) => { if (n) achats[k] = (achats[k] || 0) + n; };
    const lignes = items.map(({ s, c, j }) => {
      if (j.buffet) return `<tr><td><span class="pill off">buffet</span></td><td>${esc(logeCourt(s))}</td><td>${esc(s.client)}</td><td class="wrap">Buffet en salle · ${c.nbPers || pers(s)} pers.</td></tr>`;
      let det;
      if (typePdj(s) === "formules") {
        const fs = FORMULES.filter(f => +j.f?.[f[0]]);
        fs.forEach(f => { const n = +j.f[f[0]]; f[5].forEach(it => { if (["croissant", "baguette", "painchoc"].includes(it[0])) add(it[0], n); }); });
        det = fs.map(f => `${j.f[f[0]]} × ${f[1]}`).join(", ");
      } else {
        det = (j.p || []).map((p, i) => {
          const els = panierDe(s).flatMap(g => g.items.filter(it => p?.[g.id]?.[it[0]]).map(it => { const n = +p[g.id][it[0]]; if (g.id === "pains") add(it[0], n); return qteLib(n, it[1]); }));
          return els.length ? `<div><span class="muted">Pers. ${i + 1} :</span> ${esc(els.join(", "))}</div>` : "";
        }).join("");
      }
      const al = [c.allergies && `<span class="pill bad">allergies : ${esc(c.allergies)}</span>`, c.rem && `<span class="muted">« ${esc(c.rem)} »</span>`].filter(Boolean).join(" ");
      return `<tr><td class="num">${heureDe(c, d) === "avant" ? `<span class="pill wait" title="Avant 8 h : sur demande, à confirmer au client">${esc(heureTotDe(c, d) || "?")} à confirmer</span>` : `<b>${esc(heureDe(c, d) || "?")}</b>`}</td><td>${esc(logeCourt(s))}</td><td>${esc(s.client)}</td><td class="wrap">${typePdj(s) === "formules" ? esc(det) : det}${al ? `<div style="margin-top:4px">${al}</div>` : ""}</td></tr>`;
    }).join("");
    const lib = { croissant: ["croissant", "croissants"], baguette: ["½ baguette", "½ baguettes"], painchoc: ["pain au chocolat", "pains au chocolat"], miebrioche: ["tranche de pain de mie brioché", "tranches de pain de mie brioché"], miecereales: ["tranche de pain de mie aux céréales", "tranches de pain de mie aux céréales"] };
    const ach = Object.entries(achats).map(([k, n]) => `${n} ${(lib[k] || [k, k])[n > 1 ? 1 : 0]}`).join(" · ");
    return `<div class="card" style="padding:0;margin-bottom:14px"><div style="padding:12px 16px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b>${esc(maj(dayLong(d)))}${d === t ? " (aujourd'hui)" : d === addDays(t, 1) ? " (demain)" : ""}</b>${ach ? `<span class="muted small">Boulangerie : ${esc(ach)}</span>` : ""}</div>
      <div class="tablewrap"><table class="t"><thead><tr><th>Heure</th><th>Logement</th><th>Client</th><th>Panier</th></tr></thead><tbody>${lignes}</tbody></table></div></div>`;
  }).join("");
  $("#pdV").innerHTML = blocs || `<div class="card empty">Aucun petit-déjeuner commandé pour les 14 prochains jours.</div>`;
}

async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b || !root.contains(b) || !$("#pdV")) return;
  switch (b.dataset.act) {
    case "vue": st.vue = b.dataset.k; draw(); break;
    case "loge": st.loge = b.dataset.k; draw(); break;
    case "fiche": ouvrir(b.dataset.id); break;
    case "qrNew": case "qrCopy": case "qrOpen": case "qrPrint": actionQR(b.dataset.act, b.dataset.k).catch(err => toast("Erreur : " + err.message)); break;
  }
}
function onChange(e) { if (e.target.id === "pdTout") { st.tout = e.target.checked; draw(); } }

/* ---------- QR codes fixes de L'Onirique et de la chambre Jouet ---------- */
const COL_QR = "pdj_qr";
const QRS = [["onirique", "L'Onirique", { ent: "onirique" }], ["jouet", "Chambre Jouet", { ent: "inspiration", ch: "Jouet" }]];
const lienQR = token => new URL(`petitdej.html?q=${token}`, location.href.split("#")[0]).href;
let qrLib = null;
function chargerQR() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return qrLib ||= new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = "js/vendor/qrcode.js"; sc.onload = () => ok(window.qrcode); sc.onerror = ko; document.head.appendChild(sc); });
}
const svgQR = (q, url, taille) => { const g = q(0, "M"); g.addData(url); g.make(); return g.createSvgTag({ cellSize: Math.max(2, Math.round(taille / (g.getModuleCount() + 8))), margin: 4, scalable: true }); };
async function drawQR() {
  const q = await chargerQR().catch(() => null);
  if (st.vue !== "qr" || !$("#pdV")) return;
  $("#pdV").innerHTML = `<p class="muted small" style="margin:0 0 12px">Imprimez l'affichette et posez-la dans le logement. Le client la scanne avec son téléphone : sa commande se rattache toute seule à la réservation en cours (import eviivo), et il peut la modifier pendant son séjour. En dehors d'un séjour, le QR code n'ouvre rien.</p>
    <div class="grid2">${QRS.map(([id, nom]) => {
      const r = ctx.store.get(COL_QR, id);
      return `<div class="card" style="display:flex;flex-direction:column;gap:10px;align-items:flex-start"><h3 style="margin:0">${esc(nom)}</h3>
        ${r?.token ? `<div style="width:180px;height:180px;background:#fff;padding:6px;border-radius:8px">${q ? svgQR(q, lienQR(r.token), 180) : "QR code indisponible"}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="qrPrint" data-k="${id}">Imprimer l'affichette</button><button class="btn ghost" data-act="qrCopy" data-k="${id}">Copier le lien</button><button class="btn line" data-act="qrOpen" data-k="${id}">Ouvrir</button></div>
          <button class="linkbtn" data-act="qrNew" data-k="${id}">Changer de QR code (l'ancien ne marchera plus)</button>`
        : `<button class="btn" data-act="qrNew" data-k="${id}">Créer le QR code</button>`}</div>`;
    }).join("")}</div>
    <p class="muted small">Aperçu de la page client : <a href="petitdej.html?q=apercu" target="_blank" rel="noopener">L'Onirique</a> · <a href="petitdej.html?q=apercu-jouet" target="_blank" rel="noopener">chambre Jouet</a></p>`;
}
async function actionQR(act, id) {
  const r = ctx.store.get(COL_QR, id), nom = QRS.find(x => x[0] === id)[1];
  if (act === "qrNew") {
    if (r?.token && !confirm(`Changer le QR code de ${nom} ? L'affichette actuelle ne marchera plus : il faudra imprimer la nouvelle.`)) return;
    await ctx.store.put(COL_QR, id, { token: jeton(), creeLe: todayS() }); toast("QR code créé"); return drawQR();
  }
  if (!r?.token) return;
  const url = lienQR(r.token);
  if (act === "qrOpen") return window.open(url, "_blank", "noopener");
  if (act === "qrCopy") { try { await navigator.clipboard.writeText(url); toast("Lien copié"); } catch { prompt("Lien :", url); } return; }
  if (act === "qrPrint") {
    const q = await chargerQR(), w = window.open("", "_blank"); if (!w) return toast("Autorisez les fenêtres pour imprimer");
    const logo = await logoURI();   // logo intégré : s'affiche même dans la fenêtre d'impression
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Petit-déjeuner · ${esc(nom)}</title><style>
      @page{margin:12mm} html,body{margin:0} body{font-family:Georgia,'Times New Roman',serif;color:#a16c40;text-align:center}
      .c{max-width:125mm;margin:0 auto;break-inside:avoid;page-break-inside:avoid} img{width:38mm;display:block;margin:0 auto} h1{font-size:18pt;margin:3mm 0 1mm;font-weight:normal;letter-spacing:.5px}
      .l{font-size:10.5pt;line-height:1.35;margin:1.5mm 0;color:#6b4a2e} .l b{color:#a16c40} .qr{width:50mm;height:50mm;margin:3mm auto} .qr svg{width:100%;height:100%;display:block}
      hr{border:0;border-top:1px solid #e8d8c9;width:60%;margin:2mm auto} .s{font-size:8.5pt;color:#8a7766;margin-top:3mm}</style></head><body><div class="c">
      <img src="${logo}" alt="Domaine La Grange"><h1>Petit-déjeuner · Frühstück · Breakfast</h1>
      <div class="qr">${svgQR(q, url, 240)}</div>
      <p class="l"><b>Scannez ce QR code</b> pour composer votre panier petit-déjeuner, compris dans votre séjour. Vous pouvez modifier votre commande à tout moment.</p><hr>
      <p class="l"><b>Scannen Sie diesen QR-Code</b>, um Ihren Frühstückskorb zusammenzustellen (im Aufenthalt inbegriffen). Sie können Ihre Bestellung jederzeit ändern.</p><hr>
      <p class="l"><b>Scan this QR code</b> to put together your breakfast basket, included in your stay. You can change your order at any time.</p>
      <p class="s">Panier déposé à l'entrée entre 8 h et 10 h · Korb am Eingang zwischen 8 und 10 Uhr · Basket at the entrance between 8 and 10 am</p>
      </div><script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  }
}

/* ---------- fiche petit-déjeuner d'une réservation ---------- */
function ouvrir(id) {
  sejId = id; logoURI();
  dlg = $("#pdDlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "pdDlg"; dlg.style.maxWidth = "min(780px,calc(100vw - 24px))"; document.body.appendChild(dlg); dlg.addEventListener("click", onDlgClick); dlg.addEventListener("change", onDlgChange); }
  dessiner();
  if (!dlg.open) dlg.showModal();
}
async function enregistrer(extra = {}) {
  const c = cmdDe(ctx.store, sejId) || { sejour: sejId };
  const data = { ...c, sejour: sejId, ...extra }; delete data.id; delete data.owner;
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  await ctx.store.put(COL_PDJ, cmdId(sejId), data);
  return data;
}
async function assurerJeton() {
  const c = cmdDe(ctx.store, sejId);
  if (c?.token) return c;
  return enregistrer({ token: jeton(), lang: c?.lang || ficheDe(ctx.store, sejId)?.lang || "fr" });
}
/* salutation : choix fait ici, sinon celui de la fiche client du gîte, sinon deviné du nom */
function salutDe(s, c = {}) {
  const f = ficheDe(ctx.store, s.id) || {}, rep = f.reponses || {}, nomComplet = rep.nom || s.client;
  const auto = rep.civ || (f.civ === "f" || f.civ === "m" ? f.civ : "") || civiliteDuPrenom(nomComplet, s.client);
  const civ = c.civ === "f" || c.civ === "m" ? c.civ : c.civ === "x" ? "" : auto;
  return { choix: ["f", "m", "x"].includes(c.civ) ? c.civ : "auto", auto, civ, nom: c.nomSalut || f.nomSalut || nomDeFamille(nomComplet, s.client), prenom: prenomDe(nomComplet, s.client) };
}
const emailDe = (s, c = {}) => c.email || ficheDe(ctx.store, s.id)?.contrat?.email || ficheDe(ctx.store, s.id)?.reponses?.email || "";

function detailCmd(s, cmd) {
  if (cmd.sans) return `<dl class="kv"><dt>Petit-déjeuner</dt><dd><b>Le client ne prend pas de petit-déjeuner</b> : vous pouvez finaliser le contrat.</dd></dl>`;
  if (cmd.buffet) return `<dl class="kv"><dt>Petit-déjeuner</dt><dd><b>Buffet dans la salle de petit-déjeuner</b> (${cmd.nbPers || pers(s)} personne${(cmd.nbPers || pers(s)) > 1 ? "s" : ""})</dd></dl>`;
  const M = matins(s.arr, s.dep), type = typePdj(s);
  const ks = cmd.memes ? ["*"] : M;
  const rows = ks.map(k => {
    const j = k === "*" ? cmd.jours?.["*"] : cmd.jours?.[k], tt = k === "*" ? `Chaque matin (${M.length})` : dayLong(k);
    let det;
    if (!j || j.off) det = `<span class="muted">pas de petit-déjeuner</span>`;
    else if (type === "formules") det = FORMULES.filter(f => +j.f?.[f[0]]).map(f => `${j.f[f[0]]} × ${esc(f[1])} <span class="muted">(${eur(f[4] * j.f[f[0]])})</span>`).join("<br>") || "—";
    else det = (j.p || []).map((p, i) => `<span class="muted">Personne ${i + 1} :</span> ${esc(panierDe(s).flatMap(g => g.items.filter(it => p?.[g.id]?.[it[0]]).map(it => qteLib(p[g.id][it[0]], it[1]))).join(", ") || "rien")}`).join("<br>");
    return `<dt>${esc(maj(tt))}</dt><dd>${det}</dd>`;
  }).join("");
  return `<dl class="kv">${rows}<dt>Heure du panier</dt><dd><b>${esc(resumeHeures(cmd, M, "fr", d => maj(dayLong(d))))}</b>${M.some(d => heureDe(cmd, d) === "avant") ? ` <span class="pill wait">avant 8 h à confirmer au client</span>` : ""}</dd>
    ${cmd.allergies ? `<dt>Allergies</dt><dd><b>${esc(cmd.allergies)}</b></dd>` : ""}${cmd.rem ? `<dt>Petit mot</dt><dd>${esc(cmd.rem)}</dd>` : ""}
    ${type === "formules" ? `<dt>Total</dt><dd><b>${eur(totalFormules(cmd))}</b></dd>` : ""}</dl>`;
}
function blocLien(s, c, lang, sal, e) {
  return `    <h3>Lien de commande ${e.h}</h3>
    <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <div class="seg">${LANGS.map(([k, n]) => `<button type="button" data-a="lang" data-k="${k}" aria-pressed="${k === lang}">${n}</button>`).join("")}</div>
      <button class="btn" type="button" data-a="mail">Envoyer le lien par e-mail</button>
      <button class="btn ghost" type="button" data-a="copy">Copier le lien</button>
      <button class="btn line" type="button" data-a="voir">Ouvrir la page</button>
      <button class="linkbtn" type="button" data-a="apercuMail">Voir le mail</button>
    </div>
    <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <label class="f" style="flex:1 1 240px">Courriel du client<input type="email" data-s="email" value="${esc(emailDe(s, c))}" maxlength="120" placeholder="adresse e-mail"></label>
    </div>
    <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <span class="muted small">Salutation du mail</span>
      <select data-s="civ" aria-label="Civilité" style="width:auto;flex:0 0 auto">${[["auto", `Automatique (${{ f: "Madame", m: "Monsieur" }[sal.auto] || "prénom inconnu"})`], ["f", "Madame"], ["m", "Monsieur"], ["x", "Sans civilité (prénom et nom)"]].map(([k, n]) => `<option value="${k}" ${sal.choix === k ? "selected" : ""}>${n}</option>`).join("")}</select>
      <input type="text" data-s="nomSalut" value="${esc(sal.nom)}" maxlength="60" aria-label="Nom de famille" placeholder="Nom de famille" style="width:200px;flex:0 0 auto">
      <span class="muted small">→ « ${esc(salutation(lang, sal.civ, sal.nom, sal.prenom))} »</span>
    </div>
    <div id="pdMail" hidden style="padding:12px;background:#f4eeea;border-radius:10px;color:#222"></div>
    <p class="muted small" style="margin:0">« Envoyer le lien par e-mail » copie le mail mis en forme et ouvre Gmail : cliquez dans le message et faites Ctrl + V. Le client commande sans compte, dans la langue choisie, jusqu'à la veille de son départ, une seule fois. Pour une modification, il vous écrit : vous pouvez alors effacer sa commande pour qu'il la refasse.</p>`;
}
function dessiner() {
  const s = ctx.store.get(COL_SEJ, sejId); if (!s) { dlg.close(); return; }
  const c = cmdDe(ctx.store, sejId) || {}, lang = c.lang || ficheDe(ctx.store, sejId)?.lang || "fr", sal = salutDe(s, c), e = etat(s, c);
  dlg.innerHTML = `<div class="dh"><h2>Petit-déjeuner · ${esc(s.client)} <span class="muted small" style="font-weight:500">${esc(nomLogement(s))} · ${dateShort(s.arr)} → ${dateShort(s.dep)} · N° ${esc(s.id)}</span></h2><button class="iconbtn" type="button" data-a="close" aria-label="Fermer">✕</button></div>
  <div class="db form" style="max-height:76vh">
    ${typePdj(s) === "panier" ? `<h3>Commande ${e.h}</h3><p class="muted small" style="margin:0">Le client commande avec le QR code affiché dans le logement (onglet QR codes) : sa commande arrive ici toute seule, et il peut la modifier pendant son séjour.</p>` : blocLien(s, c, lang, sal, e)}
    ${c.commande ? `<h3 style="margin-top:8px">${c.commande.sans ? "Réponse reçue" : "Commande reçue"} le ${dateShort(c.recuLe?.slice(0, 10))} à ${esc(c.recuLe?.slice(11, 16))}</h3><div class="card" style="padding:14px 16px">${detailCmd(s, c.commande)}</div>` : ""}
  </div>
  <div class="df"><button class="btn ghost" type="button" data-a="close" style="margin-right:auto">Fermer</button>
    ${c.commande ? `<button class="btn ghost" type="button" data-a="effacer">Effacer la commande${typePdj(s) === "panier" ? "" : " (le client pourra recommander)"}</button>` : ""}</div>`;
}
async function onDlgChange(e) {
  const k = e.target.dataset.s; if (!k) return;
  await enregistrer({ [k]: e.target.value.trim() }); dessiner();
}
async function onDlgClick(e) {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const s = ctx.store.get(COL_SEJ, sejId);
  const mail = async c => { const l = c.lang || "fr"; return mailPdj(l, { type: typePdj(s), salut: (() => { const x = salutDe(s, c); return salutation(l, x.civ, x.nom, x.prenom); })(), logement: nomLogement(s, l), arr: s.arr, dep: s.dep, lien: lienPdj(c.token, l), logo: await logoURI() }); };
  try {
    switch (b.dataset.a) {
      case "close": dlg.close(); break;
      case "lang": await enregistrer({ lang: b.dataset.k }); dessiner(); break;
      case "copy": {
        const c = await assurerJeton(), url = lienPdj(c.token, c.lang);
        try { await navigator.clipboard.writeText(url); toast("Lien copié"); } catch { prompt("Lien de commande :", url); }
        dessiner(); break;
      }
      case "voir": { const c = await assurerJeton(); window.open(lienPdj(c.token, c.lang), "_blank", "noopener"); dessiner(); break; }
      case "mail": {
        const c = await assurerJeton(), M = await mail(c), email = String(emailDe(s, c)).trim();
        const g = settings().dayspa.gmail, enc = encodeURIComponent;
        const ok = await copieMail(M);
        window.open(`https://mail.google.com/mail/?view=cm&fs=1${g ? "&authuser=" + enc(g) : ""}&to=${enc(email)}&su=${enc(M.su)}${ok ? "" : "&body=" + enc(M.txt)}`, "_blank", "noopener");
        await enregistrer({ envoyeLe: todayS() });
        toast(ok ? "Mail copié et Gmail ouvert : cliquez dans le message, Ctrl + V, ajoutez l'adresse si besoin, puis envoyez." : "Gmail ouvert avec le mail en texte simple : ajoutez l'adresse du client si besoin, puis envoyez.");
        dessiner(); break;
      }
      case "apercuMail": {
        const box = $("#pdMail"); if (!box.hidden) { box.hidden = true; break; }
        const c = await assurerJeton(), M = await mail(c);
        box.innerHTML = `<div class="muted small" style="margin-bottom:8px"><b>Objet :</b> ${esc(M.su)}</div>${M.html}`; box.hidden = false; break;
      }
      case "effacer": {
        if (!confirm("Effacer cette commande ? Le client pourra en refaire une avec le même lien.")) break;
        const c = { ...(cmdDe(ctx.store, sejId) || {}) }; delete c.commande; delete c.recuLe; delete c.id; delete c.owner;
        await ctx.store.put(COL_PDJ, cmdId(sejId), c); toast("Commande effacée"); dessiner(); break;
      }
    }
  } catch (err) { console.error(err); toast("Erreur : " + err.message); }
}
