/* Verrou à l'ouverture : chaque personne choisit un code perso sur chaque appareil,
   et peut y ajouter Face ID / empreinte / Windows Hello (passkey de l'appareil).
   Le code n'est jamais envoyé : seule une empreinte chiffrée (PBKDF2) reste sur l'appareil.
   Le verrou revient à chaque ouverture et après RELOCK_MIN minutes en arrière-plan.
   Code oublié ou 5 erreurs : déconnexion, on se reconnecte avec son mot de passe et on choisit un nouveau code. */
import { $, esc } from "./util.js";

const RELOCK_MIN = 2;
const MAX_TRIES = 5;
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));

let user = null, onForgot = null, locked = false, hiddenAt = 0;
const key = () => "lagrange-verrou:" + user.id;
const read = () => { try { return JSON.parse(localStorage.getItem(key()) || "null"); } catch (e) { return null; } };
const write = v => { try { localStorage.setItem(key(), JSON.stringify(v)); return true; } catch (e) { return false; } };
const clear = () => { try { localStorage.removeItem(key()); } catch (e) { } };

async function hash(code, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 150000 }, k, 256));
}

/* ---------- Face ID / empreinte ---------- */
async function bioAvailable() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
  catch (e) { return false; }
}
const bioName = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? "Face ID / Touch ID"
  : /Android/.test(navigator.userAgent) ? "l'empreinte ou le visage" : /Windows/.test(navigator.userAgent) ? "Windows Hello" : "l'empreinte ou le visage";
async function bioCreate() {
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: "Domaine La Grange" },
    user: { id: rnd(16), name: user.email || "gestion", displayName: user.name || user.email || "Domaine La Grange" },
    challenge: rnd(32),
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
    timeout: 60000, attestation: "none"
  } });
  return b64(cred.rawId);
}
async function bioCheck(credId) {
  const r = await navigator.credentials.get({ publicKey: {
    challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64(credId), transports: ["internal"] }],
    userVerification: "required", timeout: 60000
  } });
  return !!r && (new Uint8Array(r.response.authenticatorData)[32] & 0x04) !== 0; // drapeau « utilisateur vérifié »
}

/* ---------- écran ---------- */
function overlay(html) {
  let el = $("#lock");
  if (!el) {
    el = document.createElement("div"); el.id = "lock"; el.className = "lock";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Appli verrouillée");
    document.body.appendChild(el);
  }
  document.querySelector(".shell")?.setAttribute("inert", "");
  el.innerHTML = `<div class="card form lock-card"><img src="img/logo-domaine.jpg" alt="Domaine La Grange, Ungersheim">${html}</div>`;
  return el;
}
function close() {
  $("#lock")?.remove();
  document.querySelector(".shell")?.removeAttribute("inert");
  locked = false;
}
const codeField = (id, label, ac = "off") => `<label class="f">${label}
  <input type="password" id="${id}" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="6" autocomplete="${ac}" required class="lock-code"></label>`;
const ok = c => /^\d{4,6}$/.test(c);

/* Choix du code (première ouverture sur cet appareil, ou changement) */
function setupScreen(change) {
  return new Promise(resolve => {
    overlay(`
      <h2>${change ? "Changer mon code" : "Choisissez votre code perso"}</h2>
      <p class="muted">${change ? "" : `Bonjour ${esc(user.name || "")}. `}Ce code de 4 à 6 chiffres sera demandé à chaque ouverture de l'appli sur cet appareil. Chacun a le sien.</p>
      <form id="lkF" class="form">
        ${codeField("lk1", "Nouveau code", "new-password")}
        ${codeField("lk2", "Retapez le code", "new-password")}
        <p class="note" id="lkErr" hidden></p>
        <button class="btn block" type="submit">Valider</button>
        ${change ? `<button class="btn ghost block" type="button" id="lkCancel">Annuler</button>` : ""}
      </form>`);
    $("#lk1").focus();
    if (change) $("#lkCancel").onclick = () => { close(); resolve(false); };
    $("#lkF").onsubmit = async ev => {
      ev.preventDefault();
      const a = $("#lk1").value, b = $("#lk2").value, err = $("#lkErr");
      err.hidden = false;
      if (!ok(a)) { err.textContent = "Le code doit faire 4 à 6 chiffres."; return; }
      if (a !== b) { err.textContent = "Les deux codes ne sont pas identiques."; $("#lk2").value = ""; $("#lk2").focus(); return; }
      if (/^(\d)\1+$/.test(a) || "0123456789".includes(a) || "9876543210".includes(a)) { err.textContent = "Code trop simple (1111, 1234…) : choisissez-en un autre."; return; }
      const prev = read() || {};
      const salt = rnd(16);
      if (!write({ ...prev, salt: b64(salt), hash: await hash(a, salt), tries: 0 })) { err.textContent = "Impossible d'enregistrer le code sur cet appareil (navigation privée ?)."; return; }
      if (!prev.bio && !prev.bioNo && await bioAvailable()) await bioOffer();
      close(); resolve(true);
    };
  });
}
function bioOffer() {
  return new Promise(resolve => {
    overlay(`
      <h2>Ouvrir avec ${bioName()} ?</h2>
      <p class="muted">Sur cet appareil, vous pouvez déverrouiller l'appli avec ${bioName()} au lieu de taper le code. Le code reste possible à tout moment.</p>
      <p class="note" id="lkErr" hidden></p>
      <button class="btn block" id="lkYes">Oui, utiliser ${bioName()}</button>
      <button class="btn ghost block" id="lkNo">Non, le code suffit</button>`);
    $("#lkYes").onclick = async () => {
      try { const id = await bioCreate(); write({ ...read(), bio: id, bioNo: false }); resolve(true); }
      catch (e) { const err = $("#lkErr"); err.hidden = false; err.textContent = "Activation annulée ou impossible sur cet appareil. Vous pouvez réessayer ou continuer avec le code."; }
    };
    $("#lkNo").onclick = () => { write({ ...read(), bioNo: true }); resolve(false); };
  });
}

