import { RADIUS_M, STALE_MS } from "./config.js";
import * as db from "./database.js";
import * as auth from "./auth.js";
import { distanceM, getCurrent, startWatch, stopWatch } from "./geolocation.js";

const $ = id => document.getElementById(id);
const S = { user: null, member: null, group: null, friends: [], members: [], locs: [], editing: null, channel: null, me: null };
const digits = s => (s || "").replace(/\D/g, "").replace(/^(33|0033)/, "0");
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500); }
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message || String(e)); } };
function show(name) { for (const id of ["auth", "group", "main"]) $(id).hidden = id !== name; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

// ---------- Authentification ----------
$("auth-form").addEventListener("submit", e => e.preventDefault());
document.querySelectorAll("#auth-form .btn").forEach(b => b.addEventListener("click", guard(async () => {
  const f = $("auth-form"); if (!f.reportValidity()) return;
  const fn = b.dataset.mode === "up" ? auth.signUp : auth.signIn;
  const { data, error } = await fn($("email").value.trim(), $("password").value);
  if (error) throw error;
  if (!data.session) { toast("Compte créé : confirmez votre e-mail puis connectez-vous."); return; }
  await boot(data.session.user);
})));
const logout = guard(async () => { stopWatch(); S.channel?.unsubscribe(); await auth.signOut(); show("auth"); });
$("logout").onclick = logout; $("g-logout").onclick = logout;

// ---------- Groupe ----------
async function enterGroup(fn, ...args) {
  const pseudo = $("g-pseudo").value.trim(), phone = $("g-phone").value.trim();
  if (!pseudo || !phone) throw new Error("Pseudo et téléphone requis.");
  await fn(...args, pseudo, phone); await boot(S.user);
}
$("g-create").onclick = guard(() => enterGroup(db.createGroup, $("g-name").value.trim() || "Mon groupe"));
$("g-join").onclick = guard(() => enterGroup(db.joinGroup, $("g-code").value));

async function boot(user) {
  S.user = user; S.member = await db.getMember(user.id);
  if (!S.member) return show("group");
  show("main"); await refreshAll();
  S.channel?.unsubscribe(); S.channel = db.subscribe(S.member.group_id, guard(refreshLive));
  if (localStorage.getItem("kalilok_share") === "1") { $("share").checked = true; startSharing(); }
}
async function refreshAll() {
  [S.group, S.friends, S.members, S.locs] = await Promise.all([db.getGroup(), db.listFriends(), db.listMembers(), db.listLocations()]);
  $("group-info").textContent = `${S.group.name} · code : ${S.group.code}`;
  render();
}
async function refreshLive() { [S.group, S.locs] = await Promise.all([db.getGroup(), db.listLocations()]); render(); }

// ---------- Onglets ----------
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("active", x === b));
  $("tab-friends").hidden = b.dataset.tab !== "friends"; $("tab-loc").hidden = b.dataset.tab !== "loc";
});

// ---------- Mes amis ----------
$("friend-form").addEventListener("submit", guard(async e => {
  e.preventDefault();
  const n = $("f-name").value.trim(), p = $("f-phone").value.trim();
  if (S.editing) await db.updateFriend(S.editing, n, p); else await db.addFriend(n, p);
  resetForm(); S.friends = await db.listFriends(); render();
}));
function resetForm() { S.editing = null; $("friend-form").reset(); $("f-submit").textContent = "Ajouter"; $("f-cancel").hidden = true; }
$("f-cancel").onclick = resetForm;

// ---------- Position de référence ----------
$("ref-here").onclick = guard(async () => { toast("Recherche de votre position…"); const p = await getCurrent(); await setRef(p.lat, p.lng); });
$("ref-form").addEventListener("submit", guard(async e => {
  e.preventDefault();
  const lat = parseFloat($("ref-lat").value.replace(",", ".")), lng = parseFloat($("ref-lng").value.replace(",", "."));
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new Error("Coordonnées invalides.");
  await setRef(lat, lng);
}));
async function setRef(lat, lng) { await db.setReference(S.member.group_id, lat, lng); S.group = await db.getGroup(); render(); toast("Point de référence mis à jour."); }

