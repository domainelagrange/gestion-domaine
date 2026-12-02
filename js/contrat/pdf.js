/* Contrat de location temporaire du gîte La Grange, en PDF (texte du modèle Word d'Amaury).
   Le PDF est créé dans le navigateur avec jsPDF (texte réel, sélectionnable : DocuSign le lit tel quel).
   d = { nom, adresse, tel, email, arr, dep, hArr, hDep, ad, enf, bebe, anim, animType, ttc, tva } */

const BAILLEUR = ["SASU IG GESTION", "11, rue de Raedersheim", "68190 UNGERSHEIM", "Tél : +33 (0)7 83 35 44 66", "Email : contact@la-grange.alsace"];
const SIRET = "SIRET 899 409 387 00011";
export const GITE_GRANGE = {
  bien: ["MAISON individuelle 3 chambres, salon, cuisine, SPA, sauna, salle de jeux et de détente", "« La Grange » 11, rue de Raedersheim 68190 UNGERSHEIM"],
  capacite: 8, caution: 500
};

/* montants : 1 920,00 € (espaces simples, compatibles avec les polices du PDF) */
export const m2 = n => { const [e, c] = (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).split("."); return e.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + c; };
const dfr = s => s ? s.split("-").reverse().join("/") : "";
export const prixContrat = (ttc, tva = 0.1) => { const ht = Math.round(ttc / (1 + tva) * 100) / 100; return { ttc, ht, tva: Math.round((ttc - ht) * 100) / 100, taux: tva }; };
/* « 2 adultes, 1 enfant, 1 bébé et 1 animal de compagnie (chien) » */
export const personnesTxt = ({ ad, enf, bebe, anim, animType } = {}) => {
  ad = +ad || 0; enf = +enf || 0; bebe = +bebe || 0; anim = +anim || 0;
  const L = [`${ad} adulte${ad > 1 ? "s" : ""}`];
  if (enf) L.push(`${enf} enfant${enf > 1 ? "s" : ""}`);
  if (bebe) L.push(`${bebe} bébé${bebe > 1 ? "s" : ""}`);
  if (anim) L.push(`${anim} ${anim > 1 ? "animaux" : "animal"} de compagnie${String(animType || "").trim() ? ` (${String(animType).trim()})` : ""}`);
  return L.length > 1 ? L.slice(0, -1).join(", ") + " et " + L[L.length - 1] : L[0];
};

let lib = null;
export function chargerJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  if (lib) return lib;
  return lib = new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    s.onload = () => ok(window.jspdf); s.onerror = () => { lib = null; ko(new Error("bibliothèque PDF injoignable (connexion ?)")); };
    document.head.appendChild(s);
  });
}

