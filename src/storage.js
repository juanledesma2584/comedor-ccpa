import { supabase } from "./supabaseClient";

// Reemplaza el window.storage que existe dentro del entorno de artifacts de Claude
// por una versión respaldada en Supabase, usando la misma tabla app_storage
// (key text primary key, value jsonb) que ya se usa en el proyecto del complejo.
// El resto del código de la app (ComedorApp.jsx) no necesita ningún cambio: sigue
// llamando a window.storage.get/set exactamente igual.

async function get(key) {
  const { data, error } = await supabase
    .from("app_storage")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    console.error("storage.get error:", error);
    throw error;
  }
  if (!data) return null;
  return { key, value: JSON.stringify(data.value), shared: false };
}

async function set(key, value) {
  const parsed = JSON.parse(value);
  const { error } = await supabase
    .from("app_storage")
    .upsert({ key, value: parsed, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    console.error("storage.set error:", error);
    throw error;
  }
  return { key, value, shared: false };
}

async function list(prefix) {
  let query = supabase.from("app_storage").select("key");
  if (prefix) query = query.like("key", `${prefix}%`);
  const { data, error } = await query;
  if (error) {
    console.error("storage.list error:", error);
    throw error;
  }
  return { keys: (data || []).map((row) => row.key), prefix, shared: false };
}

async function del(key) {
  const { error } = await supabase.from("app_storage").delete().eq("key", key);
  if (error) {
    console.error("storage.delete error:", error);
    throw error;
  }
  return { key, deleted: true, shared: false };
}

export function installStorage() {
  window.storage = { get, set, list, delete: del };
}