// ---------- Partage de position ----------
$("share").onchange = guard(async () => {
  if ($("share").checked) {
    if (!confirm("Les membres de votre groupe pourront voir votre position tant que ce partage est actif. Autoriser ?")) { $("share").checked = false; return; }
    localStorage.setItem("kalilok_share", "1"); startSharing();
  } else { localStorage.removeItem("kalilok_share"); stopWatch(); S.me = null; await db.deleteLocation(S.user.id); S.locs = await db.listLocations(); render(); }
});
function startSharing() {
  startWatch(guard(async pos => { S.me = pos; await db.saveLocation(S.user.id, S.member.group_id, pos); S.locs = await db.listLocations(); render(); }),
    err => { toast(err.code === 1 ? "Autorisation de localisation refusée." : "Position indisponible."); $("share").checked = false; localStorage.removeItem("kalilok_share"); });
}

// ---------- Affichage ----------
function status(loc) {
  const ref = S.group?.ref_lat != null ? { lat: S.group.ref_lat, lng: S.group.ref_lng } : null;
  if (!loc || Date.now() - new Date(loc.updated_at) > STALE_MS) return { cls: "na", label: "Position indisponible" };
  if (!ref) return { cls: "na", label: "Point de référence non défini" };
  const d = Math.round(distanceM(ref, loc));
  const acc = loc.accuracy ? ` (±${Math.round(loc.accuracy)} m)` : "";
  return d <= RADIUS_M ? { cls: "near", label: `À proximité · ${d} m${acc}` } : { cls: "far", label: `Éloigné · ${d} m${acc}` };
}
const ago = loc => { const s = Math.round((Date.now() - new Date(loc.updated_at)) / 1000); return s < 60 ? `il y a ${s} s` : `il y a ${Math.round(s / 60)} min`; };

function render() {
  if (!S.group) return;
  const fl = $("friends-list"); fl.replaceChildren();
  for (const f of S.friends) {
    const li = el("li"), g = el("div", "grow");
    g.append(el("strong", "", f.name), el("small", "", f.phone));
    const ed = el("button", "", "✏️"), del = el("button", "", "🗑️");
    ed.setAttribute("aria-label", "Modifier"); del.setAttribute("aria-label", "Supprimer");
    ed.onclick = () => { S.editing = f.id; $("f-name").value = f.name; $("f-phone").value = f.phone; $("f-submit").textContent = "Enregistrer"; $("f-cancel").hidden = false; scrollTo(0, 0); };
    del.onclick = guard(async () => { if (confirm(`Supprimer ${f.name} ?`)) { await db.deleteFriend(f.id); S.friends = await db.listFriends(); render(); } });
    li.append(g, ed, del); fl.append(li);
  }
  if (!S.friends.length) fl.append(el("li", "muted", "Aucun ami pour l'instant."));

  const g = S.group;
  $("ref").textContent = g.ref_lat != null ? `Référence : ${g.ref_lat.toFixed(5)}, ${g.ref_lng.toFixed(5)} · rayon ${RADIUS_M} m` : "Aucun point de référence défini.";
  $("ref-map").hidden = g.ref_lat == null;
  if (g.ref_lat != null) $("ref-map").href = `https://www.openstreetmap.org/?mlat=${g.ref_lat}&mlon=${g.ref_lng}#map=19/${g.ref_lat}/${g.ref_lng}`;
  const mine = S.locs.find(l => l.user_id === S.user.id);
  $("me").textContent = mine ? `Ma position envoyée ${ago(mine)}` : "Partage désactivé.";

  const ll = $("loc-list"); ll.replaceChildren();
  const rows = S.friends.map(f => {
    const m = S.members.find(x => digits(x.phone) === digits(f.phone) && x.user_id !== S.user.id);
    return { name: f.name, loc: m && S.locs.find(l => l.user_id === m.user_id), note: m ? "" : "Pas encore inscrit dans le groupe" };
  });
  if (mine) rows.unshift({ name: "Moi", loc: mine, note: "" });
  for (const r of rows) {
    const s = status(r.loc), li = el("li", s.cls), g2 = el("div", "grow");
    g2.append(el("strong", "", r.name), el("small", "", s.label), el("small", "", r.loc ? `Actualisé ${ago(r.loc)}` : r.note));
    li.append(el("span", "dot"), g2); ll.append(li);
  }
  if (!rows.length) ll.append(el("li", "muted", "Ajoutez des amis dans l'onglet « Mes amis »."));
  $("updated").textContent = "Dernière actualisation : " + new Date().toLocaleTimeString("fr-FR");
}
setInterval(guard(async () => { if (S.member && !$("main").hidden) await refreshLive(); }), 15000);

// ---------- Démarrage ----------
(async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("service-worker.js");
  const u = await auth.getUser();
  if (u) await boot(u).catch(e => { toast(e.message); show("auth"); }); else show("auth");
})();
