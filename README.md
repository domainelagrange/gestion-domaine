# Gestion Domaine La Grange

Logiciel de gestion du Domaine La Grange (Ungersheim), sous forme d'appli web installable (PWA) :
il s'installe sur chaque PC depuis Chrome ou Edge, se met à jour tout seul, et tous les postes
voient les mêmes données en temps réel.

## Onglets

| Onglet | Contenu |
|---|---|
| Tableau de bord | CA du mois, ménage à payer, Day Spa à venir, bons à honorer |
| Carnet | Notes prises au téléphone, choses à faire avec rappel, demandes de réservation en cours (affichées « en attente » dans les calendriers sans rien bloquer), archives |
| Ménage | Heures des intervenant(e)s, validation, export tableur, planning des prestations, tarifs, logements |
| Bons cadeaux | Création avec code unique, impression au modèle « Carte cadeau », suivi des utilisations |
| Day Spa | Fiche de confirmation et mail (copier vers Gmail), réservations en fiche (paiements, bons et cartes cadeaux, annulation), calendrier, acompte réglable |
| Chiffre d'affaires | Réservations par logement (fiche modifiable), tableau de bord mensuel, remplissage, caisse, réglages (taxe de séjour, objectifs, ouvertures). Calculs dans `js/ca/` |
| Factures | Factures du mois pour les séjours et les Day Spa : contrôle des informations du client, numérotation à la suite, PDF rangés par logement, avoirs (`js/tabs/factures.js`, `js/facture/`) |
| Importer eviivo | Import des exports eviivo par glisser-déposer : réservations, commissions, paiements, suppléments et remises, pays et adresses des clients (`js/tabs/importer.js`, `js/ca/eviivo.js`) |
| Équipe & réglages | Accès des personnes, sauvegarde / restauration |

Ajouter un onglet : une ligne dans `TABS` (`js/app.js`) et un fichier dans `js/tabs/`.

## Fonctionnement

- Sans configuration, l'appli tourne en **mode local** (données dans le navigateur de ce PC).
- Avec Supabase renseigné dans `js/config.js`, elle passe en **mode partagé** : connexion par e-mail,
  synchronisation en temps réel entre tous les postes.
- Base de données : `supabase/schema.sql` (à exécuter une fois dans le SQL Editor de Supabase).
- Notifications ménage : `supabase/push.sql` (table des appareils abonnés + déclencheur) et la fonction `supabase/functions/notify-menage` (clés push_key, vapid_public et vapid_private rangées dans le coffre Supabase, voir le bas de push.sql).
  Le premier compte créé devient « Gestion » ; les suivants attendent d'être validés dans « Équipe & réglages ».
- Carnet : `supabase/carnet.sql` (tâche de 8 h, heure de Paris) et la fonction `supabase/functions/mail-carnet` (un seul mail récapitulatif, rien s'il n'y a rien à rappeler).
- Formulaire client du gîte et contrats : `supabase/fiche-client.sql` (deux fonctions appelables sans compte par la page publique `formulaire.html?t=<jeton>`, qui ne donnent accès qu'à la réservation du jeton). Aperçu sans rien enregistrer : `formulaire.html?t=apercu`.

## Essayer en local

```
python3 -m http.server 8000
```
puis ouvrir http://localhost:8000
