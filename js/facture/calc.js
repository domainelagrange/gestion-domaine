/*
  Factures des séjours et des Day Spa : contrôle des informations du client, lignes, TVA et paiements.
  Module sans dépendance au navigateur (testable avec Node). Le dessin du PDF est dans pdf.js, l'écran dans vue.js.

  Sur la réservation (collection « sejours »), champ fa = informations de facturation saisies dans la fiche :
    { nom, prenom, civ, societe, pays, adresse, extra (libellé du supplément), extraTva, eviivo (N° de la facture déjà faite dans eviivo) }
  Sur le Day Spa (collection « dayspa »), même champ fa : { nom, prenom, civ, societe, adresse, eviivo }
  Collection « factures », id « fa-<année>-<n° à 6 chiffres> » : { an, n, numero (DLG-2027-00001, la suite repart à 1 chaque année), type: "facture" | "avoir", sej (id du séjour ou du Day Spa), date, doc, envoyeeLe, corrections } ; doc = contenu du PDF.
  Une facture est figée au premier envoi (envoyeeLe ; envoi = "client" ou "cloture" du mois pour la comptabilité). Avant, on peut la rééditer sous le même numéro.
*/
import { calc, moisComptable, r2 } from "../ca/calc.js";
import { decouperNom, civiliteDuPrenom } from "../contrat/prenoms.js";

export const COL_FA = "factures";
export const DEF_FACT = {
  prefixe: "DLG-", debut: "2027-01", double: "2026-12", // double = mois facturé à la fois dans eviivo et ici, pour comparer (suite DLG-2026, rien ne part au comptable) ; debut = l'appli seule
  /* Taxe de séjour facturée par eviivo, € par adulte et par nuit : tarif changé par Amaury le 01/01/2027, les réservations déjà prises gardent l'ancien */
  taxeAvant: { grange: 2.42, inspiration: 0.88, onirique: 2.42, authentique: 2.42 },
  taxeEviivo: { grange: 2.40, inspiration: 0.85, onirique: 2.40, authentique: 2.40 }, taxeDu: "2027-01-02",
  taxeAirbnb: { grange: 2.41 }, // constaté sur les réservations Airbnb
  /* Suppléments des séjours à 20 % : formules Day Spa (règle d'Amaury) et alcool. Le reste suit l'hébergement, comme sur les factures eviivo. */
  tva20: "Formule Express, Formule Relaxation, Formule Détente, Formule Privilège, Crémant, Champagne, Vin, Bière",
  desc: {
    Auto: "Chambre Lits Jumeaux avec Salle de Bains Privative", Train: "Chambre Familiale avec Salle de Bains Privative",
    Textile: "Chambre Double avec Salle de Bains Privative", Jouet: "Chambre avec Salle de Bains Privative", Gite: "Gîte entier L'Inspiration",
    grange: "Gîte \"La Grange Ungersheim\" Détente & Loisirs", onirique: "Location du gîte", authentique: "Location du gîte",
    express: "Day Spa formule Express", relaxation: "Day Spa formule Relaxation", detente: "Day Spa formule Détente", privilege: "Day Spa formule Privilège"
  }
};
export const SOCIETE = {
  nom: "SASU IG GESTION", tvaIntra: "FR28899409387", siret: "89940938700011",
  tel: "+33 7.83.35.44.66", telPied: "+33783354466", mail: "contact@la-grange.alsace", mailGrange: "lagrange.ungersheim@gmail.com", site: "https://www.la-grange.alsace",
  adresse: "11 Rue de Raedersheim, 68190, Ungersheim, Haut-Rhin, France"
};

