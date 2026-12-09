import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { DOMParser } from "npm:linkedom@0.18.12";
import { safeEqual } from "../_shared/auth.ts";
import { criarSessao } from "../_shared/basesLogin.ts";
import { FONTES_BRASIL, checarBrasil, comRobots, type Analisador } from "../_shared/basesBrasil.ts";

// Checagem das bases que só respondem a acessos do Brasil (SINAPI, SEDOP, ORSE, EMBASA, SCO-Rio). Chamada
// pelo workflow bases-coletor.yml no fim da rodada, com X-Webhook-Secret = BASES_WEBHOOK_SECRET e
// "x-region: sa-east-1". Fora de São Paulo os sites dão timeout ou 403, então a função se recusa a
// rodar em outra região em vez de registrar falha falsa. O resultado vai para
// bases-checagem-webhook no mesmo formato do coletor.
// Corpo: { "execucao_id": "<id da rodada>", "fonte_id"?: "sinapi" }.

const REGIAO = "sa-east-1";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const analisar: Analisador = (html) => new DOMParser().parseFromString(html, "text/html") as unknown as ReturnType<Analisador>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const segredo = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!segredo || !safeEqual(req.headers.get("x-webhook-secret"), segredo)) return json({ error: "Unauthorized" }, 401);

  const regiao = Deno.env.get("SB_REGION") ?? null;
  if (regiao !== REGIAO) return json({ error: `rodando em ${regiao ?? "região desconhecida"}; chame com o cabeçalho x-region: ${REGIAO}` }, 421);

  let body: { execucao_id?: unknown; fonte_id?: unknown } | null;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const execucao = typeof body?.execucao_id === "string" && body.execucao_id.trim() ? (body.execucao_id as string).slice(0, 200) : `br-${Date.now()}`;
  const fonteId = typeof body?.fonte_id === "string" ? body.fonte_id : null;
  const fontes = fonteId ? FONTES_BRASIL.filter((f) => f.id === fonteId) : FONTES_BRASIL;

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const resultados = await Promise.all(fontes.map(async (fonte) => {
      const { data: anteriores } = await db.from("bases_itens").select("chave, referencia, rotulo, assinatura, publicado_em").eq("fonte_id", fonte.id);
      return checarBrasil(fonte, comRobots(criarSessao(fetch, 15)), analisar, anteriores ?? []);
    }));
    if (!resultados.length) return json({ ok: true, fontes: [] });

    const envio = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/bases-checagem-webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo },
      body: JSON.stringify({ execucao_id: execucao, geradoEm: new Date().toISOString(), resultados }),
    });
    if (!envio.ok) throw new Error(`webhook ${envio.status}`);
    const gravacao = await envio.json().catch(() => ({}));
    return json({
      ok: true,
      regiao,
      ignoradas: Array.isArray(gravacao.ignoradas) ? gravacao.ignoradas : [],
      fontes: resultados.map((r) => ({ id: r.id, status: r.status, motivo: r.motivo ?? null, versao: r.itens.map((i) => i.rotulo).join(", ") || null })),
    });
  } catch (e) {
    console.error("bases-coletor-br", (e as Error).message);
    return json({ error: "Falha na checagem das bases do Brasil" }, 500);
  }
});
