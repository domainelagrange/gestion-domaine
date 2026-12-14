/* Onglet Ménage : reprise du « Carnet Ménage » (heures, validation, planning, tarifs) */
import { $, $$, esc, ymd, parseD, todayS, addDays, monthKey, monthLabel, dayLabel, dayLong, eur, hfmt, initials,
  holidayName, isWE, isSpecial, toast, download, csv, monthNav } from "../util.js";
import { settings, saveSettings, replaceSetting } from "../settings.js";
import { push } from "../push.js";

const CATS = {
  semaine: { label: "Ménage semaine", short: "Semaine" },
  repassage: { label: "Repassage", short: "Repassage" },
  weekend: { label: "Ménage WE & férié", short: "WE / férié" }
};
const TASKS = ["Ménage", "Repassage", "Ménage + repassage", "Autre"];
const H = "menage_heures", R = "menage_demandes";

let st, ctx, root;
const owner = () => ctx.store.role === "gestion";
const rate = c => Number(settings().menage.rates[c] ?? 0);
const firstOfMonth = d => new Date(d.getFullYear(), d.getMonth(), 1);

function errToast(e) { console.error(e); toast("Enregistrement impossible : " + (e.message || "réessayez")); }

export default {
  mount(el, c) {
    ctx = c; root = el;
    st = { sub: owner() ? "heures" : "saisir", month: firstOfMonth(new Date()), cal: firstOfMonth(new Date()), selDay: todayS(), open: null, confirm: null, editing: null, formCat: "semaine", prefill: null };
    el.innerHTML = `
      <div class="page-head"><div><h1>Ménage</h1><p class="sub">${owner() ? "Heures des intervenant(e)s, planning des prestations et tarifs." : "Notez vos heures et choisissez vos prestations."}</p></div></div>
      <div id="mPush"></div>
      <div class="subtabs" id="mSub"></div>
      <div id="mBody" class="sec"></div>`;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onAssign);
    $("#mPush").addEventListener("click", onPush);
    drawSub(); drawPush();
  },
  update(cols) {
    if (!root) return;
    if (cols.has("*") || cols.has(H) || cols.has(R) || cols.has("config")) refresh();
  }
};

function subs() { return owner() ? [["heures", "Heures"], ["planning", "Planning"], ["reglages", "Tarifs & logements"]] : [["saisir", "Mes heures"], ["planning", "Planning"]]; }
function drawSub() {
  $("#mSub").innerHTML = subs().map(([k, l]) => `<button data-act="sub" data-k="${k}" ${st.sub === k ? 'aria-current="page"' : ""}>${l}</button>`).join("");
  st.confirm = null;
  const b = $("#mBody");
  if (st.sub === "heures") mountOwnerHours(b);
  if (st.sub === "saisir") mountWorker(b);
  if (st.sub === "planning") mountPlanning(b);
  if (st.sub === "reglages") mountSettings(b);
  refresh();
}
function refresh() {
  if (st.sub === "heures") updOwnerHours();
  if (st.sub === "saisir") updWorker();
  if (st.sub === "planning") updPlanning();
  if (st.sub === "reglages") updSettings();
}

/* ---------- calculs ---------- */
function allHours() { return ctx.store.list(H); }
function myHours() { return allHours().filter(e => e.owner === ctx.store.user.id || (!ctx.store.shared && false)); }
function inMonth(list, d) {
  const k = monthKey(d);
  return list.filter(e => (e.date || "").startsWith(k)).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}
