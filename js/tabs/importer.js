/* Onglet Importer eviivo : même module que Chiffre d'affaires, avec la seule vue Import. */
import ca from "./ca.js";
export default { mount: (el, c) => ca.mount(el, { ...c, seul: "import", titre: "Importer eviivo", sous: "Les réservations importées alimentent le chiffre d'affaires, les factures, les contrats et les petits-déjeuners." }), update: cols => ca.update(cols) };
