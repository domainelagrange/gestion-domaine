/* Onglet Day Spa : reprise de « Confirmation Day Spa » + historique partagé des réservations */
import { $, esc, num, eur, todayS, dateShort, toast, uid } from "../util.js";
import { settings, saveSettings, DEFAULTS } from "../settings.js";

const C = "dayspa", DRAFT = "lagrange-dayspa-brouillon";
const NOMS = { express: "EXPRESS", relaxation: "RELAXATION", detente: "DÉTENTE", privilege: "PRIVILÈGE" };
const GRANGE = f => f === "detente" || f === "privilege";
const GUIDE = [["65–70 °C", "première expérience ou personne peu habituée"], ["80 °C", "pratique occasionnelle"], ["90 °C", "habitué du sauna"]];
const PREP_ASK = "Afin de préparer votre espace bien-être dans les meilleures conditions, pourriez-vous nous indiquer par retour de mail :";

let ctx, root, D, S, LOGO_URI = "img/logo-domaine.jpg";
const blank = () => ({ id: null, f: "detente", civ: "Madame", nom: "", email: "", tel: "", date: "", h1: "14:00", h2: "18:00", n: 2, prixManuel: "", lien: "",
  r: { M: 0, L: 0, XL: 0 }, c: { M: 0, L: 0, XL: 0 }, temp: "", ask: { r: true, c: true, t: true }, note: "", acompteRecu: false, statut: "a_confirmer" });
const getP = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split("."); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] ?? {}; a = a[k]; }); a[ks.at(-1)] = v; };
const sizes = o => ["M", "L", "XL"].filter(k => o[k] > 0).map(k => o[k] + " × " + k).join(", ");
const hfmt = t => t ? t.replace(":", "h") : "";
const dfmt = d => d ? new Date(d + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
const addMin = (t, m) => { if (!t || !(m > 0)) return ""; const [h, mi] = t.split(":").map(Number); const x = h * 60 + mi + m; return String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
const autoEnd = () => { const e = addMin(D.h1, num(S.dur[D.f])); if (e) D.h2 = e; };
const subject = () => (GRANGE(D.f) ? S.objetG : S.objetI).replace("{F}", NOMS[D.f]);
const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(D)); } catch (e) { } };

