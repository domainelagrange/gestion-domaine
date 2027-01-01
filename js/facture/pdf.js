/* Facture en PDF, mise en page reprise à l'identique des factures eviivo (positions en points, page A4).
   Deux en-têtes : le Domaine (chambres) et La Grange, dont le logo plus haut décale toute la page de 13,4 points. */
import { chargerJsPDF } from "../contrat/pdf.js";
import { SOCIETE } from "./calc.js";

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const dateF = s => s ? `${s.slice(8, 10)}-${MOIS[+s.slice(5, 7) - 1]}-${s.slice(2, 4)}` : "";
export const eurF = n => { const [e, c] = Math.abs(n).toFixed(2).split("."); return `€${n < -0.004 ? "-" : ""}${e.replace(/\B(?=(\d{3})+$)/g, "\u00a0")},${c}`; };
const pctF = t => (t * 100).toFixed(2).replace(".", ",") + "%";
const NOIR = [0, 0, 0], TEXTE = [66, 66, 66], GRIS = [117, 117, 117], PIED = [189, 189, 189], TETE = [56, 58, 61];
const G = 17.9, D = 577.6;

let res = null, DY = 0;
const b64 = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`fichier introuvable : ${url}`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const ressources = () => res ||= Promise.all(["fonts/roboto-regular.ttf", "fonts/roboto-medium.ttf", "img/logo-domaine.jpg", "img/logo-la-grange.jpg"].map(b64)).catch(e => { res = null; throw e; });

/* docs = contenus de factures (voir calc.js) ; une facture = deux pages, comme le modèle */
export async function facturesPDF(docs) {
  const [{ jsPDF }, [reg, med, domaine, grange]] = await Promise.all([chargerJsPDF(), ressources()]);
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.addFileToVFS("r.ttf", reg); pdf.addFont("r.ttf", "Roboto", "normal");
  pdf.addFileToVFS("m.ttf", med); pdf.addFont("m.ttf", "Roboto", "bold");
  pdf.setProperties({ title: docs.length === 1 ? `${docs[0].type === "avoir" ? "Avoir" : "Facture"} | ${docs[0].numero}` : "Factures", author: SOCIETE.nom });
  docs.forEach((d, i) => { if (i) pdf.addPage(); const g = d.modele === "grange", logo = g ? grange : domaine; DY = g ? 13.4 : 0; page1(pdf, d, logo); if (d.essai) filigrane(pdf); pdf.addPage(); page2(pdf, d, logo); if (d.essai) filigrane(pdf); });
  DY = 0; return pdf;
}

