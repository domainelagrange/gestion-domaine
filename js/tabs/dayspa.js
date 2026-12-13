/* Onglet Day Spa : reprise de « Confirmation Day Spa » + historique partagé des réservations */
import { $, esc, num, eur, todayS, dateShort, dateFr, dayLong, ymd, isWE, holidayName, monthLabel, monthNav, toast, uid } from "../util.js";
import { settings, saveSettings, DEFAULTS } from "../settings.js";
import { CRENEAUX, NETTOYAGE, hm, mn, fin, nomChambre, SPA_INSPIRATION } from "../spa/creneaux.js";

const C = "dayspa", DRAFT = "lagrange-dayspa-brouillon";
const NOMS = { express: "EXPRESS", relaxation: "RELAXATION", detente: "DÉTENTE", privilege: "PRIVILÈGE" };
const GRANGE = f => f === "detente" || f === "privilege";
const GUIDE = [["65–70 °C", "première expérience ou personne peu habituée"], ["80 °C", "pratique occasionnelle"], ["90 °C", "habitué du sauna"]];
const PREP_ASK = "Afin de préparer votre espace bien-être dans les meilleures conditions, pourriez-vous nous indiquer par retour de mail :";

let ctx, root, D, S, LOGO_URI = "img/logo-domaine.jpg";
const blank = () => ({ id: null, f: "detente", civ: "Madame", nom: "", email: "", tel: "", date: "", h1: "14:00", h2: "18:00", n: 2, prixManuel: "", acompteManuel: "", viaBon: false, lien: "",
  r: { M: 0, L: 0, XL: 0 }, c: { M: 0, L: 0, XL: 0 }, temp: "", ask: { r: true, c: true, t: true }, note: "", acompteRecu: false, statut: "a_confirmer" });
const getP = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split("."); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] ?? {}; a = a[k]; }); a[ks.at(-1)] = v; };
/* Peignoirs : S/M ou L/XL au gîte La Grange (Détente, Privilège), M / L / XL à L'Inspiration ; chaussons : M / L / XL */
const LBL = { SM: "S/M", LXL: "L/XL", M: "M", L: "L", XL: "XL" };
const RSZ = f => GRANGE(f) ? ["SM", "LXL"] : ["M", "L", "XL"];
const sizes = o => Object.keys(LBL).filter(k => o[k] > 0).map(k => o[k] + " × " + LBL[k]).join(", ");
/* Express : serviettes seulement, pas de peignoirs ni de chaussons */
const LINGE = f => f !== "express";
const fitRobes = () => { const ok = RSZ(D.f), had = sizes(D.r || {}); D.r = Object.fromEntries(ok.map(k => [k, D.r?.[k] || 0])); if (had && !sizes(D.r)) D.ask.r = true; };
const hfmt = t => t ? t.replace(":", "h") : "";
const dfmt = d => d ? new Date(d + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "";
const addMin = (t, m) => { if (!t || !(m > 0)) return ""; const [h, mi] = t.split(":").map(Number); const x = h * 60 + mi + m; return String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
const autoEnd = () => { const e = addMin(D.h1, num(S.dur[D.f])); if (e) D.h2 = e; };
const subject = () => (GRANGE(D.f) ? S.objetG : S.objetI).replace("{F}", NOMS[D.f]);
const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(D)); } catch (e) { } };