function calc(d = D) {
  const p = S.prix[d.f] || {}; let auto;
  if (p.pp != null) auto = (num(p.pp) || 0) * d.n; else auto = (num(p.base) || 0) + (num(p.supp) || 0) * Math.max(0, d.n - 2);
  const man = num(d.prixManuel), t = man != null ? man : auto, g = GRANGE(d.f), pct = num(S.pct) || 0, ac = g ? Math.round(t * pct) / 100 : 0;
  return { t, man: man != null, g, pct, ac, solde: Math.round((t - ac) * 100) / 100 };
}
function model() {
  const c = calc(), known = [], ask = [], rk = sizes(D.r), ck = sizes(D.c);
  if (D.ask.r) ask.push(["Taille des peignoirs", "M / L / XL"]); else if (rk) known.push(["Peignoirs", rk]);
  if (D.ask.c) ask.push(["Taille des chaussons", "M / L / XL"]); else if (ck) known.push(["Chaussons", ck]);
  if (!D.ask.t && D.temp) known.push(["Température du sauna", D.temp + " °C"]);
  return { c, known, ask, askT: D.ask.t, salut: (D.civ || "Madame") + (D.nom.trim() ? " " + D.nom.trim() : "") + ",",
    intro: ["Merci pour votre réservation.", "Nous nous engageons à vous offrir la meilleure expérience possible.", "Si vous avez des questions, n'hésitez pas à nous contacter."],
    formule: NOMS[D.f], date: dfmt(D.date), h1: hfmt(D.h1), h2: hfmt(D.h2),
    regl: (c.g ? "Règlement du solde sur place" : "Règlement sur place") + " en espèces, CB ou chèques ANCV.", note: D.note.trim(),
    fin: c.g ? "Nous restons à votre disposition pour toute question et vous souhaitons d'ores et déjà une agréable parenthèse de détente." : "" };
}
function toText(M) {
  const L = ["Merci pour votre réservation !", "", M.salut, "", ...M.intro, "", `Votre Day Spa formule « ${M.formule} » est prévu le`, M.date || "[date]", `de ${M.h1 || "[heure]"} à ${M.h2 || "[heure]"}`, "",
    `Nombre de participants : ${D.n}`, `Tarif : ${eur(M.c.t)}`, M.regl];
  if (M.known.length || M.ask.length || M.askT) {
    L.push("", "POUR PRÉPARER VOTRE VENUE");
    if (M.known.length) L.push("Nous avons bien noté :", ...M.known.map(([a, b]) => `${a} : ${b}`));
    if (M.ask.length || M.askT) { if (M.known.length) L.push(""); L.push(PREP_ASK, ...M.ask.map(([a, b]) => `${a} : ${b}`)); if (M.askT) L.push("Température souhaitée pour le sauna :", ...GUIDE.map(([a, b]) => `   ${a} : ${b}`)); }
  }
  if (M.c.g) L.push("", "ACOMPTE", `Afin de valider définitivement votre réservation, un acompte de ${M.c.pct} %, soit ${eur(M.c.ac)}, vous est demandé via notre lien de paiement sécurisé :`, D.lien.trim() || "[lien de paiement]", "Cet acompte est non remboursable.", `Le solde de ${eur(M.c.solde)} sera à régler sur place.`);
  if (M.note) L.push("", M.note);
  L.push(""); if (M.fin) L.push(M.fin); L.push("Au plaisir de vous accueillir au Domaine La Grange.");
  return L.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function toHtml(M, mode) {
  const B = "#a16c40", G = "Georgia,'Times New Roman',serif", LINE = "#e8d8c9";
  const ph = s => mode === "preview" ? `<span class="hole">${esc(s)}</span>` : `[${esc(s)}]`;
  const P = (s, st = "") => `<p style="margin:0 0 14px;${st}">${s}</p>`;
  const H = s => `<p style="margin:30px 0 12px;font-weight:bold;letter-spacing:1px;font-size:17px">${s}</p>`;
  const HR = `<div style="border-top:1px solid ${LINE};margin:30px auto 0;width:70%;font-size:0;line-height:0">&nbsp;</div>`;
  const kv = a => a.map(([k, v]) => `<b>${esc(k)} :</b> ${esc(v)}`).join("<br>");
  const logo = `<img src="${LOGO_URI}" alt="Domaine La Grange Ungersheim" width="280" style="display:block;margin:0 auto;width:280px;max-width:100%;height:auto;border:0">`;
  let b = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#faf5f0;border:1px solid ${LINE};border-radius:8px;margin:0 0 4px"><tr><td style="padding:20px 22px;text-align:center">`
    + P(`Votre Day Spa formule « ${esc(M.formule)} » est prévu le<br><b>${M.date ? esc(M.date) : ph("date")}</b><br><b>de ${M.h1 ? esc(M.h1) : ph("heure")} à ${M.h2 ? esc(M.h2) : ph("heure")}</b>`)
    + P(`<b>Nombre de participants :</b> ${D.n}<br><b>Tarif :</b> ${esc(eur(M.c.t))}`) + P(esc(M.regl), "margin:0;font-size:15px") + `</td></tr></table>`;
  if (M.known.length || M.ask.length || M.askT) {
    b += H("POUR PRÉPARER VOTRE VENUE");
    if (M.known.length) b += P("Nous avons bien noté :<br>" + kv(M.known));
    if (M.ask.length || M.askT) { b += P(esc(PREP_ASK)); if (M.ask.length) b += P(kv(M.ask)); if (M.askT) b += P("<b>Température souhaitée pour le sauna :</b><br>" + GUIDE.map(([a, t]) => `<b>${a}</b> : ${t}`).join("<br>")); }
  }
  if (M.c.g) {
    const l = D.lien.trim(), ok = /^https:\/\//.test(l);
    b += HR + H("ACOMPTE") + P(`Afin de valider définitivement votre réservation, un acompte de <b>${M.c.pct} %, soit ${esc(eur(M.c.ac))}</b>, vous est demandé via notre <b>lien de paiement sécurisé :</b>`);
    b += ok ? P(`<a href="${esc(l)}" style="color:${B};font-weight:bold;text-decoration:underline;word-break:break-all">${esc(l)}</a>`) : P(ph("lien de paiement"));
    b += P("<b>Cet acompte est non remboursable.</b>") + P(`Le solde de <b>${esc(eur(M.c.solde))}</b> sera à régler sur place.`);
  }
  if (M.note) b += HR + P(esc(M.note).replace(/\n/g, "<br>"), "margin-top:24px");
  b += HR; if (M.fin) b += P(esc(M.fin), "margin-top:24px");
  b += P("<b>Au plaisir de vous accueillir au Domaine La Grange.</b>", M.fin ? "" : "margin-top:24px");
  return `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #ebebed">
<tr><td style="padding:36px 32px 0;text-align:center;font-family:${G};font-size:32px;line-height:1.25;letter-spacing:1px;color:${B}">Merci pour votre réservation !</td></tr>
<tr><td style="padding:18px 32px 0"><div style="border-top:1px solid ${B};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 6px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${P(`<b style="font-size:18px">${esc(M.salut)}</b>`)}${P("<b>" + M.intro.map(esc).join("<br>") + "</b>", "margin:0")}</td></tr>
<tr><td style="padding:22px 32px 22px;text-align:center">${logo}</td></tr>
<tr><td style="padding:0 32px 30px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${b}</td></tr></table>`;
}
function missing() {
  const m = []; if (!/^\S+@\S+\.\S+$/.test(D.email.trim())) m.push("e-mail"); if (!D.nom.trim()) m.push("nom"); if (!D.date) m.push("date"); if (!D.h1 || !D.h2) m.push("horaires");
  if (GRANGE(D.f) && !/^https:\/\//.test(D.lien.trim())) m.push("lien de paiement");
  if (!D.ask.r && !sizes(D.r)) m.push("peignoirs (ou « à demander »)"); if (!D.ask.c && !sizes(D.c)) m.push("chaussons (ou « à demander »)"); if (!D.ask.t && !D.temp) m.push("température (ou « à demander »)");
  return m;
}

export default {
  mount(el, c) {
    ctx = c; root = el; S = settings().dayspa;
    try { const j = JSON.parse(localStorage.getItem(DRAFT) || "null"); D = j ? { ...blank(), ...j } : blank(); } catch (e) { D = blank(); }
    // logo intégré au mail copié (Gmail ne peut pas lire une image locale)
    fetch("img/logo-domaine.jpg").then(r => r.blob()).then(bl => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(bl); })).then(u => { LOGO_URI = u; render(); }).catch(() => { });
    el.innerHTML = `
    <div class="page-head"><div><h1>Day Spa</h1><p class="sub">Remplissez pendant l'appel : le mail de confirmation s'écrit tout seul à côté.</p></div>
      <div class="actions"><button class="btn line" data-act="reset">Nouveau client</button><button class="btn ghost" data-act="saveRes">Enregistrer la réservation</button></div></div>
    <div class="subtabs" id="dsSub"><button data-act="dsub" data-k="form" aria-current="page">Confirmation</button><button data-act="dsub" data-k="hist">Réservations</button></div>
    <div id="dsForm" class="cols" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))">
      <form class="form" id="form" autocomplete="off">
        <p class="note info" id="editing" hidden></p>
        <section class="card"><h2 style="margin-bottom:10px">Formule</h2>
          <h3 style="margin-bottom:6px">L'Inspiration · à l'heure, règlement sur place</h3>
          <div class="dcards" style="margin-bottom:12px"><label class="dcard"><input type="radio" name="f" value="express"><b>Express</b><span id="pe"></span></label><label class="dcard"><input type="radio" name="f" value="relaxation"><b>Relaxation</b><span id="pr"></span></label></div>
          <h3 style="margin-bottom:6px">La Grange · demi-journée, acompte puis solde</h3>
          <div class="dcards"><label class="dcard"><input type="radio" name="f" value="detente"><b>Détente</b><span id="pd"></span></label><label class="dcard"><input type="radio" name="f" value="privilege"><b>Privilège</b><span id="pp"></span></label></div>
        </section>
        <section class="card form"><h2>Client</h2>
          <div class="rchips">${["Madame", "Monsieur", "Madame, Monsieur"].map(v => `<label class="rchip"><input type="radio" name="civ" value="${v}">${v}</label>`).join("")}</div>
          <div class="grid3"><label class="f">Nom<input type="text" id="nom" data-k="nom"></label><label class="f">E-mail<input type="email" id="email" data-k="email" inputmode="email"></label><label class="f">Téléphone<input type="tel" id="tel" data-k="tel"></label></div>
        </section>
        <section class="card form"><h2>Date et participants</h2>
          <div class="grid3"><label class="f">Date<input type="date" id="date" data-k="date"></label><label class="f">De<input type="time" id="h1" data-k="h1" step="900"></label><label class="f">À<input type="time" id="h2" data-k="h2" step="900"></label></div>
          <div class="price">
            <div><h3 style="margin-bottom:4px">Participants</h3><div class="step"><button type="button" data-n="-1" aria-label="Un de moins">−</button><input type="number" id="n" data-k="n" min="1" max="20"><button type="button" data-n="1" aria-label="Un de plus">+</button></div></div>
            <div><h3 style="margin-bottom:4px">Tarif</h3><span class="big num" id="tot"></span> <small class="muted" id="calc"></small></div>
            <label class="f" style="flex:1 1 150px">Autre montant<input type="text" id="prixManuel" data-k="prixManuel" inputmode="decimal" placeholder="vide = calcul auto"></label>
          </div>
        </section>
        <section class="card"><h2>Peignoirs, chaussons et sauna</h2>
          <p class="muted small">Ce qui est coché « à demander » est demandé au client dans le mail. <button type="button" class="linkbtn" id="askAll">Tout demander</button></p>
          <div class="dsitem" id="itR"><div class="ih"><b>Peignoirs</b><label class="ask"><input type="checkbox" id="askR"> À demander</label></div><div class="sizes" id="szR"></div></div>
          <div class="dsitem" id="itC"><div class="ih"><b>Chaussons</b><label class="ask"><input type="checkbox" id="askC"> À demander</label></div><div class="sizes" id="szC"></div></div>
          <div class="dsitem" id="itT"><div class="ih"><b>Température du sauna</b><label class="ask"><input type="checkbox" id="askT"> À demander</label></div>
            <div class="rchips">${[65, 70, 80, 90].map(t => `<label class="rchip"><input type="radio" name="temp" value="${t}">${t} °C</label>`).join("")}<label class="rchip other" id="otherChip">Autre <input type="number" id="tempO" min="40" max="110" placeholder="75" aria-label="Autre température"> °C</label></div></div>
        </section>
        <section class="card form" id="secAc"><h2>Acompte</h2>
          <label class="f">Lien de paiement SumUp<input type="url" id="lien" data-k="lien" placeholder="https://…"></label><p class="muted small" id="acTxt" style="margin:0"></p>
          <label class="check"><input type="checkbox" id="acompteRecu"><span>Acompte reçu</span></label>
        </section>
        <section class="card form"><h2>Petit mot en plus</h2><label class="f">Ajouté avant la formule de fin (facultatif)<textarea id="note" data-k="note"></textarea></label></section>
        <details class="card" id="reglages"><summary>Réglages : tarifs, durées, objets des mails (communs à tous les postes)</summary>
          <div class="grid3">
            ${[["prix.express.pp", "Express €/pers."], ["prix.relaxation.pp", "Relaxation €/pers."], ["pct", "Acompte %"], ["prix.detente.base", "Détente pour 2"], ["prix.detente.supp", "Détente pers. supp."], ["dur.detente", "Détente (min)"],
              ["prix.privilege.base", "Privilège pour 2"], ["prix.privilege.supp", "Privilège pers. supp."], ["dur.privilege", "Privilège (min)"], ["dur.express", "Express (min)"], ["dur.relaxation", "Relaxation (min)"]].map(([k, l]) => `<label class="f">${l}<input type="text" inputmode="decimal" data-s="${k}"></label>`).join("")}
            <label class="f">Détente, début<input type="time" data-s="debut.detente"></label><label class="f">Privilège, début<input type="time" data-s="debut.privilege"></label>
          </div>
          <div class="grid2" style="margin-top:12px"><label class="f">Objet Express / Relaxation<input type="text" data-s="objetI"></label><label class="f">Objet Détente / Privilège<input type="text" data-s="objetG"></label></div>
          <label class="f" style="margin-top:12px">Compte Gmail d'envoi<input type="email" data-s="gmail"></label>
          <p class="muted small">{F} est remplacé par le nom de la formule. <button type="button" class="linkbtn" id="saveS">Enregistrer les réglages</button> · <button type="button" class="linkbtn" id="defs">Valeurs d'origine</button></p>
        </details>
      </form>
      <aside class="sec">
        <article class="letter" aria-label="Aperçu du mail">
          <div class="mhead"><div><b>À</b><span id="mTo"></span></div><div><b>Objet</b><span id="mSu"></span></div></div>
          <div class="mbody" id="mBody"></div>
        </article>
        <p class="small" id="miss" style="margin:0;font-weight:600"></p>
        <div class="actions" style="justify-content:flex-start"><a class="btn" id="gmail" href="#" target="_blank" rel="noopener">Copier et ouvrir Gmail</a><button class="btn ghost" type="button" id="copy">Copier le mail</button></div>
        <p class="muted small" style="margin:0">Dans Gmail, cliquez dans le message et faites Ctrl + V. La réservation est enregistrée automatiquement. · <a id="gmailTxt" href="#" target="_blank" rel="noopener">Version texte simple</a></p>
      </aside>
    </div>
    <div id="dsHist" hidden></div>`;
    wire(); fill(); render();
  },
  update(cols) {
    if (cols.has("*") || cols.has("config")) { S = settings().dayspa; if (!$("#reglages")?.open) fillSettings(); render(); }
    if (cols.has("*") || cols.has(C)) drawHist();
  }
};

