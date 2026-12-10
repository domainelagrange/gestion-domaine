/* Petits-déjeuners : ce que le client peut commander, en français, allemand et anglais.
   - Gîte La Grange : les formules de la page « Formule petit-déjeuner » du site (prix par personne).
   - L'Onirique et la chambre Jouet : un panier composé élément par élément (compris dans le séjour),
     d'après l'ancienne liste « LISTE PETIT DEJEUNER » (quantités « au choix » par personne et par matin).
   Partagé par la page publique (petitdej.html) et l'onglet Petits-déjeuners de l'appli. */

export const LANGS = [["fr", "Français"], ["de", "Deutsch"], ["en", "English"]];
const LI = { fr: 1, de: 2, en: 3 };
export const lib = (row, l) => row[LI[l] || 1];

/* éléments : [clé, FR, DE, EN] */
const E = {
  croissant: ["croissant", "1 croissant", "1 Croissant", "1 croissant"],
  baguette: ["baguette", "½ baguette", "½ Baguette", "½ baguette"],
  beurre: ["beurre", "Beurre doux", "Süßrahmbutter", "Unsalted butter"],
  confitures: ["confitures", "Duo de confitures (parfums selon l'humeur du jour)", "Zwei Konfitüren (Sorten je nach Laune)", "Two jams (flavours change with our mood)"],
  miel: ["miel", "Miel", "Honig", "Honey"],
  charcuterie: ["charcuterie", "Assiette de charcuterie (jambon blanc, bacon, emmental)", "Aufschnittteller (Kochschinken, Bacon, Emmentaler)", "Cold cuts plate (ham, bacon, Emmental)"],
  demisel: ["demisel", "Beurre demi-sel", "Gesalzene Butter", "Salted butter"],
  yaourt: ["yaourt", "Yaourt nature", "Naturjoghurt", "Plain yoghurt"],
  muesli: ["muesli", "Muesli", "Müsli", "Muesli"],
  jus: ["jus", "1 verre de jus d'orange", "1 Glas Orangensaft", "1 glass of orange juice"],
  lait: ["lait", "Lait", "Milch", "Milk"],
  painchoc: ["painchoc", "1 petit pain au chocolat", "1 kleines Pain au chocolat", "1 small pain au chocolat"],
  cereales: ["cereales", "1 bol de céréales au chocolat", "1 Schale Schoko-Cerealien", "1 bowl of chocolate cereal"],
  nesquik: ["nesquik", "1 dosette de Nesquik", "1 Portion Nesquik", "1 Nesquik sachet"]
};

/* Gîte La Grange : [clé, nom FR, DE, EN, prix par personne, contenu] */
export const FORMULES = [
  ["gourmande", "Gourmande", "Gourmet", "Gourmet", 17.5, ["croissant", "baguette", "beurre", "confitures", "miel", "charcuterie", "demisel", "yaourt", "muesli", "jus", "lait"]],
  ["traditionnelle", "Traditionnelle", "Traditionell", "Traditional", 14, ["croissant", "baguette", "beurre", "confitures", "miel", "yaourt", "muesli", "jus", "lait"]],
  ["classique", "Classique", "Klassisch", "Classic", 10.5, ["croissant", "baguette", "beurre", "confitures", "miel", "jus", "lait"]],
  ["junior", "Junior", "Junior", "Junior", 7.5, ["painchoc", "cereales", "jus", "lait", "nesquik"]]
].map(([k, fr, de, en, prix, items]) => [k, fr, de, en, prix, items.map(i => E[i])]);

/* L'Onirique et chambre Jouet : groupes « N au choix » par personne et par matin.
   max = nombre d'éléments au choix dans le groupe ; qte = un même élément peut être pris plusieurs fois (pains). */
