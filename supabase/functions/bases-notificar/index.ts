import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { safeEqual } from "../_shared/auth.ts";
import { montarAviso, type ChecagemAviso } from "../_shared/basesAviso.ts";

// Aviso de cada rodada da checagem de bases no canal do Teams. Chamada pelo workflow
// bases-coletor.yml no último passo (sempre roda, mesmo se um passo anterior falhar), com
// X-Webhook-Secret = BASES_WEBHOOK_SECRET.
// O endereço do fluxo do Teams fica só no secret BASES_NOTIFICACAO_URL: ele funciona como senha e
// nunca passa pelo GitHub (repositório e logs públicos). QA_HUB_URL (opcional) é o endereço publicado
// do QA Hub, para o botão "Abrir no QA Hub".
// Corpo: { execucao_id, evento: "schedule" | "workflow_dispatch", horario?: "08:00",
//          conclusao: "success" | "failure" | "cancelled", run_url? }.
// Uma mensagem por rodada: bases_notificacoes guarda o envio; repetir a chamada não manda de novo.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const texto = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const segredo = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!segredo || !safeEqual(req.headers.get("x-webhook-secret"), segredo)) return json({ error: "Unauthorized" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const execucao = texto(body.execucao_id);
  if (!execucao) return json({ error: "execucao_id obrigatório" }, 400);
  const destino = Deno.env.get("BASES_NOTIFICACAO_URL");
  if (!destino) return json({ ok: false, motivo: "secret BASES_NOTIFICACAO_URL não configurado" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const { data: ja } = await db.from("bases_notificacoes").select("ok").eq("execucao_id", execucao).maybeSingle();
    if (ja?.ok) return json({ ok: true, repetida: true });

    const [{ data: checagens, error: cErr }, { data: fontes, error: fErr }] = await Promise.all([
      db.from("bases_checagens").select("fonte_id, status, motivo, tipo_falha, itens").eq("execucao_id", execucao),
      db.from("bases_fontes").select("id, nome"),
    ]);
    if (cErr) throw cErr;
    if (fErr) throw fErr;

    const runUrl = texto(body.run_url, 300);
    const hub = Deno.env.get("QA_HUB_URL");
    const aviso = montarAviso({
      checagens: (checagens ?? []) as ChecagemAviso[],
      nomes: Object.fromEntries(((fontes ?? []) as { id: string; nome: string }[]).map((f) => [f.id, f.nome])),
      evento: texto(body.evento, 40) ?? "workflow_dispatch",
      horario: texto(body.horario, 5),
      conclusao: texto(body.conclusao, 20) ?? "success",
      runUrl: runUrl && /^https:\/\/github\.com\//.test(runUrl) ? runUrl : null,
      hubUrl: hub ? `${hub.replace(/\/+$/, "")}/bases` : null,
      agora: new Date(),
    });

    let erro: string | null = null;
    try {
      const r = await fetch(destino, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aviso.payload),
        signal: AbortSignal.timeout(30_000),
      });
      await r.body?.cancel();
      if (!r.ok) erro = `fluxo do Teams respondeu HTTP ${r.status}`;
    } catch (e) {
      erro = `fluxo do Teams sem resposta: ${(e as Error).name}`;
    }

    await db.from("bases_notificacoes").upsert({
      execucao_id: execucao, enviado_em: new Date().toISOString(), tipo: aviso.tipo, titulo: aviso.titulo.slice(0, 200),
      ok: !erro, erro,
    }, { onConflict: "execucao_id" });

    // Nunca devolve o endereço do fluxo.
    return json({ ok: !erro, tipo: aviso.tipo, titulo: aviso.titulo, ...(erro ? { motivo: erro } : {}) });
  } catch (e) {
    console.error("bases-notificar", (e as Error).message);
    return json({ error: "Falha ao montar ou enviar o aviso" }, 500);
  }
});
