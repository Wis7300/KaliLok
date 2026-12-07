import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const ok = ({ data, error }) => { if (error) throw error; return data; };

export const getMember = async uid => ok(await sb.from("members").select("*").eq("user_id", uid).maybeSingle());
export const getGroup = async () => ok(await sb.from("groups").select("*").maybeSingle());
export const createGroup = async (name, pseudo, phone) => ok(await sb.rpc("create_group", { p_name: name, p_pseudo: pseudo, p_phone: phone }));
export const joinGroup = async (code, pseudo, phone) => ok(await sb.rpc("join_group", { p_code: code, p_pseudo: pseudo, p_phone: phone }));
export const listMembers = async () => ok(await sb.from("members").select("user_id,pseudo,phone"));
export const listFriends = async () => ok(await sb.from("friends").select("*").order("name"));
export const addFriend = async (name, phone) => ok(await sb.from("friends").insert({ name, phone }));
export const updateFriend = async (id, name, phone) => ok(await sb.from("friends").update({ name, phone }).eq("id", id));
export const deleteFriend = async id => ok(await sb.from("friends").delete().eq("id", id));
export const listLocations = async () => ok(await sb.from("locations").select("*"));
export const saveLocation = async (uid, gid, p) => ok(await sb.from("locations").upsert({
  user_id: uid, group_id: gid, lat: p.lat, lng: p.lng, accuracy: p.accuracy, updated_at: new Date().toISOString() }));
export const deleteLocation = async uid => ok(await sb.from("locations").delete().eq("user_id", uid));
export const setReference = async (gid, lat, lng) => ok(await sb.from("groups").update({ ref_lat: lat, ref_lng: lng }).eq("id", gid));

export function subscribe(gid, onChange) {
  return sb.channel("kalilok-" + gid)
    .on("postgres_changes", { event: "*", schema: "public", table: "locations" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "groups" }, onChange)
    .subscribe();
}
