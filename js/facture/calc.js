/*
  Factures des séjours : contrôle des informations du client, lignes, TVA et paiements.
  Module sans dépendance au navigateur (testable avec Node). Le dessin du PDF est dans pdf.js, l'écran dans vue.js.

  Sur la réservation (collection « sejours »), champ fa = informations de facturation saisies dans la fiche :
    { nom, prenom, civ, societe, pays, adresse, extra (libellé du supplément), extraTva, eviivo (N° de la facture déjà faite dans eviivo) }
  Collection « factures », id « fa-<numéro> » : { n, numero, type: "facture" | "avoir", sej, date, doc, envoyeeLe, corrections } ; doc = contenu du PDF.
  Une facture est figée au premier envoi (envoyeeLe ; envoi = "client" ou "cloture" du mois pour la comptabilité). Avant, on peut la rééditer sous le même numéro.
*/
import { calc, r2 } from "../ca/calc.js";
import { decouperNom, civiliteDuPrenom } from "../contrat/prenoms.js";

export const COL_FA = "factures";
export const DEF_FACT = {
  prefixe: "DLG-",
  desc: {
    Auto: "Chambre Lits Jumeaux avec Salle de Bains Privative", Train: "Chambre Familiale avec Salle de Bains Privative",
    Textile: "Chambre Double avec Salle de Bains Privative", Jouet: "Chambre avec Salle de Bains Privative", Gite: "Gîte entier L'Inspiration",
    grange: "Gîte \"La Grange Ungersheim\" Détente & Loisirs", onirique: "Location du gîte", authentique: "Location du gîte"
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
export function clientDe(s, fiche) {
  const f = s.fa || {}, rep = fiche?.reponses || {}, ov = fiche?.contrat || {};
  const d = s.nomF ? { prenom: s.prenomF || "", nom: s.nomF } : decouperNom(ov.nom || rep.nom || s.client, s.client);
  const prenom = capit(txt(f.prenom || d.prenom)), nom = maj(txt(f.nom || d.nom));
  const c = f.civ ?? (rep.civ || civiliteDuPrenom(`${prenom} X`));
  const { adresse, pays: pa } = separerPays(f.adresse || ov.adresse || rep.adresse), pays = txt(f.pays) || pa;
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

/* Canal où la plateforme encaisse : Airbnb encaisse tout (taxe de séjour comprise), les autres l'hébergement seul */
const SANS_AGENCE = ["Site web", "Direct", "Autre", ""];

export function preparer(s, { P, paiements = [], fiche = null, cfg = {} }) {
  const c = calc(s, P), f = s.fa || {}, client = clientDe(s, fiche), manque = [], alertes = [];
  const gite = !!P.ents.find(e => e.id === s.ent)?.gite, desc = { ...DEF_FACT.desc, ...(cfg.desc || {}) };
  const m = s.m || {}, ad = +(m.ad ?? s.ad) || 0, enf = +(m.enf ?? s.enf) || 0;
  if (!client.nom) manque.push("nom");
  if (!client.prenom) manque.push("prénom");
  if (gite && !adresseComplete(client.adresse)) manque.push(client.adresse ? "adresse incomplète" : "adresse");
  if (!client.pays) manque.push("pays");

  const ch = s.nomCh || "", heb = s.rch == null ? null : r2(s.rch), horsTaxe = r2(c.montant - c.taxe), taux = P.tva;
  const supp = heb == null ? 0 : r2(horsTaxe - heb);
  if (heb == null) manque.push("détail des montants (refaire l'import eviivo)");
  const n = c.nuits || 1, dates = nuits(s.arr, n);
  const lignes = [ligne({ dates, chambre: ch, desc: desc[s.ch] || desc[s.ent] || "Hébergement", qte: n }, supp ? heb : horsTaxe, taux)];
  if (c.taxe) lignes.push({ dates, chambre: ch, desc: `Taxe de séjour ${nb(ad, "Adulte")} ${nb(enf, "Enfant")}`, pu: 0, qte: n, ht: 0, taux: 0, tva: c.taxe, ttc: c.taxe, taxe: true });
  const extraAuto = supp < 0 ? "Remise" : extrasLisibles(s.extras);
  if (supp) {
    const lib = txt(f.extra) || extraAuto;
    if (!lib) manque.push("libellé du supplément");
    lignes.push(ligne({ dates: [s.dep], chambre: ch, desc: lib || "Supplément", qte: 1 }, supp, f.extraTva ?? taux));
  }
  const som = (k, L) => r2(L.reduce((t, l) => t + l[k], 0)), biens = lignes.filter(l => !l.taxe);
  const totaux = { ht: som("ht", biens), tva: som("tva", biens), taxes: c.taxe, ttc: som("ttc", lignes) };
  const recap = [...new Set(lignes.map(l => l.taux))].sort((a, b) => b - a).map(t => { const L = lignes.filter(l => l.taux === t); return { taux: t, ht: som("ht", L), tva: som("tva", L), ttc: som("ttc", L) }; });

  /* paiements : ceux d'eviivo, puis ce que la plateforme a encaissé (absent du rapport des paiements) */
  const pays = paiements.map(p => ({ date: p.date, desc: [p.meth, p.desc].map(txt).filter(Boolean).join(" - "), montant: -r2(p.carte || p.caisse || 0) })).filter(p => p.montant);
  const reste = r2(totaux.ttc + pays.reduce((t, p) => t + p.montant, 0));
  if (!SANS_AGENCE.includes(s.canal || "") && reste > 0) {
    const ag = s.canal === "Airbnb" ? reste : Math.min(reste, lignes[0].ttc);
    pays.push({ date: s.resaLe || s.arr, desc: "Payé via une Agence en ligne *", montant: -r2(ag) });
  }
  pays.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const paye = r2(pays.reduce((t, p) => t + p.montant, 0)), solde = r2(totaux.ttc + paye);
  if (solde > 0.01) alertes.push(`reste à payer ${solde.toFixed(2).replace(".", ",")} €`);
  if (solde < -0.01) alertes.push(`trop-perçu ${(-solde).toFixed(2).replace(".", ",")} €`);
  if (f.extraTva == null && Math.abs(c.tva - totaux.tva) > 0.03) alertes.push("TVA corrigée à la main dans la fiche : la facture applique le taux normal");

  return { manque, alertes, supp, extraAuto, gite, client,
    doc: { etab: s.etab || "", modele: s.ent === "grange" ? "grange" : "domaine", client: { nom: [client.civ, client.prenom, client.nom].filter(Boolean).join(" "), nomF: client.nom, prenom: client.prenom, societe: client.societe, adresse: gite ? lignesAdresse(client.adresse).join("\n") : "", pays: client.pays },
      resa: s.id, ref: s.refAchat || "", arr: s.arr, dep: s.dep, lignes, totaux, recap, paiements: pays, paye, solde } };
}

/* ---------- choix des réservations et numérotation ---------- */
/* Séjours facturables d'un mois : confirmés, terminés dans le mois, montant positif, arrivés depuis eviivo */
export const facturables = (sejours, mois) => sejours.filter(s => !s.fx && !s.ical && s.statut === "Confirmée" && (s.dep || "").startsWith(mois) && r2((+s.montant || 0) + (+s.m?.ajust || 0)) > 0)
  .sort((a, b) => a.dep.localeCompare(b.dep) || a.arr.localeCompare(b.arr) || a.id.localeCompare(b.id));
/* Facture en vigueur d'un séjour : la dernière pièce, si ce n'est pas un avoir */
export function factureDe(factures, sejId) {
  const L = factures.filter(f => f.sej === sejId).sort((a, b) => b.n - a.n);
  return L[0]?.type === "facture" ? L[0] : null;
}
const CLE = n => String(n).padStart(6, "0");
/* pieces = [{ sej, type, doc }] → fiches numérotées à la suite, sans trou */
export function numeroter(factures, pieces, date, prefixe = DEF_FACT.prefixe) {
  let n = factures.reduce((m, f) => Math.max(m, f.n || 0), 0);
  return pieces.map(p => { n++; const numero = prefixe + String(n).padStart(5, "0"); return { id: "fa-" + CLE(n), data: { n, numero, type: p.type || "facture", sej: p.sej, date, doc: { ...p.doc, numero, date, type: p.type || "facture" } } }; });
}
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
  return { type: "avoir", sej: f.sej, doc: { ...f.doc, annule: f.numero, lignes: f.doc.lignes.map(neg), totaux: neg(f.doc.totaux), recap: f.doc.recap.map(neg), paiements: [], paye: 0, solde: 0 } };
}
/* « Facture NOM Prénom.pdf » ; si le nom est déjà pris dans le même lot, la date d'arrivée le distingue */
export function nomFichier(d, pris = new Set()) {
  const base = `${d.type === "avoir" ? "Avoir" : "Facture"} ${d.client.nomF} ${d.client.prenom}`.replace(/[\\/:*?"<>|]+/g, "").trim();
  let n = base; if (pris.has(n)) n = `${base} ${d.arr.split("-").reverse().join("-")}`; if (pris.has(n)) n = `${base} ${d.numero}`;
  pris.add(n); return n + ".pdf";
}
