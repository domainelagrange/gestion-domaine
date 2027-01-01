/* Onglet Factures : contrôle des séjours terminés et des Day Spa du mois, puis édition de toutes les factures prêtes.
   Une facture éditée est numérotée et enregistrée (collection « factures ») : corrigeable sous le même numéro
   tant qu'elle n'est pas marquée envoyée au client, puis figée (un avoir l'annule). L'essai sort les PDF du mois sans numéro et sans rien enregistrer. */
import { $, esc, eur, dateShort, todayS, toast } from "../util.js";
import { indexPaiements } from "../ca/calc.js";
import { COL_SEJ, COL_PAY, COL_PAR } from "../ca/data.js";
import { ficheDe } from "../contrat/fiche.js";
import { COL_FA, DEF_FACT, PAYS, preparer, facturables, facturableLe, preparerSpa, spaFacturables, factureDe, numeroter, serieDe, avoirDe, corriger, differe, nomFichier } from "./calc.js";
import { facturesPDF } from "./pdf.js";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const moisLib = m => `${MOIS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const decale = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
/* par défaut : le mois qui vient de se terminer */
let mois = decale(todayS().slice(0, 7), -1), occupe = false;

const cfg = store => store.get(COL_PAR, "ca:factures") || {};
const sans = o => { const d = { ...o }; delete d.id; delete d.owner; return d; };
const factures = store => store.list(COL_FA);
function analyse(ctx, P, L) {
  const st = ctx.store, idx = indexPaiements(st.list(COL_PAY)), F = factures(st), c = cfg(st);
  return L.map(s => {
    const f = factureDe(F, s.id), p = preparer(s, { P, paiements: idx.get(s.id) || [], fiche: ficheDe(st, s.id), cfg: c });
    return { s, f, p, etat: f ? "faite" : s.fa?.eviivo ? "eviivo" : !facturableLe(s, todayS()) ? "avenir" : p.manque.length ? "manque" : "prete" };
  });
}
function analyseSpa(ctx, P, L) {
  const st = ctx.store, F = factures(st), c = cfg(st), bons = st.list("bons");
  return L.map(s => {
    const f = factureDe(F, s.id), p = preparerSpa(s, { P, bons, cfg: c });
    return { s, f, p, spa: true, etat: f ? "faite" : s.fa?.eviivo ? "eviivo" : p.sans ? "sans" : s.date > todayS() ? "avenir" : p.manque.length ? "manque" : "prete" };
  });
}
/* un séjour ou un Day Spa, d'après son identifiant */
function analyseId(ctx, P, id) { const s = ctx.store.get(COL_SEJ, id); return (s ? analyse(ctx, P, [s]) : analyseSpa(ctx, P, [ctx.store.get("dayspa", id)]))[0]; }
/* séjours et Day Spa dont la facture pourrait sortir aujourd'hui, qu'elle soit déjà faite ou non */
const essayables = R => R.filter(r => !r.p.manque.length && !r.p.sans && (r.spa ? r.p.doc.dep <= todayS() : facturableLe(r.s, todayS())));
const essai = r => ({ ...r.p.doc, numero: "ESSAI", date: todayS(), essai: true });
const nonEnvoyees = R => R.filter(r => r.f && !r.f.envoyeeLe);
const duMois = (ctx, P) => [...analyse(ctx, P, facturables(ctx.store.list(COL_SEJ), mois)), ...analyseSpa(ctx, P, spaFacturables(ctx.store.list("dayspa"), mois))].sort((a, b) => a.p.doc.dep.localeCompare(b.p.doc.dep));

export function drawFactures(ctx, P, el) {
  const R = duMois(ctx, P), n = k => R.filter(r => r.etat === k).length, c = cfg(ctx.store), desc = { ...DEF_FACT.desc, ...(c.desc || {}) };
  const prop = R.filter(r => r.etat === "manque" && r.p.client.paysPropose);
  const logement = ({ s, spa }) => spa ? `Day Spa · ${{ express: "Express", relaxation: "Relaxation", detente: "Détente", privilege: "Privilège" }[s.f] || ""} · ${s.n} pers.` : P.ents.find(e => e.id === s.ent)?.nom + (s.ch ? " · " + (P.ents.flatMap(e => e.chambres || []).find(x => x.id === s.ch)?.nom || "Gîte entier") : "");
  const etat = r => r.etat === "faite" ? `<span class="pill ok">Facture ${esc(r.f.numero)}</span> ${r.f.envoyeeLe ? `<span class="pill off">${r.f.envoi === "client" ? "Envoyée au client" : "Clôturée"} le ${dateShort(r.f.envoyeeLe)}</span>` : differe(r.f, r.p.doc) ? `<span class="pill wait">Fiche modifiée : à rééditer</span>` : `<span class="pill open">Modifiable</span>`}` : r.etat === "eviivo" ? `<span class="pill off">Déjà dans eviivo : ${esc(r.s.fa.eviivo)}</span>`
    : r.etat === "sans" ? `<span class="pill off" style="white-space:normal">Pas de facture : ${esc(r.p.sans)}</span>` : r.etat === "avenir" ? `<span class="pill off">${r.spa ? "À venir" : "Séjour pas terminé"}</span>` : r.etat === "prete" ? `<span class="pill open">Prête</span>` : `<span class="pill wait" style="white-space:normal">Manque : ${esc(r.p.manque.join(", "))}</span>`;
  const av = factures(ctx.store).filter(f => f.type === "avoir" && R.some(r => r.s.id === f.sej));
  /* avancement du mois : « 47 prêtes / 50 » ; les lignes sans facture ou déjà dans eviivo ne comptent pas */
  const aFaire = R.filter(r => r.etat !== "sans" && r.etat !== "eviivo"), pl = (k, a, b = a + "s") => `${n(k)} ${n(k) > 1 ? b : a}`;
  const avance = [n("faite") ? pl("faite", "éditée") : "", n("prete") || !n("faite") ? pl("prete", "prête") : ""].filter(Boolean).join(" + ");
  const reste = [n("manque") ? `${n("manque")} à compléter` : "", n("avenir") ? `${n("avenir")} à venir` : "", n("sans") ? `${n("sans")} sans facture` : "", n("eviivo") ? `${n("eviivo")} déjà dans eviivo` : ""].filter(Boolean);
  const bilan = R.length ? `<p style="margin:0 0 12px"><b style="font-size:17px">${avance} / ${aFaire.length}</b><span class="muted"> · total ${eur(aFaire.reduce((t, r) => t + (r.f?.doc?.totaux?.ttc ?? r.p.doc.totaux.ttc), 0))} TTC${reste.length ? " · " + reste.join(" · ") : ""}</span></p>` : "";
  el.innerHTML = `
    <div class="toolbar" style="margin-bottom:12px">
      <div class="mnav"><button class="iconbtn" data-act="fa-mois" data-d="-1" aria-label="Mois précédent">‹</button><span class="lbl">${moisLib(mois)}</span><button class="iconbtn" data-act="fa-mois" data-d="1" aria-label="Mois suivant">›</button></div>
      <button class="btn" data-act="fa-editer" ${n("prete") && !occupe && mois >= DEF_FACT.double ? "" : "disabled"}>Éditer les factures prêtes (${n("prete")})</button>
      ${prop.length ? `<button class="btn line sm" data-act="fa-pays">Confirmer les pays proposés (${prop.length})</button>` : ""}
      ${essayables(R).length ? `<button class="btn ghost sm" data-act="fa-essai" title="PDF marqués ESSAI, sans numéro : rien n'est enregistré">Essai du mois (${essayables(R).length})</button>` : ""}
      ${nonEnvoyees(R).length ? `<button class="btn line sm" data-act="fa-envoyees" title="À faire quand les factures partent à la comptabilité : elles sont alors figées">Clôturer le mois (${nonEnvoyees(R).length})</button>` : ""}
      ${n("faite") ? `<button class="btn ghost sm" data-act="fa-relire">Reprendre les PDF du mois (${n("faite")})</button>` : ""}
    </div>
    ${bilan}
    ${mois < DEF_FACT.double ? `<p class="note info">${moisLib(mois)} a été facturé dans eviivo : seul l'essai est possible ici.</p>` : mois < DEF_FACT.debut ? `<p class="note info">Mois de comparaison : ${moisLib(mois)} est aussi facturé dans eviivo, et ce sont les factures eviivo qui partent au comptable et aux clients. Celles d'ici ont leur propre suite (${esc(c.prefixe ?? DEF_FACT.prefixe)}${mois.slice(0, 4)}-00001…).</p>` : ""}
    ${n("manque") ? `<p class="note">${n("manque")} ligne${n("manque") > 1 ? "s" : ""} à compléter avant facturation. Cliquez sur une ligne pour remplir la fiche.</p>` : ""}
    ${R.length ? `<div class="tablewrap card" style="padding:0"><table class="t"><thead><tr><th>Date</th><th>Client</th><th>Logement ou Day Spa</th><th>Pays</th><th class="r">Total TTC</th><th>État</th><th></th></tr></thead><tbody>
      ${R.map(r => { const k = r.p.client; return `<tr class="click" data-act="${r.spa ? "fa-spa" : "open"}" data-id="${esc(r.s.id)}"><td>${dateShort(r.p.doc.dep)}</td><td class="wrap"><b>${esc(k.nom)}</b> ${esc(k.prenom)}</td><td class="wrap">${esc(logement(r))}</td>
        <td>${k.pays ? esc(k.pays) : k.paysPropose ? `<button class="btn ghost sm" data-act="fa-pays1" data-id="${esc(r.s.id)}" title="Proposé d'après l'indicatif du téléphone. Cliquer pour confirmer.">${esc(k.paysPropose)} ?</button>` : `<span class="muted">—</span>`}</td>
        <td class="r num">${eur(r.p.doc.totaux.ttc)}</td><td class="wrap">${etat(r)}${!["faite", "eviivo", "sans"].includes(r.etat) && r.p.alertes.length ? `<br><span class="muted small">${esc(r.p.alertes.join(" · "))}</span>` : ""}</td>
        <td class="r">${r.etat === "faite" ? `<button class="btn ghost sm" data-act="fa-pdf" data-id="${esc(r.f.id)}">PDF</button> ${r.f.envoyeeLe ? `<button class="btn ghost sm" data-act="fa-avoir" data-id="${esc(r.f.id)}">Avoir</button>` : `<button class="btn ghost sm" data-act="fa-corriger" data-id="${esc(r.f.id)}">Rééditer</button> <button class="btn ghost sm" data-act="fa-envoyee" data-id="${esc(r.f.id)}" title="À cliquer si le client reçoit sa facture avant la clôture">Envoyée au client</button>`}` : r.etat === "eviivo" || r.etat === "sans" ? "" : `<button class="btn ghost sm" data-act="fa-apercu" data-id="${esc(r.s.id)}">Aperçu</button>`}</td></tr>`; }).join("")}
      </tbody></table></div>` : `<div class="card empty">Aucun séjour terminé ni Day Spa en ${moisLib(mois)}.</div>`}
    ${av.length ? `<p class="small">Avoirs : ${av.map(f => `<button class="btn ghost sm" data-act="fa-pdf" data-id="${esc(f.id)}">${esc(f.numero)} (annule ${esc(f.doc.annule)})</button>`).join(" ")}</p>` : ""}
    <p class="muted small">Séjours confirmés dont le départ tombe dans le mois ; à cheval sur deux années, ils restent dans l'année de l'arrivée, comme dans le CA. Chambres : nom, prénom et pays. Gîtes : nom, prénom, adresse complète et pays. Day Spa : le nom suffit, TVA à ${Math.round(P.tvaSpa * 1000) / 10} %. Un bon cadeau vendu est un moyen de paiement : la facture du Day Spa porte le prix entier et sa TVA${c.bonPresta === "vente" ? ", sauf les bons prestation, déduits car leur TVA est comptée à la vente" : ""}. La part payée par un bon offert est déduite. Le nom passe tout seul en majuscules. Tant que le mois n'est pas clôturé, corrigez la fiche puis « Rééditer » : la facture garde son numéro. Après la clôture (envoi à la comptabilité), ou si elle est déjà partie chez le client, elle ne change plus : faites un avoir, puis une nouvelle facture.</p>
    <details class="card" style="margin-top:14px"><summary><b>Réglages des factures</b></summary>
      <div class="form" style="margin-top:12px"><label class="f">Début des numéros (suivi de l'année et du numéro : ${esc(c.prefixe ?? DEF_FACT.prefixe)}${todayS().slice(0, 4)}-00001)<input type="text" data-fad="prefixe" maxlength="12" value="${esc(c.prefixe ?? DEF_FACT.prefixe)}"></label>
      <div class="grid3">${P.ents.map(e => `<label class="f">Taxe de séjour eviivo, ${esc(e.nom)} (€ par adulte et nuit)<input type="text" inputmode="decimal" data-fad="taxe:${esc(e.id)}" value="${esc(String(c.taxeEviivo?.[e.id] ?? DEF_FACT.taxeEviivo[e.id] ?? "").replace(".", ","))}"></label>`).join("")}
        <label class="f">Tarifs valables pour les réservations prises à partir du<input type="date" data-fad="taxeDu" value="${esc(c.taxeDu || DEF_FACT.taxeDu)}"></label></div>
      <p class="muted small" style="margin:0">Avant cette date : 2,42 € pour les gîtes et 0,88 € pour les chambres.</p>
      <label class="f">Suppléments des séjours à 20 % de TVA (mots séparés par des virgules ; les autres sont à 10 %)<input type="text" data-fad="tva20" maxlength="300" value="${esc(c.tva20 ?? DEF_FACT.tva20)}"></label>
      <label class="f">TVA des bons cadeaux « prestation » (à confirmer avec le comptable)<select data-fad="bonPresta"><option value="">Le jour du Day Spa : le bon est un moyen de paiement</option><option value="vente" ${c.bonPresta === "vente" ? "selected" : ""}>À la vente du bon : il est déduit de la facture du Day Spa</option></select></label>
      ${Object.keys(DEF_FACT.desc).map(k => `<label class="f">Description : ${esc(P.ents.find(e => e.id === k)?.nom || P.ents.flatMap(e => e.chambres || []).find(x => x.id === k)?.nom || { express: "Day Spa Express", relaxation: "Day Spa Relaxation", detente: "Day Spa Détente", privilege: "Day Spa Privilège" }[k] || "L'Inspiration en gîte entier")}<input type="text" data-fad="${k}" maxlength="120" value="${esc(desc[k])}"></label>`).join("")}</div></details>`;
}

export async function changeFacture(ctx, t) {
  const c = sans(cfg(ctx.store)), v = t.value.trim(), k = t.dataset.fad;
  if (k === "prefixe" || k === "bonPresta" || k === "taxeDu" || k === "tva20") c[k] = v;
  else if (k.startsWith("taxe:")) { const e = k.slice(5), x = parseFloat(v.replace(",", ".")); c.taxeEviivo = { ...(c.taxeEviivo || {}) }; if (x >= 0) c.taxeEviivo[e] = x; else delete c.taxeEviivo[e]; }
  else { c.desc = { ...(c.desc || {}) }; if (v) c.desc[k] = v; else delete c.desc[k]; }
  try { await ctx.store.put(COL_PAR, "ca:factures", c); toast("Réglage enregistré"); } catch (e) { toast("Erreur : " + e.message); }
}

/* ---------- informations de facturation dans la fiche réservation ---------- */
export function champsFacture(ctx, P, s) {
  const [r] = analyse(ctx, P, [s]), f = s.fa || {}, a = preparer({ ...s, fa: {} }, { P, fiche: ficheDe(ctx.store, s.id) }).client, v = x => esc(x ?? "");
  return `<h3 style="margin:6px 0 0">Facture ${r.f ? `<span class="pill ok">${esc(r.f.numero)}</span>` : ""}</h3>
    ${r.f ? `<p class="note info">${r.f.envoyeeLe ? `La facture ${esc(r.f.numero)} est figée : un changement ici ne la modifie pas.` : `La facture ${esc(r.f.numero)} est encore modifiable : après un changement ici, cliquez sur « Rééditer » dans Factures.`}</p>` : ""}
    <div class="grid3">
      <label class="f">Nom<input type="text" id="faNom" maxlength="80" value="${v(f.nom)}" placeholder="${v(a.nom)}"></label>
      <label class="f">Prénom<input type="text" id="faPrenom" maxlength="80" value="${v(f.prenom)}" placeholder="${v(a.prenom)}"></label>
      <label class="f">Civilité<select id="faCiv"><option value="auto">Automatique${a.civ ? ` (${a.civ})` : ""}</option>${[["m", "M."], ["f", "Mme"], ["", "Sans"]].map(([k, l]) => `<option value="${k}" ${f.civ === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="f">Pays de résidence<input type="text" id="faPays" list="faPaysL" maxlength="60" value="${v(f.pays)}" placeholder="${a.paysPropose ? v(a.paysPropose) + " ?" : v(a.pays)}"></label><datalist id="faPaysL">${PAYS.map(p => `<option>${esc(p)}</option>`).join("")}</datalist>
      <label class="f">Société<input type="text" id="faSoc" maxlength="80" value="${v(f.societe)}" placeholder="${v(a.societe)}"></label>
      <label class="f">Déjà facturé dans eviivo, N°<input type="text" id="faEviivo" maxlength="40" value="${v(f.eviivo)}"></label>
    </div>
    ${r.p.gite || a.adresse || f.adresse ? `<label class="f">Adresse${r.p.gite ? " complète" : ""}<textarea id="faAdr" rows="2" maxlength="300" placeholder="${v(a.adresse || "N° et rue, code postal, ville")}">${v(f.adresse)}</textarea></label>` : ""}
    ${r.p.regle > 0 || r.p.doc.solde > 0.01 && s.dep <= todayS() ? `<label class="f" style="display:flex;flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="faRegle" value="${r.p.regle > 0 ? r.p.regle : r.p.doc.solde}" ${r.p.regle > 0 ? "checked" : ""} style="width:auto">Reste de ${eur(r.p.regle > 0 ? r.p.regle : r.p.doc.solde)} déjà réglé (absent du rapport des paiements)</label>` : ""}
    ${s.charges?.length ? `<p class="muted small" style="margin:0">Suppléments et remises lus dans eviivo : ${s.charges.map(x => `${esc(x.nom)} ${eur(x.ttc)} (${dateShort(x.date)})`).join(" · ")}</p>` : ""}
    ${r.p.supp ? `<div class="grid3"><label class="f">${r.p.supp < 0 ? "Remise" : "Supplément"} de ${eur(Math.abs(r.p.supp))} : libellé<input type="text" id="faExtra" maxlength="120" value="${v(f.extra)}" placeholder="${v(r.p.extraAuto || "30 minutes accès espace détente…")}"></label>
      <label class="f">TVA<select id="faTva">${[["", "10 %"], ["0.2", "20 %"]].map(([k, l]) => `<option value="${k}" ${String(f.extraTva ?? "") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>` : ""}`;
}
export function lireChampsFacture(s) {
  if (!$("#faNom")) return s.fa;
  const f = { ...(s.fa || {}) }, val = id => $("#" + id)?.value.trim();
  for (const [k, id] of [["nom", "faNom"], ["societe", "faSoc"], ["prenom", "faPrenom"], ["pays", "faPays"], ["eviivo", "faEviivo"], ["adresse", "faAdr"], ["extra", "faExtra"]]) { const x = val(id); if (x === undefined) continue; if (x) f[k] = x; else delete f[k]; }
  const civ = $("#faCiv").value; if (civ === "auto") delete f.civ; else f.civ = civ;
  const rg = $("#faRegle"); if (rg) { if (rg.checked) f.regle = +rg.value; else delete f.regle; }
  if ($("#faTva")) { const t = $("#faTva").value; if (t) f.extraTva = +t; else delete f.extraTva; }
  return f;
}

/* Informations de facturation d'un Day Spa (le reste se modifie dans l'onglet Day Spa) */
function ficheSpa(ctx, P, id) {
  const r = analyseId(ctx, P, id), f = r.s.fa || {}, a = preparerSpa({ ...r.s, fa: {} }, { P }).client, v = x => esc(x ?? ""), d = $("#caDlg"), c = r.p.doc;
  d.innerHTML = `<form method="dialog" id="fSpa">
    <div class="dh"><h2>Facture Day Spa · ${v(r.s.nom)}</h2><button class="iconbtn" type="button" data-act="close" aria-label="Fermer">✕</button></div>
    <div class="db form">
      ${r.f ? `<p class="note info">${r.f.envoyeeLe ? `La facture ${esc(r.f.numero)} est figée : un changement ici ne la modifie pas.` : `La facture ${esc(r.f.numero)} est encore modifiable : après un changement ici, cliquez sur « Rééditer ».`}</p>` : ""}
      <div class="grid3">
        <label class="f">Nom<input type="text" id="faNom" maxlength="80" value="${v(f.nom)}" placeholder="${v(a.nom)}"></label>
        <label class="f">Prénom<input type="text" id="faPrenom" maxlength="80" value="${v(f.prenom)}" placeholder="${v(a.prenom)}"></label>
        <label class="f">Civilité<select id="faCiv"><option value="auto">Automatique${a.civ ? ` (${a.civ})` : ""}</option>${[["m", "M."], ["f", "Mme"], ["", "Sans"]].map(([k, l]) => `<option value="${k}" ${f.civ === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      </div>
      <div class="grid2"><label class="f">Société<input type="text" id="faSoc" maxlength="80" value="${v(f.societe)}"></label>
        <label class="f">Déjà facturé ailleurs, N°<input type="text" id="faEviivo" maxlength="40" value="${v(f.eviivo)}"></label></div>
      <label class="f">Adresse (facultative)<textarea id="faAdr" rows="2" maxlength="300" placeholder="N° et rue, code postal, ville, pays">${v(f.adresse)}</textarea></label>
      <div class="tablewrap"><table class="t"><tbody>${c.lignes.map(l => `<tr><td class="wrap">${v(l.desc)}</td><td class="r num">${eur(l.ttc)}</td></tr>`).join("")}${c.paiements.map(p => `<tr class="muted"><td class="wrap">${dateShort(p.date)} · ${v(p.desc)}</td><td class="r num">${eur(p.montant)}</td></tr>`).join("")}<tr><td><b>Solde</b></td><td class="r num"><b>${eur(c.solde)}</b></td></tr></tbody></table></div>
      <p class="muted small">Les prix et les paiements se modifient dans l'onglet Day Spa.</p>
    </div>
    <div class="df"><button class="btn ghost" type="button" data-act="close">Annuler</button><button class="btn" type="submit">Enregistrer</button></div></form>`;
  $("#fSpa").addEventListener("submit", async e => {
    e.preventDefault();
    try { await ctx.store.patch("dayspa", id, { fa: lireChampsFacture(r.s) }); d.close(); toast("Informations de facturation enregistrées"); } catch (er) { toast("Erreur : " + er.message); }
  });
  d.showModal();
}

/* ---------- actions ---------- */
const confirmerPays = (ctx, L) => ctx.store.putMany(COL_SEJ, L.map(s => ({ id: s.id, data: sans({ ...s, fa: { ...(s.fa || {}), pays: s.paysTel } }) })));

/* Chrome et Edge : un dossier choisi une fois, un PDF par facture. Ailleurs : un seul PDF avec toutes les factures. */
async function choisirDossier() {
  if (!window.showDirectoryPicker) return null;
  return window.showDirectoryPicker({ id: "factures", mode: "readwrite", startIn: "documents" });
}
/* Un sous-dossier par logement : « Gîte La Grange », « Chambres d'hôtes »…
   Day Spa (choix d'Amaury) : Détente et Privilège avec La Grange, Express et Relaxation avec les chambres */
function parDossier(ctx, P, docs) {
  const G = new Map();
  for (const d of docs) {
    const ent = d.spa ? (d.lignes[0].chambre.startsWith("La Grange") ? "grange" : "inspiration") : ctx.store.get(COL_SEJ, d.resa)?.ent, e = P.ents.find(x => x.id === ent);
    const n = !e ? "Autres" : e.gite ? `Gîte ${e.nom}` : e.id === "inspiration" ? "Chambres d'hôtes" : e.nom, k = n.replace(/[\\/:*?"<>|]+/g, "").trim();
    if (!G.has(k)) G.set(k, []); G.get(k).push(d);
  }
  return G;
}
async function ecrireTout(ctx, P, docs, dossier) {
  const G = parDossier(ctx, P, docs), ess = !!docs[0].essai, detail = [...G].map(([k, L]) => `${k} ${L.length}`).join(", ");
  if (!dossier) {
    for (const [k, L] of G) (await facturesPDF(L)).save(`${ess ? "ESSAI " : ""}Factures ${k} ${moisLib(mois)}.pdf`);
    return `${docs.length} facture(s), un PDF par logement (${detail}), dossier Téléchargements`;
  }
  for (const [k, L] of G) {
    const sous = await dossier.getDirectoryHandle(k, { create: true }), pris = new Set(); // noms déjà dans le dossier : on n'écrase jamais une facture existante
    for await (const n of sous.keys()) if (n.startsWith("ESSAI ") === ess) pris.add(n.replace(/^ESSAI /, "").replace(/\.pdf$/i, "").normalize("NFC"));
    for (const d of L) {
      const w = await (await sous.getFileHandle((ess ? "ESSAI " : "") + nomFichier(d, pris), { create: true })).createWritable();
      await w.write((await facturesPDF([d])).output("blob")); await w.close();
    }
  }
  return `${docs.length} PDF enregistré(s) dans « ${dossier.name} » : ${detail}`;
}
/* Numérote à partir de l'état réel de la base ; si un autre poste vient de prendre un numéro, on recommence */
async function enregistrer(ctx, construire) {
  for (let essai = 0; ; essai++) {
    await ctx.store.refresh(COL_FA);
    const F = factures(ctx.store), pieces = construire(F); if (!pieces.length) return [];
    const L = numeroter(F, pieces, todayS(), cfg(ctx.store).prefixe ?? DEF_FACT.prefixe);
    try { await ctx.store.insertMany(COL_FA, L); return L.map(x => x.data.doc); }
    catch (e) { if (e.code !== "23505" || essai >= 3) throw e; }
  }
}

export async function clicFacture(ctx, P, a, b) {
  const st = ctx.store, redessine = () => { if ($("#caV") && $("#caV").querySelector('[data-act="fa-mois"]')) drawFactures(ctx, P, $("#caV")); };
  if (occupe) return;
  try {
    switch (a) {
      case "fa-mois": mois = decale(mois, +b.dataset.d); redessine(); break;
      case "fa-spa": ficheSpa(ctx, P, b.dataset.id); break;
      case "fa-pays1": await confirmerPays(ctx, [st.get(COL_SEJ, b.dataset.id)]); break;
      case "fa-pays": {
        const L = duMois(ctx, P).filter(r => r.etat === "manque" && r.p.client.paysPropose);
        if (confirm(`Confirmer le pays proposé d'après l'indicatif du téléphone ?\n\n${L.map(r => `${r.p.client.nom} ${r.p.client.prenom} : ${r.p.client.paysPropose}`).join("\n")}`)) await confirmerPays(ctx, L.map(r => r.s));
        break;
      }
      case "fa-apercu": {
        const d = essai(analyseId(ctx, P, b.dataset.id));
        (await facturesPDF([d])).save(`ESSAI ${nomFichier(d)}`); break;
      }
      case "fa-pdf": { const f = st.get(COL_FA, b.dataset.id); (await facturesPDF([f.doc])).save(nomFichier(f.doc)); break; }
      case "fa-relire": { const docs = duMois(ctx, P).filter(r => r.f).map(r => r.f.doc), dos = await choisirDossier(); occupe = true; toast(await ecrireTout(ctx, P, docs, dos)); break; }
      case "fa-essai": { const docs = essayables(duMois(ctx, P)).map(essai), dos = await choisirDossier(); occupe = true; toast(await ecrireTout(ctx, P, docs, dos)); break; }
      case "fa-corriger": {
        await st.refresh(COL_FA);
        const f = st.get(COL_FA, b.dataset.id), r = analyseId(ctx, P, f.sej);
        if (r.p.sans) { toast(`Plus rien à facturer (${r.p.sans}) : clôturez la facture puis faites un avoir.`); break; }
        if (r.p.manque.length) { toast(`Il manque : ${r.p.manque.join(", ")}`); break; }
        if (!confirm(`Refaire la facture ${f.numero} avec les informations actuelles de la fiche ?\n\nElle garde son numéro et sa date. Total : ${eur(f.doc.totaux.ttc)} → ${eur(r.p.doc.totaux.ttc)}.\nÀ ne faire que si ni le client ni la comptabilité ne l'ont reçue.`)) break;
        const d = corriger(f, r.p.doc, todayS()); await st.put(COL_FA, f.id, d);
        (await facturesPDF([d.doc])).save(nomFichier(d.doc)); toast(`Facture ${f.numero} rééditée : remplacez l'ancien PDF`); break;
      }
      case "fa-envoyee": case "fa-envoyees": {
        await st.refresh(COL_FA);
        const mois1 = a === "fa-envoyees", R = mois1 ? duMois(ctx, P) : [];
        const L = mois1 ? nonEnvoyees(R).map(r => r.f) : [st.get(COL_FA, b.dataset.id)].filter(f => !f.envoyeeLe); if (!L.length) break;
        const modif = nonEnvoyees(R).filter(r => differe(r.f, r.p.doc)), pasFaites = R.filter(r => r.etat === "prete" || r.etat === "manque");
        const noms = x => x.map(r => r.p.client.nom).join(", ");
        if (!confirm(mois1
          ? `Clôturer ${moisLib(mois)} : ${L.length} facture(s) transmise(s) à la comptabilité ?${modif.length ? `\n\nAttention, fiche modifiée mais facture pas rééditée : ${noms(modif)}` : ""}${pasFaites.length ? `\n\nPas encore facturés : ${noms(pasFaites)}` : ""}\n\nEnsuite, une correction demandera un avoir et une nouvelle facture.`
          : `La facture ${L[0].numero} est envoyée au client ?\n\nEnsuite, une correction demandera un avoir et une nouvelle facture.`)) break;
        await st.putMany(COL_FA, L.map(f => ({ id: f.id, data: { ...sans(f), envoyeeLe: todayS(), envoi: mois1 ? "cloture" : "client" } }))); break;
      }
      case "fa-avoir": {
        const f = st.get(COL_FA, b.dataset.id);
        if (!confirm(`Faire un avoir qui annule la facture ${f.numero} (${eur(f.doc.totaux.ttc)}) ?\n\nL'avoir prend le numéro suivant et ne peut pas être supprimé. Le client pourra ensuite être facturé de nouveau.`)) break;
        occupe = true;
        const [d] = await enregistrer(ctx, F => factureDe(F, f.sej)?.id === f.id ? [avoirDe(f)] : []);
        if (!d) { toast("Cette facture est déjà annulée."); break; }
        (await facturesPDF([d])).save(nomFichier(d)); toast(`Avoir ${d.numero} créé`); break;
      }
      case "fa-editer": {
        const L = duMois(ctx, P).filter(r => r.etat === "prete"); if (!L.length || mois < DEF_FACT.double) break;
        const reste = L.filter(r => r.p.alertes.length);
        if (!confirm(`Éditer ${L.length} facture(s) pour ${moisLib(mois)} ?\n\nElles reçoivent un numéro définitif et la date d'aujourd'hui.${reste.length ? `\n\nÀ vérifier avant :\n${reste.map(r => `${r.p.client.nom} : ${r.p.alertes.join(", ")}`).join("\n")}` : ""}`)) break;
        const dos = await choisirDossier(); occupe = true; redessine();
        const docs = await enregistrer(ctx, F => L.filter(r => !factureDe(F, r.s.id)).map(r => ({ sej: r.s.id, doc: r.p.doc, an: serieDe(r.p.doc) })));
        if (!docs.length) { toast("Ces clients viennent d'être facturés sur un autre poste."); break; }
        try { toast(await ecrireTout(ctx, P, docs, dos)); }
        catch (e) { console.error(e); toast("Factures enregistrées, mais les PDF n'ont pas pu être écrits : utilisez « Reprendre les PDF du mois »."); }
        break;
      }
    }
  } catch (e) { if (e.name !== "AbortError") { console.error(e); toast("Erreur : " + e.message); } }
  finally { if (occupe) { occupe = false; redessine(); } }
}
