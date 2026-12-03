/* Page publique de commande des petits-déjeuners : petitdej.html?t=<jeton>&l=fr|de|en
   - Gîte La Grange : formules (prix par personne), mêmes chaque matin ou matin par matin.
   - L'Onirique et chambre Jouet : panier composé par personne (compris dans le séjour).
   Pas de compte : le jeton secret du lien donne accès à la seule réservation concernée (fonctions supabase/petitdej.sql).
   petitdej.html?t=apercu (gîte) et ?t=apercu-panier (Onirique) affichent un exemple sans rien enregistrer. */
import { CONFIG } from "./config.js";
import { T, LANGS, FORMULES, PANIER, HEURES, heureTxt, lib, qteLib, typePdj, nomLogement, matins, totalFormules, eurL, jourDe } from "./petitdej/catalogue.js";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const qs = new URLSearchParams(location.search);
const token = qs.get("t") || "", qrTok = qs.get("q") || "";
const QR = !!qrTok && !token;          // QR code fixe du logement (L'Onirique, chambre Jouet)
const APERCU = (token || qrTok).startsWith("apercu");
let L = ["fr", "de", "en"].includes(qs.get("l")) ? qs.get("l") : null;
let sb = null, info = null, R = {}, sent = false, TYPE = null, M = [];
const ajd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const loc = () => ({ fr: "fr-FR", de: "de-DE", en: "en-GB" }[L]);
const dateL = s => s ? new Date(s + "T12:00:00").toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
const jourL = s => new Date(s + "T12:00:00").toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" });
const t = k => T[L][k];
const dp = () => L === "fr" ? " : " : ": ";
const maxPers = () => info.ent === "onirique" ? 2 : info.ent === "grange" ? 12 : 5;

async function start() {
  if (!token && !qrTok) return fatal("invalide");
  if (APERCU && QR) {
    const j = qrTok === "apercu-jouet";
    info = { qr: true, arr: plus(-1), dep: plus(2), ent: j ? "inspiration" : "onirique", ch: j ? "Jouet" : "", ad: j ? 3 : 2, enf: j ? 1 : 0, ouvert: true, commande: null, recuLe: null };
  } else if (APERCU) {
    const p = token === "apercu-panier";
    info = { arr: "2027-03-12", dep: "2027-03-14", client: "Exemple", ent: p ? "onirique" : "grange", ch: "", ad: 2, enf: p ? 0 : 2, ouvert: true, commande: null, recuLe: qs.has("recu") ? "2027-02-20T18:30" : null };
  } else {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
      sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
      const { data, error } = QR ? await sb.rpc("pdj_qr_lire", { q: qrTok }) : await sb.rpc("pdj_lire", { t: token });
      if (error) throw error;
      info = data;
    } catch (e) { console.error(e); L = L || langNav(); return fatal("erreur"); }
  }
  TYPE = typePdj(info);
  if (!info || !TYPE) { L = L || langNav(); return fatal("invalide"); }
  L = L || (["fr", "de", "en"].includes(info.lang) ? info.lang : langNav());
  if (info.aucun) return fatal("aucun");
  M = matins(info.arr, info.dep);
  if (QR) M = M.filter(d => d > ajd());   // pendant le séjour : les matins à venir
  if (QR && !M.length) return fatal("ferme");
  R = structuredClone(info.commande || {});
  if (R.memes == null) R.memes = true;
  if (!R.jours) R.jours = {};
  if (TYPE === "panier" && !R.nbPers) R.nbPers = Math.min(maxPers(), Math.max(1, (+info.ad || 0) + (+info.enf || 0)));
  if (info.recuLe && !QR) { sent = true; return dejaRecu(); }
  if (!info.ouvert) return fatal("ferme");
  draw();
}
const langNav = () => { const n = (navigator.language || "fr").slice(0, 2); return ["fr", "de", "en"].includes(n) ? n : "en"; };