/* ---------- client ---------- */
const PREF = { 33: "France", 49: "Allemagne", 41: "Suisse", 32: "Belgique", 31: "Pays-Bas", 352: "Luxembourg", 39: "Italie", 34: "Espagne", 351: "Portugal", 44: "Royaume-Uni", 353: "Irlande", 43: "Autriche", 45: "Danemark", 46: "Suède", 47: "Norvège", 358: "Finlande", 48: "Pologne", 420: "République tchèque", 421: "Slovaquie", 36: "Hongrie", 40: "Roumanie", 30: "Grèce", 385: "Croatie", 386: "Slovénie", 377: "Monaco", 376: "Andorre", 423: "Liechtenstein", 61: "Australie", 81: "Japon", 82: "Corée du Sud", 86: "Chine", 55: "Brésil", 972: "Israël", 90: "Turquie", 212: "Maroc", 213: "Algérie", 216: "Tunisie", 262: "France" };
export const PAYS = [...new Set(Object.values(PREF)), "États-Unis", "Canada"].sort((a, b) => a.localeCompare(b, "fr"));
/* Pays proposé d'après l'indicatif du téléphone : une proposition, à confirmer (+1 est partagé États-Unis / Canada : rien) */
export function paysDuTel(tel) {
  const t = String(tel ?? "").replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (!t.startsWith("+")) return "";
  for (const n of [3, 2]) { const p = PREF[t.slice(1, 1 + n)]; if (p) return p; }
  return "";
}
/* Une adresse tapée sur une seule ligne est mise sur plusieurs : « 12, rue du Lac, 67000 Strasbourg » → rue / ville */
export const lignesAdresse = a => { const L = String(a || "").split("\n"); return L.length > 1 ? L : L[0].split(/,\s*/).reduce((o, x) => { if (o.length && /^\d+\s*(bis|ter|[a-d])?$/i.test(o[o.length - 1])) o[o.length - 1] += ", " + x; else if (x) o.push(x); return o; }, []); };
/* Une date par nuit, comme sur les factures eviivo */
const nuits = (arr, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(arr) + i * 864e5).toISOString().slice(0, 10));
const txt = v => String(v ?? "").replace(/\s+/g, " ").trim();
const capit = s => /[a-zà-ÿ]/.test(s) && !/^[a-zà-ÿ]/.test(s) ? s : s.toLocaleLowerCase("fr").replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("fr"));
const maj = s => s.replace(/ß/g, "ẞ").toLocaleUpperCase("fr");
/* Une adresse complète : une rue ou un lieu, un code postal et une ville (le pays est contrôlé à part) */
export const adresseComplete = a => { const s = txt(a); const mots = (s.match(/\p{L}{2,}/gu) || []).length; return /\d{4,5}/.test(s) && (mots >= 3 || mots === 2 && (s.match(/\d+/g) || []).length >= 2); };