function sums(entries) {
  const r = { h: 0, amt: 0, pending: 0, cat: { semaine: { h: 0, amt: 0 }, repassage: { h: 0, amt: 0 }, weekend: { h: 0, amt: 0 } } };
  entries.forEach(e => {
    const h = Number(e.hours) || 0, a = h * (Number(e.rate) || rate(e.cat));
    r.h += h; r.amt += a; if (e.status !== "valide") r.pending++;
    if (r.cat[e.cat]) { r.cat[e.cat].h += h; r.cat[e.cat].amt += a; }
  });
  return r;
}
function summaryCard(sm, label) {
  const tot = sm.h || 1;
  return `<div class="card">
    <div class="total">
      <div><div class="muted small">${esc(label)}</div><div class="big num">${eur(sm.amt)}</div></div>
      <div class="num" style="text-align:right"><b>${hfmt(sm.h)}</b><div class="muted small">${sm.pending ? `${sm.pending} ligne${sm.pending > 1 ? "s" : ""} à valider` : (sm.h ? "tout est validé" : "aucune heure")}</div></div>
    </div>
    <div class="bar" aria-hidden="true">${Object.keys(CATS).map(c => `<i class="k-${c}" style="width:${(sm.cat[c].h / tot * 100).toFixed(2)}%"></i>`).join("")}</div>
    <div class="legend">${Object.keys(CATS).map(c => `<div class="k-${c}"><span class="muted"><span class="dot"></span>${CATS[c].short}</span><b class="num">${hfmt(sm.cat[c].h)}</b><span class="num muted">${eur(sm.cat[c].amt)}</span></div>`).join("")}</div>
  </div>`;
}
function entryRow(e, asOwner) {
  const r = Number(e.rate) || rate(e.cat), amt = (Number(e.hours) || 0) * r;
  const fer = holidayName(e.date);
  const sub = [CATS[e.cat]?.label, e.gite, fer].filter(Boolean).join(" · ");
  const ok = e.status === "valide", key = "h/" + e.id;
  let actions = "";
  if (asOwner) {
    actions = st.confirm === key
      ? `<button class="btn sm danger" data-act="delH" data-id="${e.id}">Supprimer ?</button><button class="btn sm ghost" data-act="cancelC">Non</button>`
      : `${ok ? `<button class="btn sm ghost" data-act="unval" data-id="${e.id}">Dévalider</button>` : `<button class="btn sm" data-act="val" data-id="${e.id}">Valider</button>`}<button class="btn sm line" data-act="askDel" data-k="${key}" aria-label="Supprimer">✕</button>`;
  } else if (!ok) {
    actions = st.confirm === key
      ? `<button class="btn sm danger" data-act="delH" data-id="${e.id}">Supprimer ?</button><button class="btn sm ghost" data-act="cancelC">Non</button>`
      : `<button class="btn sm ghost" data-act="edit" data-id="${e.id}">Modifier</button><button class="btn sm line" data-act="askDel" data-k="${key}" aria-label="Supprimer">✕</button>`;
  }
  return `<div class="item k-${esc(e.cat)}"><span class="stripe"></span>
    <div class="main"><span class="t">${dayLabel(e.date)} · <span class="num">${hfmt(e.hours)}</span></span><span class="s">${esc(sub)}${e.note ? " — " + esc(e.note) : ""}</span></div>
    <div class="side2"><b class="num">${eur(amt)}</b><span class="pill ${ok ? "ok" : "wait"}">${ok ? "Validé" : "À valider"}</span>${actions ? `<div class="actions">${actions}</div>` : ""}</div>
  </div>`;
}

