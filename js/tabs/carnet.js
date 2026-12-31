/* Onglet Carnet : notes prises au téléphone, choses à faire avec rappel, demandes de réservation en cours.
   Le mail récapitulatif de 8 h part de la base (supabase/carnet.sql et functions/mail-carnet). */
import { $, esc, todayS, addDays, dateShort, dayLabel, toast, uid } from "../util.js";
import { params } from "../ca/data.js";
import { COL_CARNET as C, TYPES, STATUTS, FORMULES, JOURS, jourSem, ouverte, aRappeler, titre, rappelTxt, logements, objetDemande, statutTxt } from "../carnet/regles.js";

const DRAFT = "lagrange-carnet-brouillon";
let ctx, root, st, fiche = null, efface = false;
const vide = () => ({ type: "note", texte: "", rappel: "jour", rappelJour: jourSem(todayS()), rappelLe: addDays(todayS(), 1) });
const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? "") ? "selected" : ""}>${esc(t)}</option>`).join("");

export default {
  mount(el, c) {
    ctx = c; root = el; fiche = null;
    st = { vue: "suivre", f: "", q: "", n: vide() };
    try { st.n = { ...st.n, ...JSON.parse(localStorage.getItem(DRAFT) || "{}") }; } catch (e) { }
    el.innerHTML = `
      <div class="page-head"><div><h1>Carnet</h1><p class="sub">Notez pendant l'appel, complétez ensuite. Les rappels arrivent par mail à 8 h, en un seul message.</p></div></div>
      <form class="card form" id="cnNew"></form>
      <div class="subtabs" id="cnTabs"></div>
      <div class="toolbar"><div class="seg" id="cnSeg"></div><input type="search" id="cnQ" placeholder="Nom, téléphone, mot…" aria-label="Rechercher dans le carnet"></div>
      <div id="cnL" class="sec"></div>
      <dialog id="cnDlg"></dialog>`;
    drawNew();
    el.addEventListener("click", onClick);
    el.addEventListener("input", onInput);
    el.addEventListener("change", onChange);
    $("#cnNew").addEventListener("submit", e => { e.preventDefault(); ajouter(); });
    $("#cnNew").addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ajouter(); } });
    /* fermer la fiche (croix, Échap, bouton) enregistre toujours ce qui est écrit */
    $("#cnDlg").addEventListener("close", () => { const id = fiche; fiche = null; if (id) garder(id); });
    const o = c.opts || {};
    if (o.fiche) setTimeout(() => ouvrir(o.fiche)); else if (o.nouveau || matchMedia("(min-width:861px)").matches) setTimeout(() => $("#cnTxt")?.focus());
  },
  update(cols) { if (!cols || cols.has("*") || cols.has(C) || cols.has("ca_params")) draw(); }
};

/* ---------- saisie rapide ---------- */
const rappelHtml = r => `<label class="f">Rappel par mail<select data-r="rappel">${opt([["jour", "Tous les jours"], ["semaine", "Toutes les semaines"], ["date", "À partir d'une date"], ["aucun", "Aucun"]], r.rappel)}</select></label>
  <label class="f" data-si="semaine" ${r.rappel === "semaine" ? "" : "hidden"}>Jour<select data-r="rappelJour">${opt(JOURS.map((j, i) => [i + 1, j[0].toUpperCase() + j.slice(1)]), r.rappelJour)}</select></label>
  <label class="f" data-si="date" ${r.rappel === "date" ? "" : "hidden"}>Date<input type="date" data-r="rappelLe" value="${esc(r.rappelLe || "")}"></label>`;
const montrerRappel = (box, v) => box.querySelectorAll("[data-si]").forEach(x => { x.hidden = x.dataset.si !== v; });
function drawNew() {
  const n = st.n;
  $("#cnNew").innerHTML = `
    <label class="f">Nouvelle note<textarea id="cnTxt" rows="3" placeholder="Écrivez en vrac : qui appelle, pour quoi, quand…">${esc(n.texte)}</textarea></label>
    <div class="cn-bas"><div class="seg" role="group" aria-label="Type de fiche">${TYPES.map(([k, l]) => `<button type="button" data-act="ntype" data-k="${k}" aria-pressed="${k === n.type}">${l}</button>`).join("")}</div>
      ${n.type === "faire" ? `<div class="cn-rap" id="cnRap">${rappelHtml(n)}</div>` : ""}
      <button class="btn" type="submit" title="Ctrl + Entrée">${n.type === "demande" ? "Enregistrer et compléter" : "Enregistrer"}</button></div>`;
}
const brouillon = () => { try { localStorage.setItem(DRAFT, JSON.stringify(st.n)); } catch (e) { } };
async function ajouter() {
  const n = st.n, texte = n.texte.trim();
  if (!texte && n.type !== "demande") { toast("Écrivez d'abord votre note."); return $("#cnTxt").focus(); }
  const r = { type: n.type, texte, creeLe: todayS(), creeA: Date.now(), closLe: null, ...rappelDe(n) };
  if (n.type === "note") r.rappel = "aucun";
  if (n.type === "demande") Object.assign(r, { quoi: "dayspa", statut: "rappeler", rappel: "jour" });
  const id = "cn-" + uid();
  try {
    await ctx.store.put(C, id, r);
    st.n = { ...vide(), type: n.type }; brouillon(); drawNew();
    st.vue = "suivre"; st.f = ""; st.q = $("#cnQ").value = ""; draw();
    if (n.type === "demande") ouvrir(id); else { toast(n.type === "faire" ? "Enregistré, " + rappelTxt(r) : "Note enregistrée"); $("#cnTxt").focus(); }
  } catch (e) { toast("Enregistrement impossible : " + e.message); }
}
/* une date de rappel effacée redevient « demain » : un rappel choisi ne disparaît jamais sans prévenir */
const rappelDe = o => ({ rappel: o.rappel, rappelJour: Number(o.rappelJour) || 1, rappelLe: o.rappel === "date" ? o.rappelLe || addDays(todayS(), 1) : o.rappelLe || "" });

/* ---------- liste ---------- */
const cherche = r => [r.texte, r.nom, r.tel, r.email, (r.tel || "").replace(/\D/g, "")].join(" ").toLowerCase();
const quand = r => !r.date ? "" : r.quoi === "logement" && r.type === "demande" && r.dep ? `${dateShort(r.date)} → ${dateShort(r.dep)}` : dayLabel(r.date) + (r.type === "demande" && r.quoi === "dayspa" && r.h1 ? " à " + r.h1.replace(":", "h") : "");
function ligne(r, P) {
  const t = todayS(), dem = r.type === "demande", du = aRappeler(r, t), reste = (r.texte || "").trim().split("\n").slice(1).join(" ");
  const det = [dem && objetDemande(r, P), quand(r), dem && r.n && r.n + " pers.", r.nom !== titre(r) && r.nom, reste].filter(Boolean).join(" · ");
  const contact = [r.tel && `<a href="tel:${esc(r.tel.replace(/[^\d+]/g, ""))}">${esc(r.tel)}</a>`, r.email && `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>`].filter(Boolean).join(" · ");
  const act = !ouverte(r) ? `${dem ? `<span class="pill ${r.statut === "validee" ? "ok" : "off"}">${esc(statutTxt(r))}</span>` : ""}<button class="btn sm ghost" data-act="rouvrir" data-id="${esc(r.id)}">Rouvrir</button>`
    : dem ? `<select class="cn-st" data-act="statut" data-id="${esc(r.id)}" aria-label="Statut de la demande">${opt(STATUTS, r.statut)}</select>`
      : `<button class="btn sm ghost" data-act="clore" data-id="${esc(r.id)}">${r.type === "faire" ? "✓ Fait" : "Archiver"}</button>`;
  const pied = ouverte(r) ? [`noté le ${dateShort(r.creeLe)}`, rappelTxt(r)] : [`terminé le ${dateShort(r.closLe)}`];
  return `<div class="item cn-item"><span class="stripe" style="--cc:${!ouverte(r) ? "var(--line)" : du ? "var(--c-we)" : dem ? "var(--c-rep)" : "var(--line)"}"></span>
    <div class="main"><button class="cn-t" data-act="fiche" data-id="${esc(r.id)}">${esc(titre(r))}</button>${det ? `<span class="s">${esc(det)}</span>` : ""}${contact ? `<span class="s">${contact}</span>` : ""}<span class="s">${esc(pied.filter(Boolean).join(" · "))}</span></div>
    <div class="side2">${act}</div></div>`;
}
function draw() {
  if (!$("#cnL")) return;
  const P = params(ctx.store), all = ctx.store.list(C), t = todayS(), q = st.q.trim().toLowerCase(), arch = st.vue === "archives";
  const vue = all.filter(r => ouverte(r) !== arch), nb = k => vue.filter(r => r.type === k).length;
  $("#cnTabs").innerHTML = [["suivre", "À suivre"], ["archives", "Archives"]].map(([k, l]) => `<button data-act="vue" data-k="${k}" aria-current="${k === st.vue ? "page" : "false"}">${l}</button>`).join("");
  $("#cnSeg").innerHTML = [["", "Tout"], ["demande", "Demandes"], ["faire", "À faire"], ["note", "Notes"]].map(([k, l]) => `<button data-act="filtre" data-k="${k}" aria-pressed="${k === st.f}">${l}${k && nb(k) ? ` (${nb(k)})` : ""}</button>`).join("");
  const L = vue.filter(r => (!st.f || r.type === st.f) && (!q || cherche(r).includes(q)));
  const recent = (a, b) => (b.creeA || 0) - (a.creeA || 0);
  const bloc = l => `<div class="list">${l.map(r => ligne(r, P)).join("")}</div>`;
  let h;
  if (!L.length) h = `<div class="card empty">${q || st.f ? "Aucune fiche ne correspond." : arch ? "Les fiches terminées seront rangées ici." : "Rien à suivre pour l'instant."}</div>`;
  else if (arch) h = bloc(L.sort((a, b) => (b.closLe || "").localeCompare(a.closLe || "") || recent(a, b)));
  else h = [["demande", "Demandes en cours", (a, b) => (a.date || "9").localeCompare(b.date || "9") || recent(a, b)],
    ["faire", "À faire", (a, b) => aRappeler(b, t) - aRappeler(a, t) || (a.date || "9").localeCompare(b.date || "9") || recent(a, b)], ["note", "Notes", recent]]
    .map(([k, l, tri]) => { const x = L.filter(r => r.type === k).sort(tri); return x.length ? `<h2>${l}</h2>${bloc(x)}` : ""; }).join("");
  $("#cnL").innerHTML = h;
}

/* ---------- fiche ---------- */
function ouvrir(id) {
  const r = ctx.store.get(C, id); if (!r) return toast("Cette fiche n'existe plus.");
  fiche = id; efface = false; drawFiche(r);
  const d = $("#cnDlg"); if (!d.open) d.showModal();
}
function drawFiche(r) {
  const dem = r.type === "demande", log = r.quoi === "logement", i = (k, l, type = "text", x = "") => `<label class="f">${l}<input type="${type}" data-c="${k}" value="${esc(r[k] ?? "")}" ${x}></label>`;
  $("#cnDlg").innerHTML = `<div class="dh"><h2>${ouverte(r) ? "Fiche" : "Fiche archivée"}</h2><button class="iconbtn" type="button" data-act="fclose" aria-label="Fermer">✕</button></div>
    <div class="db form">
      <div class="seg" role="group" aria-label="Type de fiche">${TYPES.map(([k, l]) => `<button type="button" data-act="ftype" data-k="${k}" aria-pressed="${k === r.type}">${l}</button>`).join("")}</div>
      <label class="f">Note<textarea data-c="texte" rows="4">${esc(r.texte)}</textarea></label>
      <div class="grid3">${i("nom", "Nom")}${i("tel", "Téléphone", "tel")}${i("email", "E-mail", "email")}</div>
      ${dem ? `<div class="grid2"><label class="f">Demande pour<select data-c="quoi">${opt([["dayspa", "Day Spa"], ["logement", "Logement"]], r.quoi)}</select></label>
        <label class="f">Statut<select data-c="statut">${opt(STATUTS, r.statut)}</select></label></div>
        ${log ? `<div class="grid2"><label class="f">Logement<select data-c="log">${opt([["", "À préciser"], ...logements(params(ctx.store))], r.log)}</select></label>${i("n", "Personnes", "number", 'min="1" max="40"')}</div>
          <div class="grid2">${i("date", "Arrivée", "date")}${i("dep", "Départ", "date")}</div>`
        : `<div class="grid2"><label class="f">Formule<select data-c="f">${opt([["", "À préciser"], ...Object.entries(FORMULES)], r.f)}</select></label>${i("n", "Personnes", "number", 'min="1" max="20"')}</div>
          <div class="grid2">${i("date", "Date", "date")}${i("h1", "Heure", "time", 'step="900"')}</div>`}
        <p class="muted small" style="margin:0">La demande s'affiche « en attente » dans le calendrier, sans bloquer le créneau.${log ? " La réservation elle-même se fait dans eviivo." : ""}</p>`
      : `<div class="grid3">${i("date", "Date concernée", "date")}</div>`}
      ${r.type !== "note" ? `<div class="grid2" id="cnFRap">${rappelHtml({ ...vide(), ...r, rappelLe: r.rappelLe || addDays(todayS(), 1) })}</div>` : ""}
    </div>
    <div class="df"><button class="btn danger" type="button" data-act="suppr" style="margin-right:auto">${efface ? "Confirmer la suppression" : "Supprimer"}</button>
      ${!ouverte(r) ? `<button class="btn ghost" type="button" data-act="frouvrir">Rouvrir</button>` : !dem ? `<button class="btn ghost" type="button" data-act="fclore">${r.type === "faire" ? "✓ Fait" : "Archiver"}</button>`
      : !log ? `<button class="btn ghost" type="button" data-act="versSpa">Remplir la fiche Day Spa</button>` : ""}
      <button class="btn" type="button" data-act="fclose">Enregistrer</button></div>`;
}
/* champs de la fiche affichée ; statut validée ou refusée = archivée */
function lire(cur) {
  const o = {};
  $("#cnDlg").querySelectorAll("[data-c]").forEach(e => { o[e.dataset.c] = e.dataset.c === "n" ? Number(e.value) || "" : e.dataset.c === "texte" ? e.value : e.value.trim(); });
  const rp = {}; $("#cnDlg").querySelectorAll("[data-r]").forEach(e => { rp[e.dataset.r] = e.value; });
  if (rp.rappel) Object.assign(o, rappelDe(rp));
  return selonStatut({ ...cur, ...o }, cur);
}
function selonStatut(r, avant) {
  if (r.type !== "demande" || r.statut === avant.statut) return r;
  const fini = r.statut === "validee" || r.statut === "refusee";
  return { ...r, closLe: fini ? r.closLe || todayS() : null };
}
const pareil = (a, b) => { const k = new Set([...Object.keys(a), ...Object.keys(b)]); return [...k].every(x => (a[x] ?? "") === (b[x] ?? "")); };
async function garder(id, plus = {}) {
  const cur = ctx.store.get(C, id); if (!cur) return false;
  const r = { ...lire(cur), ...plus };
  if (pareil(r, cur)) return true;
  try { await ctx.store.put(C, id, r); return true; }
  catch (e) { toast("Enregistrement impossible : " + e.message); return false; }
}
const changerType = (r, type) => ({ ...r, type, ...(type === "note" ? { rappel: "aucun" } : r.type === "note" ? { rappel: "jour" } : {}), ...(type === "demande" ? { quoi: r.quoi || "dayspa", statut: r.closLe ? "validee" : ["rappeler", "attente"].includes(r.statut) ? r.statut : "rappeler" } : {}) });
/* rouvrir une demande la remet « à rappeler » */
const reouvrir = r => ({ closLe: null, ...(r.type === "demande" ? { statut: "rappeler" } : {}) });
const ecrire = (id, f, msg) => ctx.store.patch(C, id, f).then(() => msg && toast(msg)).catch(e => toast("Erreur : " + e.message));

async function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b || !root.contains(b) || b.tagName === "SELECT") return;
  const a = b.dataset.act, id = b.dataset.id, d = $("#cnDlg");
  if (a === "ntype") { st.n.type = b.dataset.k; brouillon(); drawNew(); $("#cnTxt").focus(); }
  if (a === "vue") { st.vue = b.dataset.k; draw(); }
  if (a === "filtre") { st.f = b.dataset.k; draw(); }
  if (a === "fiche") ouvrir(id);
  if (a === "clore") ecrire(id, { closLe: todayS() }, "Rangé dans les archives");
  if (a === "rouvrir") { const r = ctx.store.get(C, id); if (r) ecrire(id, reouvrir(r), "Remis dans « À suivre »"); }
  if (!fiche) return;
  const cur = ctx.store.get(C, fiche);
  if (a === "fclose") d.close();
  if (a === "ftype" && cur) drawFiche(await enregistrerEt(changerType(lire(cur), b.dataset.k)));
  if (a === "fclore" || a === "frouvrir") {
    const f = fiche; if (!cur || !await garder(f, a === "fclore" ? { closLe: todayS() } : reouvrir(cur))) return;
    fiche = null; d.close(); toast(a === "fclore" ? "Rangé dans les archives" : "Remis dans « À suivre »");
  }
  if (a === "suppr") {
    if (!efface) { efface = true; b.textContent = "Confirmer la suppression"; return; }
    const f = fiche; fiche = null; d.close();
    ctx.store.del(C, f).then(() => toast("Fiche supprimée")).catch(er => toast("Erreur : " + er.message));
  }
  if (a === "versSpa") {
    const f = fiche; if (!await garder(f)) return;
    const r = ctx.store.get(C, f); fiche = null; d.close();
    ctx.go("dayspa", { demande: { carnetId: f, f: r.f, nom: r.nom || "", email: r.email || "", tel: r.tel || "", date: r.date || "", h1: r.h1 || "", n: r.n || 0 } });
  }
}
async function enregistrerEt(r) {
  try { await ctx.store.put(C, fiche, r); } catch (e) { toast("Enregistrement impossible : " + e.message); }
  return r;
}
function onInput(e) {
  const t = e.target;
  if (t.id === "cnQ") { st.q = t.value; draw(); }
  if (t.id === "cnTxt") { st.n.texte = t.value; brouillon(); }
}
function onChange(e) {
  const t = e.target;
  if (t.dataset.act === "statut") {
    const r = ctx.store.get(C, t.dataset.id); if (!r) return;
    const x = selonStatut({ ...r, statut: t.value }, r);
    ecrire(r.id, { statut: x.statut, closLe: x.closLe }, x.closLe ? "Demande " + statutTxt(x).toLowerCase() + ", rangée dans les archives" : "");
  }
  if (t.dataset.r) {
    const box = t.closest("#cnRap,#cnFRap");
    if (t.dataset.r === "rappel") montrerRappel(box, t.value);
    if (box.id === "cnRap") { st.n[t.dataset.r] = t.value; brouillon(); }
  }
  /* Day Spa ou logement : les champs changent */
  if (t.dataset.c === "quoi" && fiche) { const cur = ctx.store.get(C, fiche); if (cur) enregistrerEt(lire(cur)).then(drawFiche); }
}