/* Le pays écrit en fin d'adresse (« …, 67000 Strasbourg, France », « …, Deutschland ») est mis à part */
const sansAcc = v => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const AUTRES = { deutschland: "Allemagne", germany: "Allemagne", schweiz: "Suisse", switzerland: "Suisse", belgium: "Belgique", belgie: "Belgique", belgien: "Belgique", nederland: "Pays-Bas", netherlands: "Pays-Bas", "the netherlands": "Pays-Bas", niederlande: "Pays-Bas", osterreich: "Autriche", austria: "Autriche", italia: "Italie", italy: "Italie", espana: "Espagne", spain: "Espagne", "united kingdom": "Royaume-Uni", uk: "Royaume-Uni", frankreich: "France", luxemburg: "Luxembourg" };
const NOMS_PAYS = new Map([...Object.entries(AUTRES), ...PAYS.map(p => [sansAcc(p), p])]);
export function separerPays(v) {
  const L = String(v ?? "").split(/\n/).map(txt).filter(Boolean);
  const t = L[L.length - 1] || "", s = sansAcc(t).replace(/[.\s]+$/, "");
  for (const [k, p] of [...NOMS_PAYS].sort((a, b) => b[0].length - a[0].length)) {
    if (s !== k && !(s.endsWith(k) && /[\s,;(-]/.test(s[s.length - k.length - 1]))) continue;
    L[L.length - 1] = t.slice(0, s.length - k.length).replace(/[\s,;(-]+$/, ""); // NFD puis retrait des accents : même longueur que le texte d'origine
    return { adresse: L.filter(Boolean).join("\n"), pays: p };
  }
  return { adresse: L.join("\n"), pays: "" };
}

/* fiche = fiche client du gîte (réponses au formulaire, corrections du contrat) */
/* Pays tel qu'écrit par eviivo (en anglais) : nom français */
let ISO = null;
export function paysFr(v) {
  const t = txt(v); if (!t) return "";
  const p = separerPays(t); if (p.pays && !p.adresse) return p.pays;
  if (!ISO) {
    ISO = new Map(); const en = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }), fr = new Intl.DisplayNames(["fr"], { type: "region" });
    for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const k = String.fromCharCode(a, b), n = en.of(k); if (n && !ISO.has(sansAcc(n))) ISO.set(sansAcc(n), fr.of(k)); }
  }
  return ISO.get(sansAcc(t)) || t;
}
/* s.cli : pays, adresse et civilité lus dans le rapport clients d'eviivo ; la saisie et la fiche du client passent avant */
export function clientDe(s, fiche) {
  const f = s.fa || {}, cli = s.cli || {}, rep = fiche?.reponses || {}, ov = fiche?.contrat || {};
  const d = s.nomF ? { prenom: s.prenomF || "", nom: s.nomF } : decouperNom(ov.nom || rep.nom || s.client, s.client);
  const prenom = capit(txt(f.prenom || d.prenom)), nom = maj(txt(f.nom || d.nom));
  const c = f.civ ?? (rep.civ || cli.civ || civiliteDuPrenom(`${prenom} X`));
  const { adresse, pays: pa } = separerPays(f.adresse || ov.adresse || rep.adresse || cli.adresse), pays = txt(f.pays) || pa || cli.pays || "";
  return { prenom, nom, civ: c === "f" ? "Mme" : c === "m" ? "M." : "", societe: txt(f.societe ?? s.societe), adresse, pays, paysPropose: pays ? "" : s.paysTel || "" };
}

/* ---------- lignes ---------- */
/* « ext>, 2026-12-06 1x Petit Déjeuner "Formule Gourmande"</text>… » → « 1x Petit Déjeuner "Formule Gourmande" » */
export function extrasLisibles(v) {
  const n = new Map();
  for (const m of String(v ?? "").matchAll(/\d{4}-\d{2}-\d{2}\s+(\d+)x\s+([^<]+)/g)) n.set(txt(m[2]), (n.get(txt(m[2])) || 0) + +m[1]);
  return [...n].map(([k, q]) => `${q}x ${k}`).join(", ");
}
const ligne = (o, ttc, taux) => { const ht = r2(ttc / (1 + taux)); return { ...o, ht, pu: r2(ht / o.qte), taux, tva: r2(ttc - ht), ttc: r2(ttc) }; };
const nb = (n, mot) => `${n} ${mot}${n === 1 ? "" : "s"}`;

const som = (k, L) => r2(L.reduce((t, l) => t + l[k], 0));
const totauxDe = lignes => { const biens = lignes.filter(l => !l.taxe); return { ht: som("ht", biens), tva: som("tva", biens), taxes: som("ttc", lignes.filter(l => l.taxe)), ttc: som("ttc", lignes) }; };
const recapDe = lignes => [...new Set(lignes.map(l => l.taux))].sort((a, b) => b - a).map(t => { const L = lignes.filter(l => l.taux === t); return { taux: t, ht: som("ht", L), tva: som("tva", L), ttc: som("ttc", L) }; });
const argent = n => `${r2(n).toFixed(2).replace(".", ",")} €`;
/* Paiements du plus récent au plus ancien, solde et alertes */
function solder(pays, ttc, alertes) {
  pays.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const paye = som("montant", pays), solde = r2(ttc + paye);
  if (solde > 0.01) alertes.push(`reste à payer ${argent(solde)}`);
  if (solde < -0.01) alertes.push(`trop-perçu ${argent(-solde)}`);
  return { paye, solde };
}
const nomClient = c => ({ nom: [c.civ, c.prenom, c.nom].filter(Boolean).join(" "), nomF: c.nom, prenom: c.prenom, societe: c.societe });

