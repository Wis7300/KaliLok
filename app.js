import { RADIUS_M, STALE_MS } from "./config.js";
import * as db from "./database.js";
import * as auth from "./auth.js";
import { distanceM, getCurrent, startWatch, stopWatch } from "./geolocation.js";

const $ = id => document.getElementById(id);
const S = { user: null, ms: [], members: [], locs: [], cur: localStorage.getItem("kalilok_cur"), channel: null, watching: false };
const getShared = () => new Set(JSON.parse(localStorage.getItem("kalilok_shared_groups") || "[]"));
const setShared = s => localStorage.setItem("kalilok_shared_groups", JSON.stringify([...s]));
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500); }
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message || String(e)); } };
function show(name) { $("auth").hidden = name !== "auth"; $("main").hidden = name !== "main"; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
const group = () => S.ms.find(m => m.group_id === S.cur)?.groups;

// ---------- Authentification ----------
$("auth-form").addEventListener("submit", e => e.preventDefault());
document.querySelectorAll("#auth-form .btn").forEach(b => b.addEventListener("click", guard(async () => {
  if (!$("auth-form").reportValidity()) return;
  const fn = b.dataset.mode === "up" ? auth.signUp : auth.signIn;
  const { data, error } = await fn($("email").value.trim(), $("password").value);
  if (error) throw error;
  if (!data.session) { toast("Compte créé : confirmez votre e-mail puis connectez-vous."); return; }
  await boot(data.session.user);
})));
$("logout").onclick = guard(async () => { stopWatch(); S.watching = false; S.channel?.unsubscribe(); await auth.signOut(); show("auth"); });

// ---------- Démarrage ----------
async function boot(user) {
  S.user = user; $("g-pseudo").value = localStorage.getItem("kalilok_pseudo") || "";
  show("main"); await refreshAll();
  S.channel?.unsubscribe(); S.channel = db.subscribe(guard(refreshAll));
  if (!S.ms.length) openTab("groups"); else openTab("loc");
}
async function refreshAll() {
  [S.ms, S.members, S.locs] = await Promise.all([db.myGroups(S.user.id), db.listMembers(), db.listLocations()]);
  if (!S.ms.some(m => m.group_id === S.cur)) S.cur = S.ms[0]?.group_id ?? null;
  syncSharing(); render();
}
function openTab(t) {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("active", x.dataset.tab === t));
  $("tab-groups").hidden = t !== "groups"; $("tab-loc").hidden = t !== "loc";
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => openTab(b.dataset.tab));

// ---------- Groupes ----------
async function enter(fn, arg) {
  const pseudo = $("g-pseudo").value.trim();
  if (!pseudo) throw new Error("Choisissez un pseudo.");
  if (!arg) throw new Error("Champ requis.");
  localStorage.setItem("kalilok_pseudo", pseudo);
  S.cur = await fn(arg, pseudo);
  localStorage.setItem("kalilok_cur", S.cur);
  $("g-code").value = ""; $("g-name").value = "";
  await refreshAll(); openTab("loc"); toast("Groupe ajouté.");
}
$("g-join").onclick = guard(() => enter(db.joinGroup, $("g-code").value.trim()));
$("g-create").onclick = guard(() => enter(db.createGroup, $("g-name").value.trim()));
$("group-select").onchange = () => { S.cur = $("group-select").value; localStorage.setItem("kalilok_cur", S.cur); render(); };

async function leave(m) {
  if (!confirm(`Quitter le groupe « ${m.groups.name} » ?`)) return;
  await db.leaveGroup(m.group_id);
  const sh = getShared(); sh.delete(m.group_id); setShared(sh);
  await refreshAll(); toast("Vous avez quitté le groupe.");
}

// ---------- Point de référence ----------
$("ref-here").onclick = guard(async () => { toast("Recherche de votre position…"); const p = await getCurrent(); await setRef(p.lat, p.lng); });
$("ref-form").addEventListener("submit", guard(async e => {
  e.preventDefault();
  const lat = parseFloat($("ref-lat").value.replace(",", ".")), lng = parseFloat($("ref-lng").value.replace(",", "."));
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new Error("Coordonnées invalides.");
  await setRef(lat, lng);
}));
async function setRef(lat, lng) { await db.setReference(S.cur, lat, lng); await refreshAll(); toast("Point de référence mis à jour."); }

