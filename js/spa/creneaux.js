/* Espace détente de L'Inspiration : créneaux réservables par les clients des chambres.
   Mêmes règles que supabase/espace-detente.sql (à garder identiques) :
   créneaux d'1 h, 30 min de nettoyage entre deux : 8h, 9h30, 11h, pause de 12h30 à 14h, puis 14h, 15h30 … dernier 23h–0h
   (horaires d'Amaury du 19/12/2026 ; les réservations déjà prises gardent leur horaire d'origine).
   Option 2 h 30 = deux créneaux qui se suivent, supplément 20 € par personne. */
export const PAS = 90, NETTOYAGE = 30, SUPP = 20, MAX_PERS = 4;
export const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const mn = h => { if (!h) return null; const [a, b] = String(h || "").split(":").map(Number); return isNaN(a) ? null : a * 60 + (b || 0); };
export const CRENEAUX = [480, 570, 660, 840, 930, 1020, 1110, 1200, 1290, 1380];   // minutes depuis minuit
/* chambres qui ont accès à l'espace détente (pas la chambre Jouet ni L'Onirique) */
export const CHAMBRES = [["Auto", "Automobile"], ["Train", "Train"], ["Textile", "Textile"]];
const AUTRES = [["Jouet", "Jouet"], ["Onirique", "L'Onirique"]];
export const nomChambre = id => ([...CHAMBRES, ...AUTRES].find(c => c[0] === id) || [, id || ""])[1];
/* Day Spa qui occupent l'espace détente */
export const SPA_INSPIRATION = f => f === "express" || f === "relaxation";
/* fin en minutes (après minuit : + 24 h) */
export const fin = (h1, h2, defMin) => { const s = mn(h1), e = mn(h2); if (s == null) return null; if (e == null) return s + (defMin || 60); return e <= s ? e + 1440 : e; };