/* ---------- formulaire ---------- */
const stepper = (g, k, v) => `<span><b>${k}</b><span class="step"><button type="button" data-g="${g}" data-z="${k}" data-d="-1" aria-label="${k} moins">−</button><input type="number" id="${g}${k}" data-g="${g}" data-z="${k}" min="0" max="20" value="${v}" aria-label="${g === "r" ? "Peignoirs" : "Chaussons"} ${k}"><button type="button" data-g="${g}" data-z="${k}" data-d="1" aria-label="${k} plus">+</button></span></span>`;
function fillSettings() { root.querySelectorAll("[data-s]").forEach(el => { el.value = getP(S, el.dataset.s) ?? ""; }); }
function fill() {
  root.querySelectorAll("[data-k]").forEach(el => { el.value = D[el.dataset.k] ?? ""; });
  root.querySelectorAll("input[name=f]").forEach(el => el.checked = el.value === D.f);
  root.querySelectorAll("input[name=civ]").forEach(el => el.checked = el.value === D.civ);
  fillSettings();
  $("#szR").innerHTML = ["M", "L", "XL"].map(k => stepper("r", k, D.r[k])).join("");
  $("#szC").innerHTML = ["M", "L", "XL"].map(k => stepper("c", k, D.c[k])).join("");
  $("#acompteRecu").checked = !!D.acompteRecu;
  syncTemp(); syncAsk();
}
function syncTemp() {
  let preset = false; root.querySelectorAll("input[name=temp]").forEach(el => { el.checked = el.value === D.temp; if (el.checked) preset = true; });
  $("#tempO").value = preset ? "" : D.temp; $("#otherChip").classList.toggle("on", !!D.temp && !preset);
}
function syncAsk() { [["R", "r"], ["C", "c"], ["T", "t"]].forEach(([I, k]) => { $("#ask" + I).checked = D.ask[k]; $("#it" + I).classList.toggle("asked", D.ask[k]); }); }
function render() {
  if (!$("#tot")) return;
  const c = calc(), pr = S.prix, e0 = x => eur(x).replace(",00", "");
  $("#pe").textContent = e0(num(pr.express.pp) || 0) + " / pers."; $("#pr").textContent = e0(num(pr.relaxation.pp) || 0) + " / pers.";
  $("#pd").textContent = e0(num(pr.detente.base) || 0) + " pour 2, +" + e0(num(pr.detente.supp) || 0);
  $("#pp").textContent = e0(num(pr.privilege.base) || 0) + " pour 2, +" + e0(num(pr.privilege.supp) || 0);
  $("#tot").textContent = eur(c.t);
  const p = pr[D.f];
  $("#calc").textContent = c.man ? "montant saisi à la main" : (p.pp != null ? `${D.n} × ${eur(num(p.pp) || 0)}` : (D.n > 2 ? `${e0(num(p.base) || 0)} + ${D.n - 2} × ${e0(num(p.supp) || 0)}` : "forfait pour 2"));
  $("#secAc").hidden = !c.g;
  $("#acTxt").textContent = c.g ? `Acompte ${c.pct} % : ${eur(c.ac)} · solde sur place : ${eur(c.solde)}. Créez le lien SumUp de ce montant puis collez-le ici.` : "";
  $("#editing").hidden = !D.id; $("#editing").textContent = D.id ? "Vous modifiez une réservation enregistrée. « Nouveau client » repart d'une fiche vide." : "";
  const M = model(), txt = toText(M), su = subject();
  $("#mTo").textContent = D.email || "—"; $("#mSu").textContent = su; $("#mBody").innerHTML = toHtml(M, "preview");
  const m = missing(); $("#miss").textContent = m.length ? "Il manque : " + m.join(", ") : "Tout est prêt."; $("#miss").style.color = m.length ? "var(--warn)" : "var(--ok)";
  const e = encodeURIComponent, base = `https://mail.google.com/mail/?view=cm&fs=1${S.gmail ? "&authuser=" + e(S.gmail) : ""}&to=${e(D.email.trim())}&su=${e(su)}`;
  $("#gmail").href = base; $("#gmailTxt").href = base + "&body=" + e(txt);
  saveDraft();
}
function wire() {
  const form = $("#form");
  form.addEventListener("input", ev => {
    const el = ev.target;
    if (el.dataset.k) { const k = el.dataset.k; D[k] = k === "n" ? Math.max(1, Math.min(20, parseInt(el.value) || 1)) : el.value; if (k === "h1") { autoEnd(); $("#h2").value = D.h2; } }
    else if (el.dataset.s) { const ref = getP(DEFAULTS.dayspa, el.dataset.s); setP(S, el.dataset.s, typeof ref === "number" ? (num(el.value) ?? el.value) : el.value); }
    else if (el.dataset.g) { D[el.dataset.g][el.dataset.z] = Math.max(0, Math.min(20, parseInt(el.value) || 0)); if (sizes(D[el.dataset.g])) D.ask[el.dataset.g] = false; syncAsk(); }
    else if (["askR", "askC", "askT"].includes(el.id)) { D.ask[el.id.slice(3).toLowerCase()] = el.checked; syncAsk(); }
    else if (el.id === "tempO") { D.temp = el.value.trim(); if (D.temp) D.ask.t = false; syncTemp(); syncAsk(); }
    else if (el.name === "temp") { D.temp = el.value; D.ask.t = false; syncTemp(); syncAsk(); }
    else if (el.name === "civ") D.civ = el.value;
    else if (el.id === "acompteRecu") D.acompteRecu = el.checked;
    else if (el.name === "f") { D.f = el.value; const d0 = S.debut[D.f]; if (d0) D.h1 = d0; autoEnd(); if (GRANGE(D.f) && D.n < 2) D.n = 2; $("#h1").value = D.h1; $("#h2").value = D.h2; $("#n").value = D.n; }
    render();
  });
  form.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.n) { D.n = Math.max(1, Math.min(20, D.n + +b.dataset.n)); $("#n").value = D.n; }
    else if (b.dataset.d && b.dataset.g) { const g = b.dataset.g, k = b.dataset.z; D[g][k] = Math.max(0, Math.min(20, D[g][k] + +b.dataset.d)); $("#" + g + k).value = D[g][k]; if (sizes(D[g])) D.ask[g] = false; syncAsk(); }
    else if (b.id === "askAll") { D.ask = { r: true, c: true, t: true }; syncAsk(); }
    else if (b.id === "saveS") { saveSettings({ dayspa: S }).then(() => toast("Réglages Day Spa enregistrés pour tous les postes")).catch(e => toast("Erreur : " + e.message)); return; }
    else if (b.id === "defs") { S = structuredClone(DEFAULTS.dayspa); fillSettings(); }
    else return;
    render();
  });
  form.addEventListener("submit", ev => ev.preventDefault());
  $("#copy").addEventListener("click", async () => { const r = await copyRich(); toast(r === true ? "Mail copié avec la mise en forme. Collez-le dans Gmail (Ctrl + V)." : r ? "Copié en texte simple" : "Copie refusée par le navigateur"); });
  $("#gmail").addEventListener("click", async () => {
    const r = await copyRich();
    if (D.email.trim() && D.date) await saveRes(true);
    toast(r === true ? "Mail copié : dans Gmail, cliquez dans le message et faites Ctrl + V." : "Copie impossible, utilisez « Version texte simple ».");
  });
  root.addEventListener("click", onClick);
}
function copySel(html) {
  const d = document.createElement("div"); d.contentEditable = "true"; d.style.cssText = "position:fixed;left:-9999px;top:0;background:#fff;color:#000"; d.innerHTML = html;
  document.body.appendChild(d); const r = document.createRange(); r.selectNodeContents(d); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  let ok = false; try { ok = document.execCommand("copy"); } catch (e) { } s.removeAllRanges(); d.remove(); return ok;
}
async function copyRich() {
  const M = model(), html = toHtml(M, "copy"), txt = toText(M);
  try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([txt], { type: "text/plain" }) })]); return true; } catch (e) { }
  if (copySel(html)) return true;
  try { await navigator.clipboard.writeText(txt); return "txt"; } catch (e) { return false; }
}