/* Canal où la plateforme encaisse : Airbnb et Agoda encaissent tout (taxe de séjour comprise), les autres l'hébergement seul */
const AGENCE_TOUT = ["Airbnb", "Agoda"];
const SANS_AGENCE = ["Site web", "Direct", "Autre", ""];

/*
  Taxe de séjour réellement facturée au client. eviivo ne l'exporte pas à part et chaque réservation garde le tarif du jour
  où elle a été prise : plusieurs tarifs coexistent, et un mauvais tarif ferait passer quelques centimes pour un supplément.
  Dans l'ordre : taxe corrigée dans la fiche ; tarif connu qui retombe juste (aucun supplément) ; Airbnb (arrondi à sa façon) :
  tarif qui donne un supplément en euros ronds, les centimes vont dans la taxe ; sinon tarif en vigueur le jour de la réservation.
*/
export function tarifsEviivo(ent, cfg = {}) { // [ancien, nouveau], en € par adulte et par nuit
  const anc = DEF_FACT.taxeAvant[ent], nouv = cfg.taxeEviivo?.[ent] ?? DEF_FACT.taxeEviivo[ent];
  return { avant: anc ?? nouv, apres: nouv ?? anc, du: cfg.taxeDu || DEF_FACT.taxeDu };
}
export function taxeFacturee(s, c, heb, adNuits, cfg = {}) {
  const t = s.m?.taxe; if (t != null && t !== "" || heb == null || !c.taxe) return c.taxe;
  const e = tarifsEviivo(s.ent, cfg), ecart = r2(c.montant - heb), de = x => x == null ? c.taxe : r2(adNuits * x);
  const jour = de((s.resaLe || s.arr) >= e.du ? e.apres : e.avant), tous = [jour, de(e.avant), de(e.apres), r2(c.taxe)];
  const juste = tous.find(x => r2(ecart - x) === 0); if (juste != null) return juste;
  if (s.canal === "Airbnb") {
    if (DEF_FACT.taxeAirbnb[s.ent]) tous.push(de(DEF_FACT.taxeAirbnb[s.ent]));
    const loin = x => { const u = r2(ecart - x); return Math.abs(u - Math.round(u)); }, x = tous.reduce((a, b) => loin(b) < loin(a) ? b : a);
    if (loin(x) <= 0.05) return r2(ecart - Math.round(ecart - x));
  }
  /* plus d'adultes que dans la réservation (personne ajoutée sur place) : le montant tombe juste pour un nombre entier d'adultes */
  const nn = c.nuits || 1;
  for (const x of [e.avant, e.apres]) if (x) for (let k = Math.floor(adNuits / nn) + 1; k <= 15; k++) if (r2(ecart - r2(x * nn * k)) === 0) return ecart;
  return jour;
}
/* Suppléments et remises du rapport eviivo : les lignes de même nom et de même montant sont regroupées, une date par ligne */
export function a20(nom, cfg = {}) {
  const t = ` ${sansAcc(nom).replace(/[^a-z0-9]+/g, " ")} `; if (/ petits? dejeuners? /.test(t)) return false;
  return String(cfg.tva20 ?? DEF_FACT.tva20).split(",").map(x => sansAcc(x).replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean).some(x => t.includes(` ${x} `));
}
function lignesCharges(L, chambre, tauxDe) {
  const G = new Map();
  for (const x of [...L].sort((a, b) => a.date.localeCompare(b.date))) { const k = `${x.nom}|${x.ttc}`; if (!G.has(k)) G.set(k, { ...x, dates: [] }); G.get(k).dates.push(x.date); }
  return [...G.values()].map(g => ligne({ dates: g.dates, chambre, desc: g.nom, qte: g.dates.length }, r2(g.ttc * g.dates.length), tauxDe(g.nom)));
}

