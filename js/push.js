/* Notifications sur le téléphone ou le PC (Web Push), pour le planning ménage */
import { CONFIG } from "./config.js";
import { store } from "./store.js";

const b64 = s => { const p = "=".repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

export const push = {
  /* "off" | "on" | "denied" | "ios-install" | "unsupported" */
  async state() {
    if (!store.shared || !CONFIG.vapidPublicKey) return "unsupported";
    if (isIOS && !standalone()) return "ios-install";
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      return sub && Notification.permission === "granted" ? "on" : "off";
    } catch (e) { return "unsupported"; }
  },
  async enable() {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return perm;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CONFIG.vapidPublicKey) });
    await store.rpc("save_push_sub", { p_endpoint: sub.endpoint, p_sub: sub.toJSON() });
    return "granted";
  },
  async disable() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    try { await store.rpc("drop_push_sub", { p_endpoint: sub.endpoint }); } catch (e) { }
    await sub.unsubscribe();
  },
  /* au démarrage : réenregistre l'abonnement de cet appareil pour le compte connecté */
  async refresh() {
    try {
      if (await this.state() !== "on") return;
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      await store.rpc("save_push_sub", { p_endpoint: sub.endpoint, p_sub: sub.toJSON() });
    } catch (e) { }
  }
};