function calc(d = D) {
  const p = S.prix[d.f] || {}; let auto;
  if (p.pp != null) auto = (num(p.pp) || 0) * d.n; else auto = (num(p.base) || 0) + (num(p.supp) || 0) * Math.max(0, d.n - 2);
  const man = num(d.prixManuel), t = man != null ? man : auto, g = GRANGE(d.f), pct = num(S.pct) || 0, acM = num(d.acompteManuel);
  const ac = g && !d.viaBon ? (acM != null ? Math.min(acM, t) : Math.round(t * pct) / 100) : 0;
  return { t, man: man != null, g, pct, ac, acMan: g && acM != null, solde: Math.round((t - ac) * 100) / 100 };
}
function model() {
  const c = calc(), known = [], ask = [], rk = sizes(D.r), ck = sizes(D.c);
  if (!LINGE(D.f)) { } else if (D.ask.r) ask.push(["Taille des peignoirs", GRANGE(D.f) ? "S/M ou L/XL" : "M / L / XL"]); else if (rk) known.push(["Peignoirs", rk]);
  if (!LINGE(D.f)) { } else if (D.ask.c) ask.push(["Taille des chaussons", "M / L / XL"]); else if (ck) known.push(["Chaussons", ck]);
  if (!D.ask.t && D.temp) known.push(D.temp === "non" ? ["Sauna", "non souhaité"] : ["Température du sauna", D.temp + " °C"]);
  return { c, known, ask, askT: D.ask.t, salut: (D.civ || "Madame") + (D.nom.trim() ? " " + D.nom.trim() : "") + ",",
    intro: ["Merci pour votre réservation.", "Nous nous engageons à vous offrir la meilleure expérience possible.", "Si vous avez des questions, n'hésitez pas à nous contacter."],
    formule: NOMS[D.f], date: dfmt(D.date), h1: hfmt(D.h1), h2: hfmt(D.h2),
    regl: D.viaBon ? "Votre Day Spa est réglé par votre bon cadeau. Merci de bien vouloir le présenter à votre arrivée." : (c.g ? "Règlement du solde sur place" : "Règlement sur place") + " en espèces, CB ou chèques ANCV.", note: D.note.trim(),
    fin: c.g ? "Nous restons à votre disposition pour toute question et vous souhaitons d'ores et déjà une agréable parenthèse de détente." : "" };
}
function toText(M) {
  const L = ["Merci pour votre réservation !", "", M.salut, "", ...M.intro, "", `Votre Day Spa formule « ${M.formule} » est prévu le`, M.date || "[date]", `de ${M.h1 || "[heure]"} à ${M.h2 || "[heure]"}`, "",
    `Nombre de participants : ${D.n}`, ...(D.viaBon ? [] : [`Tarif : ${eur(M.c.t)}`]), M.regl];
  if (M.known.length || M.ask.length || M.askT) {
    L.push("", "POUR PRÉPARER VOTRE VENUE");
    if (M.known.length) L.push("Nous avons bien noté :", ...M.known.map(([a, b]) => `${a} : ${b}`));
    if (M.ask.length || M.askT) { if (M.known.length) L.push(""); L.push(PREP_ASK, ...M.ask.map(([a, b]) => `${a} : ${b}`)); if (M.askT) L.push("Température souhaitée pour le sauna :", ...GUIDE.map(([a, b]) => `   ${a} : ${b}`)); }
  }
  if (M.c.g && !D.viaBon) L.push("", "ACOMPTE", `Afin de valider définitivement votre réservation, un acompte de ${M.c.acMan ? "" : M.c.pct + " %, soit "}${eur(M.c.ac)}, vous est demandé via notre lien de paiement sécurisé :`, D.lien.trim() || "[lien de paiement]", "Cet acompte est non remboursable.", `Le solde de ${eur(M.c.solde)} sera à régler sur place.`);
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
    + P(`<b>Nombre de participants :</b> ${D.n}${D.viaBon ? "" : `<br><b>Tarif :</b> ${esc(eur(M.c.t))}`}`) + P(esc(M.regl), "margin:0;font-size:15px") + `</td></tr></table>`;
  if (M.known.length || M.ask.length || M.askT) {
    b += H("POUR PRÉPARER VOTRE VENUE");
    if (M.known.length) b += P("Nous avons bien noté :<br>" + kv(M.known));
    if (M.ask.length || M.askT) { b += P(esc(PREP_ASK)); if (M.ask.length) b += P(kv(M.ask)); if (M.askT) b += P("<b>Température souhaitée pour le sauna :</b><br>" + GUIDE.map(([a, t]) => `<b>${a}</b> : ${t}`).join("<br>")); }
  }
  if (M.c.g && !D.viaBon) {
    const l = D.lien.trim(), ok = /^https:\/\//.test(l);
    b += HR + H("ACOMPTE") + P(`Afin de valider définitivement votre réservation, un acompte de <b>${M.c.acMan ? "" : M.c.pct + " %, soit "}${esc(eur(M.c.ac))}</b>, vous est demandé via notre <b>lien de paiement sécurisé :</b>`);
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
  if (GRANGE(D.f) && !D.viaBon && !/^https:\/\//.test(D.lien.trim())) m.push("lien de paiement");
  if (LINGE(D.f) && !D.ask.r && !sizes(D.r)) m.push("peignoirs (ou « à demander »)"); if (LINGE(D.f) && !D.ask.c && !sizes(D.c)) m.push("chaussons (ou « à demander »)"); if (!D.ask.t && !D.temp) m.push("température (ou « à demander »)");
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
      <div class="actions" id="dsActs"><button class="btn line" data-act="reset">Nouveau client</button><button class="btn ghost" data-act="saveRes">Enregistrer la réservation</button></div></div>
    <div class="subtabs" id="dsSub"><button data-act="dsub" data-k="form" aria-current="page">Nouvelle réservation</button><button data-act="dsub" data-k="hist">Réservations</button><button data-act="dsub" data-k="cal">Calendrier</button></div>
    <div id="dsForm" class="cols" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))">
      <form class="form" id="form" autocomplete="off">
        <div class="note info" id="editing" hidden style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span id="editTxt"></span><button type="button" class="btn sm line" data-act="stopEdit" style="margin-left:auto">Fermer sans enregistrer</button></div>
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
            <label class="check" style="flex-basis:100%"><input type="checkbox" id="viaBon"><span>Le client vient avec un bon cadeau : pas de montant ni d'acompte dans le mail</span></label>
          </div>
        </section>
        <section class="card"><h2 id="lingeT">Peignoirs, chaussons et sauna</h2>
          <p class="muted small">Ce qui est coché « à demander » est demandé au client dans le mail. <button type="button" class="linkbtn" id="askAll">Tout demander</button></p>
          <div class="dsitem" id="itR"><div class="ih"><b>Peignoirs</b><label class="ask"><input type="checkbox" id="askR"> À demander</label></div><div class="sizes" id="szR"></div></div>
          <div class="dsitem" id="itC"><div class="ih"><b>Chaussons</b><label class="ask"><input type="checkbox" id="askC"> À demander</label></div><div class="sizes" id="szC"></div></div>
          <div class="dsitem" id="itT"><div class="ih"><b>Température du sauna</b><label class="ask"><input type="checkbox" id="askT"> À demander</label></div>
            <div class="rchips">${[65, 70, 80, 90].map(t => `<label class="rchip"><input type="radio" name="temp" value="${t}">${t} °C</label>`).join("")}<label class="rchip"><input type="radio" name="temp" value="non">Pas de sauna</label><label class="rchip other" id="otherChip">Autre <input type="number" id="tempO" min="40" max="110" placeholder="75" aria-label="Autre température"> °C</label></div></div>
        </section>
        <section class="card form" id="secAc"><h2>Acompte</h2>
          <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)"><label class="f">Montant de l'acompte<input type="text" inputmode="decimal" id="acompteManuel" data-k="acompteManuel"></label>
          <label class="f">Lien de paiement SumUp<input type="url" id="lien" data-k="lien" placeholder="https://…"></label></div><p class="muted small" id="acTxt" style="margin:0"></p>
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
    <div id="dsHist" hidden></div>
    <div id="dsCal" hidden>
      <div class="wkbar">
        <div class="seg" role="group" aria-label="Affichage"><button type="button" data-act="calMode" data-k="sem">Semaine</button><button type="button" data-act="calMode" data-k="mois">Mois</button></div>
        <div class="mnav" id="wkNav"><button class="iconbtn" data-act="wprev" aria-label="Semaine précédente">‹</button><span class="lbl" id="wkLbl"></span><button class="iconbtn" data-act="wnext" aria-label="Semaine suivante">›</button></div>
        <button class="btn sm ghost" type="button" data-act="wtoday">Aujourd'hui</button>
        <button class="btn sm line" type="button" data-act="wlien" style="margin-left:auto">Lien de réservation (livret)</button>
      </div>
      <div id="dcWeek"></div>
      <div id="dcMonth" class="cols" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));align-items:start">
      <section class="sec">${monthNav("dc")}<div class="cal" id="dcCal" style="margin-top:10px"></div></section>
      <section class="sec"><h2 id="dcTitle"></h2><div id="dcList"></div></section></div></div>
    <dialog id="dsDlg"></dialog>`;
    wire(); fill(); render();
  },
  update(cols) {
    if (cols.has("*") || cols.has("config")) { S = settings().dayspa; if (!$("#reglages")?.open) fillSettings(); render(); }
    if (cols.has("*") || cols.has(C) || cols.has("bons") || cols.has(SC)) { drawHist(); drawCal(); if ($("#dsDlg")?.open && fiche) drawFiche(true); }
  }
};

/* ---------- formulaire ---------- */
const drawRobes = () => { $("#szR").innerHTML = RSZ(D.f).map(k => stepper("r", k, D.r[k] || 0)).join(""); };
const stepper = (g, k, v) => `<span><b>${LBL[k]}</b><span class="step"><button type="button" data-g="${g}" data-z="${k}" data-d="-1" aria-label="${LBL[k]} moins">−</button><input type="number" id="${g}${k}" data-g="${g}" data-z="${k}" min="0" max="20" value="${v}" aria-label="${g === "r" ? "Peignoirs" : "Chaussons"} ${LBL[k]}"><button type="button" data-g="${g}" data-z="${k}" data-d="1" aria-label="${LBL[k]} plus">+</button></span></span>`;
function fillSettings() { root.querySelectorAll("[data-s]").forEach(el => { el.value = getP(S, el.dataset.s) ?? ""; }); }
function fill() {
  root.querySelectorAll("[data-k]").forEach(el => { el.value = D[el.dataset.k] ?? ""; });
  root.querySelectorAll("input[name=f]").forEach(el => el.checked = el.value === D.f);
  root.querySelectorAll("input[name=civ]").forEach(el => el.checked = el.value === D.civ);
  fillSettings();
  fitRobes(); drawRobes();
  $("#viaBon").checked = !!D.viaBon;
  $("#szC").innerHTML = ["M", "L", "XL"].map(k => stepper("c", k, D.c[k])).join("");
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
  $("#secAc").hidden = !c.g || !!D.viaBon;
  const lg = LINGE(D.f); $("#itR").hidden = $("#itC").hidden = !lg; $("#lingeT").textContent = lg ? "Peignoirs, chaussons et sauna" : "Sauna (Express : serviettes fournies, pas de peignoirs ni de chaussons)";
  $("#acompteManuel").placeholder = `${c.pct} % = ${eur(Math.round(c.t * c.pct) / 100)}`;
  $("#acTxt").textContent = c.g ? `Acompte ${c.acMan ? "" : c.pct + " % "}: ${eur(c.ac)} · solde sur place : ${eur(c.solde)}. Créez le lien SumUp de ce montant puis collez-le ici.` : "";
  $("#editing").hidden = !D.id; $("#editTxt").textContent = D.id ? `Vous modifiez la réservation de ${D.nom || "ce client"}. Enregistrez pour garder les changements.` : "";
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
    else if (el.id === "viaBon") D.viaBon = el.checked;
    else if (el.name === "f") { D.f = el.value; fitRobes(); drawRobes(); syncAsk(); const d0 = S.debut[D.f]; if (d0) D.h1 = d0; autoEnd(); if (GRANGE(D.f) && D.n < 2) D.n = 2; $("#h1").value = D.h1; $("#h2").value = D.h2; $("#n").value = D.n; }
    render();
  });
  form.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.n) { D.n = Math.max(1, Math.min(20, D.n + +b.dataset.n)); $("#n").value = D.n; }
    else if (b.dataset.d && b.dataset.g) { const g = b.dataset.g, k = b.dataset.z; D[g][k] = Math.max(0, Math.min(20, (D[g][k] || 0) + +b.dataset.d)); $("#" + g + k).value = D[g][k]; if (sizes(D[g])) D.ask[g] = false; syncAsk(); }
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
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;
const MODES = ["SumUp (lien)", "CB", "Espèces", "Chèque", "Chèque ANCV", "Virement", "Bon cadeau"];
const LIEU = f => GRANGE(f) ? "gîte La Grange" : "L'Inspiration";
const pays = r => r.paiements || [];
const paye = r => r2(pays(r).reduce((a, p) => a + (Number(p.montant) || 0), 0));
const payeHorsBon = r => r2(pays(r).reduce((a, p) => a + (p.bonCode ? 0 : Number(p.montant) || 0), 0));
/* État du paiement d'une réservation : ancien tableau, payé, acompte attendu, reste à payer */
function etat(r) {
  const total = Number(r.total) || 0, ac = Number(r.acompte) || 0, g = GRANGE(r.f);
  if (r.importe && !pays(r).length) return { old: true, total, ac, recu: total, reste: 0 };
  const recu = r2(paye(r) + (!pays(r).length && r.acompteRecu ? ac : 0)), reste = r2(total - recu);
  return { total, ac, recu, reste, acOk: !g || recu >= ac - 0.005, bon: pays(r).some(p => p.bonCode) };
}
function pillPay(r) {
  if (r.statut === "annule") { const p = payeHorsBon(r); return p ? `<span class="pill ${r.acompteGarde !== false ? "off" : "bad"}">${r.acompteGarde !== false ? "Acompte gardé " + eur(p) : "À rembourser " + eur(p)}</span>` : ""; }
  const e = etat(r), futur = (r.date || "") > todayS();
  if (e.old) return `<span class="small" title="${esc(r.reglement || "")}">${esc((r.reglement || "").slice(0, 28))}</span>`;
  if (e.reste <= 0.005) return `<span class="pill ok">Payé${e.bon ? " (bon)" : ""}</span>`;
  if (!e.acOk && futur) return `<span class="pill wait">Acompte attendu ${eur(r2(e.ac - e.recu))}</span>`;
  return futur ? `<span class="pill off">Reste ${eur(e.reste)} sur place</span>` : `<span class="pill wait">Reste ${eur(e.reste)} à noter</span>`;
}
const pillStatut = r => r.statut === "annule" ? `<span class="pill bad">Annulée</span>` : r.importe ? `<span class="pill off">Ancien tableau</span>` : r.mailCopieLe ? `<span class="pill ok">Mail envoyé</span>` : `<span class="pill wait">Mail à envoyer</span>`;

async function saveRes(silent) {
  if (!D.nom.trim() && !D.email.trim()) return toast("Indiquez au moins le nom du client.");
  const c = calc(), editing = !!D.id; D.id = D.id || uid();
  const cur = ctx.store.get(C, D.id) || {};
  const rec = { ...cur, ...D, total: c.t, acompte: c.ac, solde: c.solde, mailCopieLe: silent ? new Date().toISOString() : (cur.mailCopieLe || null), updatedAt: Date.now() };
  // paiements, statut et annulation se gèrent dans la fiche : on garde ceux enregistrés
  for (const k of ["paiements", "statut", "acompteGarde", "acompteRecu", "importe", "reglement", "partBon", "bonCode"]) { if (k in cur) rec[k] = cur[k]; else delete rec[k]; }
  if (!rec.statut) rec.statut = "a_confirmer";
  delete rec.id; delete rec.owner;
  if (pays(rec).length) rec.acompteRecu = etat(rec).acOk;
  try {
    await ctx.store.put(C, D.id, rec);
    if (!silent) {
      toast("Réservation enregistrée");
      const id = D.id; if (editing) { newClient(); showSub("hist"); openFiche(id); } else render();
    } else render();
  } catch (e) { toast("Enregistrement impossible : " + e.message); }
}
function newClient() { const f = D.f; D = blank(); D.f = f; D.h1 = S.debut[f] || ""; D.h2 = ""; autoEnd(); if (!GRANGE(f)) D.n = 1; fill(); render(); }
function showSub(k) {
  root.querySelectorAll("#dsSub button").forEach(x => x.toggleAttribute("aria-current", x.dataset.k === k));
  root.querySelector(`#dsSub [data-k="${k}"]`)?.setAttribute("aria-current", "page");
  $("#dsForm").hidden = k !== "form"; $("#dsHist").hidden = k !== "hist"; $("#dsCal").hidden = k !== "cal"; $("#dsActs").hidden = k !== "form";
  if (k === "hist") drawHist(); if (k === "cal") drawCal();
}