export function preparer(s, { P, paiements = [], fiche = null, cfg = {} }) {
  const c = calc(s, P), f = s.fa || {}, client = clientDe(s, fiche), manque = [], alertes = [];
  const gite = !!P.ents.find(e => e.id === s.ent)?.gite, desc = { ...DEF_FACT.desc, ...(cfg.desc || {}) };
  const m = s.m || {}, ad = +(m.ad ?? s.ad) || 0, enf = +(m.enf ?? s.enf) || 0;
  if (!client.nom) manque.push("nom");
  if (!client.prenom) manque.push("prénom");
  if (gite && !adresseComplete(client.adresse)) manque.push(client.adresse ? "adresse incomplète" : "adresse");
  if (!client.pays) manque.push("pays");

  const ch = s.nomCh || "", heb = s.rch == null ? null : r2(s.rch), charges = s.charges || [], sCh = r2(charges.reduce((t, x) => t + x.ttc, 0)),
    taxe = taxeFacturee(s, c, heb == null ? null : r2(heb + sCh), ad * c.nuits, cfg), horsTaxe = r2(c.montant - taxe), taux = P.tva;
  const supp = heb == null ? 0 : r2(horsTaxe - heb - sCh);
  if (heb == null) manque.push("détail des montants (refaire l'import eviivo)");
  const n = c.nuits || 1, dates = nuits(s.arr, n);
  const lignes = [ligne({ dates, chambre: ch, desc: desc[s.ch] || desc[s.ent] || "Hébergement", qte: n }, heb ?? horsTaxe, taux)];
  const e = tarifsEviivo(s.ent, cfg), adT = [e.avant, e.apres].map(x => x ? r2(taxe / x / n) : 0).find(k => Number.isInteger(k) && k > ad) || ad;
  if (adT !== ad) alertes.push(`taxe de séjour facturée pour ${adT} adultes, ${ad} dans la réservation`);
  if (taxe) lignes.push({ dates, chambre: ch, desc: `Taxe de séjour ${nb(adT, "Adulte")} ${nb(enf, "Enfant")}`, pu: 0, qte: n, ht: 0, taux: 0, tva: taxe, ttc: taxe, taxe: true });
  if (heb != null) lignes.push(...lignesCharges(charges, ch, nom => a20(nom, cfg) ? P.tvaSpa : taux));
  const extraAuto = supp < 0 ? "Remise" : extrasLisibles(s.extras);
  if (supp) {
    const lib = txt(f.extra) || extraAuto;
    if (!lib) manque.push("libellé du supplément");
    lignes.push(ligne({ dates: [s.dep], chambre: ch, desc: lib || "Supplément", qte: 1 }, supp, f.extraTva ?? taux));
  }
  const totaux = totauxDe(lignes), recap = recapDe(lignes);

  /* paiements : ceux d'eviivo, puis ce que la plateforme a encaissé (absent du rapport des paiements) */
  const pays = paiements.map(p => ({ date: p.date, desc: [p.meth, p.desc].map(txt).filter(Boolean).join(" - "), montant: -r2(p.carte || p.caisse || 0) })).filter(p => p.montant);
  const reste = r2(totaux.ttc + pays.reduce((t, p) => t + p.montant, 0));
  if (!SANS_AGENCE.includes(s.canal || "") && reste > 0) {
    /* soldé dans eviivo sans paiement au rapport : l'agence a tout réglé, par exemple une taxe retenue sur un remboursement */
    const ag = AGENCE_TOUT.includes(s.canal) || s.soldeOk && !m.ajust ? reste : Math.min(reste, lignes[0].ttc);
    pays.push({ date: s.resaLe || s.arr, desc: "Payé via une Agence en ligne *", montant: -r2(ag) });
  }
  /* montant noté « déjà réglé » dans la fiche ; un supplément ajouté ensuite reste dû */
  const du = r2(totaux.ttc + som("montant", pays)), regle = Math.min(du, +f.regle || 0);
  if (regle > 0) pays.push({ date: s.dep, desc: "Réglé", montant: -r2(regle) });
  const { paye, solde } = solder(pays, totaux.ttc, alertes);
  if (solde > 0.01 && s.soldeOk) alertes.push("soldé dans eviivo : importez le rapport des paiements");
  if (f.extraTva == null && m.tva != null && m.tva !== "" && Math.abs(c.tva - totaux.tva) > 0.03) alertes.push("TVA corrigée à la main dans la fiche : la facture applique le taux normal");

  return { manque, alertes, supp, extraAuto, gite, client, regle,
    doc: { etab: s.etab || "", modele: s.ent === "grange" ? "grange" : "domaine", client: { ...nomClient(client), adresse: lignesAdresse(client.adresse).join("\n"), pays: client.pays },
      resa: s.id, ref: s.refAchat || "", arr: s.arr, dep: s.dep, ...(aCheval(s) ? { mois: moisFacture(s) } : {}), lignes, totaux, recap, paiements: pays, paye, solde } };
}