/* y = haut de la ligne de texte, comme mesuré sur le modèle */
function ecrire(pdf, t, x, y, { sz = 8.93, c = TEXTE, b = false, al = "left" } = {}) {
  pdf.setFont("Roboto", b ? "bold" : "normal"); pdf.setFontSize(sz); pdf.setTextColor(...c);
  pdf.text(String(t), x, y + DY + sz * 0.97, { align: al });
}
const couper = (pdf, t, w) => { pdf.setFont("Roboto", "normal"); pdf.setFontSize(8.93); return pdf.splitTextToSize(String(t), w); };
function trait(pdf, y, x0 = G, x1 = D) { pdf.setDrawColor(238); pdf.setLineWidth(0.75); pdf.setLineDashPattern([], 0); pdf.line(x0, y + DY, x1, y + DY); }
function tirets(pdf, y, x0 = 0, x1 = 595.3) { pdf.setDrawColor(245); pdf.setLineWidth(0.75); pdf.setLineDashPattern([2.2, 1.5], 0); pdf.line(x0, y + DY, x1, y + DY); pdf.setLineDashPattern([], 0); }
function entete(pdf, logo) {
  if (DY) pdf.addImage(logo, "JPEG", 225.5, 10.4, 143.7, 80.4, "grange", "FAST"); else pdf.addImage(logo, "JPEG", 237.5, 16.4, 115, 55.2, "domaine", "FAST");
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(10.42); pdf.setTextColor(...TETE);
  pdf.text(DY ? SOCIETE.telPied : SOCIETE.tel, 297.4, 88.5 + DY, { align: "center" }); pdf.text(SOCIETE.mail, 297.4, 98.9 + DY, { align: "center" });
}
/* Essai : sans valeur, impossible à confondre avec une vraie facture */
function filigrane(pdf) { pdf.setFont("helvetica", "bold"); pdf.setFontSize(110); pdf.setTextColor(238, 205, 196); pdf.text("ESSAI", 190, 790, { angle: 30 }); }
function pied(pdf, d, y, page) {
  const o = { sz: 7.44, c: PIED, al: "center" };
  ecrire(pdf, `${d.etab}${page === 1 ? "," : ""} ${SOCIETE.adresse}`, 297.7, y, o);
  ecrire(pdf, `Tel: ${SOCIETE.telPied} eMail: ${d.modele === "grange" ? SOCIETE.mailGrange : SOCIETE.mail} ${SOCIETE.site}`, 297.7, y + 7.4, o);
  ecrire(pdf, `N° Société / Immatriculation: ${SOCIETE.siret}`, 297.7, y + 14.8, o);
  ecrire(pdf, `Facturation:: ${SOCIETE.nom}`, 297.7, y + (page === 1 ? 22.3 : 29.8), o);
}
const hauteur = (n, deux) => n <= 1 ? 23.85 : deux + (n - 2) * 10.43;
/* rangée de tableau : cellules [texte, x, alignement, largeur], centrées en hauteur ; renvoie le bas de la rangée */
function rangee(pdf, y, cells, x1 = D, deux = 35.75) {
  const L = cells.map(([t, x, al, w]) => [Array.isArray(t) ? t : w ? couper(pdf, t, w) : [t], x, al]), h = hauteur(Math.max(...L.map(l => l[0].length)), deux);
  L.forEach(([ls, x, al]) => ls.forEach((t, i) => ecrire(pdf, t, x, y + h / 2 - 0.5 - ls.length * 5.215 + i * 10.43, { al })));
  trait(pdf, y + h, G, x1); return y + h;
}