/* ---------- formulaire de saisie (commun) ---------- */
function hoursForm(withPerson) {
  return `<form class="card form" id="fHours">
    ${withPerson ? `<label class="f">Intervenant(e)<input type="text" id="hWho" list="whoList" required maxlength="60" placeholder="Prénom Nom"><datalist id="whoList"></datalist></label>` : ""}
    <label class="f">Date<input type="date" id="hDate" required></label>
    <div class="f" style="display:flex;flex-direction:column;gap:6px"><span class="small" style="font-weight:600;color:var(--muted)">Type de prestation</span>
      <div class="cats" id="hCats" role="group" aria-label="Type de prestation"></div><div class="hint" id="hHint" hidden></div></div>
    <label class="f">Durée (en heures)
      <div class="stepper"><button type="button" data-act="step" data-d="-0.25" aria-label="Moins un quart d'heure">−</button><input type="number" id="hHours" inputmode="decimal" min="0.25" max="14" step="0.25" value="2" required><button type="button" data-act="step" data-d="0.25" aria-label="Plus un quart d'heure">+</button></div></label>
    <div class="grid2"><label class="f">Logement<select id="hGite"></select></label><label class="f">Remarque<input type="text" id="hNote" maxlength="120" placeholder="facultatif"></label></div>
    <div class="live"><span class="muted" id="hLiveL"></span><b class="num" id="hLive"></b></div>
    ${withPerson ? `<label class="check"><input type="checkbox" id="hValid" checked><span>Valider directement</span></label>` : ""}
    <button class="btn block" type="submit" id="hSubmit">Enregistrer</button>
    <button class="linkbtn" type="button" data-act="cancelEdit" id="hCancel" hidden>Annuler la modification</button>
  </form>`;
}
function wireForm() {
  const p = st.prefill; st.prefill = null;
  $("#hDate").value = todayS(); st.formCat = "semaine";
  if (p) { $("#hDate").value = p.date; st.formCat = p.cat || "semaine"; if (p.hours) $("#hHours").value = p.hours; if ($("#hWho") && p.who) $("#hWho").value = p.who; }
  autoCat(); drawCats(); fillGites(p?.gite); live();
  $("#hDate").addEventListener("change", () => { autoCat(); drawCats(); live(); });
  $("#hHours").addEventListener("input", live);
  $("#fHours").addEventListener("submit", saveHours);
}
function autoCat() {
  const d = $("#hDate")?.value; if (!d) return;
  if (isSpecial(d) && st.formCat === "semaine") st.formCat = "weekend";
  else if (!isSpecial(d) && st.formCat === "weekend") st.formCat = "semaine";
}
function drawCats() {
  const el = $("#hCats"); if (!el) return;
  el.innerHTML = Object.keys(CATS).map(c => `<button type="button" class="cat k-${c}" data-act="cat" data-c="${c}" aria-pressed="${st.formCat === c}"><b>${CATS[c].label}</b><span class="num">${eur(rate(c))}/h</span></button>`).join("");
  const d = $("#hDate").value, hint = $("#hHint");
  if (d && isSpecial(d) && st.formCat === "semaine") { hint.hidden = false; hint.textContent = `${holidayName(d) || "Week-end"} : le tarif week-end & férié s'applique normalement.`; }
  else if (d && !isSpecial(d) && st.formCat === "weekend") { hint.hidden = false; hint.textContent = "Ce jour n'est ni un week-end ni un jour férié."; }
  else if (d && holidayName(d)) { hint.hidden = false; hint.textContent = `Jour férié : ${holidayName(d)}.`; }
  else hint.hidden = true;
}
function giteOptions(sel, want) {
  if (!sel) return;
  const opts = [...settings().gites, "Autre"], v = want ?? sel.value;
  const html = opts.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
  if (sel.dataset.h !== html) { sel.innerHTML = html; sel.dataset.h = html; }
  if (v && opts.includes(v)) sel.value = v;
}
const fillGites = want => giteOptions($("#hGite"), want);
function live() {
  if (!$("#hLive")) return;
  const h = Number($("#hHours").value) || 0, r = rate(st.formCat);
  $("#hLiveL").textContent = `${hfmt(h)} × ${eur(r)}`; $("#hLive").textContent = eur(h * r);
}
async function saveHours(ev) {
  ev.preventDefault();
  const date = $("#hDate").value, hours = Math.round(Number($("#hHours").value) * 100) / 100;
  if (!date || !(hours > 0)) return toast("Indiquez une date et une durée.");
  const who = $("#hWho") ? $("#hWho").value.trim() : (ctx.store.user.name || ctx.store.user.email);
  if (!who) return toast("Indiquez l'intervenant(e).");
  const body = { person: who, date, cat: st.formCat, hours, rate: rate(st.formCat), gite: $("#hGite").value, note: $("#hNote").value.trim(),
    status: $("#hValid")?.checked ? "valide" : "a_valider" };
  const btn = $("#hSubmit"); btn.disabled = true;
  try {
    if (st.editing) {
      const old = ctx.store.get(H, st.editing);
      await ctx.store.put(H, st.editing, { ...old, ...body, createdAt: old?.createdAt || Date.now(), updatedAt: Date.now() });
      toast("Modification enregistrée");
    } else {
      await ctx.store.put(H, null, { ...body, createdAt: Date.now() });
      toast(`${hfmt(hours)} enregistrées pour ${who.split(" ")[0]}`);
    }
    st.editing = null; $("#hNote").value = ""; setEditMode(false);
    st.month = firstOfMonth(parseD(date)); refresh();
  } catch (e) { errToast(e); }
  btn.disabled = false;
}
function setEditMode(on) {
  $("#fTitle").textContent = on ? "Modifier une saisie" : (owner() ? "Ajouter des heures" : "Noter mes heures");
  $("#hSubmit").textContent = on ? "Enregistrer la modification" : "Enregistrer";
  $("#hCancel").hidden = !on;
}