export async function contratPDF(d) {
  const { jsPDF } = await chargerJsPDF();
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: "Contrat de location temporaire", author: "SASU IG GESTION", subject: `La Grange du ${dfr(d.arr)} au ${dfr(d.dep)}` });
  const X = 22, W = 210 - 22 - 20, BOTTOM = 272, FS = 10.5, LH = 5;
  let y = 24, page = 1;
  const font = (st = "normal", sz = FS) => { doc.setFont("helvetica", st); doc.setFontSize(sz); };
  const foot = () => { font("normal", 9); doc.setTextColor(110); doc.text(String(page), 210 - 20, 287, { align: "right" }); doc.setTextColor(0); font(); };
  const need = h => { if (y + h > BOTTOM) { foot(); doc.addPage(); page++; y = 24; } };
  /* paragraphe justifié (dernière ligne alignée à gauche) */
  const para = (txt, { indent = 0, st = "normal", gap = 3.2, justify = true, sz = FS } = {}) => {
    font(st, sz);
    const w = W - indent, lines = doc.splitTextToSize(txt, w);
    lines.forEach((ln, i) => {
      need(LH);
      if (justify && i < lines.length - 1 && ln.includes(" ")) doc.text(ln, X + indent, y, { align: "justify", maxWidth: w });
      else doc.text(ln, X + indent, y);
      y += LH;
    });
    y += gap; font();
  };
  const ligne = (label, val) => { // « Nom   Mickael SABET »
    font("normal"); need(LH); doc.text(label, X + 12, y);
    font("bold"); const lines = doc.splitTextToSize(val || "", W - 40);
    lines.forEach((ln, i) => { if (i) { y += LH; need(LH); } doc.text(ln, X + 36, y); });
    y += LH + 2; font();
  };

  font("bold", 16); doc.text("Contrat de location temporaire", 105, y, { align: "center" }); y += 12;
  para("Entre les soussignés", { gap: 2 });
  BAILLEUR.forEach((l, i) => { font(i ? "normal" : "bold"); doc.text(l, X + 12, y); if (i === BAILLEUR.length - 1) { font("normal", 9.5); doc.text(SIRET, X + W, y, { align: "right" }); } y += LH; });
  y += 2; para("Désigné ci-après sous le « bailleur »", { gap: 4 });
  font("bold"); doc.text("Et", X, y); font(); y += LH + 1;
  ligne("Nom", d.nom);
  ligne("Adresse", String(d.adresse || "").replace(/\s*\n\s*/g, ", "));
  ligne("Téléphone", d.tel);
  ligne("Courriel", d.email);
  para("Désigné ci-après sous le « locataire » il est convenu ce qui suit", { gap: 4 });
  para(`Le bailleur met à la disposition du locataire pour la période du ${dfr(d.arr)} à partir de ${d.hArr || "17h"} au ${dfr(d.dep)} avant ${d.hDep || "10h"} pour ${personnesTxt(d)}.`, { st: "bold" });
  para("Le bien suivant :", { gap: 2 });
  GITE_GRANGE.bien.forEach(l => para(l, { indent: 12, gap: 0, justify: false })); y += 3.2;
  para(`Le logement correspond à une capacité maximale de ${GITE_GRANGE.capacite} personnes. Si le nombre de locataires dépasse la capacité indiquée lors de la réservation le propriétaire se réserve le droit de rompre le contrat, le prix de la location restant acquis en dédommagement au bailleur, ou de réclamer un supplément par personne supplémentaire.`);
  para("La location ne pourra être reconduite sans l'accord préalable et écrit du bailleur ou de son mandataire.");
  para("Le logement est destiné à l'usage exclusif d'habitation à titre de résidence temporaire de vacances du locataire qui ne pourra en aucun cas y exercer d'activité professionnelle ni en faire sa résidence principale ou professionnelle ni y exercer toute activité contraire aux bonnes mœurs ou à la loi française.");
  para("Le locataire jouira des biens et les entretiendra en bon père de famille comme villégiature de vacances exclusivement. Il certifie sur l'honneur être assuré en responsabilité civile, le contrat du propriétaire ne prévoyant pas de renonciation à recours, et multirisques villégiature pour lui-même et les personnes l'accompagnant.");
  para("« La Grange » étant non fumeur, un espace leur est dédié à l'extérieur.");
  para("Les animaux domestiques sont tolérés sous réserve de l'accord du bailleur. Des CANISACS sont à votre disposition pour le ramassage de leurs déjections. En cas de non respect des installations ou de l'environnement, un supplément pour frais de nettoyage pourrait être réclamé.");
  para("Les locaux étant protégés par un système d'alarme relié à un opérateur, la non mise en service par le locataire des alarmes de « La Grange » en cas d'absence relève de sa responsabilité.");
  para("Le non fonctionnement des multimédias ne saurait donner lieu à dédommagement, le bailleur ne pouvant en aucun cas en être tenu pour responsable.");
  para("La navigation sur Internet ou Netflix et l'utilisation du SPA, du SAUNA, du banc de musculation, du Babyfoot et du billard se fait sous la seule responsabilité du locataire qui reconnait avoir pris connaissance des règlements concernant ces éléments de loisirs.");
  para("Les installations sanitaires, puissance des réseaux etc. sont prévues pour huit adultes maximum (2 chambres à coucher + une chambre double avec lits de 160, literie complète et draps fournis ainsi que draps de bain et serviettes de toilette excepté gants de toilette).");
  para("Pour le respect et la tranquillité des voisins nous vous demandons de bien vouloir éviter les bruits après 22 h et éteindre les lumières extérieures à votre coucher.");
  para(`S'agissant d'un logement meublé saisonnier une caution de ${m2(GITE_GRANGE.caution)} € payable par chèque, carte bancaire ou espèces, vous sera réclamée à votre arrivée (sauf pour les réservations effectuées par AirBnB). En cas de paiement par carte bancaire la prise d'empreinte fait office de caution et restera active 7 jours. Elle sera donc renouvelée en cas de séjour plus long. En cas de paiement par chèque il ne sera encaissé qu'en cas de retenue de caution.`);
  para("Cette somme sert à garantir les sommes éventuellement dues après état des lieux de sortie si l'appartement, les installations, les équipements et le mobilier avaient subi des dégradations ou tout autre préjudice, ainsi qu'à régler les dépassements de consommations téléphoniques et d'accès à Internet sur la base des états France Télécom et pourvoyeur d'accès sur la période de location. Le solde sera restitué au maximum dans les 15 jours par le bailleur.");
  const p = prixContrat(d.ttc, d.tva ?? 0.1);
  para(`La présente location est consentie au prix de ${m2(p.ht)} € HT + ${m2(p.tva)} € TVA ${Math.round(p.taux * 100)} % soit ${m2(p.ttc)} € TTC hors taxe de séjour.`, { st: "bold" });
  para("Le prix de la location devra être réglé de la manière suivante lors de votre réservation via notre site www.la-grange.alsace, téléphone ou mail. Paiement en CB directement en ligne. Acompte de 50 % 30 jours avant votre séjour, le solde 1 semaine avant votre arrivée.");
  para("Pour toute réservation sur des sites tiers veuillez vous référer aux conditions générales des sites concernés.", { indent: 12, justify: false });
  para("En cas d'annulation avant le séjour, les frais de dédit suivants seront retenus :", { gap: 1.5 });
  ["Plus de 30 jours avant le séjour : pas de facturation", "Entre 30 jours et 7 jours avant le séjour : 50 % du prix de la location", "Moins de 7 jours avant le séjour : aucun remboursement"]
    .forEach(l => para("•  " + l, { indent: 12, gap: 0.5, justify: false }));
  y += 3;
  para("En signant le contrat, la location du meublé sera consentie et acceptée pour une durée dûment déterminée par celui-ci. A l'expiration de cette période le contrat de location prendra fin de plein droit et le locataire devra quitter les lieux.");
  para("Le locataire signataire du présent contrat se porte garant de l'acceptation par tous les participants du règlement intérieur et des termes du contrat et de leur respect.");
  para("En cas de litige dans l'interprétation du contrat ou son exécution, il sera fait application des règles légales françaises de compétence.", { gap: 6 });
  /* signatures : place libre sous chaque titre pour les champs DocuSign */
  need(62);
  para("Fait en double exemplaire, le", { gap: 6, justify: false });
  font("bold"); doc.text("SIGNATURE DU BAILLEUR", X + W * 0.25, y, { align: "center" }); doc.text("SIGNATURE DU LOCATAIRE", X + W * 0.75, y, { align: "center" }); font();
  y += 42;
  need(30);
  para("Conformément à la loi « informatique et libertés » du 6 janvier 1978 modifiée en 2004, vous bénéficiez d'un droit d'accès et de rectification aux informations qui vous concernent, que vous pouvez exercer en vous adressant à SASU IG GESTION représentée par sa gérante Madame Roxane GRISS 11, rue de Raedersheim 68190 UNGERSHEIM SIRET 899 409 387 00011 courriel : lagrange.ungersheim@gmail.com. Ces informations ne sont destinées qu'à la SASU IG GESTION pour le respect des obligations légales et les besoins de sa gestion.", { sz: 9, st: "bold" });
  foot();
  return doc;
}

export const nomFichierContrat = d => {
  const parts = String(d.nom || "client").trim().split(/\s+/);
  const nomFam = parts.filter(w => w.length > 1 && w === w.toUpperCase()).join(" ");
  const reste = parts.filter(w => !(w.length > 1 && w === w.toUpperCase())).join(" ");
  const nom = nomFam ? `${nomFam} ${reste}`.trim() : parts.join(" ");
  return `contrat de location ${nom}.pdf`.replace(/[\\/:*?"<>|]+/g, "");
};