/* Écran de déverrouillage */
function unlockScreen() {
  return new Promise(resolve => {
    const cfg = read();
    const left = MAX_TRIES - (cfg.tries || 0);
    overlay(`
      <h2>${esc(user.name || "Appli verrouillée")}</h2>
      <p class="muted">Tapez votre code${cfg.bio ? ` ou utilisez ${bioName()}` : ""} pour ouvrir l'appli.</p>
      <form id="lkF" class="form">
        ${codeField("lkC", "Code perso")}
        <p class="note" id="lkErr" ${cfg.tries ? "" : "hidden"}>${cfg.tries ? `Code incorrect. Encore ${left} essai${left > 1 ? "s" : ""}.` : ""}</p>
        <button class="btn block" type="submit">Ouvrir</button>
        ${cfg.bio ? `<button class="btn ghost block" type="button" id="lkBio">Ouvrir avec ${bioName()}</button>` : ""}
        <button class="linkbtn" type="button" id="lkForgot">Code oublié ?</button>
      </form>`);
    const done = () => { write({ ...read(), tries: 0 }); close(); resolve(); };
    const tryBio = async () => {
      try { if (await bioCheck(read().bio)) done(); }
      catch (e) { if (e.name === "InvalidStateError" || e.name === "NotFoundError") { const c = read(); delete c.bio; write(c); $("#lkBio")?.remove(); } }
    };
    if (cfg.bio) { $("#lkBio").onclick = tryBio; tryBio(); } else $("#lkC").focus();
    $("#lkForgot").onclick = forgot;
    $("#lkF").onsubmit = async ev => {
      ev.preventDefault();
      const code = $("#lkC").value, c = read(), err = $("#lkErr");
      if (await hash(code, unb64(c.salt)) === c.hash) return done();
      c.tries = (c.tries || 0) + 1; write(c);
      if (c.tries >= MAX_TRIES) { clear(); err.hidden = false; err.textContent = "Trop d'erreurs : reconnectez-vous avec votre mot de passe."; setTimeout(() => onForgot(), 1500); return; }
      const l = MAX_TRIES - c.tries;
      err.hidden = false; err.textContent = `Code incorrect. Encore ${l} essai${l > 1 ? "s" : ""}.`;
      $("#lkC").value = ""; $("#lkC").focus();
    };
  });
}
function forgot() {
  overlay(`
    <h2>Code oublié</h2>
    <p class="muted">Vous allez être déconnecté. Reconnectez-vous avec votre adresse e-mail et votre mot de passe, puis choisissez un nouveau code.</p>
    <button class="btn block" id="lkOut">Me reconnecter avec mon mot de passe</button>
    <button class="btn ghost block" id="lkBack">Retour</button>`);
  $("#lkOut").onclick = () => { clear(); onForgot(); };
  $("#lkBack").onclick = () => unlockScreen();
}

export const lock = {
  /* À appeler au démarrage, une fois connecté : se résout quand l'appli est déverrouillée */
  async start(u, signOut) {
    user = u; onForgot = signOut;
    if (!crypto.subtle) return; // page non sécurisée : pas de verrou possible
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (!locked && hiddenAt && Date.now() - hiddenAt > RELOCK_MIN * 60000) this.lockNow();
    });
    locked = true;
    const cfg = read();
    if (!cfg?.hash) await setupScreen(false); else await unlockScreen();
  },
  lockNow() { if (!user || locked || !read()?.hash) return; locked = true; unlockScreen(); },
  async changeCode() { if (locked) return; locked = true; await setupScreen(true); locked = false; },
  async toggleBio() {
    const c = read(); if (!c) return;
    if (c.bio) { delete c.bio; c.bioNo = true; write(c); return false; }
    if (!await bioAvailable()) return null;
    try { const id = await bioCreate(); write({ ...read(), bio: id, bioNo: false }); return true; } catch (e) { return null; }
  },
  /* Réglages du verrou (bouton cadenas) */
  async settings(signOut) {
    if (locked || !read()?.hash) return;
    locked = true;
    const draw = async () => {
      const c = read(), avail = await bioAvailable();
      overlay(`
        <h2>Verrouillage</h2>
        <p class="muted">Le code est demandé à chaque ouverture, et après ${RELOCK_MIN} minutes sans utiliser l'appli.</p>
        <button class="btn block" id="lkNow">Verrouiller maintenant</button>
        <button class="btn ghost block" id="lkChg">Changer mon code</button>
        ${avail ? `<button class="btn ghost block" id="lkBioT">${c.bio ? `Ne plus utiliser ${bioName()}` : `Utiliser ${bioName()}`}</button>` : ""}
        <p class="note" id="lkErr" hidden></p>
        <button class="btn ghost block" id="lkOut">Se déconnecter</button>
        <button class="linkbtn" id="lkClose">Fermer</button>`);
      $("#lkClose").onclick = close;
      $("#lkNow").onclick = () => { locked = false; this.lockNow(); };
      $("#lkChg").onclick = async () => { await setupScreen(true); };
      $("#lkOut").onclick = () => signOut();
      if (avail) $("#lkBioT").onclick = async () => {
        const r = await this.toggleBio();
        if (r === null) { const e = $("#lkErr"); e.hidden = false; e.textContent = "Activation annulée ou impossible sur cet appareil."; return; }
        draw();
      };
    };
    draw();
  },
  bioAvailable, bioName
};
