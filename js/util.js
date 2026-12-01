/* Outils communs à tous les onglets */
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseD = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const todayS = () => ymd(new Date());
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
export const addMonths = (s, n) => { const d = parseD(s); d.setMonth(d.getMonth() + n); return ymd(d); };
export const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const monthLabel = d => d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
export const dayLabel = s => parseD(s).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
export const dayLong = s => parseD(s).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
export const dateFr = s => s ? parseD(s).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
export const dateShort = s => s ? parseD(s).toLocaleDateString("fr-FR") : "";

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const eur = n => EUR.format(Number(n) || 0);
export const eur0 = n => eur(n).replace(/,00\s/, " ");
export const num = v => { const x = parseFloat(String(v ?? "").replace(",", ".").replace(/\s/g, "")); return isNaN(x) ? null : x; };
export const hfmt = n => { n = Math.round((Number(n) || 0) * 100) / 100; const h = Math.floor(n), m = Math.round((n - h) * 60); return m ? `${h} h ${pad(m)}` : `${h} h`; };
export const initials = n => (n || "?").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* Jours fériés (Alsace-Moselle : + Vendredi saint et 26 décembre) */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
const HC = {};
function holidays(y) {
  if (HC[y]) return HC[y];
  const e = easter(y), add = n => { const d = new Date(e); d.setDate(d.getDate() + n); return ymd(d); };
  return HC[y] = {
    [`${y}-01-01`]: "Jour de l'an", [add(-2)]: "Vendredi saint", [add(1)]: "Lundi de Pâques",
    [`${y}-05-01`]: "Fête du travail", [`${y}-05-08`]: "Victoire 1945", [add(39)]: "Ascension",
    [add(50)]: "Lundi de Pentecôte", [`${y}-07-14`]: "Fête nationale", [`${y}-08-15`]: "Assomption",
    [`${y}-11-01`]: "Toussaint", [`${y}-11-11`]: "Armistice", [`${y}-12-25`]: "Noël", [`${y}-12-26`]: "Saint-Étienne"
  };
}
export const holidayName = s => s ? holidays(+s.slice(0, 4))[s] || null : null;
export const isWE = s => { const w = parseD(s).getDay(); return w === 0 || w === 6; };
export const isSpecial = s => isWE(s) || !!holidayName(s);

let toastT;
export function toast(msg) {
  const t = $("#toast"); if (!t) return;
  t.textContent = msg; t.classList.add("show"); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 3000);
}

export function download(name, content, type = "text/plain") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const csv = rows => "﻿" + rows.map(r => r.map(v => {
  const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(";")).join("\r\n");

export function monthNav(id) {
  return `<div class="mnav"><button class="iconbtn" data-act="mprev" data-t="${id}" aria-label="Mois précédent">‹</button><span class="lbl" id="${id}Lbl"></span><button class="iconbtn" data-act="mnext" data-t="${id}" aria-label="Mois suivant">›</button></div>`;
}
