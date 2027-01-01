/*
  Couche de données unique pour tous les onglets.
  Chaque donnée est un « enregistrement » { id, col, data } rangé dans une collection (col) :
    config         réglages généraux (id "main")
    menage_heures  heures des intervenant(e)s
    menage_demandes planning des prestations de ménage
    bons           bons et cartes cadeaux
    dayspa         réservations Day Spa
    spa_creneaux   espace détente : réservations des clients des chambres (page espace-detente.html) et créneaux fermés
    carnet         notes, choses à faire et demandes en cours (js/carnet/regles.js)
    sejours        réservations d'hébergement (id = N° eviivo), avec corrections et suivi du contrat
    ca_paiements   paiements eviivo par carte ou en caisse
    factures       factures et avoirs des séjours, numérotés et figés (js/facture/calc.js)
    ca_params      réglages CA (ca:main), objectifs (ca:objectifs), historique avant 2025 (ca:historique), imports (ca:imports)
  Mode local : localStorage (ce PC seulement). Mode partagé : Supabase, synchro en temps réel.
*/
import { CONFIG } from "./config.js";
import { uid } from "./util.js";

const LS_KEY = "lagrange-gestion-v1";
const cache = new Map();          // col -> Map(id -> {id, col, data, owner})
const listeners = new Set();
let sb = null, bc = null;

export const store = {
  mode: "local", user: null, role: null, members: [], ready: false,

  get shared() { return this.mode === "supabase"; },
  /* Comptable : consultation seulement (la base refuse aussi toute écriture) */
  get readOnly() { return this.role === "comptable"; },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  list(col) { return [...(cache.get(col)?.values() || [])].map(r => ({ id: r.id, owner: r.owner, ...r.data })); },
  get(col, id) { const r = cache.get(col)?.get(id); return r ? { id: r.id, owner: r.owner, ...r.data } : null; },

  async put(col, id, data) {
    if (this.readOnly) throw new Error("accès en lecture seule");
    id = id || uid();
    const clean = { ...data }; delete clean.id; delete clean.owner;
    const prev = cache.get(col)?.get(id);
    setLocal(col, id, clean, prev?.owner ?? this.user?.id ?? null);
    emit(col);
    if (sb) {
      const row = { id, col, data: clean, updated_at: new Date().toISOString() };
      /* Fiche existante : simple mise à jour. Un upsert passe aussi par les règles
         d'insertion, que les intervenant(e)s n'ont pas sur le planning ménage
         (« new row violates row-level security policy » en prenant une date). */
      let error = null;
      if (prev) {
        const res = await sb.from("records").update({ data: clean, updated_at: row.updated_at }).eq("id", id).select("id");
        error = res.error;
        if (!error && !res.data?.length) error = (await sb.from("records").upsert(row)).error;
      } else error = (await sb.from("records").upsert(row)).error;
      if (error) {
        if (prev) setLocal(col, id, prev.data, prev.owner); else cache.get(col)?.delete(id);
        emit(col); throw error;
      }
    } else persist();
    return id;
  },
  /* Enregistrement groupé (imports) : items = [{ id, data }] */
  async putMany(col, items) {
    if (this.readOnly) throw new Error("accès en lecture seule");
    if (!items.length) return 0;
    items.forEach(it => { const prev = cache.get(col)?.get(it.id); setLocal(col, it.id, it.data, prev?.owner ?? this.user?.id ?? null); });
    emit(col);
    if (sb) {
      for (let i = 0; i < items.length; i += 400) {
        const chunk = items.slice(i, i + 400).map(it => ({ id: it.id, col, data: it.data, updated_at: new Date().toISOString() }));
        const { error } = await sb.from("records").upsert(chunk); if (error) throw error;
      }
    } else persist();
    return items.length;
  },
  /* Ajout sans jamais écraser : tout passe ou rien (numéros de facture). Un id déjà pris par un autre poste = erreur code 23505 */
  async insertMany(col, items) {
    if (this.readOnly) throw new Error("accès en lecture seule");
    if (sb) {
      const { error } = await sb.from("records").insert(items.map(it => ({ id: it.id, col, data: it.data, updated_at: new Date().toISOString() })));
      if (error) throw error;
    } else if (items.some(it => cache.get(col)?.has(it.id))) throw Object.assign(new Error("numéro déjà pris"), { code: "23505" });
    items.forEach(it => setLocal(col, it.id, it.data, this.user?.id ?? null));
    emit(col); if (!sb) persist();
  },
  /* Relit une collection dans la base, sans attendre la synchro */
  async refresh(col) {
    if (!sb) return;
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("records").select("id,data,owner").eq("col", col).order("id").range(from, from + 999);
      if (error) throw error;
      all.push(...data); if (data.length < 1000) break;
    }
    cache.set(col, new Map()); all.forEach(r => setLocal(col, r.id, r.data, r.owner)); emit(col);
  },
  async patch(col, id, fields) { const cur = this.get(col, id) || {}; return this.put(col, id, { ...cur, ...fields }); },
  async del(col, id) {
    if (this.readOnly) throw new Error("accès en lecture seule");
    const prev = cache.get(col)?.get(id);
    cache.get(col)?.delete(id); emit(col);
    if (sb) {
      const { error } = await sb.from("records").delete().eq("id", id);
      if (error) { if (prev) setLocal(col, id, prev.data, prev.owner); emit(col); throw error; }
    } else persist();
  },

  /* Appel d'une fonction de la base (ex. notifications) */
  async rpc(fn, args) { if (!sb) throw new Error("hors ligne"); const { error } = await sb.rpc(fn, args); if (error) throw error; },

  /* Sauvegarde complète (export / import JSON) */
  dump() {
    const out = [];
    cache.forEach((m, col) => m.forEach(r => out.push({ id: r.id, col, data: r.data })));
    return { app: "Domaine La Grange", version: 1, exportedAt: new Date().toISOString(), records: out };
  },
  async restore(json) {
    if (this.readOnly) throw new Error("accès en lecture seule");
    const recs = (json && json.records) || [];
    if (sb) {
      for (let i = 0; i < recs.length; i += 200) {
        const chunk = recs.slice(i, i + 200).map(r => ({ id: r.id, col: r.col, data: r.data, updated_at: new Date().toISOString() }));
        const { error } = await sb.from("records").upsert(chunk); if (error) throw error;
      }
    }
    recs.forEach(r => setLocal(r.col, r.id, r.data, null));
    if (!sb) persist();
    emit("*");
    return recs.length;
  },

  /* ---------- Connexion (mode partagé) ---------- */
  async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
  async signUp(email, password, name) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
    if (error) throw error; return data;
  },
  async signOut() { if (sb) await sb.auth.signOut(); location.reload(); },
  async setMemberRole(userId, role) {
    const { error } = await sb.from("members").update({ role }).eq("user_id", userId); if (error) throw error;
    await loadMembers(); emit("members");
  },
  async setMyName(name) {
    const { error } = await sb.from("members").update({ name }).eq("user_id", this.user.id); if (error) throw error;
    await loadMembers(); emit("members");
  },

  /* Démarrage : renvoie "app", "login" ou "pending" */
  async init() {
    if (!CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey) {
      this.mode = "local"; this.role = "gestion"; this.user = { id: "local", email: "", name: "Gestion" };
      loadLocal();
      try {
        bc = new BroadcastChannel("lagrange-gestion");
        bc.onmessage = () => { cache.clear(); loadLocal(); emit("*", true); };
      } catch (e) { }
      window.addEventListener("storage", ev => { if (ev.key === LS_KEY) { cache.clear(); loadLocal(); emit("*", true); } });
      this.ready = true; return "app";
    }
    this.mode = "supabase";
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
    sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true } });
    const { data: { session } } = await sb.auth.getSession();
    sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" && !this.user) location.reload(); if (ev === "SIGNED_OUT") location.reload(); });
    if (!session) return "login";
    this.user = { id: session.user.id, email: session.user.email, name: session.user.user_metadata?.name || "" };
    const { data: me } = await sb.from("members").select("*").eq("user_id", this.user.id).maybeSingle();
    this.role = me?.role || "attente";
    if (me?.name) this.user.name = me.name;
    if (this.role === "attente") return "pending";
    await loadMembers();
    await loadRemote();
    subscribeRemote();
    this.ready = true;
    return "app";
  }
};

