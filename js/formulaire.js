/* Page publique du formulaire client (gîte La Grange) : formulaire.html?t=<jeton>&l=fr|de|en
   Pas de compte : le jeton secret du lien donne accès à la seule réservation concernée (fonctions supabase/fiche-client.sql).
   formulaire.html?t=apercu affiche un exemple sans rien enregistrer. */
import { CONFIG } from "./config.js";
import { T, LANGS, PEIGNOIRS, CHAUSSONS, BEBE, ANIMAUX_TYPES, ANIMAUX_MAT, PETITDEJ, lib } from "./contrat/questions.js";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const qs = new URLSearchParams(location.search);
const token = qs.get("t") || "";
const APERCU = token === "apercu";
let L = ["fr", "de", "en"].includes(qs.get("l")) ? qs.get("l") : null;
let sb = null, info = null, R = {}, sent = false;

const dateL = s => s ? new Date(s + "T12:00:00").toLocaleDateString({ fr: "fr-FR", de: "de-DE", en: "en-GB" }[L], { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
const t = k => T[L][k];

async function start() {
  if (!token) return fatal("invalide");
  if (APERCU) {
    info = { arr: "2027-03-12", dep: "2027-03-15", client: "Exemple", ad: 2, enf: 2, ouvert: true, reponses: null, recuLe: new URLSearchParams(location.search).has("recu") ? "2027-02-20T18:30" : null };
  } else {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
      sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
      const { data, error } = await sb.rpc("fiche_client_lire", { t: token });
      if (error) throw error;
      info = data;
    } catch (e) { console.error(e); L = L || langNav(); return fatal("erreur"); }
  }
  if (!info) { L = L || langNav(); return fatal("invalide"); }
  L = L || (["fr", "de", "en"].includes(info.lang) ? info.lang : langNav());
  R = structuredClone(info.reponses || {});
  if (info.recuLe) { sent = true; return dejaRecu(); }
  if (!info.ouvert) return fatal("ferme");
  draw();
}
const langNav = () => { const n = (navigator.language || "fr").slice(0, 2); return ["fr", "de", "en"].includes(n) ? n : n === "fr" ? "fr" : "en"; };

function head() {
  return `<div class="fc-top"><img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">
    <div class="langs" role="group" aria-label="Langue / Sprache / Language">${LANGS.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${k === L}" lang="${k}">${n}</button>`).join("")}</div></div>`;
}
function fatal(k) {
  L = L || "fr";
  document.documentElement.lang = L;
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("titre"))}</div><p class="muted">${esc(t(k))}</p><p class="muted small">${esc(t("contact"))}</p></div>`;
  bindLangs(() => fatal(k));
}
function bindLangs(redraw) {
  document.querySelectorAll(".langs button").forEach(b => b.onclick = () => { if (!sent) collect(); L = b.dataset.l; redraw(); });
}

/* ---------- formulaire ---------- */
const radio = (name, val, label) => `<label><input type="radio" name="${name}" value="${val}" ${R[name] === val ? "checked" : ""}> ${esc(label)}</label>`;
const yn = name => `<div class="yn">${radio(name, "oui", t("oui"))}${radio(name, "non", t("non"))}</div>`;
const opts = (max, v) => Array.from({ length: max + 1 }, (_, i) => `<option ${+v === i ? "selected" : ""}>${i}</option>`).join("");
const counts = (grp, rows) => `<div class="counts">${rows.map(r => `<label>${esc(lib(r, L))}<select data-grp="${grp}" data-k="${r[0]}">${opts(r[4], R[grp]?.[r[0]] || 0)}</select></label>`).join("")}</div>`;
const checks = (grp, rows) => `<div class="checks">${rows.map(r => `<label class="check"><input type="checkbox" data-grp="${grp}" value="${r[0]}" ${(R[grp] || []).includes(r[0]) ? "checked" : ""}> ${esc(lib(r, L))}</label>`).join("")}</div>`;
const field = (k, label, type = "text", extra = "") => `<label class="f" data-q="${k}">${esc(label)}${type === "textarea"
  ? `<textarea name="${k}" rows="3" ${extra}>${esc(R[k] || "")}</textarea>` : `<input type="${type}" name="${k}" value="${esc(R[k] || "")}" ${extra}>`}</label>`;