function head() {
  return `<div class="fc-top"><img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">
    <div class="langs" role="group" aria-label="Langue / Sprache / Language">${LANGS.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${k === L}" lang="${k}">${n}</button>`).join("")}</div></div>`;
}
function fatal(k) {
  L = L || "fr";
  document.documentElement.lang = L;
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t(TYPE === "panier" ? "titre_p" : "titre_f"))}</div><p class="muted">${esc(t(k))}</p><p class="muted small">${esc(t("contact"))}</p></div>`;
  bindLangs(() => fatal(k));
}
function bindLangs(redraw) {
  document.querySelectorAll(".langs button").forEach(b => b.onclick = () => { if (!sent) collect(); L = b.dataset.l; redraw(); });
}

/* ---------- formulaire ---------- */
const opts = (max, v) => Array.from({ length: max + 1 }, (_, i) => `<option ${+v === i ? "selected" : ""}>${i}</option>`).join("");
const cles = () => R.memes ? ["*"] : M;

function blocFormules(k) {
  const j = R.jours[k] || {};
  return `<div class="counts">${FORMULES.map(f => `<label>${esc(lib(f, L))} <span class="muted small">${esc(eurL(f[4], L))}</span><select data-j="${k}" data-f="${f[0]}" aria-label="${esc(lib(f, L))}">${opts(maxPers(), j.f?.[f[0]] || 0)}</select></label>`).join("")}</div>`;
}
function blocPanier(k) {
  const j = R.jours[k] || {}, P = j.p || [];
  let h = "";
  for (let i = 0; i < R.nbPers; i++) {
    const c = P[i] || {};
    h += `<div class="pers"><span class="n">${esc(t("personne"))} ${i + 1}</span>${PANIER.map(g => {
      const sel = c[g.id] || {};
      const lab = `<div class="gl">${esc(lib(g.t, L))} <small>· ${esc(g.max === 1 ? t("auChoix")(1) : g.qte ? t("auChoix")(g.max) : t("auPlus")(g.max))}</small></div>`;
      if (g.qte) return `<div class="grp" data-g="${k}|${i}|${g.id}">${lab}<div class="counts">${g.items.map(it => `<label>${esc(lib(it, L))}<select data-j="${k}" data-p="${i}" data-g="${g.id}" data-i="${it[0]}">${opts(g.max, sel[it[0]] || 0)}</select></label>`).join("")}</div></div>`;
      return `<div class="grp" data-g="${k}|${i}|${g.id}">${lab}<div class="checks">${g.items.map(it => `<label class="check"><input type="checkbox" data-j="${k}" data-p="${i}" data-g="${g.id}" data-i="${it[0]}" ${sel[it[0]] ? "checked" : ""}> ${esc(lib(it, L))}</label>`).join("")}</div></div>`;
    }).join("")}</div>`;
  }
  return h;
}
function jours() {
  return cles().map(k => {
    const j = R.jours[k] || {}, off = k !== "*" && j.off;
    const titre = k === "*" ? `${t("chaqueMatin")} <span class="muted small">(${esc(t("nbMatins")(M.length))})</span>` : `${esc(t("matin"))} ${esc(jourL(k))}`;
    const offBox = k === "*" ? "" : `<label class="off"><input type="checkbox" data-off="${k}" ${off ? "checked" : ""}> ${esc(t("aucunCeMatin"))}</label>`;
    return `<div class="jour"><div class="jt"><span>${titre}</span>${offBox}</div>${off ? "" : TYPE === "formules" ? blocFormules(k) : blocPanier(k)}</div>`;
  }).join("");
}
function totalHTML() {
  if (TYPE !== "formules") return "";
  return `<div class="tot"><span>${esc(t("total"))}</span><span class="num">${esc(eurL(totalFormules({ ...R, nbMatins: M.length }), L))}</span></div><p class="muted small" style="margin:0">${esc(t("totalNote"))}</p>`;
}

