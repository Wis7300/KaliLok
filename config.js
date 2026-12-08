// Clés PUBLIQUES du projet Supabase (Settings > API). La clé "anon" est faite pour le frontend :
// la sécurité repose sur les politiques RLS de schema.sql. N'utilisez JAMAIS la clé "service_role" ici.
export const SUPABASE_URL = "https://znhxvauxndjgvnaxuitr.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_8TXnDhbUO3g_P7DomhoJtg_weqIlFmV";
export const RADIUS_M = 27;          // rayon de proximité
export const STALE_MS = 10 * 60 * 1000; // position considérée indisponible après 2 min
