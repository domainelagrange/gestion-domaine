/* Onglet Équipe & réglages : accès des personnes, sauvegarde, informations */
import { $, esc, toast, download, todayS, dateShort } from "../util.js";

const ROLES = { gestion: "Gestion (tout voir)", intervenant: "Intervenant(e) ménage", comptable: "Comptable (CA en lecture seule)", attente: "En attente" };
let ctx, root;

export default {
  mount(el, c) {
    ctx = c; root = el;
    el.innerHTML = `
      <div class="page-head"><div><h1>Équipe & réglages</h1><p class="sub">Qui a accès au logiciel, et sauvegarde des données.</p></div></div>
      <div class="cols">
        <section class="sec"><h2>Accès</h2><div id="eMembers"></div></section>
        <section class="sec"><h2>Sauvegarde</h2>
          <div class="card form">
            <p class="muted small" style="margin:0">Télécharge toutes les données dans un fichier. À garder de temps en temps sur une clé USB ou un disque, par précaution.</p>
            <button class="btn" data-act="dump">Télécharger une sauvegarde</button>
            <label class="f">Restaurer une sauvegarde<input type="file" id="eFile" accept="application/json,.json"></label>
            <p class="muted small" style="margin:0">La restauration ajoute ou remplace les éléments du fichier ; elle ne supprime rien.</p>
          </div>
          <h2>Installer sur un PC</h2>
          <div class="card"><ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px">
            <li>Ouvrir l'adresse du logiciel dans Chrome ou Edge.</li>
            <li>Cliquer sur l'icône d'installation à droite de la barre d'adresse (ou « Installer l'appli sur ce PC » en bas du menu).</li>
            <li>Le logiciel apparaît dans le menu Démarrer et sur le bureau, et se met à jour tout seul.</li>
          </ol></div>
        </section>
      </div>`;
    el.addEventListener("click", onClick);
    $("#eFile").addEventListener("change", restore);
  },
  update(cols) { if (cols.has("*") || cols.has("members")) drawMembers(); }
};

function drawMembers() {
  const el = $("#eMembers"); if (!el) return;
  if (!ctx.store.shared) { el.innerHTML = `<div class="card empty">Disponible une fois le logiciel en ligne : chaque personne crée son accès avec son e-mail, puis vous le validez ici.</div>`; return; }
  const me = ctx.store.user.id;
  el.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>Nom</th><th>E-mail</th><th>Accès</th><th>Depuis</th></tr></thead><tbody>
    ${ctx.store.members.map(m => `<tr><td>${esc(m.name || "—")}</td><td>${esc(m.email || "")}</td><td>${m.user_id === me ? `<b>${ROLES[m.role]}</b> (vous)` :
      `<select data-uid="${m.user_id}" aria-label="Accès de ${esc(m.name || m.email)}">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === m.role ? "selected" : ""}>${l}</option>`).join("")}</select>`}</td><td>${dateShort((m.created_at || "").slice(0, 10))}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="muted small">Pour ajouter quelqu'un : envoyez-lui l'adresse du logiciel ; il clique sur « Créer mon accès », puis vous choisissez son accès ici. « Intervenant(e) ménage » ne voit que ses heures et le planning ménage. « Comptable » ne voit que le Chiffre d'affaires, sans pouvoir rien modifier.</p>`;
  el.querySelectorAll("select[data-uid]").forEach(s => s.addEventListener("change", async () => {
    try { await ctx.store.setMemberRole(s.dataset.uid, s.value); toast("Accès mis à jour"); } catch (e) { toast("Erreur : " + e.message); }
  }));
}
function onClick(ev) {
  const b = ev.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "dump") download(`sauvegarde-la-grange-${todayS()}.json`, JSON.stringify(ctx.store.dump(), null, 1), "application/json");
}
async function restore(ev) {
  const f = ev.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!Array.isArray(j.records)) throw new Error("ce fichier n'est pas une sauvegarde du logiciel");
    const n = await ctx.store.restore(j); toast(`${n} élément(s) restauré(s)`);
  } catch (e) { toast("Restauration impossible : " + e.message); }
  ev.target.value = "";
}
