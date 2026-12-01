/*
  Connexion à la base de données partagée (Supabase).
  Clé publique (« anon ») : elle peut figurer dans le code, les données sont protégées par les règles de supabase/schema.sql.
  Tant que ces deux valeurs sont vides, l'appli fonctionne en « mode local » :
  les données restent dans le navigateur de ce PC uniquement.
  Voir README.md, étape « Synchroniser plusieurs PC ».
*/
export const CONFIG = {
  supabaseUrl: "https://vfynbidhiuohprbkgebp.supabase.co",
  /* Clé publique des notifications (Web Push). La clé privée correspondante est un secret de la fonction notify-menage. */
  vapidPublicKey: "BJaGGJd3SjpXTri__POuejSQYpwLNODmoIw-08rjEhN0c5iLq23ygHiJUt5FqbgTiTPjVpNtDcewXfn64YtWtZg",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeW5iaWRoaXVvaHByYmtnZWJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMTMzOTYsImV4cCI6MjExMTY4OTM5Nn0.158eM29vVjVIh6YYLwpJyOAaj2l0GerUgOYUQT6378k"
};
