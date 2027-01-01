/* Coque de l'appli : menu des onglets, connexion, installation.
   Ajouter un onglet = ajouter une ligne dans TABS et un fichier dans js/tabs/. */
import { store } from "./store.js";
import { $, esc, toast } from "./util.js";
import { lock } from "./lock.js";

const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TABS = [
  { id: "accueil", label: "Tableau de bord", roles: ["gestion"], icon: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'), load: () => import("./tabs/accueil.js") },
  { id: "carnet", label: "Carnet", roles: ["gestion"], icon: I('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18M3.5 7.5H6M3.5 12H6M3.5 16.5H6"/><path d="M10 8h5M10 12h5"/>'), load: () => import("./tabs/carnet.js") },
  { id: "menage", label: "Ménage", roles: ["gestion", "intervenant"], icon: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'), load: () => import("./tabs/menage.js") },
  { id: "bons", label: "Bons cadeaux", roles: ["gestion"], icon: I('<rect x="3" y="8" width="18" height="13" rx="1.5"/><path d="M3 12h18M12 8v13"/><path d="M12 8c-2-4-6-4-6-1.5S9 8 12 8c3 0 6 .9 6-1.5S14 4 12 8z"/>'), load: () => import("./tabs/bons.js") },
  { id: "dayspa", label: "Day Spa", roles: ["gestion"], icon: I('<path d="M12 21c-4-2.5-7-6-7-10a7 7 0 0 1 14 0c0 4-3 7.5-7 10z"/><path d="M12 8v6M9 11h6"/>'), load: () => import("./tabs/dayspa.js") },
  { id: "ca", label: "Chiffre d'affaires", roles: ["gestion", "comptable"], icon: I('<path d="M3 20h18"/><rect x="5" y="11" width="3" height="7"/><rect x="10.5" y="7" width="3" height="11"/><rect x="16" y="4" width="3" height="14"/>'), load: () => import("./tabs/ca.js") },
  { id: "factures", label: "Factures", roles: ["gestion"], icon: I('<path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z"/><path d="M9 8h6M9 12h6"/>'), load: () => import("./tabs/factures.js") },
  { id: "importer", label: "Importer eviivo", roles: ["gestion"], icon: I('<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 16v4h16v-4"/>'), load: () => import("./tabs/importer.js") },
  { id: "contrats", label: "Contrats", roles: ["gestion"], icon: I('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>'), load: () => import("./tabs/contrats.js") },
  { id: "petitdej", label: "Petits-déjeuners", roles: ["gestion"], icon: I('<path d="M4 10h13v4a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c-1 1.2 1 2 0 3.5M12 3c-1 1.2 1 2 0 3.5"/>'), load: () => import("./tabs/petitdej.js") },
  { id: "equipe", label: "Équipe & réglages", roles: ["gestion"], icon: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.8.8 3 2.6 3.5 5.2"/>'), load: () => import("./tabs/equipe.js") }
];

let current = null, currentMod = null, installEvt = null;
const tabsForRole = () => TABS.filter(t => t.roles.includes(store.role));

export async function go(id, opts = {}) {
  const tabs = tabsForRole();
  const tab = tabs.find(t => t.id === id) || tabs[0];
  if (location.hash.slice(1) !== tab.id) history.replaceState(null, "", "#" + tab.id);
  current = tab.id; drawNav();
  const el = $("#view");
  el.innerHTML = `<div class="muted">Chargement…</div>`;
  try {
    const mod = (await tab.load()).default;
    if (current !== tab.id) return;
    currentMod = mod;
    /* Zone neuve à chaque onglet : les écouteurs de clic de l'onglet précédent partent avec l'ancienne.
       Sinon le tableau de bord captait encore les clics du calendrier Day Spa (« Fermé » relançait l'onglet au lieu d'ouvrir « Rouvrir »). */
    const vue = el.cloneNode(false); el.replaceWith(vue);
    mod.mount(vue, { store, go, opts });
    mod.update?.(new Set(["*"]));
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="note">Cet onglet n'a pas pu s'ouvrir. Rechargez la page. (${esc(e.message)})</div>`;
  }
  window.scrollTo(0, 0);
}

function drawNav() {
  $("#nav").innerHTML = tabsForRole().map(t =>
    `<button data-tab="${t.id}" ${t.id === current ? 'aria-current="page"' : ""}>${t.icon}<span>${esc(t.label)}</span></button>`).join("");
  /* sur téléphone, la barre d'onglets défile : on garde l'onglet ouvert visible */
  $("#nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function drawFoot() {
  const live = store.shared;
  $("#sideFoot").innerHTML = `
    <span><span class="dotlive ${live ? "" : "dotlocal"}"></span>${live ? "Synchronisé" : "Mode local (ce PC)"}</span>
    ${store.shared ? `<span>${esc(store.user.name || store.user.email)}</span>` : ""}
    <button id="installBtn" ${installEvt ? "" : "hidden"}>Installer l'appli sur ce PC</button>
    ${store.shared ? `<button id="lockBtn">Verrouiller / mon code</button><button id="logoutBtn">Se déconnecter</button>` : ""}`;
}

/* ---------- écrans de connexion ---------- */
function loginScreen(mode = "in") {
  document.body.innerHTML = `
  <div class="login-wrap"><form class="card form" id="fLogin">
    <img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">
    <h2 style="text-align:center">${mode === "in" ? "Connexion" : "Créer mon accès"}</h2>
    ${mode === "up" ? `<label class="f">Prénom et nom<input type="text" id="lName" required maxlength="60" autocomplete="name"></label>` : ""}
    <label class="f">Adresse e-mail<input type="email" id="lMail" required autocomplete="email"></label>
    <label class="f">Mot de passe<input type="password" id="lPass" required minlength="8" autocomplete="${mode === "in" ? "current-password" : "new-password"}"></label>
    <button class="btn block" type="submit">${mode === "in" ? "Se connecter" : "Créer mon accès"}</button>
    <p class="note" id="lErr" hidden></p>
    <button class="linkbtn" type="button" id="lSwitch">${mode === "in" ? "Première fois ? Créer mon accès" : "J'ai déjà un accès"}</button>
  </form></div><div id="toast" role="status"></div>`;
  $("#lSwitch").onclick = () => loginScreen(mode === "in" ? "up" : "in");
  $("#fLogin").onsubmit = async ev => {
    ev.preventDefault();
    const err = $("#lErr"); err.hidden = true;
    const btn = ev.submitter || $("#fLogin .btn"); btn.disabled = true;
    try {
      if (mode === "in") { await store.signIn($("#lMail").value.trim(), $("#lPass").value); location.reload(); }
      else {
        const r = await store.signUp($("#lMail").value.trim(), $("#lPass").value, $("#lName").value.trim());
        if (r.session) location.reload();
        else { err.hidden = false; err.textContent = "Accès créé. Ouvrez le lien de confirmation reçu par e-mail, puis connectez-vous."; }
      }
    } catch (e) {
      err.hidden = false;
      err.textContent = /Invalid login/i.test(e.message) ? "E-mail ou mot de passe incorrect." : /registered/i.test(e.message) ? "Cette adresse a déjà un accès : connectez-vous." : "Erreur : " + e.message;
    }
    btn.disabled = false;
  };
}
function pendingScreen() {
  document.body.innerHTML = `<div class="login-wrap"><div class="card form">
    <img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">
    <h2>Accès en attente</h2>
    <p class="muted">Votre accès est créé. Le domaine doit maintenant le valider dans l'onglet « Équipe & réglages ». Rechargez la page ensuite.</p>
    <button class="btn" onclick="location.reload()">Recharger</button>
    <button class="btn ghost" id="out">Se déconnecter</button>
  </div></div>`;
  $("#out").onclick = () => store.signOut();
}

/* ---------- démarrage ---------- */
async function boot() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => { });
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (store.ready) drawFoot(); });
  let state;
  try { state = await store.init(); }
  catch (e) {
    console.error(e);
    $("#view").innerHTML = `<div class="gate"><div class="big">Connexion impossible</div><p class="muted">La base de données ne répond pas. Vérifiez la connexion Internet puis rechargez. (${esc(e.message)})</p></div>`;
    return;
  }
  if (state === "login") return loginScreen();
  if (state === "pending") return pendingScreen();
  if (store.shared) {
    await lock.start(store.user, () => store.signOut());
    const lb = document.createElement("button");
    lb.className = "lock-phone"; lb.title = lb.ariaLabel = "Verrouillage et code";
    lb.innerHTML = I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
    lb.onclick = () => lock.settings(() => store.signOut());
    $("#side").appendChild(lb);
  }

  drawFoot();
  $("#nav").addEventListener("click", e => { const b = e.target.closest("button[data-tab]"); if (b) go(b.dataset.tab); });
  $("#sideFoot").addEventListener("click", async e => {
    if (e.target.id === "logoutBtn") store.signOut();
    if (e.target.id === "lockBtn") lock.settings(() => store.signOut());
    if (e.target.id === "installBtn" && installEvt) { installEvt.prompt(); await installEvt.userChoice; installEvt = null; drawFoot(); }
  });
  window.addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id && id !== current) go(id); });
  store.onChange(cols => { try { currentMod?.update?.(cols); } catch (e) { console.error(e); } });
  go(location.hash.slice(1) || ({ gestion: "accueil", comptable: "ca" })[store.role] || "menage");
  import("./push.js").then(m => m.push.refresh()).catch(() => { });
}
boot();
export { toast };