export const PANIER = [
  { id: "boissons", t: ["", "Boissons", "Getränke", "Drinks"], max: 2,
    items: [["chocolat", "Chocolat chaud (non sucré)", "Heiße Schokolade (ungesüßt)", "Hot chocolate (unsweetened)"], E.jus] },
  { id: "pains", t: ["", "Pains et viennoiseries", "Brot und Gebäck", "Bread and pastries"], max: 2, qte: true,
    items: [E.baguette, ["painchoc", "1 pain au chocolat", "1 Pain au chocolat", "1 pain au chocolat"], E.croissant] },
  { id: "tartiner", t: ["", "Confitures et douceurs (le beurre est servi avec)", "Konfitüren und Aufstriche (Butter wird dazu serviert)", "Jams and spreads (butter is served with them)"], max: 3,
    items: [["fraise", "Confiture de fraise", "Erdbeerkonfitüre", "Strawberry jam"], ["abricot", "Confiture d'abricot", "Aprikosenkonfitüre", "Apricot jam"],
      ["orange", "Confiture d'orange amère", "Bitterorangenkonfitüre", "Bitter orange marmalade"], ["myrtille", "Confiture de myrtille", "Heidelbeerkonfitüre", "Blueberry jam"],
      ["nutella", "Nutella", "Nutella", "Nutella"], E.miel] },
  { id: "fruit", t: ["", "Fruit", "Obst", "Fruit"], max: 1,
    items: [["kiwi", "1 kiwi", "1 Kiwi", "1 kiwi"], ["banane", "1 banane", "1 Banane", "1 banana"], ["pomme", "1 pomme", "1 Apfel", "1 apple"]] },
  { id: "plus", t: ["", "Salé, céréales ou yaourt", "Herzhaft, Müsli oder Joghurt", "Savoury, cereal or yoghurt"], max: 1,
    items: [["charcut", "½ tranche de jambon, 1 tranche de salami et 1 morceau de gruyère", "½ Scheibe Schinken, 1 Scheibe Salami und 1 Stück Gruyère", "½ slice of ham, 1 slice of salami and 1 piece of Gruyère"],
      ["muesli", "Muesli et lait", "Müsli und Milch", "Muesli and milk"], ["yaourt", "1 yaourt nature", "1 Naturjoghurt", "1 plain yoghurt"]] }
];
/* L'Onirique (liste d'Amaury du 04/12/2026) : même principe, éléments propres.
   Un élément peut avoir une limite à lui (5e case : « 1 » demi-baguette, « 2 » croissants…).
   aide = texte sous le titre du groupe à la place de « N au choix ». */
export const PANIER_ONIRIQUE = [
  /* boissons chaudes (thé et café sont dans le logement), puis un seul jus de fruit au plus (choix d'Amaury du 04/12/2026) ;
     {lieu} = « gîte » ou « chambre » selon le logement */
  { id: "nesquik", t: ["", "Boissons chaudes", "Heißgetränke", "Hot drinks"], max: 1,
    aide: ["", "thé et café sont à disposition dans votre {lieu} ; sinon :", "Tee und Kaffee stehen in Ihrem {lieu} bereit; sonst:", "tea and coffee are available in your {lieu}; otherwise:"],
    items: [["nesquik", "1 dosette de Nesquik", "1 Portion Nesquik", "1 Nesquik sachet"]] },
  { id: "boissons", t: ["", "Jus de fruit", "Fruchtsaft", "Fruit juice"], max: 1,
    items: [E.jus, ["jusPomme", "1 verre de jus de pomme", "1 Glas Apfelsaft", "1 glass of apple juice"]] },
  { id: "pains", t: ["", "Pains et viennoiseries", "Brot und Gebäck", "Bread and pastries"], max: 3, qte: true, plus: true,
    items: [[...E.baguette, 1], ["croissant", "1 croissant", "1 Croissant", "1 croissant", 1], ["painchoc", "1 pain au chocolat", "1 Pain au chocolat", "1 pain au chocolat", 1],
      ["miebrioche", "1 tranche de pain de mie brioché", "1 Scheibe Brioche-Toastbrot", "1 slice of brioche sandwich bread", 2],
      ["miecereales", "1 tranche de pain de mie aux céréales", "1 Scheibe Mehrkorn-Toastbrot", "1 slice of multigrain sandwich bread", 2]] },
  { id: "tartiner", t: ["", "Confitures et douceurs", "Konfitüren und Aufstriche", "Jams and spreads"], max: 3, aide: ["", "", "", ""],
    items: [["confitures", "Duo de confitures, selon l'humeur et les fruits du moment", "Zwei Konfitüren, je nach Laune und Früchten der Saison", "Two jams, depending on our mood and the fruit of the moment"],
      ["nutella", "Nutella", "Nutella", "Nutella"], E.miel] },
  { id: "beurre", t: ["", "Avec du beurre doux ?", "Mit Süßrahmbutter?", "With unsalted butter?"], max: 1, aide: ["", "", "", ""],
    items: [["beurre", "Beurre doux", "Süßrahmbutter", "Unsalted butter"]] },
  { id: "fruit", t: ["", "Fruit", "Obst", "Fruit"], max: 1,
    items: [["pomme", "1 pomme", "1 Apfel", "1 apple"], ["kiwi", "1 kiwi", "1 Kiwi", "1 kiwi"]] },
  { id: "plus", t: ["", "Salé, céréales et yaourt", "Herzhaftes, Müsli und Joghurt", "Savoury, cereal and yoghurt"], max: 3, aide: ["", "", "", ""],
    items: [["charcut", "½ tranche de jambon, 1 tranche de salami et 1 morceau de gruyère", "½ Scheibe Schinken, 1 Scheibe Salami und 1 Stück Gruyère", "½ slice of ham, 1 slice of salami and 1 piece of Gruyère"],
      ["muesli", "1 bol de muesli", "1 Schale Müsli", "1 bowl of muesli"], ["yaourt", "1 yaourt nature", "1 Naturjoghurt", "1 plain yoghurt"]] },
  { id: "demisel", t: ["", "Avec du beurre demi-sel (pour la charcuterie) ?", "Mit gesalzener Butter (zum Aufschnitt)?", "With salted butter (for the cold cuts)?"], max: 1, aide: ["", "", "", ""],
    items: [["demisel", "Beurre demi-sel", "Gesalzene Butter", "Salted butter"]] },
  { id: "lait", t: ["", "Lait", "Milch", "Milk"], max: 3,  /* juste les usages : la quantité est adaptée par l'équipe (choix d'Amaury du 04/12/2026) */
    aide: ["", "servi froid : micro-ondes et plaque de cuisson dans la cuisine pour le réchauffer", "kalt serviert: Mikrowelle und Kochplatte in der Küche zum Erwärmen", "served cold: there is a microwave and a hob in the kitchen to warm it up"],
    items: [["cafe", "Lait pour le café", "Milch für den Kaffee", "Milk for coffee"], ["cereales", "Lait pour les céréales", "Milch für das Müsli", "Milk for cereal"], ["nesquik", "Lait pour le Nesquik", "Milch für den Nesquik", "Milk for the Nesquik"]] }
];
/* panier du séjour : L'Onirique et la chambre Jouet ont la même liste (choix d'Amaury du 04/12/2026) ;
   l'ancienne liste (PANIER) n'est plus proposée. */