/* ---------- Day Spa ---------- */
export const estGrange = f => f === "detente" || f === "privilege";
const MODE_SPA = { "CB": "Carte bancaire", "SumUp (lien)": "Lien de paiement SumUp" };
const QUOI = { acompte: "Acompte" };
export function clientSpa(r) {
  const f = r.fa || {}, d = decouperNom(r.nom), prenom = capit(txt(f.prenom || d.prenom)), nom = maj(txt(f.nom || d.nom));
  const c = f.civ ?? (r.civ === "Madame" ? "f" : r.civ === "Monsieur" ? "m" : civiliteDuPrenom(`${prenom} X`));
  const { adresse, pays } = separerPays(f.adresse);
  return { prenom, nom, civ: c === "f" ? "Mme" : c === "m" ? "M." : "", societe: txt(f.societe), adresse, pays, paysPropose: "" };
}
/*
  Bons cadeaux : pas de TVA ni de facture à la vente du bon ; le jour du Day Spa, la facture porte le prix entier
  avec sa TVA et le bon figure dans les paiements, comme une carte bancaire (pratique d'Amaury, 01/01/2027).
  - réglage cfg.bonPresta = "vente" : si le comptable veut la TVA des bons « prestation » à la vente, leur part est
    déduite de la facture du Day Spa (elle a alors sa propre facture à la vente) ;
  - bon offert : personne n'a payé, sa part est toujours déduite.
  Le chiffre d'affaires (spaParMois) suit ses propres règles : ne pas l'aligner ici.
  sans = raison pour laquelle aucune facture n'est à faire (bon offert, annulé).
*/
export function preparerSpa(r, { P, bons = [], cfg = {} }) {
  const client = clientSpa(r), manque = [], alertes = [], taux = P.tvaSpa, total = r2(r.total), recus = r.paiements || [];
  const bonDe = code => bons.find(b => b.code === code), deduit = b => b?.paiement === "Offert" || b?.type === "prestation" && cfg.bonPresta === "vente";
  const parBon = new Map(), pays = [];
  const note = (code, m, date) => !deduit(bonDe(code)) ? pays.push({ date, desc: `${bonDe(code)?.type === "montant" ? "Carte cadeau" : "Bon cadeau"} ${code}`.trim(), montant: -r2(m) }) : parBon.set(code, r2((parBon.get(code) || 0) + m));
  for (const p of recus) { const m = +p.montant || 0; if (!m) continue; if (p.bonCode) note(p.bonCode, m, p.date); else pays.push({ date: p.date, desc: [MODE_SPA[p.mode] || txt(p.mode), QUOI[p.quoi]].filter(Boolean).join(" - "), montant: -r2(m) }); }
  if (!recus.length && +r.partBon) note(r.bonCode || "", +r.partBon, r.date); // anciens Day Spa repris du tableau
  if (!client.nom) manque.push("nom");
  const lieu = estGrange(r.f) ? "La Grange Ungersheim" : "L'Inspiration", n = +r.n || 1, parPers = !estGrange(r.f), lib = { ...DEF_FACT.desc, ...(cfg.desc || {}) }[r.f] || "Day Spa";
  const lignes = [ligne({ dates: [r.date], chambre: lieu, desc: `${lib}, ${nb(n, "personne")}`, qte: parPers ? n : 1 }, total, taux)];
  let libre = total;
  for (const [code, m] of parBon) {
    const x = r2(Math.min(m, libre)); if (!x) continue; libre = r2(libre - x);
    lignes.push(ligne({ dates: [r.date], chambre: "", desc: `Bon cadeau ${code}${bonDe(code)?.paiement === "Offert" ? " offert" : ", déjà réglé à l'achat"}`.replace("  ", " "), qte: 1 }, -x, taux));
  }
  const totaux = totauxDe(lignes), { paye, solde } = solder(pays, totaux.ttc, alertes);
  const garde = r2(recus.reduce((t, p) => t + (p.bonCode ? 0 : +p.montant || 0), 0));
  const sans = r.statut === "annule" ? (r.acompteGarde === false ? `Annulé, ${argent(garde)} à rembourser` : `Annulé, acompte gardé ${argent(garde)}`)
    : total > 0 && libre <= 0.005 ? `Réglé par le bon ${[...parBon.keys()].map(k => k + (bonDe(k)?.paiement === "Offert" ? " (offert)" : "")).join(", ")}` : "";
  if (!sans && !recus.length) {
    if (r.viaBon) manque.push("bon cadeau à noter dans les paiements du Day Spa");
    else if (r.importe && solde > 0.01) manque.push("paiements à noter dans la fiche Day Spa (ancien tableau)");
  }
  return { manque, alertes, sans, client, doc: { etab: "Domaine La Grange Ungersheim", modele: "domaine", spa: true, client: { ...nomClient(client), adresse: lignesAdresse(client.adresse).join("\n"), pays: client.pays },
    resa: "", ref: "", arr: r.date, dep: r.date, heure: [r.h1, r.h2].filter(Boolean).join(" - "), lignes, totaux, recap: recapDe(lignes), paiements: pays, paye, solde } };
}
/* Day Spa d'un mois ; une annulation sans argent reçu n'a rien à montrer */
export const spaFacturables = (dayspa, mois) => dayspa.filter(r => (r.date || "").startsWith(mois) && (+r.total || 0) > 0 && (r.statut !== "annule" || (r.paiements || []).some(p => !p.bonCode && +p.montant)))
  .sort((a, b) => a.date.localeCompare(b.date) || String(a.h1).localeCompare(String(b.h1)) || a.id.localeCompare(b.id));