function page1(pdf, d, logo) {
  entete(pdf, logo);
  ecrire(pdf, d.type === "avoir" ? "Avoir" : "Facture", G, 118.4, { sz: 13.4, c: NOIR });
  ecrire(pdf, d.client.nom, G, 154.1, { b: true });
  const ya = d.client.societe ? 180.9 : 167.5;
  if (d.client.societe) { const t = "Nom de société :"; ecrire(pdf, t, G, 167.5, { b: true }); ecrire(pdf, d.client.societe, G + pdf.getTextWidth(t) + 2.3, 167.5); }
  [...(d.client.adresse ? couper(pdf, d.client.adresse, 300) : []), d.client.pays].filter(Boolean).forEach((l, i) => ecrire(pdf, l, G, ya + i * 10.43));
  ecrire(pdf, d.etab, D, 154.1, { b: true, al: "right" }); ecrire(pdf, SOCIETE.nom, D, 164.5, { b: true, al: "right" });
  let y = 174.9;
  for (const [k, v] of [["Numéro de TVA / taxe", SOCIETE.tvaIntra], [d.type === "avoir" ? "N° Avoir" : "N° Facture", d.numero], d.annule && ["Annule la facture", d.annule], d.resa && ["Réservation", d.resa], d.ref && ["Référence", d.ref], ...(d.spa ? [["Day Spa du", dateF(d.arr)], d.heure && ["Horaire", d.heure]] : [["Arrivée le", dateF(d.arr)], ["Départ le", dateF(d.dep)]]), ["Date", dateF(d.date)]].filter(Boolean)) {
    ecrire(pdf, k + " :", 485.9, y, { b: true, al: "right" }); ecrire(pdf, v, D, y, { c: GRIS, al: "right" }); y += 10.43;
  }
  y = Math.max(257.6, y + 9.8); // 257.6 sur le modèle
  const T = { sz: 9.67, c: GRIS }, R = { ...T, al: "right" };
  [["Date", 22.3], [d.spa ? "Lieu" : "Chambre", 95.5], ["Description", 192.9]].forEach(([t, x]) => ecrire(pdf, t, x, y + 5.2, T));
  [["P.U.", 371.6], ["Qté", 394.4], ["Prix H.T", 440.4], ["T.T.C", D]].forEach(([t, x]) => ecrire(pdf, t, x, y + 5.2, R));
  ecrire(pdf, "Taux de", 485.9, y, R); ecrire(pdf, "TVA", 485.9, y + 11.1, R); ecrire(pdf, "TVA /", 527.2, y, R); ecrire(pdf, "Taxes", 527.2, y + 11.1, R);
  y += 29.35; tirets(pdf, y);
  for (const l of d.lignes) y = rangee(pdf, y, [[l.dates.map(dateF), 22.3], [l.chambre, 95.5, "left", 92], [l.desc, 197.3, "left", 118], [eurF(l.pu), 371.6, "right"], [l.qte, 394.4, "right"], [eurF(l.ht), 440.4, "right"], [pctF(l.taux), 485.9, "right"], [eurF(l.tva), 531.6, "right"], [eurF(l.ttc), D, "right"]]);
  y += 8.5;
  for (const [k, v, b] of [["Total H.T", d.totaux.ht], ["Total TVA", d.totaux.tva], ["Autres taxes", d.totaux.taxes], ["Total T.T.C", d.totaux.ttc, true]]) { ecrire(pdf, k, 501.2, y, { b: true, al: "right" }); ecrire(pdf, eurF(v), D, y, { b, al: "right" }); y += 11.9; }
  y += 13.4;
  ecrire(pdf, "Récapitulatif TVA / taxes", G, y, { sz: 11.9, c: [33, 33, 33] }); y += 29.1;
  ecrire(pdf, "Prix H.T", 22.3, y, T); ecrire(pdf, "Taux de TVA", 186.6, y, R); ecrire(pdf, "TVA / Taxes", 255.8, y, R); ecrire(pdf, "T.T.C", 351.3, y, R);
  y += 21.1; tirets(pdf, y, G, 357.3);
  for (const r of d.recap) y = rangee(pdf, y, [[eurF(r.ht), 22.3], [pctF(r.taux), 186.6, "right"], [eurF(r.tva), 255.8, "right"], [eurF(r.ttc), 351.3, "right"]], 357.3);
  pied(pdf, d, y + 6.3, 1);
}

function page2(pdf, d, logo) {
  entete(pdf, logo);
  const S = { sz: 10.42, al: "right" }, T = { sz: 9.67, c: GRIS };
  const tot = (k, v, y, b) => { ecrire(pdf, k + ":", 462.6, y, { ...S, b }); ecrire(pdf, eurF(v), D, y, { ...S, c: GRIS }); };
  ecrire(pdf, "Paiements", 7.4, 136.2, { sz: 13.4, c: NOIR });
  tot("Total", d.totaux.ttc, 186.1);
  ecrire(pdf, "Date", 22.3, 222.6, T); ecrire(pdf, "Description", 107.8, 222.6, T); ecrire(pdf, "Montant", 276.9, 222.6, T);
  let y = 246.75; tirets(pdf, y);
  d.paiements.forEach(p => { y = rangee(pdf, y, [[dateF(p.date), 22.3], [p.desc, 107.8, "left", 160], [eurF(p.montant), 276.9]], D, 30.5); });
  tot("Total", d.paye, y + 17.2); tot("Solde", d.solde, y + 51.4, true);
  pied(pdf, d, y + 84.9, 2);
}