/* ---------- GESTION : heures ---------- */
function mountOwnerHours(b) {
  b.innerHTML = `
    <div class="sec-head">${monthNav("om")}<button class="btn line sm" data-act="export">Exporter le mois (tableur)</button></div>
    <div class="cols">
      <div class="sec">
        <div id="omSum"></div>
        <h3>Par personne</h3>
        <div id="omPeople" class="sec"></div>
      </div>
      <div class="sec"><h2 id="fTitle">Ajouter des heures</h2>${hoursForm(true)}
        <p class="muted small">Les intervenant(e)s qui ont leur propre accès notent leurs heures eux-mêmes ; elles arrivent ici « à valider ».</p></div>
    </div>`;
  wireForm();
}
function people() {
  const names = new Set(allHours().map(e => e.person).filter(Boolean));
  ctx.store.members.filter(m => m.role === "intervenant").forEach(m => names.add(m.name || m.email));
  return [...names].sort((a, b) => a.localeCompare(b));
}
function updOwnerHours() {
  if (!$("#omLbl")) return;
  drawCats(); fillGites(); live();
  $("#whoList").innerHTML = people().map(n => `<option value="${esc(n)}">`).join("");
  $("#omLbl").textContent = monthLabel(st.month);
  const es = inMonth(allHours(), st.month);
  $("#omSum").innerHTML = summaryCard(sums(es), "Total du mois à payer");
  const by = {}; es.forEach(e => (by[e.person || "Sans nom"] ||= []).push(e));
  const names = Object.keys(by).sort((a, b) => a.localeCompare(b));
  if (!names.length) { $("#omPeople").innerHTML = `<div class="card empty">Aucune heure en ${monthLabel(st.month)}.</div>`; return; }
  $("#omPeople").innerHTML = names.map(n => {
    const list = by[n], sm = sums(list), open = st.open === n;
    return `<div class="person">
      <button class="head" data-act="toggleP" data-n="${esc(n)}" aria-expanded="${open}">
        <span class="avatar">${esc(initials(n))}</span>
        <span><b>${esc(n)}</b><span class="chips">${Object.keys(CATS).filter(c => sm.cat[c].h).map(c => `<span class="chip k-${c} num">${CATS[c].short} ${hfmt(sm.cat[c].h)}</span>`).join("")}</span></span>
        <span style="text-align:right"><b class="num">${eur(sm.amt)}</b><br>${sm.pending ? `<span class="pill wait">${sm.pending} à valider</span>` : `<span class="pill ok">Validé</span>`}</span>
      </button>
      ${open ? `<div class="body"><div class="list">${list.map(e => entryRow(e, true)).join("")}</div>
        ${sm.pending ? `<button class="btn ghost" data-act="valAll" data-n="${esc(n)}">Tout valider (${sm.pending})</button>` : ""}</div>` : ""}
    </div>`;
  }).join("");
}

/* ---------- INTERVENANT : mes heures ---------- */
function mountWorker(b) {
  b.innerHTML = `<div class="cols">
    <div class="sec"><h2 id="fTitle">Noter mes heures</h2>${hoursForm(false)}</div>
    <div class="sec">${monthNav("wm")}<div id="wmSum"></div><div id="wmList"></div></div></div>`;
  wireForm();
}
function updWorker() {
  if (!$("#wmLbl")) return;
  drawCats(); fillGites(); live();
  $("#wmLbl").textContent = monthLabel(st.month);
  const es = inMonth(myHours(), st.month);
  $("#wmSum").innerHTML = summaryCard(sums(es), "Mon total du mois");
  $("#wmList").innerHTML = es.length ? `<div class="list">${es.map(e => entryRow(e, false)).join("")}</div>`
    : `<div class="card empty">Aucune heure notée en ${monthLabel(st.month)}.</div>`;
}