// ---------- Partage de position (par groupe) ----------
$("share").onchange = guard(async () => {
  const sh = getShared();
  if ($("share").checked) {
    if (!confirm("Les membres de ce groupe pourront voir votre position tant que ce partage est actif. Autoriser ?")) { $("share").checked = false; return; }
    sh.add(S.cur); setShared(sh);
  } else { sh.delete(S.cur); setShared(sh); await db.deleteLocation(S.user.id, S.cur); }
  await refreshAll();
});
function syncSharing() {
  const mine = new Set(S.ms.map(m => m.group_id));
  const sh = new Set([...getShared()].filter(g => mine.has(g))); setShared(sh);
  if (sh.size && !S.watching) {
    S.watching = true;
    startWatch(guard(async pos => {
      const ids = [...getShared()]; if (!ids.length) return;
      await db.saveLocation(S.user.id, ids, pos); S.locs = await db.listLocations(); render();
    }), err => { toast(err.code === 1 ? "Autorisation de localisation refusée." : "Position indisponible."); setShared(new Set()); stopWatch(); S.watching = false; render(); });
  } else if (!sh.size && S.watching) { stopWatch(); S.watching = false; }
}

// ---------- Affichage ----------
const ago = l => { const s = Math.round((Date.now() - new Date(l.updated_at)) / 1000); return s < 60 ? `il y a ${s} s` : `il y a ${Math.round(s / 60)} min`; };
function status(loc, g) {
  if (!loc || Date.now() - new Date(loc.updated_at) > STALE_MS) return { cls: "na", label: "Position indisponible" };
  if (g.ref_lat == null) return { cls: "na", label: "Point de référence non défini" };
  const d = Math.round(distanceM({ lat: g.ref_lat, lng: g.ref_lng }, loc));
  const acc = loc.accuracy ? ` (±${Math.round(loc.accuracy)} m)` : "";
  return d <= RADIUS_M ? { cls: "near", label: `À proximité · ${d} m${acc}` } : { cls: "far", label: `Éloigné · ${d} m${acc}` };
}
function render() {
  if (!S.user) return;
  const gl = $("groups-list"); gl.replaceChildren();
  for (const m of S.ms) {
    const n = S.members.filter(x => x.group_id === m.group_id).length;
    const li = el("li", m.group_id === S.cur ? "on" : ""), d = el("div", "grow");
    d.append(el("strong", "", m.groups.name), el("small", "", `Code : ${m.groups.code} · ${n} membre${n > 1 ? "s" : ""} · vous : ${m.pseudo}`));
    const cp = el("button", "", "📋"), out = el("button", "", "🚪");
    cp.setAttribute("aria-label", "Copier le code"); out.setAttribute("aria-label", "Quitter le groupe");
    cp.onclick = guard(async () => { await navigator.clipboard.writeText(m.groups.code); toast("Code copié."); });
    out.onclick = guard(() => leave(m));
    li.append(d, cp, out); gl.append(li);
  }
  if (!S.ms.length) gl.append(el("li", "muted", "Vous n'êtes dans aucun groupe."));

  const sel = $("group-select"); sel.replaceChildren();
  for (const m of S.ms) { const o = el("option", "", m.groups.name); o.value = m.group_id; sel.append(o); }
  sel.value = S.cur ?? ""; sel.hidden = !S.ms.length;
  $("loc-body").hidden = !S.ms.length; $("no-group").hidden = !!S.ms.length;
  const g = group(); if (!g) return;

  $("share").checked = getShared().has(S.cur);
  $("ref").textContent = g.ref_lat != null ? `Référence : ${g.ref_lat.toFixed(5)}, ${g.ref_lng.toFixed(5)} · rayon ${RADIUS_M} m` : "Aucun point de référence défini.";
  $("ref-map").hidden = g.ref_lat == null;
  if (g.ref_lat != null) $("ref-map").href = `https://www.openstreetmap.org/?mlat=${g.ref_lat}&mlon=${g.ref_lng}#map=19/${g.ref_lat}/${g.ref_lng}`;
  const mine = S.locs.find(l => l.user_id === S.user.id && l.group_id === S.cur);
  $("me").textContent = mine ? `Ma position envoyée ${ago(mine)}` : "Partage désactivé dans ce groupe.";

  const ll = $("loc-list"); ll.replaceChildren();
  const people = S.members.filter(x => x.group_id === S.cur)
    .sort((a, b) => (b.user_id === S.user.id) - (a.user_id === S.user.id) || a.pseudo.localeCompare(b.pseudo));
  for (const p of people) {
    const loc = S.locs.find(l => l.user_id === p.user_id && l.group_id === S.cur), s = status(loc, g);
    const li = el("li", s.cls), d = el("div", "grow");
    d.append(el("strong", "", p.user_id === S.user.id ? `${p.pseudo} (moi)` : p.pseudo), el("small", "", s.label), el("small", "", loc ? `Actualisé ${ago(loc)}` : ""));
    li.append(el("span", "dot"), d); ll.append(li);
  }
  $("updated").textContent = "Dernière actualisation : " + new Date().toLocaleTimeString("fr-FR");
}
setInterval(guard(async () => { if (S.user && !$("main").hidden) await refreshAll(); }), 15000);

(async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("service-worker.js");
  const u = await auth.getUser();
  if (u) await boot(u).catch(e => { toast(e.message); show("auth"); }); else show("auth");
})();
