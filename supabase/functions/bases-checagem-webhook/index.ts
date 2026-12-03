import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { safeEqual } from "../_shared/auth.ts";

// Recebe o resultado diário do coletor de bases de preços (GitHub Actions).
// Auth: header X-Webhook-Secret == env BASES_WEBHOOK_SECRET.
// Regra central: status "falhou" nunca altera bases_itens nem bases_versoes.

const STATUS = ["mudou", "sem_mudanca", "falhou"];
const FALHAS = ["acesso_negado", "leitura", "rede"];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
const txt = (v: unknown, max = 1000) =>
  typeof v === "string" ? v.slice(0, max) : null;

type Item = {
  chave?: string | null; referencia: string; rotulo?: string | null;
  publicadoEm?: string | null; assinatura: string; mudou?: boolean;
};
type Resultado = {
  id: string; status: string; checadoEm?: string; motivo?: string | null;
  tipoFalha?: string | null; conferenciaManual?: boolean;
  paginaAtualizadaEm?: string | null; observacao?: string | null;
  duracaoMs?: number | null; itens: Item[];
};

function validar(b: any): string | null {
  if (!b || typeof b !== "object") return "Corpo inválido";
  if (typeof b.execucao_id !== "string" || !b.execucao_id.trim()) return "execucao_id obrigatório";
  if (!Array.isArray(b.resultados) || b.resultados.length > 100) return "resultados deve ser array com no máximo 100 elementos";
  for (const [i, r] of b.resultados.entries()) {
    if (!r || typeof r.id !== "string" || !r.id) return `resultados[${i}].id inválido`;
    if (!STATUS.includes(r.status)) return `resultados[${i}].status inválido`;
    if (r.tipoFalha != null && !FALHAS.includes(r.tipoFalha)) return `resultados[${i}].tipoFalha inválido`;
    if (r.checadoEm != null && isNaN(Date.parse(r.checadoEm))) return `resultados[${i}].checadoEm inválido`;
    if (!Array.isArray(r.itens) || r.itens.length > 50) return `resultados[${i}].itens deve ser array com no máximo 50 elementos`;
    for (const [j, it] of r.itens.entries()) {
      if (!it || typeof it.referencia !== "string" || !/^\d{4}-\d{2}$/.test(it.referencia))
        return `resultados[${i}].itens[${j}].referencia deve ser AAAA-MM`;
      if (typeof it.assinatura !== "string") return `resultados[${i}].itens[${j}].assinatura inválida`;
      if (it.chave != null && typeof it.chave !== "string") return `resultados[${i}].itens[${j}].chave inválida`;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const secret = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!secret || !safeEqual(req.headers.get("x-webhook-secret"), secret))
    return json({ error: "Unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const erro = validar(body);
  if (erro) return json({ error: erro }, 400);

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const resultados = body.resultados as Resultado[];
    const { data: fontes, error: fErr } = await db.from("bases_fontes")
      .select("id").in("id", resultados.map((r) => r.id));
    if (fErr) throw fErr;
    const conhecidas = new Set((fontes ?? []).map((f) => f.id));
    const ignoradas: string[] = [];
    let gravadas = 0;
    const execucao = body.execucao_id.slice(0, 200);
    const fallbackData = !isNaN(Date.parse(body.geradoEm)) ? body.geradoEm : new Date().toISOString();

    for (const r of resultados) {
      if (!conhecidas.has(r.id)) { ignoradas.push(r.id); continue; }
      const checadoEm = r.checadoEm ?? fallbackData;
      const { data: chk, error: cErr } = await db.from("bases_checagens").upsert({
        fonte_id: r.id, execucao_id: execucao, checado_em: checadoEm, status: r.status,
        motivo: txt(r.motivo), tipo_falha: r.tipoFalha ?? null,
        conferencia_manual: r.conferenciaManual === true,
        pagina_atualizada_em: txt(r.paginaAtualizadaEm, 100), observacao: txt(r.observacao),
        duracao_ms: Number.isFinite(r.duracaoMs) ? Math.round(r.duracaoMs!) : null,
        itens: r.itens,
      }, { onConflict: "fonte_id,execucao_id" }).select("id").single();
      if (cErr) throw cErr;
      gravadas++;
      if (r.status === "falhou") continue;

      const { data: atuais, error: aErr } = await db.from("bases_itens")
        .select("chave, referencia, assinatura, detectado_em").eq("fonte_id", r.id);
      if (aErr) throw aErr;
      const porChave = new Map((atuais ?? []).map((a) => [a.chave, a]));

      for (const it of r.itens) {
        const chave = it.chave ?? "";
        const atual = porChave.get(chave);
        const novaVersao = !atual || atual.assinatura !== it.assinatura || atual.referencia !== it.referencia;
        // Upsert só com colunas do coletor: versao_orcafascio* nunca é enviada.
        const { error: iErr } = await db.from("bases_itens").upsert({
          fonte_id: r.id, chave, referencia: it.referencia, rotulo: txt(it.rotulo),
          publicado_em: txt(it.publicadoEm, 20), assinatura: it.assinatura,
          detectado_em: novaVersao ? checadoEm : atual!.detectado_em,
          ultima_leitura_ok_em: checadoEm,
        }, { onConflict: "fonte_id,chave" });
        if (iErr) throw iErr;
        if (it.mudou === true) {
          const { error: vErr } = await db.from("bases_versoes").upsert({
            fonte_id: r.id, chave, referencia: it.referencia, rotulo: txt(it.rotulo),
            publicado_em: txt(it.publicadoEm, 20), assinatura: it.assinatura,
            detectado_em: checadoEm, checagem_id: chk.id,
          }, { onConflict: "fonte_id,chave,referencia,assinatura", ignoreDuplicates: true });
          if (vErr) throw vErr;
        }
      }
    }
    return json({ ok: true, gravadas, ignoradas });
  } catch (e) {
    console.error("bases-checagem-webhook", e);
    return json({ error: "Falha ao gravar checagem" }, 500);
  }
});