/* ---------- PLANNING ---------- */
function mountPlanning(b) {
  b.innerHTML = `<div class="cols">
    <div class="sec">
      ${monthNav("cm")}
      <div class="cal" id="cal"></div>
      <p class="muted small" style="margin:0">○ demande ouverte · ● prestation attribuée · fond orangé : jour férié</p>
    </div>
    <div class="sec">
      <h3 id="dayTitle"></h3><div id="dayList"></div>
      ${owner() ? `<h2 style="margin-top:8px">Nouvelle demande</h2>
      <form class="card form" id="fReq">
        <div class="grid2"><label class="f">Date<input type="date" id="rDate" required></label><label class="f">Heure<input type="time" id="rTime" value="10:00"></label></div>
        <div class="grid2"><label class="f">Logement<select id="rGite"></select></label><label class="f">Prestation<select id="rTask">${TASKS.map(t => `<option>${t}</option>`).join("")}</select></label></div>
        <div class="grid2"><label class="f">Durée estimée (h)<input type="number" id="rDur" min="0.5" max="14" step="0.5" value="3"></label><label class="f">Précision<input type="text" id="rNote" maxlength="140" placeholder="ex. départ 6 pers."></label></div>
        <label class="f">Attribuer à (facultatif)<select id="rWho"></select></label>
        <button class="btn block" type="submit">Publier la demande</button>
      </form>` : `<h3>Prestations disponibles</h3><div id="openList"></div><h3>Mes prestations à venir</h3><div id="mineList"></div>`}
    </div></div>`;
  if (owner()) { $("#rDate").value = st.selDay; $("#fReq").addEventListener("submit", saveReq); }
}
function reqRow(r, showDate) {
  const me = ctx.store.user.id, mine = r.takenBy && r.takenBy === me, past = r.date < todayS(), fer = holidayName(r.date);
  const right = r.takenName ? `<span class="pill ${mine ? "ok" : "off"}">${mine ? "Pour moi" : (owner() ? esc(r.takenName) : "Prise")}</span>` : `<span class="pill open">Ouverte</span>`;
  let acts = "";
  if (owner()) {
    const key = "r/" + r.id;
    acts = st.confirm === key
      ? `<button class="btn sm danger" data-act="delReq" data-id="${r.id}">Supprimer ?</button><button class="btn sm ghost" data-act="cancelC">Non</button>`
      : `${assignSelect(r)}${r.takenName ? `<button class="btn sm ghost" data-act="release" data-id="${r.id}">Libérer</button>` : ""}<button class="btn sm line" data-act="askDel" data-k="${key}">Supprimer</button>`;
  } else {
    if (!r.takenName && !past) acts = `<button class="btn sm" data-act="take" data-id="${r.id}">Je prends</button>`;
    if (mine && !past) acts = `<button class="btn sm ghost" data-act="release" data-id="${r.id}">Me retirer</button>`;
    if (mine && r.date <= todayS()) acts = `<button class="btn sm" data-act="logReq" data-id="${r.id}">Noter mes heures</button>`;
  }
  return `<div class="req"><div class="row1"><b>${showDate ? dayLabel(r.date) + " · " : ""}${esc(r.time || "")}${fer ? ` <span class="muted small">(${esc(fer)})</span>` : ""}</b>${right}</div>
    <div class="what">${esc(r.task || "Ménage")} · ${esc(r.gite || "")}${r.dur ? ` · environ ${hfmt(r.dur)}` : ""}${r.note ? `<br>${esc(r.note)}` : ""}</div>
    ${acts ? `<div class="actions" style="justify-content:flex-start">${acts}</div>` : ""}</div>`;
}
function updPlanning() {
  if (!$("#cmLbl")) return;
  const reqs = ctx.store.list(R).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  $("#cmLbl").textContent = monthLabel(st.cal);
  const y = st.cal.getFullYear(), m = st.cal.getMonth(), first = new Date(y, m, 1), start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const byDay = {}; reqs.forEach(r => (byDay[r.date] ||= []).push(r));
  let html = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map(d => `<div class="dow">${d}</div>`).join("");
  const today = todayS();
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (i >= 35 && d.getMonth() !== m) break;
    const s = ymd(d), rs = byDay[s] || [];
    const cls = ["day", d.getMonth() !== m ? "out" : "", holidayName(s) ? "ferie" : (isWE(s) ? "we" : ""), s === today ? "today" : ""].join(" ");
    html += `<button class="${cls}" data-act="day" data-d="${s}" aria-pressed="${s === st.selDay}" aria-label="${dayLong(s)}${rs.length ? `, ${rs.length} demande(s)` : ""}"><span class="num">${d.getDate()}</span><span class="marks">${rs.slice(0, 4).map(r => `<i class="${r.takenName ? "full" : ""}"></i>`).join("")}</span></button>`;
  }
  $("#cal").innerHTML = html;
  const dl = byDay[st.selDay] || [];
  $("#dayTitle").textContent = dayLong(st.selDay) + (holidayName(st.selDay) ? " · " + holidayName(st.selDay) : "");
  $("#dayList").innerHTML = dl.length ? `<div class="list">${dl.map(r => reqRow(r, false)).join("")}</div>` : `<div class="card empty">Aucune prestation ce jour-là.</div>`;
  if (owner()) {
    giteOptions($("#rGite"));
    const w = $("#rWho"), keep = w.value;
    w.innerHTML = `<option value="">Ouverte à tous</option>` + staff().map(m => `<option value="${esc(m.user_id)}">${esc(memberName(m))}</option>`).join("");
    w.value = staff().some(m => m.user_id === keep) ? keep : "";
  }
  else {
    const t = todayS(), me = ctx.store.user.id;
    const open = reqs.filter(r => !r.takenName && r.date >= t), mine = reqs.filter(r => r.takenBy === me && r.date >= addDays(t, -7));
    $("#openList").innerHTML = open.length ? `<div class="list">${open.map(r => reqRow(r, true)).join("")}</div>` : `<div class="card empty">Aucune prestation en attente.</div>`;
    $("#mineList").innerHTML = mine.length ? `<div class="list">${mine.map(r => reqRow(r, true)).join("")}</div>` : `<div class="card empty">Choisissez une prestation avec « Je prends ».</div>`;
  }
}
async function saveReq(ev) {
  ev.preventDefault();
  const date = $("#rDate").value; if (!date) return;
  const mem = staff().find(m => m.user_id === $("#rWho").value);
  const body = { date, time: $("#rTime").value, gite: $("#rGite").value, task: $("#rTask").value, dur: Number($("#rDur").value) || null, note: $("#rNote").value.trim(),
    takenBy: mem ? mem.user_id : null, takenName: mem ? memberName(mem) : null, createdAt: Date.now() };
  try {
    await ctx.store.put(R, null, body);
    $("#rNote").value = ""; $("#rWho").value = ""; st.selDay = date; st.cal = firstOfMonth(parseD(date));
    toast("Demande publiée"); refresh();
  } catch (e) { errToast(e); }
}