function draw() {
  document.documentElement.lang = L;
  const titre = t(TYPE === "panier" ? "titre_p" : "titre_f");
  document.title = "Domaine La Grange · " + titre;
  $("#fc").innerHTML = head() + `
  <h1>${esc(titre)}</h1>
  <div class="stay">${esc(nomLogement(info, L))} · ${esc(t("du"))} ${esc(dateL(info.arr))} ${esc(t("au"))} ${esc(dateL(info.dep))}</div>
  <p class="muted">${esc(t(TYPE === "panier" ? "intro_p" : "intro_f"))}</p>
  ${QR && info.recuLe ? `<div class="stay" style="background:var(--ok-soft)">${esc(t("modif").replace("{d}", new Date(info.recuLe).toLocaleDateString(loc(), { day: "numeric", month: "long" }) + " " + info.recuLe.slice(11, 16)))}</div>` : ""}
  <form id="f" novalidate>
    ${TYPE === "formules" ? `<section class="card"><h2>${esc(t("s_formules"))}</h2><div class="forms">${FORMULES.map(f => `<div class="fo"><b>${esc(lib(f, L))}</b><span class="px">${esc(eurL(f[4], L))} <span class="muted small" style="font-weight:500">${esc(t("parPers"))}</span></span><ul>${f[5].map(i => `<li>${esc(lib(i, L))}</li>`).join("")}</ul></div>`).join("")}</div></section>` : ""}
    <section class="card"><h2>${esc(t("s_cmd"))}</h2>
      ${TYPE === "panier" && maxPers() > 1 ? `<label class="f" style="max-width:260px">${esc(t("nbPers"))}<select name="nbPers">${Array.from({ length: maxPers() }, (_, i) => `<option ${R.nbPers === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label>` : ""}
      ${M.length > 1 ? `<div class="yn"><label><input type="radio" name="memes" value="1" ${R.memes ? "checked" : ""}> ${esc(t("memes"))}</label><label><input type="radio" name="memes" value="0" ${R.memes ? "" : "checked"}> ${esc(t("change"))}</label></div>` : ""}
      <div id="jours" class="q" style="gap:12px" data-q="jours">${jours()}</div>
      <div id="tot" class="q">${totalHTML()}</div>
    </section>
    <section class="card"><h2>${esc(t("s_heure"))}</h2>
      <label class="f" data-q="heure">${esc(t("heure"))}<select name="heure" style="max-width:240px"><option value=""></option>${HEURES.map(h => `<option ${R.heure === h ? "selected" : ""}>${h}</option>`).join("")}${TYPE === "formules" ? `<option value="avant" ${R.heure === "avant" ? "selected" : ""}>${esc(t("avant"))}</option>` : ""}</select></label>
      <div id="avant" class="q" ${R.heure === "avant" ? "" : "hidden"}><label class="f" data-q="heureTot" style="max-width:240px">${esc(t("avantH"))}<input type="time" name="heureTot" min="06:00" max="07:59" step="300" value="${esc(R.heureTot || "")}"></label><p class="muted small" style="margin:0">${esc(t("avantNote"))}</p></div>
    </section>
    <section class="card"><h2>${esc(t("s_rem"))}</h2>
      <label class="f">${esc(t("allergies"))} (${esc(t("facultatif"))})<textarea name="allergies" rows="2" maxlength="600">${esc(R.allergies || "")}</textarea></label>
      <label class="f">${esc(t("rem"))} (${esc(t("facultatif"))})<textarea name="rem" rows="2" maxlength="800">${esc(R.rem || "")}</textarea></label>
    </section>
    <p class="err" id="err" hidden></p>
    <button class="btn send" type="submit">${esc(t(QR && info.recuLe ? "maj" : "envoyer"))}</button>
  </form>
  <p class="foot">${esc(t("contact"))}</p>`;
  bindLangs(draw);
  const f = $("#f");
  f.addEventListener("change", onChange);
  f.addEventListener("submit", onSubmit);
}
function redrawJours(lire = true) { if (lire) collect(); $("#jours").innerHTML = jours(); $("#tot").innerHTML = totalHTML(); }
function onChange(e) {
  const el = e.target;
  if (el.name === "memes") {
    collect(); R.memes = el.value === "1";
    /* passage à « ça change » : chaque matin repart de la commande commune */
    if (!R.memes && R.jours["*"]) M.forEach(j => { if (!R.jours[j]) R.jours[j] = structuredClone(R.jours["*"]); });
    redrawJours(false); return;
  }
  if (el.name === "heure") $("#avant").hidden = el.value !== "avant";
  if (el.name === "nbPers" || el.dataset.off) { redrawJours(); return; }
  /* limite « N au choix » : un seul au choix → on remplace ; sinon on refuse au-delà */
  if (el.dataset.g) {
    const g = PANIER.find(x => x.id === el.dataset.g), box = el.closest(".grp");
    if (el.type === "checkbox" && el.checked) {
      const on = [...box.querySelectorAll("input:checked")];
      if (g.max === 1) on.filter(x => x !== el).forEach(x => x.checked = false);
      else if (on.length > g.max) { el.checked = false; flash(box, g.max); }
    }
    if (el.tagName === "SELECT") {
      const tot = [...box.querySelectorAll("select")].reduce((a, s) => a + +s.value, 0);
      if (tot > g.max) { el.value = String(Math.max(0, +el.value - (tot - g.max))); flash(box, g.max); }
    }
  }
  collect();
  if (TYPE === "formules") $("#tot").innerHTML = totalHTML();
  el.closest(".invalid")?.classList.remove("invalid");
  $("#err").hidden = true;
}
function flash(box, n) { const err = $("#err"); err.hidden = false; err.textContent = t("trop")(n); box.classList.add("invalid"); setTimeout(() => box.classList.remove("invalid"), 1500); }
function collect() {
  const f = $("#f"); if (!f) return;
  for (const k of ["allergies", "rem"]) R[k] = f.elements[k]?.value?.trim() || "";
  R.heure = f.elements.heure?.value || "";
  R.heureTot = R.heure === "avant" ? (f.elements.heureTot?.value || "") : "";
  if (f.elements.nbPers) R.nbPers = +f.elements.nbPers.value;
  const J = {};
  for (const k of cles()) {
    const off = f.querySelector(`[data-off="${k}"]`)?.checked || false;
    if (TYPE === "formules") {
      const fo = {}; f.querySelectorAll(`select[data-j="${k}"][data-f]`).forEach(s => { if (+s.value) fo[s.dataset.f] = +s.value; });
      J[k] = off ? { off: true, f: R.jours[k]?.f || {} } : { f: fo };
    } else {
      const P = []; for (let i = 0; i < R.nbPers; i++) P.push({});
      f.querySelectorAll(`[data-j="${k}"][data-p]`).forEach(x => {
        const i = +x.dataset.p, g = x.dataset.g, v = x.type === "checkbox" ? (x.checked ? 1 : 0) : +x.value;
        if (!P[i] || !v) return; (P[i][g] = P[i][g] || {})[x.dataset.i] = v;
      });
      J[k] = off ? { off: true, p: R.jours[k]?.p || [] } : { p: P };
    }
  }
  /* on garde les matins non affichés (passage « mêmes » ↔ « ça change ») */
  R.jours = { ...R.jours, ...J };
}
/* ce qui est réellement commandé (on retire ce qui ne sert plus) */
function nettoyer() {
  const out = { memes: R.memes, heure: R.heure, ...(R.heure === "avant" ? { heureTot: R.heureTot } : {}), allergies: R.allergies, rem: R.rem, jours: {} };
  if (TYPE === "panier") out.nbPers = R.nbPers;
  for (const k of cles()) {
    const j = R.jours[k] || {};
    if (j.off) { out.jours[k] = { off: true }; continue; }
    out.jours[k] = TYPE === "formules" ? { f: j.f || {} } : { p: (j.p || []).slice(0, R.nbPers) };
  }
  if (TYPE === "formules") { out.total = totalFormules({ ...out, nbMatins: M.length }); out.nbMatins = M.length; }
  return out;
}
const vide = j => !j || j.off || (TYPE === "formules" ? !Object.values(j.f || {}).some(Boolean) : !(j.p || []).some(p => Object.keys(p || {}).length));
async function onSubmit(e) {
  e.preventDefault();
  collect();
  const C = nettoyer(), err = $("#err");
  document.querySelectorAll(".invalid").forEach(x => x.classList.remove("invalid"));
  const bad = [];
  if (Object.values(C.jours).every(vide)) bad.push(["jours", t(TYPE === "formules" ? "vide" : "videP")]);
  if (!C.heure) bad.push(["heure", t("obligatoire")]);
  else if (C.heure === "avant" && !C.heureTot) bad.push(["heureTot", t("obligatoire")]);
  if (bad.length) {
    bad.forEach(([q]) => document.querySelector(`[data-q="${q}"]`)?.classList.add("invalid"));
    err.hidden = false; err.textContent = bad[0][1];
    document.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  err.hidden = true;
  const btn = e.submitter || $(".send"); btn.disabled = true; btn.textContent = t("envoi");
  try {
    if (!APERCU) {
      const { data, error } = QR ? await sb.rpc("pdj_qr_envoyer", { q: qrTok, r: C, l: L }) : await sb.rpc("pdj_envoyer", { t: token, r: C, l: L });
      if (error || data !== true) throw error || new Error("refus");
    }
    R = C; sent = true;
    if (QR) { info.recuLe = new Date().toISOString().slice(0, 10) + "T" + new Date().toTimeString().slice(0, 5); info.commande = structuredClone(C); }
    merci();
  } catch (ex) {
    console.error(ex); err.hidden = false; err.textContent = t("erreur"); btn.disabled = false; btn.textContent = t(QR && info.recuLe ? "maj" : "envoyer");
  }
}
/* récapitulatif lisible de la commande */
function recap(C) {
  const ks = C.memes ? ["*"] : M;
  return ks.map(k => {
    const j = jourDe(C, k === "*" ? M[0] : k) || {}, tt = k === "*" ? t("chaqueMatin") : `${t("matin")} ${jourL(k)}`;
    if (j.off) return `<p><b>${esc(tt)}</b>${dp()}—</p>`;
    if (TYPE === "formules") return `<p><b>${esc(tt)}</b>${dp()}${FORMULES.filter(f => +j.f?.[f[0]]).map(f => `${j.f[f[0]]} × ${esc(lib(f, L))}`).join(", ") || "—"}</p>`;
    return `<p><b>${esc(tt)}</b></p>` + (j.p || []).map((p, i) => `<p style="margin-left:12px">${esc(t("personne"))} ${i + 1}${dp()}${PANIER.flatMap(g => g.items.filter(it => p?.[g.id]?.[it[0]]).map(it => esc(qteLib(p[g.id][it[0]], lib(it, L))))).join(", ") || "—"}</p>`).join("");
  }).join("") + (C.heure ? `<p>${esc(t("s_heure"))}${dp()}<b>${esc(heureTxt(C, L))}</b></p>` : "") + (TYPE === "formules" && C.total ? `<p>${esc(t("total"))}${dp()}<b>${esc(eurL(C.total, L))}</b></p>` : "");
}
function merci() {
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("merci"))}</div><p class="muted">${esc(t("merci2"))}</p>
    <div class="recap" style="text-align:left;margin:16px auto;max-width:520px"><b>${esc(t("recap"))}</b>${recap(R)}</div>
    ${QR ? `<button class="btn line" type="button" id="modif">${esc(t("modifier"))}</button>` : `<p class="muted">${esc(t("erreurMail"))}</p>`}<p class="muted small" style="margin-top:18px">${esc(t("contact"))}</p></div>`;
  bindLangs(merci);
  const m = $("#modif"); if (m) m.onclick = () => { sent = false; R = structuredClone(info.commande); draw(); window.scrollTo(0, 0); };
  window.scrollTo(0, 0);
}
function dejaRecu() {
  document.documentElement.lang = L;
  const d = new Date(info.recuLe).toLocaleDateString(loc(), { day: "numeric", month: "long", year: "numeric" });
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("deja").replace("{d}", d))}</div>
    ${info.commande ? `<div class="recap" style="text-align:left;margin:16px auto;max-width:520px"><b>${esc(t("recap"))}</b>${recap(info.commande)}</div>` : ""}
    <p class="muted">${esc(t("erreurMail"))}</p><p class="muted small" style="margin-top:18px">${esc(t("contact"))}</p></div>`;
  bindLangs(dejaRecu);
}
start();
