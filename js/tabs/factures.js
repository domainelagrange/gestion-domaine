/* Onglet Factures : même module que Chiffre d'affaires (fiche de réservation partagée), avec la seule vue Factures. */
import ca from "./ca.js";
export default { mount: (el, c) => ca.mount(el, { ...c, seul: "factures", titre: "Factures", sous: "Séjours et Day Spa du mois : contrôle, édition et PDF par logement." }), update: cols => ca.update(cols) };