const HCOLS = [["date", "Date"], ["nom", "Client"], ["f", "Formule"], ["n", "Pers.", 1], ["total", "Tarif", 1], ["regl", "Paiement"], ["statut", "Statut"]];
const HSORT = {
  date: r => (r.date || "") + " " + (r.h1 || ""), nom: r => (r.nom || "").trim(), f: r => NOMS[r.f] || "", n: r => Number(r.n) || 0, total: r => Number(r.total) || 0,
  regl: r => r.statut === "annule" ? -1 : etat(r).old ? 0 : etat(r).reste,
  statut: r => r.statut === "annule" ? "Annulée" : r.importe ? "Ancien tableau" : r.mailCopieLe ? "Mail envoyé" : "Mail à envoyer"
};
let hsort = null;
function drawHist() {
  const el = $("#dsHist"); if (!el || el.hidden) return;
  const all = ctx.store.list(C).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const t = todayS(), avenir = all.filter(r => r.date >= t && r.statut !== "annule").reverse(), passe = all.filter(r => r.date < t || r.statut === "annule");
  const aNoter = passe.filter(r => r.statut !== "annule" && !etat(r).old && etat(r).reste > 0.005);
  const row = r => `<tr class="click" data-act="open" data-id="${r.id}"><td>${dateShort(r.date)} ${esc(r.h1 || "")}</td><td>${esc(r.nom || "")}</td><td>${esc(NOMS[r.f] || "")}</td><td class="r num">${r.n}</td><td class="r num">${eur(r.total)}</td>
    <td>${pillPay(r)}</td><td>${pillStatut(r)}</td></tr>`;
  const table = (list, empty) => list.length ? `<div class="tablewrap"><table class="t"><thead><tr>${HCOLS.map(([k, l, r]) => `<th class="sortable${r ? " r" : ""}" data-act="hsort" data-k="${k}" aria-sort="${hsort?.k === k ? (hsort.dir > 0 ? "ascending" : "descending") : "none"}">${l}<span class="arr">${hsort?.k === k ? (hsort.dir > 0 ? " ▲" : " ▼") : ""}</span></th>`).join("")}</tr></thead><tbody>${list.map(row).join("")}</tbody></table></div>` : `<div class="card empty">${empty}</div>`;
  const tri = list => { if (!hsort) return list; const { k, dir } = hsort, f = HSORT[k], vide = v => v === "" || v == null;
    return [...list].sort((a, b) => { const x = f(a), y = f(b); if (vide(x) !== vide(y)) return vide(x) ? 1 : -1;
      return dir * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { sensitivity: "base", numeric: true })); }); };
  el.innerHTML = `<div class="sec">${aNoter.length ? `<p class="note">${aNoter.length} Day Spa passé${aNoter.length > 1 ? "s ont" : " a"} encore un reste à payer : ouvrez-le${aNoter.length > 1 ? "s" : ""} pour noter le paiement.</p>` : ""}
    <h2>À venir</h2>${table(tri(avenir), "Aucune réservation à venir.")}<h2>Passées et annulées</h2>${table(tri(passe).slice(0, 600), "Rien pour l'instant.")}
    <p class="muted small">Cliquez sur une ligne pour ouvrir la fiche : paiements, modification, annulation.</p></div>`;
}