export const panierDe = () => PANIER_ONIRIQUE;
export const lieuDe = (s, l = "fr") => s?.ent === "onirique" ? { fr: "gîte", de: "Ferienhaus", en: "holiday home" }[l] : { fr: "chambre", de: "Zimmer", en: "room" }[l];
/* limite d'un élément (« 1 » demi-baguette) ; sinon celle du groupe */
export const maxItem = (g, it) => Math.min(g.max, it[4] || g.max);

/* « 2 × croissant » plutôt que « 2 × 1 croissant » */
export const qteLib = (n, lab) => +n > 1 ? `${n} × ${lab.replace(/^1 /, "")}` : lab;
export const itemPanier = (g, k) => PANIER.find(x => x.id === g)?.items.find(i => i[0] === k);

/* Photos du site (page « Formules petit-déjeuner » de la-grange.alsace, servies par Wix), redimensionnées à la volée. */
const WIX = {
  cafe: "nsplsh_7a6c77444a6f4b54754138~mv2_d_5831_3893_s_4_2.jpg",       // bandeau : tasse de café et grains
  croissantCafe: "nsplsh_758da0b835d24b65b938a20cf9d0d427~mv2.jpg",        // formule Gourmande
  croissants: "nsplsh_6c45354f39446b74415159~mv2_d_3024_4032_s_4_2.jpg",   // formule Traditionnelle
  viennoiseries: "nsplsh_417556c9fed5447699788f6fb352ec16~mv2.jpg",        // formule Classique
  chocolat: "nsplsh_4d6a5a71374132524a7851~mv2.jpg"                         // formule Junior
};
export const photo = (k, w = 640, h = 420) => WIX[k] ? `https://static.wixstatic.com/media/${WIX[k]}/v1/fill/w_${w},h_${h},al_c,q_80,enc_auto/pdj.jpg` : "";
export const PHOTO_F = { gourmande: "croissantCafe", traditionnelle: "croissants", classique: "viennoiseries", junior: "chocolat" };
/* panier : une photo (ou à défaut un pictogramme) par groupe */
export const DECO_P = { boissons: ["", "🍊"], nesquik: ["chocolat", "🍫"], pains: ["croissants", "🥐"], tartiner: ["viennoiseries", "🍯"], beurre: ["", "🧈"], fruit: ["", "🍎"], plus: ["", "🥣"], demisel: ["", "🧈"], lait: ["", "🥛"] };

/* heures du panier : de 8 h à 10 h ; au gîte La Grange, « avant 8 h » sur demande (heure précisée par le client, à confirmer) */
export const HEURES = ["08:00", "08:15", "08:30", "08:45", "09:00", "09:15", "09:30", "09:45", "10:00"];
/* une heure par matin : commande.heures = { "AAAA-MM-JJ": "08:00" | "avant" }, commande.heuresTot = { jour: "07:30" } (avant 8 h).
   Les commandes d'avant le 04/12/2026 n'ont qu'une heure pour tout le séjour (commande.heure / heureTot) : elle vaut pour chaque matin. */
