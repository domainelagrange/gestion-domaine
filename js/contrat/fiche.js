/* Fiche client d'une réservation du gîte La Grange :
   lien du formulaire à envoyer au client (FR / DE / EN), ses réponses condensées, et le contrat de location rempli automatiquement (PDF).
   Collection « fiches_client », id « fc-<N° eviivo> » :
   { sejour, token, lang, envoyeLe, reponses, recuLe, contrat: { champs corrigés à la main }, contratLe } */
import { $, esc, dateShort, toast } from "../util.js";
import { settings } from "../settings.js";
import { calc, r2, parseNum } from "../ca/calc.js";
import { COL_SEJ, params } from "../ca/data.js";
import { LANGS, PEIGNOIRS, CHAUSSONS, BEBE, ANIMAUX_TYPES, ANIMAUX_MAT, PETITDEJ, mailFormulaire, nomDeFamille, salutation } from "./questions.js";
import { civiliteDuPrenom, prenomDe } from "./prenoms.js";
import { contratPDF, nomFichierContrat, prixContrat, personnesTxt, m2 } from "./pdf.js";

export const COL_FC = "fiches_client";
export const ficheId = sejId => "fc-" + sejId;
export const ficheDe = (store, sejId) => store.get(COL_FC, ficheId(sejId));
/* uniquement le gîte La Grange pour l'instant (pas de contrat pour les chambres d'hôtes) */
export const avecContrat = s => s?.ent === "grange";
/* nom affiché du client : le « Nom du locataire » corrigé sur la fiche s'il y en a un, sinon le nom de la réservation eviivo (jamais modifiée) */
export const nomClient = (store, s) => String(ficheDe(store, s.id)?.contrat?.nom || "").trim() || s.client || "";

const jeton = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };
export const lienFormulaire = (token, l) => new URL(`formulaire.html?t=${token}${l && l !== "fr" ? "&l=" + l : ""}`, location.href.split("#")[0]).href;

const age = (naiss, ref) => {
  if (!naiss || !ref) return null;
  const [y, m, d] = naiss.split("-").map(Number), [Y, M, D] = ref.split("-").map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};
/* adultes / enfants (2 à 17 ans à l'arrivée) / bébés (moins de 2 ans) d'après les dates de naissance données par le client */
export function compteAges(rep, arr) {
  if (!rep?.naissance) return null;
  const all = [rep.naissance, ...(rep.hotes || []).map(h => h?.naissance)].filter(Boolean);
  if (all.length < (+rep.nb || 1)) return null;
  const a = all.map(n => age(n, arr) ?? 99);
  const bebe = a.filter(x => x < 2).length, enf = a.filter(x => x >= 2 && x < 18).length;
  return { ad: all.length - enf - bebe, enf, bebe };
}

const animTypeDe = rep => rep.animaux === "oui" ? (rep.animTypes || []).map(k => k === "autre" ? (rep.animAutre || "").trim() : (ANIMAUX_TYPES.find(r => r[0] === k)?.[1] || k).toLowerCase()).filter(Boolean).join(", ") : "";
/* valeurs du contrat : corrections à la main > réponses du client > réservation */
export function donneesContrat(store, s, f = ficheDe(store, s.id)) {
  const rep = f?.reponses || {}, ov = f?.contrat || {}, P = params(store), c = calc(s, P);
  const ages = compteAges(rep, s.arr);
  const pick = (k, ...alts) => ov[k] != null && ov[k] !== "" ? ov[k] : alts.find(v => v != null && v !== "") ?? "";
  return {
    nom: pick("nom", rep.nom, s.client), adresse: pick("adresse", rep.adresse), tel: pick("tel", rep.tel), email: pick("email", rep.email),
    arr: s.arr, dep: s.dep, hArr: pick("hArr", "17h"), hDep: pick("hDep", "10h"),
    ad: +pick("ad", ages?.ad, s.m?.ad ?? s.ad) || 0, enf: +pick("enf", ages?.enf, s.m?.enf ?? s.enf) || 0, bebe: +pick("bebe", ages?.bebe, 0) || 0,
    anim: +pick("anim", rep.animaux === "oui" ? rep.animNb : 0, 0) || 0, animType: pick("animType", animTypeDe(rep)),
    ttc: +pick("ttc", r2(c.montant - c.taxe)) || 0, tva: P.tva ?? 0.1,
    _auto: { ttc: r2(c.montant - c.taxe), taxe: c.taxe, montant: c.montant, ages }
  };
}