/* ---------- calendrier ---------- */
let calM = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(), calDay = todayS();
let calMode = (() => { try { return localStorage.getItem("lagrange-dayspa-cal") || "sem"; } catch (e) { return "sem"; } })();
const lundi = s => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
const plusJ = (s, n) => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() + n); return ymd(d); };
let wk = lundi(todayS());
function drawCal() {
  const el = $("#dsCal"); if (!el || el.hidden) return;
  el.querySelectorAll("[data-act=calMode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === calMode));
  $("#wkNav").hidden = calMode !== "sem"; el.querySelector("[data-act=wtoday]").hidden = calMode !== "sem";
  $("#dcWeek").hidden = calMode !== "sem"; $("#dcMonth").hidden = calMode === "sem";
  if (calMode === "sem") return drawWeek();
  $("#dcLbl").textContent = monthLabel(calM);
  const by = {}; ctx.store.list(C).filter(r => r.statut !== "annule" && r.date).forEach(r => (by[r.date] ||= []).push(r));
  Object.values(by).forEach(l => l.sort((a, b) => (a.h1 || "").localeCompare(b.h1 || "")));
  const y = calM.getFullYear(), m = calM.getMonth(), first = new Date(y, m, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  let h = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map(d => `<div class="dow">${d}</div>`).join(""); const t = todayS();
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); if (i >= 35 && d.getMonth() !== m) break;
    const s = ymd(d), rs = by[s] || [];
    const cls = ["day", d.getMonth() !== m ? "out" : "", holidayName(s) ? "ferie" : (isWE(s) ? "we" : ""), s === t ? "today" : ""].join(" ");
    h += `<button class="${cls}" data-act="cday" data-d="${s}" aria-pressed="${s === calDay}" aria-label="${dayLong(s)}${rs.length ? `, ${rs.length} Day Spa` : ""}"><span class="num">${d.getDate()}</span><span class="marks">${rs.slice(0, 4).map(r => `<i class="${GRANGE(r.f) ? "full" : ""}"></i>`).join("")}</span></button>`;
  }
  $("#dcCal").innerHTML = h;
  const dl = by[calDay] || [];
  $("#dcTitle").textContent = dayLong(calDay) + (holidayName(calDay) ? " · " + holidayName(calDay) : "");
  $("#dcList").innerHTML = (dl.length ? `<div class="list">${dl.map(r => `<div class="item click" data-act="open" data-id="${r.id}" style="cursor:pointer"><span class="stripe" style="--cc:${GRANGE(r.f) ? "var(--accent)" : "var(--line)"}"></span>
      <div class="main"><span class="t">${esc(hfmt(r.h1))}${r.h2 ? "–" + esc(hfmt(r.h2)) : ""} · ${esc(NOMS[r.f] || "")} · ${esc(r.nom || "")}</span><span class="s">${r.n} pers. · ${LIEU(r.f)} · ${eur(r.total)}</span></div>
      <div class="side2">${pillPay(r)}</div></div>`).join("")}</div>` : `<div class="card empty">Aucun Day Spa ce jour-là.</div>`)
    + `<p class="muted small">Point plein : Détente ou Privilège (gîte La Grange). Point vide : Express ou Relaxation (L'Inspiration).</p>`;
}

