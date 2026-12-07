export function distanceM(a, b) { // formule de haversine
  const R = 6371000, t = x => x * Math.PI / 180;
  const dLat = t(b.lat - a.lat), dLng = t(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const getCurrent = () => new Promise((res, rej) =>
  navigator.geolocation.getCurrentPosition(
    p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
    rej, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));

let watchId = null, wakeLock = null, last = null;
export async function startWatch(onPos, onErr) {
  stopWatch();
  watchId = navigator.geolocation.watchPosition(p => {
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
    const now = Date.now();
    // envoi au plus toutes les 10 s, ou dès que l'on bouge de plus de 5 m
    if (!last || now - last.t > 10000 || distanceM(last.pos, pos) > 5) { last = { t: now, pos }; onPos(pos); }
  }, onErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
}
export function stopWatch() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null; last = null;
  wakeLock?.release?.().catch(() => {}); wakeLock = null;
}
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible" && watchId !== null && !wakeLock) {
    try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
  }
});