/* Attribution par la gestion (même une date passée, si la prestataire a oublié de la prendre) : la prestation passe tout de suite en « attribuée » au compte choisi (qui est prévenu). */
const memberName = m => m.name || m.email;
const staff = () => ctx.store.members.filter(m => m.role === "intervenant").sort((a, b) => memberName(a).localeCompare(memberName(b)));
function assignSelect(r) {
  const list = staff(), known = list.some(m => m.user_id === r.takenBy);
  const opts = list.map(m => `<option value="${esc(m.user_id)}"${m.user_id === r.takenBy ? " selected" : ""}>${esc(memberName(m))}</option>`).join("");
  return `<select class="assign" data-assign="${r.id}" aria-label="Attribuer la prestation">
    <option value=""${r.takenName ? "" : " selected"}>${r.takenName ? (known ? "Changer de personne…" : esc(r.takenName) + " (sans compte)") : "Attribuer à…"}</option>${opts}</select>`;
}
async function onAssign(ev) {
  const sel = ev.target.closest("select[data-assign]"); if (!sel || !owner()) return;
  const m = staff().find(x => x.user_id === sel.value); if (!m) return;
  try { await ctx.store.patch(R, sel.dataset.assign, { takenBy: m.user_id, takenName: memberName(m) }); toast("Prestation attribuée à " + memberName(m)); }
  catch (e) { errToast(e); }
}