/* ---------- semaine, façon agenda : Day Spa + réservations de l'espace détente par les clients des chambres ---------- */
const SC = "spa_creneaux", H0 = 8 * 60, H1 = 25 * 60, PXH = 46;   // de 8 h à 1 h du matin, 46 px par heure
const LIEN_LIVRET = "https://domainelagrange.github.io/gestion-domaine/espace-detente.html";
const yPx = m => (Math.max(H0, Math.min(H1, m)) - H0) / 60 * PXH;
/* événements d'une journée : { s, e, k (gr|in|cl|fe|libre), id, t, st } */
function evJour(d) {
  const ev = [];
  ctx.store.list(C).filter(r => r.date === d && r.statut !== "annule" && r.h1).forEach(r => {
    const s = mn(r.h1), e = fin(r.h1, r.h2, num(S.dur[r.f]) || 60);
    ev.push({ s, e, k: GRANGE(r.f) ? "gr" : "in", id: r.id, act: "open", t: (NOMS[r.f] || "Day Spa").charAt(0) + (NOMS[r.f] || "Day Spa").slice(1).toLowerCase(), st: [r.nom, r.n ? r.n + " pers." : ""].filter(Boolean).join(" · "), net: SPA_INSPIRATION(r.f) });
  });
  ctx.store.list(SC).filter(r => r.date === d && r.statut !== "annule" && r.h1).forEach(r => {
    const s = mn(r.h1), e = fin(r.h1, r.h2, 60);
    if (r.type === "ferme") ev.push({ s, e, k: "fe", id: r.id, act: "wkferme", t: "Fermé", st: r.note || "" });
    else ev.push({ s, e, k: "cl" + (r.vuLe ? "" : " nouveau"), id: r.id, act: "wkres", t: `${r.vuLe ? "" : "Nouveau · "}${nomChambre(r.ch)}`, st: [r.nom, r.n + " pers.", r.duree === 150 ? "2 h 30" : r.demande150 ? "demande 2 h 30" : ""].filter(Boolean).join(" · "), net: true });
  });
  /* créneaux encore libres pour les clients (cliquer pour fermer) */
  const now = new Date(), occ = ev.filter(x => x.k !== "gr");
  CRENEAUX.forEach(s => {
    const e = s + 60, quand = new Date(d + "T00:00"); quand.setMinutes(s);
    if (quand < now) return;
    if (occ.some(o => { const b = o.net ? NETTOYAGE : 0; return s < o.e + b && o.s < e + b; })) return;
    ev.push({ s, e, k: "libre", t: "Libre", h: hm(s), d });
  });
  /* colonnes côte à côte quand des événements se chevauchent */
  /* les créneaux libres restent à droite d'un Day Spa du gîte La Grange (autre lieu), sans le rétrécir */
  const vrais = ev.filter(x => x.k !== "libre"), GR = 62;
  ev.filter(x => x.k === "libre").forEach(x => { x.c = 0; x.nc = 1; if (vrais.some(o => o.k === "gr" && x.s < o.e && o.s < x.e)) x.l = [GR, 100 - GR]; });
  vrais.sort((a, b) => a.s - b.s || b.e - a.e);
  let grp = [], end = -1;
  const flush = () => { const cols = []; grp.forEach(x => { let c = cols.findIndex(ce => ce <= x.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = x.e; x.c = c; }); grp.forEach(x => x.nc = cols.length); grp = []; };
  vrais.forEach(x => { if (x.s >= end) { flush(); end = x.e; } else end = Math.max(end, x.e); grp.push(x); }); flush();
  vrais.forEach(x => { if (x.k === "gr" && x.nc === 1) x.l = [0, GR]; });
  return ev;
}
function drawWeek() {
  const jours = Array.from({ length: 7 }, (_, i) => plusJ(wk, i)), t = todayS();
  const fmt = s => new Date(s + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  $("#wkLbl").textContent = `${fmt(jours[0])} – ${fmt(jours[6])} ${jours[6].slice(0, 4)}`;
  const heures = Array.from({ length: (H1 - H0) / 60 }, (_, i) => H0 + i * 60);
  const col = d => {
    const ev = evJour(d);
    return `<div class="wkcol${d === t ? " today" : ""}${isWE(d) ? " we" : ""}" style="height:${(H1 - H0) / 60 * PXH}px">
      ${heures.map(h => `<i class="hl" style="top:${yPx(h)}px"></i>`).join("")}
      ${d === t ? (m => m >= H0 && m <= H1 ? `<i class="now" style="top:${yPx(m)}px"></i>` : "")(new Date().getHours() * 60 + new Date().getMinutes()) : ""}
      ${ev.map(x => { const top = yPx(x.s), h = Math.max(18, yPx(x.e) - top - 2), [l, w] = x.l || [x.c * 100 / x.nc, 100 / x.nc];
        const pos = `top:${top}px;height:${h}px;left:calc(${l}% + 2px);width:calc(${w}% - 4px)`;
        const hh = `${hfmt(hm(x.s))}–${hfmt(hm(x.e))}`;
        if (x.k === "libre") return `<button type="button" class="wkev libre" style="${pos}" data-act="wkfree" data-d="${x.d}" data-h="${x.h}" title="Créneau libre ${hh} : cliquer pour le fermer"><span>${hh}</span></button>`;
        return `<button type="button" class="wkev ${x.k}" style="${pos}" data-act="${x.act}" data-id="${esc(x.id)}" title="${esc(`${hh} · ${x.t}${x.st ? " · " + x.st : ""}`)}"><b>${esc(x.t)}</b><span>${hh}</span>${x.st ? `<span>${esc(x.st)}</span>` : ""}</button>`;
      }).join("")}
    </div>`;
  };
  const tete = d => { const x = new Date(d + "T12:00"), fj = ctx.store.list(SC).find(r => r.date === d && r.type === "ferme" && r.statut !== "annule" && r.jour);
    return `<div class="wkhead${d === t ? " today" : ""}"><span class="w">${x.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span> <b>${x.getDate()}</b>${holidayName(d) ? `<span class="fer">${esc(holidayName(d))}</span>` : ""}
      ${d >= t ? `<button type="button" class="linkbtn wkday" data-act="${fj ? "wkferme" : "wkfermeJour"}" ${fj ? `data-id="${esc(fj.id)}"` : `data-d="${d}"`}>${fj ? "Rouvrir la journée" : "Fermer la journée"}</button>` : ""}</div>`; };
  const nouv = ctx.store.list(SC).filter(r => r.type === "client" && r.statut !== "annule" && !r.vuLe && r.date >= t).sort((a, b) => (a.date + a.h1).localeCompare(b.date + b.h1));
  $("#dcWeek").innerHTML = (nouv.length ? `<div class="note info wknew"><b>${nouv.length} nouvelle${nouv.length > 1 ? "s" : ""} réservation${nouv.length > 1 ? "s" : ""} de l'espace détente</b> : ${nouv.map(r => `<button type="button" class="linkbtn" data-act="wkres" data-id="${esc(r.id)}">${esc(dayLong(r.date))} ${esc(hfmt(r.h1))} · ${esc(nomChambre(r.ch))} · ${esc(r.nom)}${r.demande150 && r.duree !== 150 ? " (demande 2 h 30)" : ""}</button>`).join(" · ")}</div>` : "") + `<div class="wkwrap"><div class="wk">
      <div class="wkcorner"></div>${jours.map(tete).join("")}
      <div class="wktimes" style="height:${(H1 - H0) / 60 * PXH}px">${heures.map(h => `<span style="top:${yPx(h)}px">${h % 1440 / 60 % 24} h</span>`).join("")}</div>
      ${jours.map(col).join("")}
    </div></div>
    <p class="wkleg muted small"><span><i class="gr"></i>Day Spa gîte La Grange</span><span><i class="in"></i>Day Spa L'Inspiration</span><span><i class="cl"></i>Clients des chambres</span><span><i class="fe"></i>Fermé</span><span><i class="libre"></i>Créneau libre (cliquer pour le fermer)</span></p>`;
}
function dlgSimple(titre, corps, actions) {
  fiche = null; const d = $("#dsDlg");
  d.innerHTML = `<div class="dh"><h2>${titre}</h2><button class="iconbtn" type="button" data-act="fclose" aria-label="Fermer">✕</button></div>
    <div class="db form">${corps}</div><div class="df">${actions}<button class="btn" type="button" data-act="fclose">Fermer</button></div>`;
  if (!d.open) d.showModal();
}
const TEMP = r => r.temp === "non" ? "pas de sauna" : r.temp ? r.temp + " °C" : "—";
function ouvrirResa(id, conf) {
  const r = ctx.store.get(SC, id); if (!r) return;
  if (!r.vuLe) ctx.store.patch(SC, id, { vuLe: new Date().toISOString().slice(0, 16) }).catch(() => { });
  dlgSimple(`${esc(r.nom || "Réservation")} <span class="muted small" style="font-weight:500">Espace détente</span>`,
    `${r.statut === "annule" ? `<p class="note">Réservation annulée${r.annulePar === "client" ? " par le client" : ""}.</p>` : ""}
    <dl class="kv">
      <dt>Date</dt><dd>${esc(dateFr(r.date))} · ${esc(hfmt(r.h1))}–${esc(hfmt(r.h2))}${r.duree === 150 ? " (2 h 30)" : ""}</dd>
      ${r.demande150 && r.duree !== 150 ? `<dt>Demande</dt><dd><b>souhaite 2 h 30</b> (selon disponibilité, ${eur(20 * r.n)} de supplément)</dd>` : ""}
      <dt>Chambre</dt><dd>${esc(nomChambre(r.ch))} · ${r.n} pers.</dd>
      <dt>Contact</dt><dd>${esc([r.email, r.tel].filter(Boolean).join(" · "))}</dd>
      <dt>Sauna</dt><dd>${esc(TEMP(r))}</dd>
      ${r.supp ? `<dt>Supplément</dt><dd>${eur(r.supp)} à régler sur place</dd>` : ""}
      ${r.note ? `<dt>Petit mot</dt><dd>${esc(r.note)}</dd>` : ""}
      <dt>Mails</dt><dd>${[r.mailConfLe && "confirmation envoyée", r.mailModifLe && "modification envoyée", r.rappelLe && "rappel envoyé", r.mailAnnulLe && "annulation envoyée"].filter(Boolean).join(" · ") || "aucun pour l'instant"}</dd>
      <dt>Réservé le</dt><dd>${r.creeLe ? esc(dateShort(r.creeLe.slice(0, 10)) + " à " + hfmt(r.creeLe.slice(11, 16))) : "—"}${r.lang && r.lang !== "fr" ? ` · page en ${r.lang === "de" ? "allemand" : "anglais"}` : ""}</dd>
    </dl>`,
    r.statut === "annule" ? `<button class="btn danger" type="button" data-act="wkdel" data-id="${esc(id)}" style="margin-right:auto">${conf ? "Confirmer la suppression" : "Supprimer"}</button>`
      : `<button class="btn danger" type="button" data-act="wkann" data-id="${esc(id)}" style="margin-right:auto">${conf ? "Confirmer l'annulation" : "Annuler la réservation"}</button>`
        + (r.duree === 150 ? `<button class="btn ghost" type="button" data-act="wk60" data-id="${esc(id)}">Repasser à 1 h</button>` : `<button class="btn ghost" type="button" data-act="wk150" data-id="${esc(id)}">Passer en 2 h 30</button>`));
  $("#dsDlg").dataset.conf = conf ? id : "";
}
async function fermer(d, h1, h2, jour) {
  try { await ctx.store.put(SC, "sf-" + uid(), { type: "ferme", date: d, h1, h2, jour: !!jour, statut: "ok", creeLe: new Date().toISOString().slice(0, 16) }); toast(jour ? "Journée fermée aux réservations" : "Créneau fermé"); }
  catch (e) { toast("Erreur : " + e.message); }
}

/* ---------- fiche d'une réservation ---------- */
let fiche = null, confirmAnn = false;
const bonUsed = b => (b.utilisations || []).reduce((a, u) => a + (Number(u.montant) || 0), 0);
const bonReste = b => b.type === "montant" ? r2((Number(b.montant) || 0) - bonUsed(b)) : null;
const bonOk = b => b.statut !== "annule" && b.statut !== "utilise" && (b.type !== "montant" || bonReste(b) > 0.005);
const bonNom = b => `${b.code} · ${b.type === "montant" ? `carte ${eur(b.montant)} (reste ${eur(bonReste(b))})` : esc(b.prestation || "prestation")}${b.pour ? " · pour " + esc(b.pour) : ""}${b.paiement === "Offert" ? " · offert" : ""}`;
function openFiche(id) { fiche = id; confirmAnn = false; drawFiche(false); }
function drawFiche(keep) {
  const r = ctx.store.get(C, fiche), d = $("#dsDlg"); if (!r) { if (d.open) d.close(); return; }
  const ae = document.activeElement; if (keep && /^(INPUT|SELECT)$/.test(ae?.tagName || "") && d.querySelector("#payForm")?.contains(ae)) return;
  const e = etat(r), ann = r.statut === "annule", g = GRANGE(r.f);
  const sz = (ask, o) => ask ? "à demander" : (sizes(o || {}) || "—");
  const bons = ctx.store.list("bons").filter(bonOk).sort((a, b) => String(a.code).localeCompare(String(b.code)));
  d.innerHTML = `<div class="dh"><h2>${esc([r.civ, r.nom].filter(Boolean).join(" ") || "Réservation")} <span class="muted small" style="font-weight:500">Day Spa ${esc(NOMS[r.f] || "")}</span></h2><button class="iconbtn" type="button" data-act="fclose" aria-label="Fermer">✕</button></div>
    <div class="db form">
      ${ann ? `<p class="note">Réservation annulée.</p>` : ""}
      <dl class="kv">
        <dt>Date</dt><dd>${r.date ? esc(dateFr(r.date)) : "—"}${r.h1 ? ` · ${esc(hfmt(r.h1))}${r.h2 ? "–" + esc(hfmt(r.h2)) : ""}` : ""}</dd>
        <dt>Formule</dt><dd>${esc(NOMS[r.f] || "")} · ${LIEU(r.f)} · ${r.n} pers.</dd>
        <dt>Contact</dt><dd>${esc([r.email, r.tel].filter(Boolean).join(" · ") || "—")}</dd>
        <dt>Tarif</dt><dd class="num">${eur(e.total)}${r.viaBon ? " · vient avec un bon cadeau (à noter dans les paiements)" : g && !e.old ? ` · acompte ${eur(e.ac)}` : ""}</dd>
        ${r.importe ? `<dt>Règlement noté</dt><dd>${esc(r.reglement || "—")}</dd>` : `
        ${LINGE(r.f) ? `<dt>Peignoirs</dt><dd>${sz(r.ask?.r, r.r)}</dd><dt>Chaussons</dt><dd>${sz(r.ask?.c, r.c)}</dd>` : `<dt>Linge</dt><dd>serviettes seulement</dd>`}<dt>Sauna</dt><dd>${r.ask?.t ? "à demander" : r.temp === "non" ? "pas de sauna" : r.temp ? esc(r.temp) + " °C" : "—"}</dd>
        <dt>Mail</dt><dd>${r.mailCopieLe ? "copié le " + dateShort(r.mailCopieLe.slice(0, 10)) : "pas encore envoyé"}</dd>`}
        ${r.note ? `<dt>Petit mot</dt><dd>${esc(r.note)}</dd>` : ""}
      </dl>
      <h3 style="margin:6px 0 0">Paiements</h3>
      ${e.old ? `<p class="muted small" style="margin:0">Réservation reprise de l'ancien tableau : considérée comme réglée.</p>` : `
      <p style="margin:0" class="num">Reçu <b>${eur(e.recu)}</b> sur ${eur(e.total)} · ${e.reste > 0.005 ? `reste <b>${eur(e.reste)}</b>` : e.reste < -0.005 ? `<b>trop perçu ${eur(-e.reste)}</b>` : "<b>tout est payé</b>"}</p>`}
      ${!pays(r).length && r.acompteRecu && !e.old ? `<p class="muted small" style="margin:0">Acompte coché « reçu » avant cette version, sans moyen de paiement.</p>` : ""}
      ${pays(r).length ? `<div class="tablewrap"><table class="t"><tbody>${pays(r).map(p => `<tr><td>${dateShort(p.date)}</td><td>${esc(p.mode)}${p.bonCode ? ` · ${esc(p.bonCode)}` : ""}${p.quoi ? ` <span class="muted small">${esc(p.quoi)}</span>` : ""}</td><td class="r num">${eur(p.montant)}</td><td class="r"><button class="btn sm line" type="button" data-act="delPay" data-p="${p.id}" aria-label="Retirer ce paiement">✕</button></td></tr>`).join("")}</tbody></table></div>` : ""}
      ${ann ? (pays(r).some(p => p.bonCode) ? `<p class="muted small" style="margin:0">Pour rendre un bon cadeau de nouveau utilisable, retirez son paiement avec ✕.</p>` : "") + (payeHorsBon(r) ? `<label class="check"><input type="checkbox" id="acGarde" ${r.acompteGarde !== false ? "checked" : ""}> Acompte gardé (non remboursé) : compté dans le CA</label>` : "") : e.old && !pays(r).length ? "" : `
      <form class="card form" id="payForm" style="padding:14px;background:var(--sunk)">
        ${g && !e.acOk && !pays(r).length ? `<div><button type="button" class="btn sm" data-act="acSumup">Acompte reçu par SumUp : ${eur(r2(e.ac - e.recu))}</button></div>` : ""}
        <div class="grid3">
          <label class="f">Date<input type="date" id="pDate" value="${todayS()}"></label>
          <label class="f">Moyen de paiement<select id="pMode">${MODES.map(m => `<option>${m}</option>`).join("")}</select></label>
          <label class="f">Montant (€)<input type="text" inputmode="decimal" id="pMt" value="${e.reste > 0 ? e.reste : ""}"></label>
        </div>
        <label class="f" id="pBonL" hidden>Bon ou carte cadeau<select id="pBon"><option value="">Choisir…</option>${bons.map(b => `<option value="${esc(b.id)}">${bonNom(b)}</option>`).join("")}</select></label>
        <p class="muted small" id="pBonTxt" hidden style="margin:0"></p>
        <div><button class="btn" type="submit">Ajouter le paiement</button></div>
      </form>`}
    </div>
    <div class="df">
      ${ann ? `<button class="btn danger" type="button" data-act="delRes" style="margin-right:auto">${confirmAnn ? "Confirmer la suppression" : "Supprimer"}</button><button class="btn ghost" type="button" data-act="reactiver">Réactiver</button>`
        : `<button class="btn danger" type="button" data-act="annRes" style="margin-right:auto">${confirmAnn ? "Confirmer l'annulation" : "Annuler la réservation"}</button>`}
      ${r.importe ? "" : `<button class="btn ghost" type="button" data-act="edit">Modifier</button>`}<button class="btn" type="button" data-act="fclose">Fermer</button>
    </div>`;
  const f = $("#payForm");
  if (f) {
    const sync = () => {
      const isBon = $("#pMode").value === "Bon cadeau", b = ctx.store.get("bons", $("#pBon").value);
      $("#pBonL").hidden = !isBon; $("#pBonTxt").hidden = !isBon || !b;
      if (isBon && b) $("#pBonTxt").textContent = b.paiement === "Offert" ? "Bon offert : cette part n'entre jamais dans le CA." : b.type === "montant" ? "Carte cadeau à montant : cette part compte dans le CA du Day Spa, et elle est déduite de la carte." : "Bon prestation : déjà compté dans le CA à sa vente, cette part ne sera pas recomptée. Le bon passe en « utilisé ».";
    };
    f.addEventListener("change", ev => {
      if (ev.target.id === "pBon") { const b = ctx.store.get("bons", ev.target.value); if (b) { const lim = b.type === "montant" ? bonReste(b) : Number(b.tarif ?? b.prix) || e.reste; $("#pMt").value = r2(Math.max(0, Math.min(e.reste, lim))) || ""; } }
      sync();
    });
    f.addEventListener("submit", ev => { ev.preventDefault(); addPay(); });
    sync();
  }
  $("#acGarde")?.addEventListener("change", ev => ctx.store.patch(C, r.id, { acompteGarde: ev.target.checked }).catch(er => toast("Erreur : " + er.message)));
  if (!d.open) { d.showModal(); d.addEventListener("close", () => { fiche = null; }, { once: true }); }
}
async function savePays(r, list) {
  const rec = { ...r, paiements: list }; delete rec.id; delete rec.owner;
  rec.acompteRecu = etat(rec).acOk;
  await ctx.store.put(C, r.id, rec);
}
async function addPay(quick) {
  const r = ctx.store.get(C, fiche); if (!r) return;
  const e = etat(r);
  const p = quick ? { id: uid(), date: todayS(), mode: "SumUp (lien)", montant: r2(e.ac - e.recu), quoi: "acompte" }
    : { id: uid(), date: $("#pDate").value || todayS(), mode: $("#pMode").value, montant: num($("#pMt").value) };
  if (!(p.montant > 0)) return toast("Indiquez le montant payé.");
  let bon = null;
  if (p.mode === "Bon cadeau") {
    bon = ctx.store.get("bons", $("#pBon").value); if (!bon) return toast("Choisissez le bon ou la carte cadeau.");
    if (bon.type === "montant" && p.montant > bonReste(bon) + 0.005) return toast("C'est plus que le reste de la carte (" + eur(bonReste(bon)) + ").");
    p.bonCode = bon.code; p.bonId = bon.id;
  }
  if (!quick && GRANGE(r.f) && !pays(r).length && !e.acOk) p.quoi = p.montant >= e.reste - 0.005 ? "" : "acompte";
  if (!p.quoi) delete p.quoi;
  try {
    if (bon) {
      const u = { date: p.date, note: `Day Spa ${NOMS[r.f]} du ${dateShort(r.date)} · ${r.nom || ""}`.trim(), dayspa: r.id, pay: p.id };
      if (bon.type === "montant") u.montant = p.montant;
      const patch = { utilisations: [...(bon.utilisations || []), u] }; if (bon.type !== "montant") patch.statut = "utilise";
      await ctx.store.patch("bons", bon.id, patch);
    }
    await savePays(r, [...pays(r), p]); toast("Paiement noté");
  } catch (er) { toast("Erreur : " + er.message); }
}
async function delPay(pid) {
  const r = ctx.store.get(C, fiche); if (!r) return;
  const p = pays(r).find(x => x.id === pid); if (!p) return;
  try {
    const bon = p.bonId && ctx.store.get("bons", p.bonId);
    if (bon) {
      const u = (bon.utilisations || []).filter(x => x.pay !== pid), patch = { utilisations: u };
      if (bon.type !== "montant" && bon.statut === "utilise" && !u.length) patch.statut = "actif";
      await ctx.store.patch("bons", bon.id, patch);
    }
    await savePays(r, pays(r).filter(x => x.id !== pid)); toast("Paiement retiré");
  } catch (er) { toast("Erreur : " + er.message); }
}

function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b || !root.contains(b)) return;
  const a = b.dataset.act;
  if (a === "dsub") showSub(b.dataset.k);
  if (a === "reset" || a === "stopEdit") { newClient(); $("#nom").focus(); }
  if (a === "saveRes") saveRes(false);
  if (a === "hsort") { const k = b.dataset.k; hsort = hsort?.k === k ? { k, dir: -hsort.dir } : { k, dir: 1 }; drawHist(); }
  if (a === "open") openFiche(b.dataset.id);
  if (a === "cday") { calDay = b.dataset.d; drawCal(); }
  if ((a === "mprev" || a === "mnext") && b.dataset.t === "dc") { calM = new Date(calM.getFullYear(), calM.getMonth() + (a === "mprev" ? -1 : 1), 1); drawCal(); }
  if (a === "fclose") $("#dsDlg").close();
  if (a === "calMode") { calMode = b.dataset.k; try { localStorage.setItem("lagrange-dayspa-cal", calMode); } catch (e) { } drawCal(); }
  if (a === "wprev" || a === "wnext") { wk = plusJ(wk, a === "wprev" ? -7 : 7); drawCal(); }
  if (a === "wtoday") { wk = lundi(todayS()); drawCal(); }
  if (a === "wlien") { navigator.clipboard?.writeText(LIEN_LIVRET).then(() => toast("Lien copié : " + LIEN_LIVRET), () => toast(LIEN_LIVRET)); }
  if (a === "wkres") ouvrirResa(b.dataset.id);
  if (a === "wk150" || a === "wk60") {
    const r = ctx.store.get(SC, b.dataset.id); if (!r) return;
    const du = a === "wk150" ? 150 : 60;
    ctx.store.patch(SC, r.id, { duree: du, h2: hm(mn(r.h1) + du), supp: du === 150 ? 20 * (r.n || 1) : 0, demande150: du === 150 ? false : r.demande150 })
      .then(() => { ouvrirResa(r.id); toast(du === 150 ? "Passée en 2 h 30 : le client reçoit un mail" : "Repassée à 1 h : le client reçoit un mail"); }).catch(er => toast("Erreur : " + er.message));
  }
  if (a === "wkann" || a === "wkdel") {
    const id = b.dataset.id;
    if ($("#dsDlg").dataset.conf !== id) return ouvrirResa(id, true);
    (a === "wkann" ? ctx.store.patch(SC, id, { statut: "annule", annulePar: "gestion", annuleLe: new Date().toISOString().slice(0, 16) }).then(() => { $("#dsDlg").close(); toast("Réservation annulée"); })
      : ctx.store.del(SC, id).then(() => { $("#dsDlg").close(); toast("Réservation supprimée"); })).catch(er => toast("Erreur : " + er.message));
  }
  if (a === "wkfree") dlgSimple("Fermer ce créneau ?", `<p style="margin:0">${esc(dayLong(b.dataset.d))}, ${esc(hfmt(b.dataset.h))}–${esc(hfmt(hm(mn(b.dataset.h) + 60)))}. Les clients ne pourront plus le réserver.</p>`,
    `<button class="btn" type="button" data-act="wkfermeOk" data-d="${b.dataset.d}" data-h="${b.dataset.h}" style="margin-right:auto">Fermer le créneau</button>`);
  if (a === "wkfermeOk") { $("#dsDlg").close(); fermer(b.dataset.d, b.dataset.h, hm(mn(b.dataset.h) + 60)); }
  if (a === "wkfermeJour") fermer(b.dataset.d, hm(CRENEAUX[0]), hm(CRENEAUX.at(-1) + 60), true);
  if (a === "wkferme") {
    const r = ctx.store.get(SC, b.dataset.id); if (!r) return;
    dlgSimple(r.jour ? "Journée fermée" : "Créneau fermé", `<p style="margin:0">${esc(dayLong(r.date))}${r.jour ? "" : `, ${esc(hfmt(r.h1))}–${esc(hfmt(r.h2))}`} : fermé aux réservations des clients.</p>`,
      `<button class="btn" type="button" data-act="wkrouvrir" data-id="${esc(r.id)}" style="margin-right:auto">Rouvrir</button>`);
  }
  if (a === "wkrouvrir") ctx.store.del(SC, b.dataset.id).then(() => { $("#dsDlg").close(); toast("Rouvert aux réservations"); }).catch(er => toast("Erreur : " + er.message));
  if (a === "acSumup") addPay(true);
  if (a === "delPay") delPay(b.dataset.p);
  if (a === "annRes" || a === "delRes") {
    if (!confirmAnn) { confirmAnn = true; b.textContent = a === "annRes" ? "Confirmer l'annulation" : "Confirmer la suppression"; return; }
    const id = fiche; confirmAnn = false;
    (a === "annRes" ? ctx.store.patch(C, id, { statut: "annule", acompteGarde: true }).then(() => toast("Réservation annulée"))
      : ctx.store.del(C, id).then(() => { $("#dsDlg").close(); toast("Réservation supprimée"); })).catch(er => toast("Erreur : " + er.message));
  }
  if (a === "reactiver") ctx.store.patch(C, fiche, { statut: "a_confirmer" }).then(() => toast("Réservation réactivée")).catch(er => toast("Erreur : " + er.message));
  if (a === "edit") {
    const r = ctx.store.get(C, fiche); if (!r) return;
    $("#dsDlg").close();
    D = { ...blank(), ...r }; delete D.owner; fill(); render(); showSub("form"); window.scrollTo(0, 0);
  }
}