function draw() {
  document.documentElement.lang = L;
  document.title = "Domaine La Grange · " + t("sejour");
  const nb = +R.nb || 0;
  $("#fc").innerHTML = head() + `
  <h1>${esc(t("titre"))}</h1>
  <div class="stay">${esc(t("sejour"))} ${esc(t("du"))} ${esc(dateL(info.arr))} ${esc(t("au"))} ${esc(dateL(info.dep))}</div>
  <p class="muted">${esc(t("intro"))}</p>
  <form id="f" novalidate>
    <section class="card"><h2>${esc(t("s_sign"))}</h2>
      <div class="q" data-q="civ"><span class="ql">${esc(t("civ"))}</span><div class="yn">${radio("civ", "f", t("civF"))}${radio("civ", "m", t("civM"))}</div></div>
      ${field("nom", t("nom"), "text", 'autocomplete="name" maxlength="120" required')}
      ${field("adresse", t("adresse"), "textarea", 'autocomplete="street-address" maxlength="300" required')}
      <div class="grid2">${field("email", t("email"), "email", 'autocomplete="email" maxlength="120" required')}${field("tel", t("tel"), "tel", 'autocomplete="tel" maxlength="40" required')}</div>
      ${field("naissance", t("naissance"), "date", 'max="' + new Date().toISOString().slice(0, 10) + '" required')}
    </section>
    <section class="card"><h2>${esc(t("s_hotes"))}</h2>
      <label class="f" data-q="nb">${esc(t("nb"))}<select name="nb" required><option value=""></option>${[1, 2, 3, 4, 5, 6, 7, 8].map(i => `<option ${nb === i ? "selected" : ""}>${i}</option>`).join("")}</select></label>
      <div class="hotes" id="hotes">${hotes(nb)}</div>
    </section>
    <section class="card"><h2>${esc(t("s_peignoirs"))}</h2>
      <div class="q"><span class="ql">${esc(t("peignoirs"))}</span>${counts("peignoirs", PEIGNOIRS)}</div>
      <div class="q"><span class="ql">${esc(t("chaussons"))}</span>${counts("chaussons", CHAUSSONS)}</div>
    </section>
    <section class="card"><h2>${esc(t("s_bebe"))}</h2>
      <div class="q" data-q="bebe"><span class="ql">${esc(t("bebe_q"))}</span>${yn("bebe")}</div>
      <div class="q" id="bebeMat" ${R.bebe === "oui" ? "" : "hidden"}><span class="ql">${esc(t("bebe_mat"))}</span>${checks("bebeMat", BEBE)}</div>
    </section>
    <section class="card"><h2>${esc(t("s_animaux"))}</h2>
      <div class="q" data-q="animaux"><span class="ql">${esc(t("anim_q"))}</span>${yn("animaux")}</div>
      <div id="anim" class="q" style="gap:14px" ${R.animaux === "oui" ? "" : "hidden"}>
        <label class="f" data-q="animNb">${esc(t("anim_nb"))}<select name="animNb" style="max-width:120px"><option value=""></option>${[1, 2, 3].map(i => `<option ${+R.animNb === i ? "selected" : ""}>${i}</option>`).join("")}</select></label>
        <div class="q" data-q="animTypes"><span class="ql">${esc(t("anim_type"))}</span>${checks("animTypes", ANIMAUX_TYPES)}</div>
        <div id="animAutre" ${(R.animTypes || []).includes("autre") ? "" : "hidden"}>${field("animAutre", t("anim_autre"), "text", 'maxlength="100"')}</div>
        <div class="q"><span class="ql">${esc(t("anim_mat"))}</span>${checks("animMat", ANIMAUX_MAT)}</div>
      </div>
    </section>
    <section class="card"><h2>${esc(t("s_event"))}</h2>
      <div class="q" data-q="event"><span class="ql">${esc(t("event_q"))}</span>${yn("event")}</div>
      <div id="event" class="q" style="gap:14px" ${R.event === "oui" ? "" : "hidden"}>
        ${field("eventQuoi", t("event_quoi"), "textarea", 'maxlength="500"')}
        ${field("eventDem", t("event_dem") + " (" + t("facultatif") + ")", "textarea", 'maxlength="800"')}
      </div>
    </section>
    <section class="card"><h2>${esc(t("s_rem"))}</h2>
      ${field("remarques", t("rem") + " (" + t("facultatif") + ")", "textarea", 'maxlength="1500"')}
    </section>
    <section class="card"><h2>${esc(t("s_pdj"))}</h2>
      <p class="muted" style="margin:0">${esc(t("pdj_intro"))}</p>
      <div class="q" data-q="pdj"><span class="ql">${esc(t("pdj_q"))}</span><div class="yn" style="flex-direction:column">${PETITDEJ.map(r => radio("pdj", r[0], lib(r, L))).join("")}</div></div>
    </section>
    <p class="err" id="err" hidden></p>
    <button class="btn send" type="submit">${esc(t("envoyer"))}</button>
  </form>
  <p class="foot">${esc(t("contact"))}</p>`;
  bindLangs(draw);
  const f = $("#f");
  f.addEventListener("change", onChange);
  f.addEventListener("submit", onSubmit);
}
function hotes(nb) {
  const H = R.hotes || [];
  let h = "";
  for (let i = 2; i <= nb; i++) {
    const p = H[i - 2] || {};
    h += `<div class="hote"><span class="n">${esc(t("hote"))} ${i}</span>
      <label class="f" data-q="h${i}n">${esc(t("hote_nom"))}<input type="text" data-h="${i}" data-hk="nom" value="${esc(p.nom || "")}" maxlength="120"></label>
      <label class="f" data-q="h${i}d">${esc(t("hote_naiss"))}<input type="date" data-h="${i}" data-hk="naissance" value="${esc(p.naissance || "")}" max="${new Date().toISOString().slice(0, 10)}"></label></div>`;
  }
  return h;
}
function onChange(e) {
  const n = e.target.name;
  if (n === "nb") { collect(); $("#hotes").innerHTML = hotes(+R.nb || 0); }
  if (n === "bebe") $("#bebeMat").hidden = e.target.value !== "oui";
  if (n === "animaux") $("#anim").hidden = e.target.value !== "oui";
  if (n === "event") $("#event").hidden = e.target.value !== "oui";
  if (e.target.dataset.grp === "animTypes") $("#animAutre").hidden = !$('[data-grp="animTypes"][value="autre"]').checked;
  e.target.closest(".invalid")?.classList.remove("invalid");
}
function collect() {
  const f = $("#f"); if (!f) return;
  const v = k => f.elements[k]?.value?.trim?.() ?? "";
  for (const k of ["nom", "adresse", "email", "tel", "naissance", "animAutre", "eventQuoi", "eventDem", "remarques"]) R[k] = v(k);
  R.nb = v("nb") ? +v("nb") : "";
  R.animNb = v("animNb") ? +v("animNb") : "";
  for (const k of ["civ", "bebe", "animaux", "event", "pdj"]) R[k] = f.querySelector(`input[name="${k}"]:checked`)?.value || "";
  R.peignoirs = {}; R.chaussons = {};
  f.querySelectorAll("select[data-grp]").forEach(s => { if (+s.value) R[s.dataset.grp][s.dataset.k] = +s.value; });
  for (const g of ["bebeMat", "animTypes", "animMat"]) R[g] = [...f.querySelectorAll(`input[data-grp="${g}"]:checked`)].map(i => i.value);
  const H = [...(R.hotes || [])];
  f.querySelectorAll("[data-h]").forEach(i => { const k = +i.dataset.h - 2; H[k] = { ...(H[k] || {}), [i.dataset.hk]: i.value.trim() }; });
  R.hotes = H.slice(0, Math.max(0, (+R.nb || 1) - 1));
}
function valider() {
  const bad = [];
  const need = (ok, q) => { if (!ok) bad.push(q); };
  need(R.civ, "civ"); need(R.nom, "nom"); need(R.adresse, "adresse"); need(/^\S+@\S+\.\S+$/.test(R.email), "email"); need(R.tel.replace(/\D/g, "").length >= 6, "tel"); need(R.naissance, "naissance");
  need(R.nb, "nb");
  R.hotes.forEach((h, i) => { need(h?.nom, `h${i + 2}n`); need(h?.naissance, `h${i + 2}d`); });
  need(R.bebe, "bebe"); need(R.animaux, "animaux"); need(R.event, "event"); need(R.pdj, "pdj");
  if (R.animaux === "oui") { need(R.animNb, "animNb"); need(R.animTypes.length, "animTypes"); }
  if (R.event === "oui") need(R.eventQuoi, "eventQuoi");
  document.querySelectorAll(".invalid").forEach(x => x.classList.remove("invalid"));
  bad.forEach(q => document.querySelector(`[data-q="${q}"]`)?.classList.add("invalid"));
  return bad;
}
async function onSubmit(e) {
  e.preventDefault();
  collect();
  /* on ne garde que ce qui sert : pas de matériel si la réponse est « non » */
  if (R.bebe !== "oui") R.bebeMat = [];
  if (R.animaux !== "oui") { R.animNb = ""; R.animTypes = []; R.animMat = []; R.animAutre = ""; }
  if (!R.animTypes.includes("autre")) R.animAutre = "";
  if (R.event !== "oui") { R.eventQuoi = ""; R.eventDem = ""; }
  const bad = valider(), err = $("#err");
  if (bad.length) {
    err.hidden = false; err.textContent = t("obligatoire");
    document.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  err.hidden = true;
  const btn = e.submitter || $(".send"); btn.disabled = true; btn.textContent = t("envoi");
  try {
    if (!APERCU) {
      const { data, error } = await sb.rpc("fiche_client_envoyer", { t: token, r: R, l: L });
      if (error || data !== true) throw error || new Error("refus");
    }
    sent = true; merci();
  } catch (ex) {
    console.error(ex); err.hidden = false; err.textContent = t("erreur"); btn.disabled = false; btn.textContent = t("envoyer");
  }
}
/* une seule réponse : pas de correction en ligne, le client nous écrit en cas d'erreur */
function merci() {
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("merci"))}</div><p class="muted">${esc(t("merci2"))}</p>
    <p class="muted">${esc(t("erreurMail"))}</p><p class="muted small" style="margin-top:18px">${esc(t("contact"))}</p></div>`;
  bindLangs(merci);
  window.scrollTo(0, 0);
}
function dejaRecu() {
  document.documentElement.lang = L;
  const d = new Date(info.recuLe).toLocaleDateString({ fr: "fr-FR", de: "de-DE", en: "en-GB" }[L], { day: "numeric", month: "long", year: "numeric" });
  $("#fc").innerHTML = head() + `<div class="card done"><div class="big">${esc(t("deja").replace("{d}", d))}</div><p class="muted">${esc(t("merci2"))}</p>
    <p class="muted">${esc(t("erreurMail"))}</p><p class="muted small" style="margin-top:18px">${esc(t("contact"))}</p></div>`;
  bindLangs(dejaRecu);
}
start();