/* ---------- choix des réservations et numérotation ---------- */
/* Mois où le séjour est facturé : celui du départ ; à cheval sur deux années, celui du CA (l'année de l'arrivée), comme Amaury le fait */
const aCheval = s => !!s.arr && !!s.dep && s.arr.slice(0, 4) !== s.dep.slice(0, 4);
export const moisFacture = s => aCheval(s) ? s.m?.mois || moisComptable(s.arr, s.dep) : (s.dep || "").slice(0, 7);
/* Séjour facturable : terminé, ou compté dans un mois déjà fini */
export const facturableLe = (s, jour) => (s.dep || "") <= jour || aCheval(s) && moisFacture(s) < jour.slice(0, 7);
/* Séjours facturables d'un mois : confirmés, terminés dans le mois, montant positif, arrivés depuis eviivo */
export const facturables = (sejours, mois) => sejours.filter(s => !s.fx && !s.ical && s.statut === "Confirmée" && moisFacture(s) === mois && r2((+s.montant || 0) + (+s.m?.ajust || 0)) > 0)
  .sort((a, b) => a.dep.localeCompare(b.dep) || a.arr.localeCompare(b.arr) || a.id.localeCompare(b.id));
/* Facture en vigueur d'un séjour : la dernière pièce, si ce n'est pas un avoir */
export function factureDe(factures, sejId) {
  const L = factures.filter(f => f.sej === sejId).sort((a, b) => b.id.localeCompare(a.id));
  return L[0]?.type === "facture" ? L[0] : null;
}
const CLE = n => String(n).padStart(6, "0");
/* pieces = [{ sej, type, doc }] → fiches numérotées à la suite, sans trou, dans l'année de la date de facture (pièce.an : autre suite) */
export function numeroter(factures, pieces, date, prefixe = DEF_FACT.prefixe) {
  const der = {}; for (const f of factures) der[f.an] = Math.max(der[f.an] || 0, f.n || 0);
  return pieces.map(p => { const an = p.an || date.slice(0, 4), n = der[an] = (der[an] || 0) + 1,  numero = `${prefixe}${an}-` + String(n).padStart(5, "0"); return { id: `fa-${an}-${CLE(n)}`, data: { an, n, numero, type: p.type || "facture", sej: p.sej, date, doc: { ...p.doc, numero, date, type: p.type || "facture" } } }; });
}
/* Mois facturé en double : sa propre suite, pour que 2027 commence bien à 00001 */
export const serieDe = doc => { const m = doc.mois || doc.dep.slice(0, 7); return m < DEF_FACT.debut ? m.slice(0, 4) : undefined; };
/* Même contenu ? (la base range les clés dans un autre ordre) */
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
export const differe = (f, doc) => JSON.stringify(canon(f.doc)) !== JSON.stringify(canon({ ...doc, numero: f.numero, date: f.date, type: f.type }));
/* Facture corrigée : même numéro, même date, contenu repris de la fiche ; les dates de correction sont gardées */
export function corriger(f, doc, le) {
  if (f.type !== "facture" || f.envoyeeLe) throw new Error(`la facture ${f.numero} est figée : il faut un avoir`);
  const { id, owner, ...d } = f;
  return { ...d, corrections: [...(f.corrections || []), le], doc: { ...doc, numero: f.numero, date: f.date, type: f.type } };
}
/* Avoir qui annule entièrement une facture */
export function avoirDe(f) {
  const neg = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" && ["pu", "ht", "tva", "ttc", "taxes"].includes(k) ? r2(-v) || 0 : v]));
  return { type: "avoir", sej: f.sej, an: serieDe(f.doc), doc: { ...f.doc, annule: f.numero, lignes: f.doc.lignes.map(neg), totaux: neg(f.doc.totaux), recap: f.doc.recap.map(neg), paiements: [], paye: 0, solde: 0 } };
}
/* « Facture NOM Prénom.pdf » ; si le nom est déjà pris dans le même lot, la date d'arrivée le distingue */
export function nomFichier(d, pris = new Set()) {
  const base = `${d.type === "avoir" ? "Avoir" : "Facture"} ${d.client.nomF} ${d.client.prenom}`.replace(/[\\/:*?"<>|]+/g, "").trim();
  let n = base; if (pris.has(n)) n = `${base} ${d.arr.split("-").reverse().join("-")}`; if (pris.has(n)) n = `${base} ${d.numero}`;
  pris.add(n); return n + ".pdf";
}