let ctx, sejId, dlg, LOGO = null;
/* logo intégré au mail (comme les mails Day Spa et bons cadeaux) */
export async function logoURI() {
  if (LOGO) return LOGO;
  try { const bl = await (await fetch("img/logo-domaine.jpg")).blob(); LOGO = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); }); }
  catch { LOGO = new URL("img/logo-domaine.jpg", location.href).href; }
  return LOGO;
}
/* copie le mail avec sa mise en forme, pour un Ctrl + V dans Gmail */
export async function copieMail(M) {
  try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([M.html], { type: "text/html" }), "text/plain": new Blob([M.txt], { type: "text/plain" }) })]); return true; } catch { }
  const d = document.createElement("div"); d.contentEditable = "true"; d.style.cssText = "position:fixed;left:-9999px;top:0;background:#fff;color:#000"; d.innerHTML = M.html;
  document.body.appendChild(d); const r = document.createRange(); r.selectNodeContents(d); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  let ok = false; try { ok = document.execCommand("copy"); } catch { } sel.removeAllRanges(); d.remove(); return ok;
}
export function ouvrirFiche(c, id) {
  ctx = c; sejId = id; logoURI();
  dlg = $("#fcDlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "fcDlg"; dlg.style.maxWidth = "min(860px,calc(100vw - 24px))"; document.body.appendChild(dlg); dlg.addEventListener("click", onClick); dlg.addEventListener("input", onInput); dlg.addEventListener("change", onChange); }
  dessiner();
  if (!dlg.open) dlg.showModal();
}
/* rafraîchit la fiche ouverte si les réponses du client arrivent pendant qu'elle est affichée */
export function majFiche(cols) {
  if (!dlg?.open || !cols || !(cols.has("*") || cols.has(COL_FC))) return;
  if (dlg.contains(document.activeElement) && document.activeElement.matches("input,textarea")) return;
  dessiner();
}

const lab = (rows, k) => rows.find(r => r[0] === k)?.[1] || k;
function reponsesHTML(s, rep) {
  const L = [];
  const kv = (k, v) => v ? L.push(`<dt>${esc(k)}</dt><dd>${v}</dd>`) : null;
  const ag = n => { const a = age(n, s.arr); return n ? `${dateShort(n)}${a != null ? ` <span class="muted">(${a} ans)</span>` : ""}` : ""; };
  kv("Signataire", `<b>${esc({ f: "Madame ", m: "Monsieur " }[rep.civ] || "")}${esc(rep.nom)}</b> · né(e) le ${ag(rep.naissance)}`);
  kv("Adresse", esc(rep.adresse).replace(/\n/g, "<br>"));
  kv("Contact", `${esc(rep.tel)} · <a href="mailto:${esc(rep.email)}">${esc(rep.email)}</a>`);
  kv("Personnes", `${esc(rep.nb)} au total${(rep.hotes || []).length ? "<br>" + rep.hotes.map((h, i) => `${i + 2}. ${esc(h?.nom)} · ${ag(h?.naissance)}`).join("<br>") : ""}`);
  const cnt = (rows, o) => Object.entries(o || {}).filter(([, n]) => +n).map(([k, n]) => `${n} × ${esc(lab(rows, k))}`).join(", ");
  kv("Peignoirs", cnt(PEIGNOIRS, rep.peignoirs) || '<span class="muted">aucun</span>');
  kv("Chaussons", cnt(CHAUSSONS, rep.chaussons) || '<span class="muted">aucun</span>');
  kv("Puériculture", rep.bebe === "oui" ? (rep.bebeMat || []).map(k => esc(lab(BEBE, k))).join(", ") || "enfant en bas âge, pas de matériel demandé" : '<span class="muted">non</span>');
  kv("Animaux", rep.animaux === "oui" ? `${esc(rep.animNb)} · ${(rep.animTypes || []).map(k => k === "autre" ? esc(rep.animAutre || "autre") : esc(lab(ANIMAUX_TYPES, k))).join(", ")}${(rep.animMat || []).length ? "<br>Matériel : " + rep.animMat.map(k => esc(lab(ANIMAUX_MAT, k))).join(", ") : ""}` : '<span class="muted">non</span>');
  kv("Événement", rep.event === "oui" ? `<b>${esc(rep.eventQuoi)}</b>${rep.eventDem ? "<br>Demande : " + esc(rep.eventDem) : ""}` : '<span class="muted">non</span>');
  kv("Remarques", rep.remarques ? esc(rep.remarques).replace(/\n/g, "<br>") : "");
  kv("Petit-déjeuner", rep.pdj ? esc({ oui: "Oui, à recontacter pour le choix des formules", non: "Non", deja: "Déjà réservé à la réservation" }[rep.pdj] || rep.pdj) : "");
  return `<dl class="kv">${L.join("")}</dl>`;
}

function dessiner() {
  const s = ctx.store.get(COL_SEJ, sejId); if (!s) { dlg.close(); return; }
  const f = ficheDe(ctx.store, sejId) || {}, rep = f.reponses, d = donneesContrat(ctx.store, s, f), lang = f.lang || "fr";
  const pr = prixContrat(d.ttc, d.tva), v = x => esc(x ?? "");
  const etat = rep ? `<span class="pill ok">reçu le ${dateShort(f.recuLe?.slice(0, 10))} à ${esc(f.recuLe?.slice(11, 16))}</span>`
    : s.ct?.form ?? f.envoyeLe ? `<span class="pill wait">envoyé${f.envoyeLe ? " le " + dateShort(f.envoyeLe) : ""}, pas encore rempli</span>` : `<span class="pill off">pas encore envoyé</span>`;
  const formOk = s.ct?.form ?? !!f.envoyeLe;
  const auto = d._auto, sal = salutDe(s, f);
  dlg.innerHTML = `<div class="dh"><h2>Fiche client · ${esc(nomClient(ctx.store, s))} <span class="muted small" style="font-weight:500">${dateShort(s.arr)} → ${dateShort(s.dep)} · N° ${esc(s.id)}</span></h2><button class="iconbtn" type="button" data-a="close" aria-label="Fermer">✕</button></div>
  <div class="db form" style="max-height:76vh">
    <h3>Formulaire client ${etat} ${rep ? "" : `<label style="font-size:13px;font-weight:500;text-transform:none;letter-spacing:0;display:inline-flex;gap:6px;align-items:center;margin-left:6px"><input type="checkbox" data-s2="form" ${formOk ? "checked" : ""}> formulaire envoyé</label>`}</h3>
    <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <div class="seg">${LANGS.map(([k, n]) => `<button type="button" data-a="lang" data-k="${k}" aria-pressed="${k === lang}">${n}</button>`).join("")}</div>
      <button class="btn" type="button" data-a="mail">Envoyer le lien par e-mail</button>
      <button class="btn ghost" type="button" data-a="copy">Copier le lien</button>
      <button class="btn line" type="button" data-a="voir">Ouvrir le formulaire</button>
      <button class="linkbtn" type="button" data-a="apercuMail">Voir le mail</button>
    </div>
    <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <span class="muted small">Salutation du mail</span>
      <select data-s="civ" aria-label="Civilité" style="width:auto;flex:0 0 auto">${[["auto", `Automatique (${{ f: "Madame", m: "Monsieur" }[sal.auto] || "prénom inconnu"})`], ["f", "Madame"], ["m", "Monsieur"], ["x", "Sans civilité (prénom et nom)"]].map(([k, n]) => `<option value="${k}" ${sal.choix === k ? "selected" : ""}>${n}</option>`).join("")}</select>
      <input type="text" data-s="nomSalut" value="${v(sal.nom)}" maxlength="60" aria-label="Nom de famille" placeholder="Nom de famille" style="width:200px;flex:0 0 auto">
      <span class="muted small">→ « ${esc(salutation(lang, sal.civ, sal.nom, sal.prenom))} »</span>
    </div>
    <div id="fcMail" hidden style="padding:12px;background:#f4eeea;border-radius:10px;color:#222"></div>
    <p class="muted small" style="margin:0">« Envoyer le lien par e-mail » copie le mail mis en forme (avec un bouton vers le formulaire) et ouvre Gmail : cliquez dans le message et faites Ctrl + V. Le client remplit le formulaire sans compte, dans la langue choisie (il peut en changer en haut de la page). Ses réponses arrivent ici toutes seules. Il ne peut répondre qu'une fois : en cas d'erreur, il est invité à nous écrire à contact@la-grange.alsace.</p>
    ${rep ? `<h3 style="margin-top:8px">Réponses du client</h3><div class="card" style="padding:14px 16px">${reponsesHTML(s, rep)}</div>` : ""}
    <h3 style="margin-top:8px">Contrat de location ${f.contratLe ? `<span class="pill ok">prêt, PDF créé le ${dateShort(f.contratLe)}</span> <button class="linkbtn" type="button" data-a="nonpret" style="font-size:13px;text-transform:none;letter-spacing:0">Remettre en « non prêt »</button>` : ""}</h3>
    <p class="muted small" style="margin:0">Rempli à partir des réponses du client et de la réservation. Corrigez une case si besoin : la correction est gardée sur la fiche.</p>
    <div class="grid2">
      <label class="f">Nom du locataire<input type="text" data-c="nom" value="${v(d.nom)}" maxlength="120"></label>
      <label class="f">Téléphone<input type="text" data-c="tel" value="${v(d.tel)}" maxlength="40"></label>
    </div>
    <label class="f">Adresse<input type="text" data-c="adresse" value="${v(String(d.adresse || "").replace(/\s*\n\s*/g, ", "))}" maxlength="300"></label>
    <label class="f">Courriel<input type="email" data-c="email" value="${v(d.email)}" maxlength="120"></label>
    <div class="grid3">
      <label class="f">Adultes<input type="number" min="1" max="8" data-c="ad" value="${v(d.ad)}"></label>
      <label class="f">Enfants (2 à 17 ans)<input type="number" min="0" max="8" data-c="enf" value="${v(d.enf)}"></label>
      <label class="f">Bébés (moins de 2 ans)<input type="number" min="0" max="4" data-c="bebe" value="${v(d.bebe)}"></label>
      <label class="f">Animaux de compagnie<input type="number" min="0" max="5" data-c="anim" value="${v(d.anim)}"></label>
      <label class="f">Type d'animal<input type="text" data-c="animType" value="${v(d.animType)}" maxlength="60" placeholder="ex. chien"></label>
      <label class="f">Prix TTC hors taxe de séjour<input type="text" inputmode="decimal" data-c="ttc" value="${v(m2(d.ttc))}"></label>
      <label class="f">Arrivée à partir de<input type="text" data-c="hArr" value="${v(d.hArr)}" maxlength="10"></label>
      <label class="f">Départ avant<input type="text" data-c="hDep" value="${v(d.hDep)}" maxlength="10"></label>
    </div>
    <div class="card" style="background:var(--sunk);padding:12px 14px" id="fcRes">${resume(d, pr, auto)}</div>
  </div>
  <div class="df"><button class="btn ghost" type="button" data-a="close" style="margin-right:auto">Fermer</button>
    <button class="btn ghost" type="button" data-a="save">Enregistrer les corrections</button>
    <button class="btn" type="button" data-a="pdf">Télécharger le contrat (PDF)</button></div>`;
}
function resume(d, pr, auto) {
  return `<div style="display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline">
    <span>Du ${dateShort(d.arr)} à partir de ${esc(d.hArr)} au ${dateShort(d.dep)} avant ${esc(d.hDep)}, pour ${esc(personnesTxt(d))}</span>
    <span class="num"><b>${m2(pr.ht)} € HT + ${m2(pr.tva)} € TVA ${Math.round(pr.taux * 100)} % = ${m2(pr.ttc)} € TTC</b></span>
    <span class="muted small" style="flex-basis:100%">Réservation eviivo : ${m2(auto.montant)} € dont ${m2(auto.taxe)} € de taxe de séjour, soit ${m2(auto.ttc)} € TTC hors taxe.${auto.ages ? ` D'après les dates de naissance : ${esc(personnesTxt(auto.ages))}.` : ""}</span></div>`;
}

/* lecture des cases du contrat ; on ne garde que ce qui diffère du calcul automatique */
function lireContrat(s) {
  const f = ficheDe(ctx.store, sejId) || {};
  const base = donneesContrat(ctx.store, s, { ...f, contrat: {} });
  const out = {};
  dlg.querySelectorAll("[data-c]").forEach(i => {
    const k = i.dataset.c; let val = i.value.trim();
    if (k === "ttc") { const x = parseNum(val); val = x == null ? "" : r2(x); }
    if (["ad", "enf", "bebe", "anim"].includes(k)) val = val === "" ? "" : +val;
    if (val !== "" && String(val) !== String(base[k])) out[k] = val;
  });
  return out;
}
async function enregistrer(extra = {}) {
  const s = ctx.store.get(COL_SEJ, sejId), f = ficheDe(ctx.store, sejId) || { sejour: sejId };
  const data = { ...f, sejour: sejId, ...extra }; delete data.id; delete data.owner;
  if (dlg.querySelector("[data-c]")) { const c = lireContrat(s); if (Object.keys(c).length) data.contrat = c; else delete data.contrat; }
  await ctx.store.put(COL_FC, ficheId(sejId), data);
  return data;
}
async function assurerJeton() {
  const f = ficheDe(ctx.store, sejId);
  if (f?.token) return f;
  return enregistrer({ token: jeton(), lang: f?.lang || "fr" });
}
/* civilité et nom de la salutation : choix fait sur la fiche, sinon la réponse du client, sinon deviné du nom (corrigé sur la fiche, sinon réponse du client, sinon eviivo) */
function salutDe(s, f = {}) {
  const rep = f.reponses || {}, nomComplet = String(f.contrat?.nom || "").trim() || rep.nom || s.client;
  const auto = rep.civ || civiliteDuPrenom(nomComplet, s.client);
  const civ = f.civ === "f" || f.civ === "m" ? f.civ : f.civ === "x" ? "" : auto;
  return { choix: ["f", "m", "x"].includes(f.civ) ? f.civ : "auto", auto, civ, nom: f.nomSalut || nomDeFamille(nomComplet, s.client), prenom: prenomDe(nomComplet, s.client) };
}
async function onChange(e) {
  if (e.target.dataset.s2 === "form") { /* décocher : retour à « formulaire à envoyer » */
    const s = ctx.store.get(COL_SEJ, sejId), data = { ...s, ct: { ...(s.ct || {}), form: e.target.checked } }; delete data.id; delete data.owner;
    await ctx.store.put(COL_SEJ, s.id, data); dessiner(); return;
  }
  const k = e.target.dataset.s; if (!k) return;
  await enregistrer({ [k]: e.target.value.trim() }); dessiner();
}
function onInput(e) {
  if (!e.target.dataset.c) return;
  const s = ctx.store.get(COL_SEJ, sejId), f = ficheDe(ctx.store, sejId) || {};
  const d = donneesContrat(ctx.store, s, { ...f, contrat: lireContrat(s) });
  $("#fcRes").innerHTML = resume(d, prixContrat(d.ttc, d.tva), d._auto);
}
async function onClick(e) {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const s = ctx.store.get(COL_SEJ, sejId);
  try {
    switch (b.dataset.a) {
      case "close": dlg.close(); break;
      case "lang": await enregistrer({ lang: b.dataset.k }); dessiner(); break;
      case "copy": {
        const f = await assurerJeton(), url = lienFormulaire(f.token, f.lang);
        try { await navigator.clipboard.writeText(url); toast("Lien copié"); } catch { prompt("Lien du formulaire :", url); }
        dessiner(); break;
      }
      case "voir": { const f = await assurerJeton(); window.open(lienFormulaire(f.token, f.lang), "_blank", "noopener"); dessiner(); break; }
      case "mail": {
        const f = await assurerJeton(), l = f.lang || "fr";
        /* destinataire : le courriel de la fiche (corrigé à la main, même pas encore enregistré) ou celui du formulaire */
        const email = String(donneesContrat(ctx.store, s, { ...f, contrat: { ...(f.contrat || {}), ...lireContrat(s) } }).email || "").trim();
        const M = mailFormulaire(l, { ...salutDe(s, f), arr: s.arr, dep: s.dep, lien: lienFormulaire(f.token, l), logo: await logoURI() });
        const g = settings().dayspa.gmail, enc = encodeURIComponent;
        const ok = await copieMail(M);
        window.open(`https://mail.google.com/mail/?view=cm&fs=1${g ? "&authuser=" + enc(g) : ""}&to=${enc(email)}&su=${enc(M.su)}${ok ? "" : "&body=" + enc(M.txt)}`, "_blank", "noopener");
        await enregistrer({ envoyeLe: new Date().toISOString().slice(0, 10) });
        if (s.ct?.form !== true) { const data = { ...s, ct: { ...(s.ct || {}), form: true } }; delete data.id; delete data.owner; await ctx.store.put(COL_SEJ, s.id, data); }
        toast(ok ? "Mail copié et Gmail ouvert : cliquez dans le message, Ctrl + V, ajoutez l'adresse si besoin, puis envoyez." : "Gmail ouvert avec le mail en texte simple : ajoutez l'adresse du client si besoin, puis envoyez.");
        dessiner(); break;
      }
      case "apercuMail": {
        const f = await assurerJeton(), l = f.lang || "fr", rep = f.reponses || {}, box = $("#fcMail");
        if (!box.hidden) { box.hidden = true; break; }
        const M = mailFormulaire(l, { ...salutDe(s, f), arr: s.arr, dep: s.dep, lien: lienFormulaire(f.token, l), logo: await logoURI() });
        box.innerHTML = `<div class="muted small" style="margin-bottom:8px"><b>Objet :</b> ${esc(M.su)}</div>${M.html}`; box.hidden = false; break;
      }
      case "save": await enregistrer(); toast("Fiche client enregistrée"); dessiner(); break;
      case "nonpret": { const data = await enregistrer(); delete data.contratLe; await ctx.store.put(COL_FC, ficheId(sejId), data); toast("Contrat remis en « non prêt »"); dessiner(); break; }
      case "pdf": {
        /* contrat incomplet : PDF possible (essai), mais il n'est pas marqué « prêt » */
        const fx = ficheDe(ctx.store, sejId) || {}, d0 = donneesContrat(ctx.store, s, { ...fx, contrat: lireContrat(s) });
        const manque = [["nom", "nom"], ["adresse", "adresse"], ["tel", "téléphone"], ["email", "courriel"]].filter(([k]) => !String(d0[k] || "").trim()).map(([, l]) => l);
        if (manque.length && !confirm(`Il manque : ${manque.join(", ")}.\nTélécharger quand même un PDF d'essai ? Le contrat ne sera pas marqué « prêt ».`)) break;
        /* « Enregistrer sous » : choix du dossier, Chrome / Edge s'en souviennent pour la fois suivante */
        let fichier = null;
        if (window.showSaveFilePicker) {
          try {
            fichier = await window.showSaveFilePicker({ id: "contrats-location", startIn: "documents", suggestedName: nomFichierContrat(d0), types: [{ description: "Contrat PDF", accept: { "application/pdf": [".pdf"] } }] });
          } catch (e) { if (e.name === "AbortError") break; fichier = null; } // fenêtre fermée : rien n'est fait ; autre souci : téléchargement classique
        }
        b.disabled = true; b.textContent = "Création du PDF…";
        const f = await enregistrer(manque.length ? {} : { contratLe: new Date().toISOString().slice(0, 10) });
        const d = donneesContrat(ctx.store, s, f);
        const doc = await contratPDF(d);
        if (fichier) { const w = await fichier.createWritable(); await w.write(doc.output("blob")); await w.close(); }
        else doc.save(nomFichierContrat(d));
        const ou = fichier ? `enregistré : ${fichier.name}` : "téléchargé (dossier Téléchargements)";
        toast(manque.length ? `PDF d'essai ${ou} (contrat incomplet, pas marqué prêt).` : `Contrat prêt et ${ou} : à envoyer par DocuSign.`);
        dessiner(); break;
      }
    }
  } catch (err) { console.error(err); toast("Erreur : " + err.message); b.disabled = false; }
}