export const heureDe = (c, d) => c?.heures?.[d] ?? c?.heure ?? "";
export const heureTotDe = (c, d) => c?.heuresTot?.[d] ?? c?.heureTot ?? "";
const avantTxt = { fr: "avant 8 h, sur demande", de: "vor 8 Uhr, auf Anfrage", en: "before 8 am, on request" };
export const heureTxt = (c, l = "fr", d) => {
  const h = heureDe(c, d);
  return !h ? "" : h === "avant" ? `${heureTotDe(c, d) || "?"} (${avantTxt[l]})` : h;
};
/* heure pour le tri (« avant 8 h » : l'heure demandée) */
export const heureTri = (c, d) => heureDe(c, d) === "avant" ? heureTotDe(c, d) || "07:00" : heureDe(c, d) || "99";
/* les heures d'un séjour en une ligne : une seule si c'est la même chaque matin, sinon matin par matin (jourCourt : date → « ven. 13 ») */
export function resumeHeures(c, M, l = "fr", jourCourt = d => d.slice(8, 10) + "/" + d.slice(5, 7)) {
  const J = M.filter(d => { const j = jourDe(c, d); return j && !j.off; });
  if (!J.length) return heureTxt(c, l, M[0]);
  const txt = J.map(d => heureTxt(c, l, d));
  if (txt.every(x => x === txt[0])) return txt[0];
  return J.map((d, i) => `${jourCourt(d)}${l === "fr" ? " : " : ": "}${txt[i]}`).join(" · ");
}

/* quel formulaire pour quelle réservation : formules (gîte La Grange), panier (L'Onirique, chambre Jouet), sinon aucun */
export const typePdj = s => s?.ent === "grange" ? "formules" : (s?.ent === "onirique" || (s?.ent === "inspiration" && s?.ch === "Jouet")) ? "panier" : null;
export const nomLogement = (s, l = "fr") => s?.ent === "grange" ? { fr: "Gîte La Grange", de: "Ferienhaus La Grange", en: "La Grange holiday home" }[l]
  : s?.ent === "onirique" ? { fr: "Studio L'Onirique", de: "Studio L'Onirique", en: "L'Onirique studio" }[l]
  : { fr: "Chambre Inspiration Jouet", de: "Zimmer Inspiration Jouet", en: "Inspiration Jouet room" }[l];

