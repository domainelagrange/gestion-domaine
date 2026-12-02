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
  ["s", "S (30/35)", "S (30/35)", "S (30/35)", 8],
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
    nom: "Nom et prénom", adresse: "Adresse postale complète (n°, rue, code postal, ville, pays)", email: "Adresse e-mail", tel: "Numéro de téléphone", naissance: "Date de naissance",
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
    merci: "Merci, vos informations sont bien enregistrées !", merci2: "Nous préparons votre contrat de location et le gîte. Vous pouvez encore corriger vos réponses avec ce même lien jusqu'à votre arrivée.",
    deja: "Vous avez déjà envoyé vos informations le {d}. Vous pouvez les corriger ci-dessous puis les renvoyer.",
    corriger: "Corriger mes réponses",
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
    nom: "Name und Vorname", adresse: "Vollständige Postanschrift (Nr., Straße, PLZ, Ort, Land)", email: "E-Mail-Adresse", tel: "Telefonnummer", naissance: "Geburtsdatum",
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
    merci: "Vielen Dank, Ihre Angaben wurden gespeichert!", merci2: "Wir bereiten Ihren Mietvertrag und das Ferienhaus vor. Mit demselben Link können Sie Ihre Angaben bis zu Ihrer Anreise noch ändern.",
    deja: "Sie haben Ihre Angaben bereits am {d} gesendet. Sie können sie unten ändern und erneut senden.",
    corriger: "Meine Angaben ändern",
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
    nom: "Full name", adresse: "Full postal address (no., street, postcode, town, country)", email: "Email address", tel: "Phone number", naissance: "Date of birth",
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
    merci: "Thank you, your information has been saved!", merci2: "We are preparing your rental agreement and the house. You can still correct your answers with this same link until you arrive.",
    deja: "You already sent your information on {d}. You can correct it below and send it again.",
    corriger: "Correct my answers",
    invalide: "This link is not valid. Please use the link from our email or contact us.",
    ferme: "This stay has already started: the form is closed. For any change, please contact us.",
    erreur: "Sending failed. Please check your connection and try again.",
    contact: "Any questions? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  }
};

/* Mail envoyé au client avec son lien (texte simple, ouvert dans Gmail) */
export function mailFormulaire(l, { prenomNom, arr, dep, lien }) {
  const d = s => s ? s.split("-").reverse().join("/") : "";
  const sign = "Amaury et Roxane GRISS\nSASU IG GESTION\n+33 (0)7 83 35 44 66\nhttps://www.la-grange.alsace";
  if (l === "de") return {
    su: "Ihr Aufenthalt im Domaine La Grange - Informationen für Ihren Mietvertrag",
    body: `Guten Tag${prenomNom ? " " + prenomNom : ""},\n\nwir freuen uns, Sie vom ${d(arr)} bis ${d(dep)} im Domaine La Grange begrüßen zu dürfen.\n\nDamit wir das Ferienhaus bestmöglich vorbereiten und Ihren Mietvertrag erstellen können, füllen Sie bitte dieses kurze Formular aus:\n${lien}\n\nDen Mietvertrag erhalten Sie anschließend zur elektronischen Unterschrift (DocuSign).\n\nBis bald,\n${sign}`
  };
  if (l === "en") return {
    su: "Your stay at Domaine La Grange - information for your rental agreement",
    body: `Hello${prenomNom ? " " + prenomNom : ""},\n\nWe look forward to welcoming you to Domaine La Grange from ${d(arr)} to ${d(dep)}.\n\nTo help us prepare the house and draw up your rental agreement, please fill in this short form:\n${lien}\n\nYou will then receive the rental agreement for electronic signature (DocuSign).\n\nSee you soon,\n${sign}`
  };
  return {
    su: "Votre séjour au Domaine La Grange - informations pour votre contrat",
    body: `Bonjour${prenomNom ? " " + prenomNom : ""},\n\nNous nous réjouissons de vous accueillir au Domaine La Grange du ${d(arr)} au ${d(dep)}.\n\nAfin de préparer au mieux le gîte et d'établir votre contrat de location, merci de remplir ce court formulaire :\n${lien}\n\nVous recevrez ensuite le contrat de location à signer électroniquement (DocuSign).\n\nÀ très bientôt,\n${sign}`
  };
}