/* ---------- réservations enregistrées ---------- */
async function saveRes(silent) {
  if (!D.nom.trim() && !D.email.trim()) return toast("Indiquez au moins le nom du client.");
  const c = calc(); D.id = D.id || uid();
  const rec = { ...D, total: c.t, acompte: c.ac, solde: c.solde, mailCopieLe: silent ? new Date().toISOString() : (ctx.store.get(C, D.id)?.mailCopieLe || null), updatedAt: Date.now() };
  delete rec.id;
  try { await ctx.store.put(C, D.id, rec); if (!silent) toast("Réservation enregistrée"); render(); }
  catch (e) { toast("Enregistrement impossible : " + e.message); }
}
const HCOLS = [["date", "Date"], ["nom", "Client"], ["f", "Formule"], ["n", "Pers.", 1], ["total", "Tarif", 1], ["regl", "Acompte / règlement"], ["statut", "Statut"]];
const HSORT = {
  date: r => (r.date || "") + " " + (r.h1 || ""), nom: r => (r.nom || "").trim(), f: r => NOMS[r.f] || "", n: r => Number(r.n) || 0, total: r => Number(r.total) || 0,
  regl: r => r.importe ? (r.reglement || "") : GRANGE(r.f) ? (r.acompteRecu ? "Acompte reçu" : "Acompte attendu") : "Sur place",
  statut: r => r.statut === "annule" ? "Annulée" : r.partBon ? "Bon cadeau" : r.importe ? "Ancien tableau" : r.mailCopieLe ? "Mail envoyé" : "Mail à envoyer"
};
let hsort = null;
function drawHist() {
  const el = $("#dsHist"); if (!el) return;
  const all = ctx.store.list(C).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const t = todayS(), avenir = all.filter(r => r.date >= t && r.statut !== "annule").reverse(), passe = all.filter(r => r.date < t || r.statut === "annule");
  const row = r => `<tr class="click" data-act="open" data-id="${r.id}"><td>${dateShort(r.date)} ${esc(r.h1 || "")}</td><td>${esc(r.nom || "")}</td><td>${esc(NOMS[r.f] || "")}</td><td class="r num">${r.n}</td><td class="r num">${eur(r.total)}</td>
    <td>${r.importe ? `<span class="small" title="${esc(r.reglement || "")}">${esc((r.reglement || "").slice(0, 28))}</span>` : GRANGE(r.f) ? (r.acompteRecu ? `<span class="pill ok">Acompte reçu</span>` : `<span class="pill wait">Acompte attendu</span>`) : `<span class="pill off">Sur place</span>`}</td>
    <td>${r.statut === "annule" ? `<span class="pill bad">Annulée</span>` : r.partBon ? `<span class="pill ok" title="${esc(r.bonCode || "")}">Bon cadeau${r.partBon < r.total ? " " + eur(r.partBon) : ""}</span>` : r.importe ? `<span class="pill off">Ancien tableau</span>` : r.mailCopieLe ? `<span class="pill ok">Mail envoyé</span>` : `<span class="pill wait">Mail à envoyer</span>`}</td></tr>`;
  const table = (list, empty) => list.length ? `<div class="tablewrap"><table class="t"><thead><tr>${HCOLS.map(([k, l, r]) => `<th class="sortable${r ? " r" : ""}" data-act="hsort" data-k="${k}" aria-sort="${hsort?.k === k ? (hsort.dir > 0 ? "ascending" : "descending") : "none"}">${l}<span class="arr">${hsort?.k === k ? (hsort.dir > 0 ? " ▲" : " ▼") : ""}</span></th>`).join("")}</tr></thead><tbody>${list.map(row).join("")}</tbody></table></div>` : `<div class="card empty">${empty}</div>`;
  const tri = list => { if (!hsort) return list; const { k, dir } = hsort, f = HSORT[k], vide = v => v === "" || v == null;
    return [...list].sort((a, b) => { const x = f(a), y = f(b); if (vide(x) !== vide(y)) return vide(x) ? 1 : -1;
      return dir * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { sensitivity: "base", numeric: true })); }); };
  el.innerHTML = `<div class="sec"><h2>À venir</h2>${table(tri(avenir), "Aucune réservation à venir.")}<h2>Passées et annulées</h2>${table(tri(passe).slice(0, 600), "Rien pour l'instant.")}
    <p class="muted small">Cliquez sur une ligne pour la rouvrir dans la fiche de confirmation.</p></div>`;
}
function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act;
  if (a === "dsub") { root.querySelectorAll("#dsSub button").forEach(x => x.toggleAttribute("aria-current", x === b)); b.setAttribute("aria-current", "page"); $("#dsForm").hidden = b.dataset.k !== "form"; $("#dsHist").hidden = b.dataset.k !== "hist"; drawHist(); }
  if (a === "reset") { const f = D.f; D = blank(); D.f = f; D.h1 = S.debut[f] || ""; D.h2 = ""; autoEnd(); if (!GRANGE(f)) D.n = 1; fill(); render(); $("#nom").focus(); }
  if (a === "saveRes") saveRes(false);
  if (a === "hsort") { const k = b.dataset.k; hsort = hsort?.k === k ? { k, dir: -hsort.dir } : { k, dir: 1 }; drawHist(); }
  if (a === "open") {
    const r = ctx.store.get(C, b.dataset.id); if (!r) return;
    D = { ...blank(), ...r }; delete D.owner; fill(); render();
    root.querySelector('#dsSub [data-k="form"]').click(); window.scrollTo(0, 0);
  }
}