/* ---------- interne ---------- */
function setLocal(col, id, data, owner) {
  if (!cache.has(col)) cache.set(col, new Map());
  cache.get(col).set(id, { id, col, data, owner });
}
let emitT = null, emitCols = new Set();
function emit(col, fromOther) {
  emitCols.add(col);
  clearTimeout(emitT);
  emitT = setTimeout(() => { const cols = emitCols; emitCols = new Set(); listeners.forEach(fn => { try { fn(cols); } catch (e) { console.error(e); } }); }, 30);
}
function loadLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    (j?.records || []).forEach(r => setLocal(r.col, r.id, r.data, r.owner || "local"));
  } catch (e) { console.warn("Lecture locale impossible", e); }
}
let persistT = null;
function persist() {
  clearTimeout(persistT);
  persistT = setTimeout(() => {
    const out = []; cache.forEach((m, col) => m.forEach(r => out.push({ id: r.id, col, data: r.data, owner: r.owner })));
    try { localStorage.setItem(LS_KEY, JSON.stringify({ records: out })); bc?.postMessage("changed"); }
    catch (e) { alert("Impossible d'enregistrer sur ce PC (espace plein ou navigation privée)."); }
  }, 80);
}
async function fetchRemote() {
  const all = []; let from = 0; const step = 1000;
  for (; ;) {
    const { data, error } = await sb.from("records").select("id,col,data,owner").range(from, from + step - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < step) break; from += step;
  }
  return all;
}
async function loadRemote() { (await fetchRemote()).forEach(r => setLocal(r.col, r.id, r.data, r.owner)); }
async function loadMembers() {
  if (store.role !== "gestion") { store.members = []; return; }
  const { data } = await sb.from("members").select("*").order("created_at");
  store.members = data || [];
}
function subscribeRemote() {
  const ch = sb.channel("records-live");
  ch.on("postgres_changes", { event: "*", schema: "public", table: "records" }, p => {
    if (p.eventType === "DELETE") {
      const id = p.old?.id; cache.forEach((m, col) => { if (m.delete(id)) emit(col); });
    } else {
      const r = p.new; setLocal(r.col, r.id, r.data, r.owner); emit(r.col);
    }
  });
  if (store.role === "gestion") ch.on("postgres_changes", { event: "*", schema: "public", table: "members" }, async () => { await loadMembers(); emit("members"); });
  ch.subscribe();
  /* au retour sur l'onglet après une veille : recharge tout pour ne rien rater */
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible") return;
    try { const fresh = await fetchRemote(); cache.clear(); fresh.forEach(r => setLocal(r.col, r.id, r.data, r.owner)); emit("*"); } catch (e) { }
  });
}
