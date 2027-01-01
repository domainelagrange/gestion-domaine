/* Service worker : rend l'appli installable et la fait démarrer même hors connexion.
   Stratégie « réseau d'abord » pour les fichiers de l'appli : une mise à jour publiée
   est prise en compte au prochain lancement, sans rien réinstaller. */
const CACHE = "lagrange-v82";
const CORE = ["./", "index.html", "css/app.css", "js/app.js", "js/util.js", "js/store.js", "js/config.js", "js/settings.js", "js/push.js", "js/lock.js",
  "js/tabs/accueil.js", "js/tabs/menage.js", "js/tabs/bons.js", "js/tabs/dayspa.js", "js/tabs/ca.js", "js/tabs/factures.js", "js/tabs/importer.js", "js/tabs/equipe.js", "js/tabs/contrats.js", "js/tabs/petitdej.js", "js/tabs/carnet.js", "js/carnet/regles.js", "js/spa/creneaux.js", "js/cal/semaine.js", "js/petitdej/catalogue.js", "js/vendor/qrcode.js", "js/ca/calc.js", "js/ca/eviivo.js", "js/ca/data.js", "js/ca/classeur.js", "js/contrat/questions.js", "js/contrat/pdf.js", "js/contrat/fiche.js", "js/contrat/prenoms.js", "js/facture/calc.js", "js/facture/pdf.js", "js/facture/vue.js", "fonts/roboto-regular.ttf", "fonts/roboto-medium.ttf",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "img/logo-domaine.jpg", "img/logo-la-grange.jpg",
  "img/photo-express.jpg", "img/photo-relaxation.jpg", "img/photo-detente.jpg", "img/photo-privilege.jpg"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // Supabase, polices : direct
  e.respondWith(
    /* « no-cache » : on redemande toujours au serveur s'il y a plus récent (sinon le navigateur garde jusqu'à 10 min une ancienne version) */
    fetch(e.request.mode === "navigate" ? url.href : e.request, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});

/* Notifications (planning ménage) */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Domaine La Grange", {
    body: d.body || "", icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: d.tag, renotify: !!d.tag, requireInteraction: !!d.sticky,
    data: { url: new URL(d.url || "./#menage", self.registration.scope).href }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data && e.notification.data.url || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(self.registration.scope));
    if (w) { w.navigate(url).catch(() => { }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
