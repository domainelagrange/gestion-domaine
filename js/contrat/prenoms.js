/* Civilité proposée d'après le prénom (Madame / Monsieur), pour la salutation du mail du formulaire.
   Ce n'est qu'une proposition : elle se corrige sur la fiche client, et la civilité donnée par le client
   dans le formulaire passe avant. Prénoms mixtes (Camille, Dominique, Claude, Andrea, Alex…) : pas de proposition. */
const F = `abigail ada adele adeline adriana agathe agnes aicha aimee alba alessandra alexandra alexia alice alicia alina aline alisha alix amandine amanda amelie amelia anabelle anais anastasia andree angela angelika angelina angelique anita anja anke anna annabelle anne annette annick annie annika annina antje antoinette antonia ariane arlette astrid audrey aurelie aurore barbara beatrice beatrix bernadette berit bettina bianca birgit brigitte bettina capucine cara carina carine carla carmen carole caroline cassandra catherine cathy cecile cecilia celia celine chantal charline charlotte chiara chloe christa christel christelle christiane christina christine claire clara clarisse claudia claudine clemence clementine colette coralie corina corinne cornelia cynthia daniela daniele danielle daphne debora deborah delphine denise diana diane doris dorothea dorothee edith elena eleonore elisa elisabeth elise eliane ella elodie eloise elsa emeline emilie emilia emma emmanuelle erika estelle esther eva eve evelyne fabiane fabienne fanny felicitas florence franziska francoise frederique gabriele gabrielle genevieve georgette geraldine gerda gertrud ghislaine gisele gisela gwendoline hanna hannah heidi helena helene helga henriette hilde ilse ines ingrid irene iris isabel isabella isabelle jacqueline jana jane janine jasmin jasmine jeanne jeannette jennifer jessica joanne johanna josee josephine josiane judith julia julie juliette jutta karin karine katharina katherine kathrin katja katrin kerstin kremena laetitia lara laura laure laurence lea leila lena leonie liliane lina linda lisa lise louise luana lucia lucie ludivine ludmilla luise lydia madeleine magali maite manon manuela mara marcelle margaux margot margarete margarethe maria marianne marie marielle marina marine marion marlene marta marthe martina martine maryse mathilde maud melanie melissa michele micheline michelle mireille miriam monika monique muriel murielle myriam nadege nadia nadine nadja natacha natalie natascha nathalie nelly nicole nina noemie nora oceane odile olga olivia ophelie pascale patricia paula pauline petra priscilla rachel rebecca regina regine renate rita rosa rose roseline ruth sabine sabrina sandra sandrine sara sarah selma severine silke silvia simona simone solange sonia sonja sophia sophie stefanie stephanie susanne suzanne svenja sylvie tamara tania tanja tatiana theresa therese tina ulrike ursula ute valentine valerie vanessa vera veronika veronique victoria virginie viviana vivienne wiebke yasmine yvette yvonne zoe`;
const M = `aaron adam adrian adrien alain alan albert alexander alexandre alexis alfred alois amaury andre andreas andrew anthony antoine anton antonio armin arnaud arnold arthur asger axel baptiste bastian basti benedikt benjamin benoit bernard bernd bertrand boris brian bruno bryan carl carlos charles christian christoph christophe christopher clement cedric cyril cyrille damien daniel david denis dennis didier dieter dimitri dirk dominic dominik edgar edouard elias emile emmanuel eric erich erik ernst etienne fabian fabien fabrice felix ferdinand fernand filipe florent florian francis francois frank frantz franz frederic frederick frederik fritz gabriel gael gaetan georg george georges gerald gerard gerhard gilbert gilles gratien gregor gregory guillaume gunter gustave guy hans harald heinz helmut henri henry herbert hermann herve horst hubert hugo hugues ivan jacques james jan jean jean-claude jean-david jean-francois jean-luc jean-marc jean-marie jean-michel jean-paul jean-pierre jeremie jeremy jerome jens jochen joel johan johann johannes john jonas jonathan jorg jose josef joseph julian julien jurgen karl kevin klaus konrad lars laurent leo leon leopold lionel lorenz louis luc lucas ludovic ludwig lukas manfred manuel marc marcel marco marek mario markus martin mathias mathieu matthias matthieu max maxime maximilian michael michel mickael mike nicolas niclas niklas nils noel norbert olivier oliver oscar otto pascal patrice patrick paul peter philipp philippe pierre quentin rainer ralf raphael raymond regis remi remy rene richard robert roger roland rolf romain ronan rudolf samuel sebastian sebastien serge simon stefan stephan stephane steve steven sven sylvain tanguy theo theophile thibaut thierry thomas tiago tim timo tobias tom torsten ulrich uwe valentin victor vincent walter werner wilfried wolfgang xavier yanick yann yannick yves`;
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const SF = new Set(F.split(/\s+/)), SM = new Set(M.split(/\s+/));

/* Sépare prénom et nom de famille, quel que soit l'ordre tapé par le client (« Dupont Marie » ou « Marie Dupont ») :
   1) les mots en MAJUSCULES sont le nom (« SABET Mickael », « Caroline TOLSDORF ») ;
   2) sinon, le prénom de la réservation eviivo (ref, toujours « Prénom Nom ») retrouvé en tête ou en fin ;
   3) sinon, un prénom connu en tête ou en fin ;
   4) sinon, « Prénom Nom » : le dernier mot est le nom. */
const connu = w => { const n = norm(w); return SF.has(n) || SM.has(n) || SF.has(n.split("-")[0]) || SM.has(n.split("-")[0]); };
export function decouperNom(nom, ref = "") {
  const parts = String(nom || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { prenom: "", nom: parts[0] || "" };
  const maj = w => w === w.toUpperCase() && w !== w.toLowerCase();
  if (parts.some(maj) && parts.some(w => !maj(w))) return { prenom: parts.filter(w => !maj(w)).join(" "), nom: parts.filter(maj).join(" ") };
  const debut = { prenom: parts[0], nom: parts.slice(1).join(" ") }, fin = { prenom: parts[parts.length - 1], nom: parts.slice(0, -1).join(" ") };
  const rp = norm(String(ref || "").trim().split(/\s+/)[0] || "");
  if (rp && String(ref).trim().includes(" ")) {
    if (norm(parts[0]) === rp) return debut;
    if (norm(parts[parts.length - 1]) === rp) return fin;
  }
  const c0 = connu(parts[0]), c1 = connu(parts[parts.length - 1]);
  if (c1 && !c0) return fin;
  if (c0 && !c1) return debut;
  return { prenom: parts.slice(0, -1).join(" "), nom: parts[parts.length - 1] };
}
export const prenomDe = (nom, ref) => decouperNom(nom, ref).prenom;
/* "f", "m" ou "" (inconnu) ; prénom composé : on regarde le premier (Marie-Josée, Jean-David) */
export function civiliteDuPrenom(nom, ref) {
  const p = norm(prenomDe(nom, ref)).split(/\s+/)[0] || "";
  for (const k of [p, p.split("-")[0]]) { if (SF.has(k)) return "f"; if (SM.has(k)) return "m"; }
  return "";
}
