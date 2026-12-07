import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const ok = ({ data, error }) => { if (error) throw error; return data; };

export const myGroups = async uid => ok(await sb.from("members")
  .select("group_id,pseudo,groups(id,name,code,ref_lat,ref_lng)").eq("user_id", uid));
export const listMembers = async () => ok(await sb.from("members").select("user_id,group_id,pseudo"));
export const listLocations = async () => ok(await sb.from("locations").select("*"));
export const createGroup = async (name, pseudo) => ok(await sb.rpc("create_group", { p_name: name, p_pseudo: pseudo }));
export const joinGroup = async (code, pseudo) => ok(await sb.rpc("join_group", { p_code: code, p_pseudo: pseudo }));
export const leaveGroup = async gid => ok(await sb.rpc("leave_group", { p_group: gid }));
export const saveLocation = async (uid, gids, p) => ok(await sb.from("locations").upsert(
  gids.map(g => ({ user_id: uid, group_id: g, lat: p.lat, lng: p.lng, accuracy: p.accuracy, updated_at: new Date().toISOString() })),
  { onConflict: "user_id,group_id" }));
export const deleteLocation = async (uid, gid) => ok(await sb.from("locations").delete().eq("user_id", uid).eq("group_id", gid));
export const setReference = async (gid, lat, lng) => ok(await sb.from("groups").update({ ref_lat: lat, ref_lng: lng }).eq("id", gid));

export function subscribe(onChange) {
  return sb.channel("kalilok")
    .on("postgres_changes", { event: "*", schema: "public", table: "locations" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "groups" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "members" }, onChange)
    .subscribe();
}
