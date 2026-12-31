/* Calendrier semaine façon agenda, partagé entre Day Spa > Calendrier et le tableau de bord.
   Un événement : { s, e (minutes depuis minuit, après minuit : + 24 h), k (classe de couleur), act, id, t (titre), st (détail) }.
   k = "libre" : créneau libre de l'espace détente (bouton en pointillés). */
import { esc, ymd, todayS, isWE, holidayName } from "../util.js";
import { demandesOuvertes, FORMULES, titre } from "../carnet/regles.js";
import { CRENEAUX, NETTOYAGE, hm, mn, fin, nomChambre, SPA_INSPIRATION } from "../spa/creneaux.js";

export const H0 = 8 * 60, H1 = 25 * 60, PXH = 46;   // de 8 h à 1 h du matin, 46 px par heure
const yPx = m => (Math.max(H0, Math.min(H1, m)) - H0) / 60 * PXH;
const hh = m => hm(m).replace(":", "h");
export const lundi = s => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
export const plusJ = (s, n) => { const d = new Date(s + "T12:00"); d.setDate(d.getDate() + n); return ymd(d); };
export const semaineLbl = wk => { const fmt = s => new Date(s + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }), f = plusJ(wk, 6); return `${fmt(wk)} – ${fmt(f)} ${f.slice(0, 4)}`; };

const NOMS = { express: "Express", relaxation: "Relaxation", detente: "Détente", privilege: "Privilège" };
export const GRANGE = f => f === "detente" || f === "privilege";

/* Day Spa + espace détente (réservations des clients des chambres, créneaux fermés) d'une journée.
   dur = durées des formules en minutes (réglages Day Spa) ; libres = ajouter les créneaux encore réservables */
export function evSpa(store, d, { dur = {}, libres = false } = {}) {
  const ev = [];
  store.list("dayspa").filter(r => r.date === d && r.statut !== "annule" && r.h1).forEach(r => {
    ev.push({ s: mn(r.h1), e: fin(r.h1, r.h2, Number(dur[r.f]) || 60), k: GRANGE(r.f) ? "gr" : "in", id: r.id, act: "open", t: NOMS[r.f] || "Day Spa",
      st: [r.nom, r.n ? r.n + " pers." : ""].filter(Boolean).join(" · "), net: SPA_INSPIRATION(r.f) });
  });
  store.list("spa_creneaux").filter(r => r.date === d && r.statut !== "annule" && r.h1).forEach(r => {
    const s = mn(r.h1), e = fin(r.h1, r.h2, 60);
    if (r.type === "ferme") ev.push({ s, e, k: "fe", id: r.id, act: "wkferme", t: "Fermé", st: r.note || "" });
    else ev.push({ s, e, k: "cl" + (r.vuLe ? "" : " nouveau"), id: r.id, act: "wkres", t: `${r.vuLe ? "" : "Nouveau · "}${nomChambre(r.ch)}`,
      st: [r.nom, r.n + " pers.", r.duree === 150 ? "2 h 30" : r.demande150 ? "demande 2 h 30" : ""].filter(Boolean).join(" · "), net: true });
  });
  /* demandes du carnet pas encore validées : affichées, mais elles ne bloquent aucun créneau */
  demandesOuvertes(store).filter(r => r.quoi === "dayspa" && r.date === d && r.h1).forEach(r => {
    ev.push({ s: mn(r.h1), e: fin(r.h1, "", Number(dur[r.f]) || 60), k: "dm", id: r.id, act: "dem", t: "En attente" + (FORMULES[r.f] ? " · " + FORMULES[r.f] : ""),
      st: [r.nom || titre(r), r.n ? r.n + " pers." : ""].filter(Boolean).join(" · ") });
  });
  if (libres) {
    const now = new Date(), occ = ev.filter(x => x.k !== "gr" && x.k !== "dm");
    CRENEAUX.forEach(s => {
      const e = s + 60, quand = new Date(d + "T00:00"); quand.setMinutes(s);
      if (quand < now) return;
      if (occ.some(o => { const b = o.net ? NETTOYAGE : 0; return s < o.e + b && o.s < e + b; })) return;
      ev.push({ s, e, k: "libre", t: "Libre", h: hm(s), d });
    });
  }
  return ev;
}