/* ---------- GESTION : tarifs & logements ---------- */
function mountSettings(b) {
  b.innerHTML = `<div class="cols">
    <div class="sec"><h2>Taux horaires</h2>
      <form class="card form" id="fRates">
        ${Object.keys(CATS).map(c => `<label class="f k-${c}"><span><span class="dot"></span>${CATS[c].label} (€ / h)</span><input type="number" id="rate_${c}" step="0.01" min="0" max="999" required></label>`).join("")}
        <label class="check"><input type="checkbox" id="ratePending"><span>Appliquer aussi aux heures notées mais <b>pas encore validées</b></span></label>
        <p class="muted small" style="margin:0">Les heures validées gardent le tarif du jour où elles ont été notées.</p>
        <button class="btn block" type="submit">Enregistrer les taux</button>
      </form></div>
    <div class="sec"><h2>Logements</h2><div id="giteList"></div>
      <form class="card form" id="fGite" style="flex-direction:row;align-items:flex-end"><label class="f" style="flex:1">Nouveau logement<input type="text" id="giteNew" maxlength="50" required></label><button class="btn" type="submit">Ajouter</button></form>
      <p class="muted small" style="margin:0">Ces logements servent dans tout le logiciel (ménage, réservations…).</p></div></div>`;
  const r = settings().menage.rates; Object.keys(CATS).forEach(c => { $("#rate_" + c).value = r[c]; });
  $("#fRates").addEventListener("submit", async ev => {
    ev.preventDefault();
    const rates = {}; Object.keys(CATS).forEach(c => rates[c] = Math.round(Number($("#rate_" + c).value) * 100) / 100);
    try {
      await saveSettings({ menage: { rates } });
      if ($("#ratePending").checked) {
        const todo = allHours().filter(e => e.status !== "valide" && rates[e.cat] != null && e.rate !== rates[e.cat]);
        for (const e of todo) await ctx.store.patch(H, e.id, { rate: rates[e.cat] });
        toast(`Taux enregistrés, ${todo.length} ligne(s) mise(s) à jour`);
      } else toast("Taux enregistrés");
    } catch (e) { errToast(e); }
  });
  $("#fGite").addEventListener("submit", async ev => {
    ev.preventDefault();
    const v = $("#giteNew").value.trim(), g = settings().gites; if (!v) return;
    if (g.includes(v)) return toast("Ce logement existe déjà");
    try { await replaceSetting("gites", [...g, v]); $("#giteNew").value = ""; toast("Logement ajouté"); } catch (e) { errToast(e); }
  });
}
function updSettings() {
  const g = settings().gites; if (!$("#giteList")) return;
  $("#giteList").innerHTML = `<div class="list">${g.map((x, i) => `<div class="item"><span class="stripe"></span><div class="main"><span class="t">${esc(x)}</span></div>
    <div class="actions">${i ? `<button class="btn sm ghost" data-act="giteUp" data-i="${i}" aria-label="Monter">↑</button>` : ""}${g.length > 1 ? `<button class="btn sm line" data-act="giteDel" data-i="${i}">Retirer</button>` : ""}</div></div>`).join("")}</div>`;
}

