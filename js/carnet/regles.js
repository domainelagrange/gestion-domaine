/* Carnet : règles communes à l'onglet, au tableau de bord et au calendrier Day Spa.
   Fiche (collection « carnet ») : { type: note | faire | demande, texte, nom, tel, email, date, creeLe, closLe,
     rappel: aucun | jour | semaine | date, rappelJour (1 = lundi … 7 = dimanche), rappelLe,
     demande : quoi (dayspa | logement), statut (rappeler | attente | validee | refusee), f, h1, log, dep, n }
   closLe (date) = fiche terminée, donc dans les archives.
   La règle aRappeler est recopiée dans supabase/functions/mail-carnet/index.ts : changer les deux ensemble. */
import { esc, dateShort } from "../util.js";

export const COL_CARNET = "carnet";
export const TYPES = [["note", "Note"], ["faire", "À faire"], ["demande", "Demande en cours"]];
export const STATUTS = [["rappeler", "À rappeler"], ["attente", "En attente du client"], ["validee", "Validée"], ["refusee", "Refusée"]];
export const FORMULES = { express: "Express", relaxation: "Relaxation", detente: "Détente", privilege: "Privilège" };
export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
export const jourSem = d => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7 + 1;

export const ouverte = r => !r.closLe;
export const aRappeler = (r, t) => !r.closLe && r.type !== "note" && (r.rappel === "jour"
  || (r.rappel === "semaine" && Number(r.rappelJour) === jourSem(t))
  || (r.rappel === "date" && !!r.rappelLe && r.rappelLe <= t));

export const demandesOuvertes = store => store.list(COL_CARNET).filter(r => r.type === "demande" && ouverte(r));
export const titre = r => (r.texte || "").trim().split("\n")[0] || r.nom || "Sans titre";
export const rappelTxt = r => r.type === "note" ? "" : r.rappel === "jour" ? "rappel tous les jours" : r.rappel === "semaine" ? `rappel chaque ${JOURS[(r.rappelJour || 1) - 1]}`
  : r.rappel === "date" && r.rappelLe ? `rappel dès le ${dateShort(r.rappelLe)}` : "sans rappel";
/* logement demandé : « grange » ou « inspiration:Auto » (P = réglages CA) */
export const logements = P => P.ents.flatMap(e => e.gite || !e.chambres ? [[e.id, e.nom]] : e.chambres.map(c => [`${e.id}:${c.id}`, `Chambre ${c.nom}`]));
export const objetDemande = (r, P) => r.quoi === "logement" ? (logements(P).find(l => l[0] === r.log)?.[1] || "Logement")
  : "Day Spa" + (FORMULES[r.f] ? " " + FORMULES[r.f] : "");
export const statutTxt = r => STATUTS.find(s => s[0] === r.statut)?.[1] || "";

/* Demandes sans heure précise (logements, Day Spa sans horaire) : étiquettes de la ligne « journée » du calendrier */
export const etiquettes = (store, d, P, garder = () => true) => demandesOuvertes(store).filter(r => r.date === d && !(r.quoi === "dayspa" && r.h1) && garder(r)).map(r => {
  const det = [r.nom || titre(r), r.n ? r.n + " pers." : ""].filter(Boolean).join(" · ");
  return `<button type="button" class="wkarr dem" data-act="dem" data-id="${esc(r.id)}" title="${esc(`En attente · ${objetDemande(r, P)} · ${det}`)}"><b>En attente · ${esc(objetDemande(r, P))}</b><span>${esc(det)}</span></button>`;
}).join("");
