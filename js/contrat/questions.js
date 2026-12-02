/* Questions du formulaire client du gîte (reprise du Google Forms « Informations nécessaires à la préparation de votre séjour »),
   en français, allemand et anglais. Partagé par la page publique (formulaire.html) et la fiche client de l'appli. */

export const LANGS = [["fr", "Français"], ["de", "Deutsch"], ["en", "English"]];

/* [clé, libellé FR, DE, EN, maximum] */
export const PEIGNOIRS = [
  ["sm", "Adulte S/M", "Erwachsene S/M", "Adult S/M", 8],
  ["lxl", "Adulte L/XL", "Erwachsene L/XL", "Adult L/XL", 8],
  ["xxl", "Adulte XXL/3XL", "Erwachsene XXL/3XL", "Adult XXL/3XL", 4],
  ["e56", "Enfant 5-6 ans", "Kind 5-6 Jahre", "Child 5-6 years", 1],
  ["e78", "Enfant 7-8 ans", "Kind 7-8 Jahre", "Child 7-8 years", 2],
  ["e910", "Enfant 9-10 ans", "Kind 9-10 Jahre", "Child 9-10 years", 2],
  ["e1112", "Enfant 11-12 ans", "Kind 11-12 Jahre", "Child 11-12 years", 1]
];
export const CHAUSSONS = [
  ["m", "M (35/40)", "M (35/40)", "M (35/40)", 8],
  ["l", "L (41/43)", "L (41/43)", "L (41/43)", 8],
  ["xl", "XL (44/46)", "XL (44/46)", "XL (44/46)", 8]
];
export const BEBE = [
  ["lit1", "Lit parapluie n°1", "Reisebett Nr. 1", "Travel cot no. 1"],
  ["lit2", "Lit parapluie n°2", "Reisebett Nr. 2", "Travel cot no. 2"],
  ["langer", "Matelas à langer", "Wickelauflage", "Changing mat"],
  ["baignoire", "Baignoire bébé", "Babybadewanne", "Baby bath"],
  ["chaise1", "Chaise haute n°1", "Hochstuhl Nr. 1", "High chair no. 1"],
  ["chaise2", "Chaise haute n°2", "Hochstuhl Nr. 2", "High chair no. 2"],
  ["vaisselle", "Vaisselle en plastique", "Kunststoffgeschirr", "Plastic dishes"],
  ["reducteur", "Réducteur de toilette", "Toilettensitz für Kinder", "Child toilet seat"]
];
export const ANIMAUX_TYPES = [["chien", "Chien", "Hund", "Dog"], ["chat", "Chat", "Katze", "Cat"], ["autre", "Autre", "Andere", "Other"]];
export const ANIMAUX_MAT = [
  ["gam1", "Lot de 2 gamelles n°1", "2 Näpfe (Set Nr. 1)", "Set of 2 bowls no. 1"],
  ["gam2", "Lot de 2 gamelles n°2", "2 Näpfe (Set Nr. 2)", "Set of 2 bowls no. 2"],
  ["tapis1", "Tapis n°1 (grand)", "Decke Nr. 1 (groß)", "Mat no. 1 (large)"],
  ["tapis2", "Tapis n°2 (petit)", "Decke Nr. 2 (klein)", "Mat no. 2 (small)"],
  ["canisacs", "Canisacs (sacs à déjections)", "Hundekotbeutel", "Dog waste bags"]
];
export const PETITDEJ = [
  ["oui", "Oui (nous vous enverrons un mail pour faire votre choix)", "Ja (wir senden Ihnen eine E-Mail, damit Sie wählen können)", "Yes (we will email you so you can choose)"],
  ["non", "Non (possibilité de changer d'avis même le jour de votre arrivée !)", "Nein (Sie können es sich bis zum Anreisetag noch anders überlegen!)", "No (you can still change your mind on the day you arrive!)"],
  ["deja", "J'ai déjà réservé mes formules lors de la réservation", "Ich habe meine Frühstücksangebote bereits bei der Buchung reserviert", "I already booked my breakfast when I made the reservation"]
];
const LI = { fr: 1, de: 2, en: 3 };
export const lib = (row, l) => row[LI[l] || 1];

