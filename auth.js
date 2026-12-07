import { sb } from "./database.js";
export const signUp = (email, password) => sb.auth.signUp({ email, password });
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signOut = () => sb.auth.signOut();
export async function getUser() {
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
