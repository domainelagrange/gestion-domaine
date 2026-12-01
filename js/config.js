/*
  Connexion à la base de données partagée (Supabase).
  Tant que ces deux valeurs sont vides, l'appli fonctionne en « mode local » :
  les données restent dans le navigateur de ce PC uniquement.
  Voir README.md, étape « Synchroniser plusieurs PC ».
*/
export const CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