/* matins du séjour : le lendemain de chaque nuit (de l'arrivée + 1 au départ) */
export function matins(arr, dep) {
  const out = []; if (!arr || !dep) return out;
  const d = new Date(arr + "T12:00:00"), fin = new Date(dep + "T12:00:00");
  for (d.setDate(d.getDate() + 1); d <= fin && out.length < 30; d.setDate(d.getDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
/* commande d'un matin donné (« mêmes chaque matin » : la commande « * » vaut pour tous) */
export const jourDe = (cmd, j) => cmd?.memes ? cmd.jours?.["*"] : cmd?.jours?.[j];
const prixJour = j => !j || j.off ? 0 : FORMULES.reduce((b, f) => b + (+j.f?.[f[0]] || 0) * f[4], 0);
export const totalFormules = cmd => !cmd ? 0 : Math.round((cmd.memes ? prixJour(cmd.jours?.["*"]) * (cmd.nbMatins || 1)
  : Object.entries(cmd.jours || {}).filter(([k]) => k !== "*").reduce((a, [, j]) => a + prixJour(j), 0)) * 100) / 100;
export const eurL = (n, l = "fr") => new Intl.NumberFormat({ fr: "fr-FR", de: "de-DE", en: "en-GB" }[l], { style: "currency", currency: "EUR" }).format(n || 0);

export const T = {
  fr: {
    buffet_q: "Comment souhaitez-vous prendre votre petit-déjeuner ?", buffet_panier: "Un panier déposé à l'entrée du studio", buffet_salle: "Au buffet, dans notre salle de petit-déjeuner, entre 8 h et 10 h",
    buffet_note: "Parfait ! Le buffet vous attend dans la salle de petit-déjeuner, entre 8 h et 10 h. Il vous suffit de nous l'indiquer en envoyant ce formulaire.", buffet_recap: "Buffet dans la salle de petit-déjeuner, entre 8 h et 10 h",
    sans_q: "Vous ne souhaitez pas de petit-déjeuner ?", sans_c: "Nous ne prendrons pas de petit-déjeuner pendant notre séjour", sans_note: "C'est noté ! Envoyez simplement ce formulaire : nous saurons que vous avez répondu et pourrons finaliser la préparation de votre séjour.", sans_recap: "Pas de petit-déjeuner pendant le séjour", sans_envoyer: "Envoyer ma réponse", sans_merci: "Merci, votre réponse est bien enregistrée !", sans_merci2: "Nous avons bien noté que vous ne prendrez pas de petit-déjeuner. Si vous changez d'avis, écrivez-nous simplement.",
    laitQ: "Merci de préciser la quantité de lait.",
    titre_f: "Vos petits-déjeuners au gîte", titre_p: "Votre panier petit-déjeuner",
    intro_f: "Choisissez vos formules : le panier est déposé à l'entrée du gîte à l'heure de votre choix. Café, thé et sucre sont à volonté dans le gîte.",
    intro_p: "Votre petit-déjeuner est compris dans votre séjour. Composez votre panier : il est déposé à l'entrée à l'heure de votre choix. Café, thé et sucre sont disponibles dans votre chambre.",
    intro_o: "Votre petit-déjeuner est compris dans votre séjour. Composez votre panier : il est déposé à l'entrée à l'heure de votre choix. Ou venez le déguster au buffet, dans notre salle de petit-déjeuner, entre 8 h et 10 h. Café, thé et sucre sont disponibles dans votre gîte.",
    sejour: "Votre séjour", du: "du", au: "au",
    s_formules: "Nos formules", parPers: "par personne",
    s_cmd: "Votre commande", memes: "Les mêmes chaque matin", change: "Ça change selon les jours",
    chaqueMatin: "Chaque matin", matin: "Matin du", nbMatins: n => `${n} matin${n > 1 ? "s" : ""}`,
    combien: "Nombre de formules", aucunCeMatin: "Pas de petit-déjeuner ce matin-là",
    personne: "Personne", nbPers: "Nombre de personnes", auChoix: n => `${n} au choix`, auPlus: n => `jusqu'à ${n}`,
    s_heure: "Heure du panier", heure: "À quelle heure souhaitez-vous trouver votre panier ?",
    hMemes: "La même heure chaque matin", hChange: "Une heure différente selon le matin",
    s_rem: "Allergies et remarques", allergies: "Allergies ou régime alimentaire", rem: "Un petit mot ?", facultatif: "facultatif",
    total: "Total", totalNote: "Ce montant sera ajouté directement à votre réservation. Vous pourrez le régler par lien de paiement sécurisé, ou au plus tard à votre arrivée sur place, en espèces, par carte bancaire ou en chèques-vacances ANCV, selon votre convenance.",
    envoyer: "Envoyer ma commande", envoi: "Envoi…",
    vide: "Choisissez au moins une formule.", videP: "Composez au moins un panier.", obligatoire: "Merci de répondre à cette question.",
    trop: n => `${n} au choix au maximum.`,
    merci: "Merci, votre commande est bien enregistrée !", merci2: "Votre panier vous attendra à l'entrée à l'heure choisie.",
    deja: "Votre commande nous est bien parvenue le {d}. Merci !",
    erreurMail: "Pour modifier votre commande, écrivez-nous simplement à contact@la-grange.alsace.",
    invalide: "Ce lien n'est pas valide. Merci d'utiliser le lien reçu par e-mail ou de nous contacter.",
    ferme: "Votre séjour est terminé : la commande est fermée.",
    erreur: "L'envoi n'a pas abouti. Vérifiez votre connexion et réessayez.",
    recap: "Récapitulatif",
    avant: "Avant 8 h (sur demande)", avantH: "Heure souhaitée", avantNote: "Avant 8 h, c'est sur demande : nous vous confirmons l'heure.",
    aucun: "Aucun séjour en cours dans ce logement pour le moment. Ce QR code permet de commander votre petit-déjeuner pendant votre séjour.",
    modif: "Votre commande du {d} est bien enregistrée. Vous pouvez la modifier ici pendant votre séjour.", maj: "Mettre à jour ma commande", modifier: "Modifier ma commande",
    contact: "Une question ? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  },
  de: {
    buffet_q: "Wie möchten Sie frühstücken?", buffet_panier: "Ein Korb am Eingang des Studios", buffet_salle: "Am Buffet in unserem Frühstücksraum, zwischen 8 und 10 Uhr",
    buffet_note: "Sehr gern! Das Buffet erwartet Sie zwischen 8 und 10 Uhr im Frühstücksraum. Senden Sie uns einfach dieses Formular.", buffet_recap: "Buffet im Frühstücksraum, zwischen 8 und 10 Uhr",
    sans_q: "Sie möchten kein Frühstück?", sans_c: "Wir nehmen während unseres Aufenthalts kein Frühstück", sans_note: "Notiert! Senden Sie einfach dieses Formular ab: So wissen wir, dass Sie geantwortet haben, und können die Vorbereitung Ihres Aufenthalts abschließen.", sans_recap: "Kein Frühstück während des Aufenthalts", sans_envoyer: "Antwort senden", sans_merci: "Vielen Dank, Ihre Antwort ist gespeichert!", sans_merci2: "Wir haben notiert, dass Sie kein Frühstück wünschen. Falls Sie es sich anders überlegen, schreiben Sie uns einfach.",
    laitQ: "Bitte geben Sie die Milchmenge an.",
    titre_f: "Ihr Frühstück im Ferienhaus", titre_p: "Ihr Frühstückskorb",
    intro_f: "Wählen Sie Ihre Frühstücksangebote: Der Korb wird zur gewünschten Uhrzeit am Eingang des Ferienhauses abgestellt. Kaffee, Tee und Zucker stehen im Ferienhaus unbegrenzt zur Verfügung.",
    intro_p: "Ihr Frühstück ist im Aufenthalt inbegriffen. Stellen Sie Ihren Korb zusammen: Er wird zur gewünschten Uhrzeit am Eingang abgestellt. Kaffee, Tee und Zucker stehen in Ihrem Zimmer bereit.",
    intro_o: "Ihr Frühstück ist im Aufenthalt inbegriffen. Stellen Sie Ihren Korb zusammen: Er wird zur gewünschten Uhrzeit am Eingang abgestellt. Oder genießen Sie es am Buffet in unserem Frühstücksraum, zwischen 8 und 10 Uhr. Kaffee, Tee und Zucker stehen in Ihrer Unterkunft bereit.",
    sejour: "Ihr Aufenthalt", du: "vom", au: "bis",
    s_formules: "Unsere Angebote", parPers: "pro Person",
    s_cmd: "Ihre Bestellung", memes: "Jeden Morgen dasselbe", change: "Je nach Tag unterschiedlich",
    chaqueMatin: "Jeden Morgen", matin: "Morgen des", nbMatins: n => `${n} Morgen`,
    combien: "Anzahl der Angebote", aucunCeMatin: "An diesem Morgen kein Frühstück",
    personne: "Person", nbPers: "Anzahl der Personen", auChoix: n => `${n} nach Wahl`, auPlus: n => `bis zu ${n}`,
    s_heure: "Uhrzeit", heure: "Um wie viel Uhr möchten Sie Ihren Korb vorfinden?",
    hMemes: "Jeden Morgen zur gleichen Uhrzeit", hChange: "Je nach Morgen eine andere Uhrzeit",
    s_rem: "Allergien und Anmerkungen", allergies: "Allergien oder besondere Ernährung", rem: "Möchten Sie uns noch etwas mitteilen?", facultatif: "optional",
    total: "Gesamt", totalNote: "Dieser Betrag wird direkt zu Ihrer Buchung hinzugefügt. Sie können ihn bequem über einen sicheren Zahlungslink begleichen oder spätestens bei Ihrer Ankunft vor Ort in bar, mit Karte oder mit ANCV-Urlaubsschecks (Chèques-Vacances), ganz wie Sie möchten.",
    envoyer: "Bestellung senden", envoi: "Wird gesendet…",
    vide: "Bitte wählen Sie mindestens ein Angebot.", videP: "Bitte stellen Sie mindestens einen Korb zusammen.", obligatoire: "Bitte beantworten Sie diese Frage.",
    trop: n => `Höchstens ${n} nach Wahl.`,
    merci: "Vielen Dank, Ihre Bestellung ist eingegangen!", merci2: "Ihr Korb erwartet Sie zur gewählten Uhrzeit am Eingang.",
    deja: "Ihre Bestellung ist am {d} bei uns eingegangen. Vielen Dank!",
    erreurMail: "Wenn Sie Ihre Bestellung ändern möchten, schreiben Sie uns einfach an contact@la-grange.alsace.",
    invalide: "Dieser Link ist ungültig. Bitte verwenden Sie den Link aus unserer E-Mail oder kontaktieren Sie uns.",
    ferme: "Ihr Aufenthalt ist beendet: Die Bestellung ist geschlossen.",
    erreur: "Das Senden ist fehlgeschlagen. Bitte prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
    recap: "Zusammenfassung",
    avant: "Vor 8 Uhr (auf Anfrage)", avantH: "Gewünschte Uhrzeit", avantNote: "Vor 8 Uhr nur auf Anfrage: Wir bestätigen Ihnen die Uhrzeit.",
    aucun: "Derzeit kein laufender Aufenthalt in dieser Unterkunft. Mit diesem QR-Code bestellen Sie Ihr Frühstück während Ihres Aufenthalts.",
    modif: "Ihre Bestellung vom {d} ist gespeichert. Sie können sie hier während Ihres Aufenthalts ändern.", maj: "Bestellung aktualisieren", modifier: "Bestellung ändern",
    contact: "Fragen? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  },
  en: {
    buffet_q: "How would you like to have your breakfast?", buffet_panier: "A basket left at the studio entrance", buffet_salle: "At the buffet, in our breakfast room, between 8 and 10 am",
    buffet_note: "Lovely! The buffet will be waiting for you in the breakfast room between 8 and 10 am. Just let us know by sending this form.", buffet_recap: "Buffet in the breakfast room, between 8 and 10 am",
    sans_q: "You would rather not have breakfast?", sans_c: "We will not be having breakfast during our stay", sans_note: "Noted! Simply send this form: we will know you have replied and can finalise the preparation of your stay.", sans_recap: "No breakfast during the stay", sans_envoyer: "Send my reply", sans_merci: "Thank you, your reply has been saved!", sans_merci2: "We have noted that you will not be having breakfast. If you change your mind, just write to us.",
    laitQ: "Please choose how much milk you would like.",
    titre_f: "Your breakfasts at the house", titre_p: "Your breakfast basket",
    intro_f: "Choose your breakfast packages: the basket is left at the entrance of the house at the time of your choice. Coffee, tea and sugar are available at will in the house.",
    intro_p: "Your breakfast is included in your stay. Put together your basket: it is left at the entrance at the time of your choice. Coffee, tea and sugar are available in your room.",
    intro_o: "Your breakfast is included in your stay. Put together your basket: it is left at the entrance at the time of your choice. Or come and enjoy it at the buffet in our breakfast room, between 8 and 10 am. Coffee, tea and sugar are available in your accommodation.",
    sejour: "Your stay", du: "from", au: "to",
    s_formules: "Our packages", parPers: "per person",
    s_cmd: "Your order", memes: "The same every morning", change: "It changes from day to day",
    chaqueMatin: "Every morning", matin: "Morning of", nbMatins: n => `${n} morning${n > 1 ? "s" : ""}`,
    combien: "Number of packages", aucunCeMatin: "No breakfast that morning",
    personne: "Guest", nbPers: "Number of guests", auChoix: n => `choose ${n}`, auPlus: n => `up to ${n}`,
    s_heure: "Basket time", heure: "At what time would you like to find your basket?",
    hMemes: "The same time every morning", hChange: "A different time each morning",
    s_rem: "Allergies and comments", allergies: "Allergies or dietary requirements", rem: "Anything else?", facultatif: "optional",
    total: "Total", totalNote: "This amount will be added directly to your booking. You can pay it via a secure payment link, or at the latest on arrival, in cash, by card or with ANCV holiday vouchers (Chèques-Vacances), whichever suits you best.",
    envoyer: "Send my order", envoi: "Sending…",
    vide: "Please choose at least one package.", videP: "Please put together at least one basket.", obligatoire: "Please answer this question.",
    trop: n => `${n} at most.`,
    merci: "Thank you, your order has been received!", merci2: "Your basket will be waiting at the entrance at the time you chose.",
    deja: "We received your order on {d}. Thank you!",
    erreurMail: "To change your order, simply email us at contact@la-grange.alsace.",
    invalide: "This link is not valid. Please use the link from our email or contact us.",
    ferme: "Your stay has ended: ordering is closed.",
    erreur: "Sending failed. Please check your connection and try again.",
    recap: "Summary",
    avant: "Before 8 am (on request)", avantH: "Preferred time", avantNote: "Before 8 am is on request: we will confirm the time with you.",
    aucun: "There is no stay in progress in this accommodation at the moment. This QR code lets you order your breakfast during your stay.",
    modif: "Your order of {d} has been saved. You can change it here during your stay.", maj: "Update my order", modifier: "Change my order",
    contact: "Any questions? +33 (0)7 83 35 44 66 · contact@la-grange.alsace"
  }
};

/* Mail avec le lien (même mise en forme que les mails Day Spa, bons cadeaux et formulaire client) */
const MAILS = {
  fr: { su_f: "Vos petits-déjeuners au Domaine La Grange", su_p: "Votre panier petit-déjeuner au Domaine La Grange", titre: "Votre petit-déjeuner", du: "Du", au: "au",
    intro_f: ["Nous nous réjouissons de vous accueillir au Domaine La Grange.", "Pour bien commencer vos journées, commandez vos petits-déjeuners : ils sont déposés en panier à l'entrée du gîte, à l'heure de votre choix."],
    intro_p: ["Nous nous réjouissons de vous accueillir au Domaine La Grange.", "Votre petit-déjeuner est compris dans votre séjour : composez votre panier selon vos envies, il vous attendra à l'entrée à l'heure de votre choix."],
    bouton_f: "Commander mes petits-déjeuners", bouton_p: "Composer mon panier", duree: "Quelques minutes suffisent.", sans_f: "Vous ne souhaitez finalement pas de petit-déjeuner ? Cochez simplement la case prévue en haut du formulaire et envoyez-le : nous serons informés et pourrons finaliser la préparation de votre contrat.", fin: "À très bientôt au Domaine La Grange.", sign: "Roxane et Amaury" },
  de: { su_f: "Ihr Frühstück im Domaine La Grange", su_p: "Ihr Frühstückskorb im Domaine La Grange", titre: "Ihr Frühstück", du: "Vom", au: "bis",
    intro_f: ["Wir freuen uns, Sie im Domaine La Grange begrüßen zu dürfen.", "Für einen guten Start in den Tag bestellen Sie Ihr Frühstück: Es wird als Korb zur gewünschten Uhrzeit am Eingang des Ferienhauses abgestellt."],
    intro_p: ["Wir freuen uns, Sie im Domaine La Grange begrüßen zu dürfen.", "Ihr Frühstück ist im Aufenthalt inbegriffen: Stellen Sie Ihren Korb nach Ihren Wünschen zusammen, er erwartet Sie zur gewünschten Uhrzeit am Eingang."],
    bouton_f: "Frühstück bestellen", bouton_p: "Korb zusammenstellen", duree: "Das dauert nur wenige Minuten.", sans_f: "Sie möchten doch kein Frühstück? Kreuzen Sie einfach das Kästchen oben im Formular an und senden Sie es ab: So sind wir informiert und können die Vorbereitung Ihres Mietvertrags abschließen.", fin: "Bis bald im Domaine La Grange.", sign: "Roxane und Amaury" },
  en: { su_f: "Your breakfasts at Domaine La Grange", su_p: "Your breakfast basket at Domaine La Grange", titre: "Your breakfast", du: "From", au: "to",
    intro_f: ["We look forward to welcoming you to Domaine La Grange.", "To start your days well, order your breakfasts: they are left in a basket at the entrance of the house, at the time of your choice."],
    intro_p: ["We look forward to welcoming you to Domaine La Grange.", "Your breakfast is included in your stay: put together your basket as you like, and it will be waiting at the entrance at the time of your choice."],
    bouton_f: "Order my breakfasts", bouton_p: "Put together my basket", duree: "It only takes a few minutes.", sans_f: "Decided not to have breakfast after all? Simply tick the box at the top of the form and send it: we will be informed and can finalise the preparation of your rental contract.", fin: "See you soon at Domaine La Grange.", sign: "Roxane and Amaury" }
};
export function mailPdj(l, { type, salut, logement, arr, dep, lien, logo }) {
  const M = MAILS[l] || MAILS.fr, d = s => s ? s.split("-").reverse().join("/") : "", p = type === "panier" ? "_p" : "_f";
  const e = x => String(x ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const intro = M["intro" + p], bt = M["bouton" + p], dates = `${M.du} ${d(arr)} ${M.au} ${d(dep)}`;
  const sans = type === "panier" ? "" : M.sans_f;
  const txt = [salut, "", ...intro, "", `${logement} · ${dates}`, "", `${bt} : ${lien}`, M.duree, ...(sans ? ["", sans] : []), "", M.fin, M.sign].join("\n");
  const B = "#a16c40", G = "Georgia,'Times New Roman',serif", LINE = "#e8d8c9";
  const P = (x, st = "") => `<p style="margin:0 0 14px;${st}">${x}</p>`;
  const HR = `<div style="border-top:1px solid ${LINE};margin:30px auto 0;width:70%;font-size:0;line-height:0">&nbsp;</div>`;
  const img = logo ? `<img src="${e(logo)}" alt="Domaine La Grange Ungersheim" width="280" style="display:block;margin:0 auto;width:280px;max-width:100%;height:auto;border:0">` : "";
  const bouton = `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:6px auto 16px"><tr><td style="background:${B};border-radius:8px;text-align:center">
    <a href="${e(lien)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${G};font-size:18px;font-weight:bold;letter-spacing:.5px;color:#ffffff;text-decoration:none;border-radius:8px">${e(bt)}</a></td></tr></table>`;
  const carte = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:#faf5f0;border:1px solid ${LINE};border-radius:8px;margin:0 0 22px"><tr><td style="padding:18px 22px;text-align:center;color:${B};font-family:${G}">
    ${P(`<span style="font-size:20px">${e(logement)}</span>`, "font-weight:bold")}${P(e(dates), "margin:0")}</td></tr></table>`;
  const html = `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #ebebed">
<tr><td style="padding:36px 32px 0;text-align:center;font-family:${G};font-size:32px;line-height:1.25;letter-spacing:1px;color:${B}">${e(M.titre)}</td></tr>
<tr><td style="padding:18px 32px 0"><div style="border-top:1px solid ${B};font-size:0;line-height:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 6px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${P(`<b style="font-size:18px">${e(salut)}</b>`)}${P("<b>" + intro.map(e).join("<br>") + "</b>", "margin:0")}</td></tr>
${img ? `<tr><td style="padding:22px 32px 22px;text-align:center">${img}</td></tr>` : `<tr><td style="padding:12px 0"></td></tr>`}
<tr><td style="padding:0 32px 30px;text-align:center;font-family:${G};font-size:17px;line-height:1.6;color:${B}">${carte}${bouton}${P(e(M.duree), "font-size:14px;font-style:italic")}${sans ? P(e(sans), "font-size:15px;margin:6px 0 0") : ""}${HR}${P(e(M.fin), "margin-top:24px;font-weight:bold")}${P(e(M.sign), "margin:0")}</td></tr></table>`;
  return { su: M["su" + p], html, txt };
}