/* colonnes côte à côte quand des événements se chevauchent ;
   les créneaux libres restent cliquables à droite d'un Day Spa du gîte La Grange (autre lieu) ou d'une demande en attente */
function placer(ev) {
  const vrais = ev.filter(x => x.k !== "libre"), GR = 62, cote = o => o.k === "gr" || o.k === "dm";
  ev.filter(x => x.k === "libre").forEach(x => { x.c = 0; x.nc = 1; if (vrais.some(o => cote(o) && x.s < o.e && o.s < x.e)) x.l = [GR, 100 - GR]; });
  vrais.sort((a, b) => a.s - b.s || b.e - a.e);
  let grp = [], end = -1;
  const flush = () => { const cols = []; grp.forEach(x => { let c = cols.findIndex(ce => ce <= x.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = x.e; x.c = c; }); grp.forEach(x => x.nc = cols.length); grp = []; };
  vrais.forEach(x => { if (x.s >= end) { flush(); end = x.e; } else end = Math.max(end, x.e); grp.push(x); }); flush();
  if (ev.some(x => x.k === "libre")) vrais.forEach(x => { if (cote(x) && x.nc === 1) x.l = [0, GR]; });
  return ev;
}

/* La grille de la semaine qui commence le lundi wk.
   evenements(d) : événements à l'heure ; tete(d) : html ajouté sous la date ; bandeau(d) : html de la ligne « journée » (arrivées…) */
export function grilleSemaine({ wk, evenements, tete, bandeau, bandeauLbl = "" }) {
  const jours = Array.from({ length: 7 }, (_, i) => plusJ(wk, i)), t = todayS();
  const heures = Array.from({ length: (H1 - H0) / 60 }, (_, i) => H0 + i * 60), haut = (H1 - H0) / 60 * PXH;
  const col = d => {
    const ev = placer(evenements(d));
    return `<div class="wkcol${d === t ? " today" : ""}${isWE(d) ? " we" : ""}" style="height:${haut}px">
      ${heures.map(h => `<i class="hl" style="top:${yPx(h)}px"></i>`).join("")}
      ${d === t ? (m => m >= H0 && m <= H1 ? `<i class="now" style="top:${yPx(m)}px"></i>` : "")(new Date().getHours() * 60 + new Date().getMinutes()) : ""}
      ${ev.map(x => { const top = yPx(x.s), h = Math.max(18, yPx(x.e) - top - 2), [l, w] = x.l || [x.c * 100 / x.nc, 100 / x.nc];
        const pos = `top:${top}px;height:${h}px;left:calc(${l}% + 2px);width:calc(${w}% - 4px)`, hr = `${hh(x.s)}–${hh(x.e)}`;
        if (x.k === "libre") return `<button type="button" class="wkev libre" style="${pos}" data-act="wkfree" data-d="${x.d}" data-h="${x.h}" title="Créneau libre ${hr} : cliquer pour le fermer"><span>${hr}</span></button>`;
        return `<button type="button" class="wkev ${x.k}" style="${pos}" data-act="${x.act}" data-id="${esc(x.id)}" title="${esc(`${hr} · ${x.t}${x.st ? " · " + x.st : ""}`)}"><b>${esc(x.t)}</b><span>${hr}</span>${x.st ? `<span>${esc(x.st)}</span>` : ""}</button>`;
      }).join("")}
    </div>`;
  };
  const head = d => { const x = new Date(d + "T12:00");
    return `<div class="wkhead${d === t ? " today" : ""}"><span class="w">${x.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</span> <b>${x.getDate()}</b>${holidayName(d) ? `<span class="fer">${esc(holidayName(d))}</span>` : ""}${tete ? tete(d) : ""}</div>`; };
  const band = bandeau ? `<div class="wkbandlbl">${esc(bandeauLbl)}</div>${jours.map(d => `<div class="wkband${d === t ? " today" : ""}${isWE(d) ? " we" : ""}">${bandeau(d)}</div>`).join("")}` : "";
  return `<div class="wkwrap"><div class="wk">
      <div class="wkcorner"></div>${jours.map(head).join("")}
      ${band}
      <div class="wktimes" style="height:${haut}px">${heures.map(h => `<span style="top:${yPx(h)}px">${h % 1440 / 60 % 24} h</span>`).join("")}</div>
      ${jours.map(col).join("")}
    </div></div>`;
}
