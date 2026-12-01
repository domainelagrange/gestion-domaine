# Gestion Domaine La Grange

Logiciel de gestion du Domaine La Grange (Ungersheim), sous forme d'appli web installable (PWA) :
il s'installe sur chaque PC depuis Chrome ou Edge, se met à jour tout seul, et tous les postes
voient les mêmes données en temps réel.

## Onglets

| Onglet | Contenu |
|---|---|
| Tableau de bord | CA du mois, ménage à payer, Day Spa à venir, bons à honorer |
| Ménage | Heures des intervenant(e)s, validation, export tableur, planning des prestations, tarifs, logements |
| Bons cadeaux | Création avec code unique, impression au modèle « Carte cadeau », suivi des utilisations |
| Day Spa | Fiche de confirmation et mail (copier vers Gmail), historique des réservations, acomptes |
| Chiffre d'affaires | Import des exports eviivo par glisser-déposer, réservations par logement (fiche modifiable), tableau de bord mensuel, remplissage, contrats des gîtes, caisse, réglages (taxe de séjour, objectifs, ouvertures). Calculs dans `js/ca/` |
| Équipe & réglages | Accès des personnes, sauvegarde / restauration |

Ajouter un onglet : une ligne dans `TABS` (`js/app.js`) et un fichier dans `js/tabs/`.

## Fonctionnement

- Sans configuration, l'appli tourne en **mode local** (données dans le navigateur de ce PC).
- Avec Supabase renseigné dans `js/config.js`, elle passe en **mode partagé** : connexion par e-mail,
  synchronisation en temps réel entre tous les postes.
- Base de données : `supabase/schema.sql` (à exécuter une fois dans le SQL Editor de Supabase).
- Notifications ménage : `supabase/push.sql` (table des appareils abonnés + déclencheur) et la fonction `supabase/functions/notify-menage` (secrets VAPID_PUBLIC, VAPID_PRIVATE, PUSH_KEY ; la même PUSH_KEY dans le coffre Supabase sous le nom push_key).
  Le premier compte créé devient « Gestion » ; les suivants attendent d'être validés dans « Équipe & réglages ».

## Essayer en local

```
python3 -m http.server 8000
```
puis ouvrir http://localhost:8000