export const T = {
  fr: {
    titre: "Informations nécessaires à la préparation de votre séjour",
    intro: "Merci de remplir ce formulaire : il nous permet de préparer le gîte pour vous et d'établir votre contrat de location.",
    sejour: "Votre séjour", du: "du", au: "au",
    s_sign: "Coordonnées de la personne qui signe le contrat",
    civ: "Civilité", civF: "Madame", civM: "Monsieur", nom: "Nom et prénom", adresse: "Adresse postale complète (n°, rue, code postal, ville, pays)", email: "Adresse e-mail", tel: "Numéro de téléphone", naissance: "Date de naissance",
    s_hotes: "Les personnes qui séjournent", nb: "Nombre total de personnes (adultes et enfants, vous compris)",
    hote: "Personne", hote_nom: "Nom et prénom", hote_naiss: "Date de naissance",
    s_peignoirs: "Peignoirs et chaussons", peignoirs: "Nombre de peignoirs par taille", chaussons: "Nombre de paires de chaussons par taille",
    s_bebe: "Matériel de puériculture", bebe_q: "Voyagez-vous avec un ou des enfants en bas âge ?", bebe_mat: "Cochez le matériel dont vous aurez besoin (mis à disposition gratuitement)",
    s_animaux: "Animaux de compagnie", anim_q: "Voyagez-vous avec des animaux ?", anim_nb: "Combien d'animaux voyagent avec vous ?", anim_type: "De quel type d'animaux s'agit-il ?", anim_autre: "Précisez", anim_mat: "De quel matériel avez-vous besoin ? (mis à disposition gratuitement)",
    s_event: "Votre séjour", event_q: "Fêtez-vous un événement particulier pendant votre séjour ?", event_quoi: "De quel événement s'agit-il ?", event_dem: "Avez-vous des demandes particulières pour cet événement ?",
    s_rem: "Remarques", rem: "Avez-vous des questions, remarques ou demandes particulières ?",
    s_pdj: "Petits-déjeuners", pdj_intro: "Le Domaine La Grange vous propose des formules petit-déjeuner.", pdj_q: "Souhaitez-vous profiter des formules petit-déjeuner ?",
    oui: "Oui", non: "Non", facultatif: "facultatif", obligatoire: "Merci de répondre à cette question.",
    envoyer: "Envoyer mes informations", envoi: "Envoi…",
    merci: "Merci, vos informations sont bien enregistrées !", merci2: "Nous préparons votre contrat de location et le gîte.", erreurMail: "Si vous avez remarqué une erreur dans vos réponses, écrivez-nous simplement à contact@la-grange.alsace.",
    deja: "Vos informations nous sont bien parvenues le {d}. Merci !",
    invalide: "Ce lien n'est pas valide. Merci d'utiliser le lien reçu par e-mail ou de nous contacter.",
    ferme: "Ce séjour a déjà commencé : le formulaire est fermé. Pour toute modification, contactez-nous.",
    erreur: "L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez.",
    contact: "Une question ? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  },
  de: {
    titre: "Informationen, die für die Vorbereitung Ihres Aufenthalts erforderlich sind",
    intro: "Bitte füllen Sie dieses Formular aus: So können wir das Ferienhaus für Sie vorbereiten und Ihren Mietvertrag erstellen.",
    sejour: "Ihr Aufenthalt", du: "vom", au: "bis",
    s_sign: "Angaben zur Person, die den Vertrag unterschreibt",
    civ: "Anrede", civF: "Frau", civM: "Herr", nom: "Name und Vorname", adresse: "Vollständige Postanschrift (Nr., Straße, PLZ, Ort, Land)", email: "E-Mail-Adresse", tel: "Telefonnummer", naissance: "Geburtsdatum",
    s_hotes: "Die anreisenden Personen", nb: "Gesamtzahl der Personen (Erwachsene und Kinder, Sie eingeschlossen)",
    hote: "Person", hote_nom: "Name und Vorname", hote_naiss: "Geburtsdatum",
    s_peignoirs: "Bademäntel und Hausschuhe", peignoirs: "Anzahl der Bademäntel pro Größe", chaussons: "Anzahl der Paar Hausschuhe pro Größe",
    s_bebe: "Babyausstattung", bebe_q: "Reisen Sie mit einem oder mehreren Kleinkindern?", bebe_mat: "Kreuzen Sie die Ausstattung an, die Sie benötigen (kostenlos zur Verfügung gestellt)",
    s_animaux: "Haustiere", anim_q: "Reisen Sie mit Haustieren?", anim_nb: "Wie viele Tiere reisen mit Ihnen?", anim_type: "Um welche Tiere handelt es sich?", anim_autre: "Bitte angeben", anim_mat: "Welche Ausstattung benötigen Sie? (kostenlos zur Verfügung gestellt)",
    s_event: "Ihr Aufenthalt", event_q: "Feiern Sie während Ihres Aufenthalts ein besonderes Ereignis?", event_quoi: "Um welches Ereignis handelt es sich?", event_dem: "Haben Sie besondere Wünsche zu diesem Ereignis?",
    s_rem: "Anmerkungen", rem: "Haben Sie Fragen, Anmerkungen oder besondere Wünsche?",
    s_pdj: "Frühstück", pdj_intro: "Der Domaine La Grange bietet Ihnen Frühstücksangebote an.", pdj_q: "Möchten Sie unsere Frühstücksangebote nutzen?",
    oui: "Ja", non: "Nein", facultatif: "optional", obligatoire: "Bitte beantworten Sie diese Frage.",
    envoyer: "Meine Angaben senden", envoi: "Wird gesendet…",
    merci: "Vielen Dank, Ihre Angaben wurden gespeichert!", merci2: "Wir bereiten Ihren Mietvertrag und das Ferienhaus vor.", erreurMail: "Falls Ihnen ein Fehler in Ihren Angaben aufgefallen ist, schreiben Sie uns einfach an contact@la-grange.alsace.",
    deja: "Ihre Angaben sind am {d} bei uns eingegangen. Vielen Dank!",
    invalide: "Dieser Link ist ungültig. Bitte verwenden Sie den Link aus unserer E-Mail oder kontaktieren Sie uns.",
    ferme: "Dieser Aufenthalt hat bereits begonnen: Das Formular ist geschlossen. Für Änderungen kontaktieren Sie uns bitte.",
    erreur: "Das Senden ist fehlgeschlagen. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
    contact: "Fragen? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  },
  en: {
    titre: "Information needed to prepare your stay",
    intro: "Please fill in this form: it helps us prepare the house for you and draw up your rental agreement.",
    sejour: "Your stay", du: "from", au: "to",
    s_sign: "Details of the person signing the agreement",
    civ: "Title", civF: "Ms", civM: "Mr", nom: "Full name", adresse: "Full postal address (no., street, postcode, town, country)", email: "Email address", tel: "Phone number", naissance: "Date of birth",
    s_hotes: "Guests", nb: "Total number of guests (adults and children, including you)",
    hote: "Guest", hote_nom: "Full name", hote_naiss: "Date of birth",
    s_peignoirs: "Bathrobes and slippers", peignoirs: "Number of bathrobes per size", chaussons: "Number of pairs of slippers per size",
    s_bebe: "Baby equipment", bebe_q: "Are you travelling with a baby or toddler?", bebe_mat: "Tick the equipment you will need (provided free of charge)",
    s_animaux: "Pets", anim_q: "Are you travelling with pets?", anim_nb: "How many pets are travelling with you?", anim_type: "What kind of pets?", anim_autre: "Please specify", anim_mat: "What equipment do you need? (provided free of charge)",
    s_event: "Your stay", event_q: "Are you celebrating a special occasion during your stay?", event_quoi: "What is the occasion?", event_dem: "Do you have any special requests for this occasion?",
    s_rem: "Comments", rem: "Do you have any questions, comments or special requests?",
    s_pdj: "Breakfast", pdj_intro: "Domaine La Grange offers breakfast packages.", pdj_q: "Would you like to enjoy our breakfast packages?",
    oui: "Yes", non: "No", facultatif: "optional", obligatoire: "Please answer this question.",
    envoyer: "Send my information", envoi: "Sending…",
    merci: "Thank you, your information has been saved!", merci2: "We are preparing your rental agreement and the house.", erreurMail: "If you notice a mistake in your answers, simply email us at contact@la-grange.alsace.",
    deja: "We received your information on {d}. Thank you!",
    invalide: "This link is not valid. Please use the link from our email or contact us.",
    ferme: "This stay has already started: the form is closed. For any change, please contact us.",
    erreur: "Sending failed. Please check your connection and try again.",
    contact: "Any questions? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  }
};

/* Mail envoyé au client avec son lien : même mise en forme que les mails Day Spa et bons cadeaux
   (HTML copié puis collé dans Gmail), avec un bouton vers le formulaire au lieu de l'adresse en clair.
   Le texte simple (repli) garde le lien. */
const MAILS = {
  fr: { su: "Votre séjour au Domaine La Grange - informations pour votre contrat", titre: "Votre séjour", du: "Du", au: "au",
    intro: ["Nous nous réjouissons de vous accueillir au Domaine La Grange.", "Afin de préparer au mieux le gîte et d'établir votre contrat de location, merci de remplir notre court formulaire."],
    bouton: "Accéder au formulaire", duree: "Quelques minutes suffisent.",
    suite: "Vous recevrez ensuite votre contrat de location à signer électroniquement (DocuSign).", fin: "À très bientôt au Domaine La Grange.", sign: "Roxane et Amaury" },
  de: { su: "Ihr Aufenthalt im Domaine La Grange - Informationen für Ihren Mietvertrag", titre: "Ihr Aufenthalt", du: "Vom", au: "bis",
    intro: ["Wir freuen uns, Sie im Domaine La Grange begrüßen zu dürfen.", "Damit wir das Ferienhaus bestmöglich vorbereiten und Ihren Mietvertrag erstellen können, füllen Sie bitte unser kurzes Formular aus."],
    bouton: "Zum Formular", duree: "Das dauert nur wenige Minuten.",
    suite: "Anschließend erhalten Sie Ihren Mietvertrag zur elektronischen Unterschrift (DocuSign).", fin: "Bis bald im Domaine La Grange.", sign: "Roxane und Amaury" },
  en: { su: "Your stay at Domaine La Grange - information for your rental agreement", titre: "Your stay", du: "From", au: "to",
    intro: ["We look forward to welcoming you to Domaine La Grange.", "To help us prepare the house and draw up your rental agreement, please fill in our short form."],
    bouton: "Open the form", duree: "It only takes a few minutes.",
    suite: "You will then receive your rental agreement for electronic signature (DocuSign).", fin: "See you soon at Domaine La Grange.", sign: "Roxane and Amaury" }
};
/* Nom de famille pour la salutation : les mots en MAJUSCULES s'il y en a (« Caroline TOLSDORF »), sinon le dernier mot
   (« Pascal Breyne »). Un nom tout en majuscules est remis en casse normale (« Tolsdorf »). */
export function nomDeFamille(nom) {
  const parts = String(nom || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const maj = w => w === w.toUpperCase() && w !== w.toLowerCase();
  const n = parts.some(w => !maj(w)) && parts.some(maj) ? parts.filter(maj).join(" ") : parts[parts.length - 1];
  return n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase()) : n;
}
/* « Bonjour Monsieur Breyne, » ; sans civilité connue : formule neutre */
/* civilité inconnue : prénom et nom, comme avant (« Bonjour Pascal Breyne, ») */
export function salutation(l, civ, nom, prenom = "") {
  const n = String(nom || "").trim(), pn = [String(prenom || "").trim(), n].filter(Boolean).join(" ");
  const S = {
    fr: { m: `Bonjour Monsieur ${n}`, f: `Bonjour Madame ${n}`, x: `Bonjour ${pn}`, v: "Madame, Monsieur" },
    de: { m: `Sehr geehrter Herr ${n}`, f: `Sehr geehrte Frau ${n}`, x: `Guten Tag ${pn}`, v: "Sehr geehrte Damen und Herren" },
    en: { m: `Dear Mr ${n}`, f: `Dear Ms ${n}`, x: `Dear ${pn}`, v: "Dear Sir or Madam" }
  }[l] || {};
  return (!n ? S.v : S[civ] || S.x) + ",";
}
export function mailFormulaire(l, { civ, nom, prenom, arr, dep, lien, logo }) {
  const M = MAILS[l] || MAILS.fr, d = s => s ? s.split("-").reverse().join("/") : "";
  const e = x => String(x ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const salut = salutation(l, civ, nom, prenom), dates = `${M.du} ${d(arr)} ${M.au} ${d(dep)}`;
  const txt = [salut, "", ...M.intro, "", `La Grange · ${dates}`, "", `${M.bouton} : ${lien}`, M.duree, "", M.suite, "", M.fin, M.sign].join("\n");
  const B = "#a16c40", G = "Georgia,'Times New Roman',serif", LINE = "#e8d8c9";
  const P = (x, st = "") => `<p style="margin:0 0 14px;${st}">${x}</p>`;
  const HR = `<div style="border-top:1px solid ${LINE};margin:30px auto 0;width:70%;font-size:0;line-height:0">&nbsp;</div>`;
  const img = logo ? `<img src="${e(logo)}" alt="Domaine La Grange Ungersheim" width="280" style="display:block;margin:0 auto;width:280px;max-width:100%;height:auto;border:0">` : "";
  const bouton = `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:6px auto 16px"><tr><td style="background:${B};border-radius:8px;text-align:center">
    <a href="${e(lien)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${G};font-size:18px;font-weight:bold;letter-spacing:.5px;color:#ffffff;text-decoration:none;border-radius:8px">${e(M.bouton)}</a></td></tr></table>`;
  const carte = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#faf5f0;border:1px solid ${LINE};border-radius:8px;margin:0 0 22px"><tr><td style="padding:18px 22px;text-align:center;color:${B};font-family:${G}">
    ${P(`<span style="font-size:20px">Gîte La Grange</span>`, "font-weight:bold")}${P(e(dates), "margin:0")}</td></tr></table>`;
  const html = `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #ebebed">
<tr><td style="padding:36px 32px 0;text-align:center;font-family:${G};font-size:32px;line-height:1.25;letter-spacing:1px;color:${B}">${e(M.titre)}</td></tr>
<tr><td style="padding:18px 32px 0"><div style="border-top:1px solid ${B};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 6px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${P(`<b style="font-size:18px">${e(salut)}</b>`)}${P("<b>" + M.intro.map(e).join("<br>") + "</b>", "margin:0")}</td></tr>
${img ? `<tr><td style="padding:22px 32px 22px;text-align:center">${img}</td></tr>` : `<tr><td style="padding:12px 0"></td></tr>`}
<tr><td style="padding:0 32px 30px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${carte}${bouton}${P(e(M.duree), "font-size:14px;font-style:italic")}${P(e(M.suite))}${HR}${P(e(M.fin), "margin-top:24px;font-weight:bold")}${P(e(M.sign), "margin:0")}</td></tr></table>`;
  return { su: M.su, html, txt };
}
