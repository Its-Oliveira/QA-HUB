import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { safeEqual } from "../_shared/auth.ts";

// Chamada pelo workflow bases-coletor.yml para saber os horários agendados (até 4 por dia).
// Devolve também `hora` (o primeiro horário) para o agenda.mjs antigo.
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return json({ error: "Método não permitido" }, 405);
  const secret = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!secret || !safeEqual(req.headers.get("x-webhook-secret"), secret)) return json({ error: "Unauthorized" }, 401);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: ag, error } = await db.from("bases_agenda").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    const { data: ult, error: e2 } = await db.from("bases_checagens").select("checado_em")
      .order("checado_em", { ascending: false }).limit(1).maybeSingle();
    if (e2) throw e2;
    const horas: number[] = Array.isArray(ag?.horas) && ag.horas.length ? ag.horas : [ag?.hora ?? 8];
    return json({ hora: horas[0], horas, ativa: ag?.ativa ?? true, ultima_checagem_em: ult?.checado_em ?? null });
  } catch (e) {
    console.error("bases-agenda", e);
    return json({ error: "Erro ao ler agenda" }, 500);
  }
});