/* ---------- clics ---------- */
async function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act, id = b.dataset.id, S = ctx.store;
  try {
    switch (a) {
      case "sub": st.sub = b.dataset.k; drawSub(); break;
      case "mprev": case "mnext": {
        const n = a === "mprev" ? -1 : 1;
        if (b.dataset.t === "cm") st.cal = new Date(st.cal.getFullYear(), st.cal.getMonth() + n, 1);
        else st.month = new Date(st.month.getFullYear(), st.month.getMonth() + n, 1);
        refresh(); break;
      }
      case "cat": st.formCat = b.dataset.c; drawCats(); live(); break;
      case "step": { const i = $("#hHours"); i.value = Math.max(0.25, Math.min(14, (Number(i.value) || 0) + Number(b.dataset.d))); live(); break; }
      case "toggleP": st.open = st.open === b.dataset.n ? null : b.dataset.n; refresh(); break;
      case "val": await S.patch(H, id, { status: "valide" }); break;
      case "unval": await S.patch(H, id, { status: "a_valider" }); break;
      case "valAll": { const n = b.dataset.n; for (const e of inMonth(allHours(), st.month).filter(e => (e.person || "Sans nom") === n && e.status !== "valide")) await S.patch(H, e.id, { status: "valide" }); toast("Tout est validé"); break; }
      case "askDel": st.confirm = b.dataset.k; refresh(); break;
      case "cancelC": st.confirm = null; refresh(); break;
      case "delH": st.confirm = null; await S.del(H, id); toast("Ligne supprimée"); break;
      case "edit": {
        const e = S.get(H, id); if (!e) break;
        st.editing = id; $("#hDate").value = e.date; st.formCat = e.cat; $("#hHours").value = e.hours; fillGites(e.gite); $("#hNote").value = e.note || "";
        drawCats(); live(); setEditMode(true); $("#fHours").scrollIntoView({ behavior: "smooth" }); break;
      }
      case "cancelEdit": st.editing = null; $("#hNote").value = ""; setEditMode(false); break;
      case "export": exportMonth(); break;
      case "day": st.selDay = b.dataset.d; if ($("#rDate")) $("#rDate").value = st.selDay; refresh(); break;
      case "take": await S.patch(R, id, { takenBy: S.user.id, takenName: S.user.name || S.user.email }); toast("Prestation réservée pour vous"); break;
      case "release": await S.patch(R, id, { takenBy: null, takenName: null }); toast("Prestation libérée"); break;
      case "delReq": st.confirm = null; await S.del(R, id); toast("Demande supprimée"); break;
      case "logReq": { const r = S.get(R, id); st.prefill = { date: r.date, cat: isSpecial(r.date) ? "weekend" : (r.task === "Repassage" ? "repassage" : "semaine"), hours: r.dur, gite: r.gite }; st.sub = "saisir"; drawSub(); break; }
      case "giteDel": { const g = settings().gites.filter((_, i) => i !== +b.dataset.i); await replaceSetting("gites", g); break; }
      case "giteUp": { const g = [...settings().gites], i = +b.dataset.i;[g[i - 1], g[i]] = [g[i], g[i - 1]]; await replaceSetting("gites", g); break; }
    }
  } catch (e) { errToast(e); }
}
/* ---------- notifications ---------- */
const PUSH_WHAT = () => owner() ? "quand une prestation est prise ou libérée" : "dès qu'une nouvelle prestation est proposée";
async function drawPush() {
  const el = $("#mPush"); if (!el) return;
  const s = await push.state();
  let hide = false; try { hide = localStorage.getItem("lg-push-hide") === "1"; } catch (e) { }
  if (s === "unsupported" || (hide && s !== "on")) { el.innerHTML = ""; return; }
  const x = `<button class="linkbtn" data-p="hide" aria-label="Masquer">Masquer</button>`;
  el.innerHTML = s === "on"
    ? `<p class="muted small" style="margin:0">🔔 Notifications activées sur cet appareil. <button class="linkbtn" data-p="off">Les couper</button></p>`
    : s === "ios-install"
      ? `<div class="note">Pour être prévenu(e) ${PUSH_WHAT()} sur l'iPhone, ajoutez d'abord l'appli à l'écran d'accueil (Partager, puis « Sur l'écran d'accueil »), et ouvrez-la depuis l'icône. ${x}</div>`
      : s === "denied"
        ? `<div class="note">Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur pour être prévenu(e) ${PUSH_WHAT()}. ${x}</div>`
        : `<div class="card" style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 16px"><span><b>Être prévenu(e)</b> ${PUSH_WHAT()}.</span><span style="display:flex;gap:10px;align-items:center"><button class="btn sm" data-p="on">Activer les notifications</button>${x}</span></div>`;
}
async function onPush(ev) {
  const b = ev.target.closest("[data-p]"); if (!b) return;
  const a = b.dataset.p;
  if (a === "hide") { try { localStorage.setItem("lg-push-hide", "1"); } catch (e) { } return drawPush(); }
  b.disabled = true;
  try {
    if (a === "on") {
      const r = await push.enable();
      toast(r === "granted" ? "Notifications activées sur cet appareil" : r === "denied" ? "Notifications refusées. Vous pouvez les autoriser dans les réglages du navigateur." : "Notifications non activées.");
    }
    if (a === "off") { await push.disable(); toast("Notifications coupées sur cet appareil"); }
  } catch (e) { console.error(e); toast("Impossible de changer les notifications sur cet appareil."); }
  drawPush();
}

function exportMonth() {
  const es = inMonth(allHours(), st.month).sort((a, b) => (a.person || "").localeCompare(b.person || "") || a.date.localeCompare(b.date));
  if (!es.length) return toast("Aucune heure ce mois-ci");
  const rows = [["Intervenant(e)", "Date", "Prestation", "Logement", "Heures", "Taux €/h", "Montant €", "Statut", "Remarque"]];
  es.forEach(e => { const r = Number(e.rate) || rate(e.cat); rows.push([e.person, e.date, CATS[e.cat]?.label, e.gite, String(e.hours).replace(".", ","), String(r).replace(".", ","), (e.hours * r).toFixed(2).replace(".", ","), e.status === "valide" ? "Validé" : "À valider", e.note || ""]); });
  download(`menage-${monthKey(st.month)}.csv`, csv(rows), "text/csv");
}
