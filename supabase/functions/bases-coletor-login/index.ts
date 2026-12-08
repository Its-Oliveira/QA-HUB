import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { safeEqual } from "../_shared/auth.ts";
import { FONTES_LOGIN, checar, criarSessao } from "../_shared/basesLogin.ts";
import { chaveDoCofre, decifrarSenha } from "../_shared/basesCofre.ts";

// Checagem das bases com login. Chamada pelo workflow bases-coletor.yml no fim da rodada, com
// X-Webhook-Secret = BASES_WEBHOOK_SECRET. O GitHub não recebe usuário nem senha: o login acontece
// aqui e o resultado vai para bases-checagem-webhook no mesmo formato do coletor.
// Corpo: { "execucao_id": "<id da rodada>", "fonte_id"?: "sbc" } (uma fonte por chamada cabe melhor
// nos limites de tempo/CPU; sem fonte_id, roda todas as ativas em sequência).

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const segredo = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!segredo || !safeEqual(req.headers.get("x-webhook-secret"), segredo)) return json({ error: "Unauthorized" }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const execucao = typeof body?.execucao_id === "string" && body.execucao_id.trim() ? body.execucao_id.slice(0, 200) : `login-${Date.now()}`;

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    let consulta = db.from("bases_credenciais").select("fonte_id, usuario, senha_cifrada, bloqueada_por_senha").eq("ativa", true);
    if (typeof body?.fonte_id === "string") consulta = consulta.eq("fonte_id", body.fonte_id);
    const { data: credenciais, error } = await consulta;
    if (error) throw error;

    const resultados = [];
    const chave = credenciais?.length ? await chaveDoCofre(Deno.env.get("BASES_CREDENCIAIS_CHAVE")) : null;
    for (const cred of credenciais ?? []) {
      const fonte = FONTES_LOGIN.find((f) => f.id === cred.fonte_id);
      if (!fonte) continue;
      if (cred.bloqueada_por_senha) {
        // Não insiste com senha recusada: evita bloquear a conta no site.
        resultados.push({ id: fonte.id, checadoEm: new Date().toISOString(), status: "falhou", tipoFalha: "acesso_negado",
          motivo: "login pausado: a senha foi recusada; salve outra em Credenciais", conferenciaManual: true, itens: [] });
        continue;
      }
      if (!cred.senha_cifrada) continue;
      let senha: string;
      try {
        senha = await decifrarSenha(chave!, fonte.id, cred.senha_cifrada);
      } catch (e) {
        resultados.push({ id: fonte.id, checadoEm: new Date().toISOString(), status: "falhou", tipoFalha: "leitura",
          motivo: (e as Error).message, conferenciaManual: true, itens: [] });
        continue;
      }
      const { data: anteriores } = await db.from("bases_itens").select("chave, referencia, assinatura, publicado_em").eq("fonte_id", fonte.id);
      const r = await checar(fonte, criarSessao(), cred.usuario, senha, anteriores ?? []);
      resultados.push(r.resultado);
      await db.from("bases_credenciais").update({
        ...(r.loginOk ? { ultimo_login_ok_em: new Date().toISOString() } : {}),
        ultimo_erro: r.resultado.status === "falhou" ? String(r.resultado.motivo).slice(0, 300) : null,
        ...(r.senhaRecusada ? { bloqueada_por_senha: true } : {}),
      }).eq("fonte_id", fonte.id);
    }
    if (!resultados.length) return json({ ok: true, fontes: [] });

    const envio = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/bases-checagem-webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo },
      body: JSON.stringify({ execucao_id: execucao, geradoEm: new Date().toISOString(), resultados }),
    });
    if (!envio.ok) throw new Error(`webhook ${envio.status}`);
    // Só o resumo: nada de usuário, senha ou conteúdo das páginas.
    return json({ ok: true, fontes: resultados.map((r) => ({ id: r.id, status: r.status, motivo: r.motivo ?? null, versao: r.itens.map((i: any) => i.rotulo).join(", ") || null })) });
  } catch (e) {
    console.error("bases-coletor-login", (e as Error).message);
    return json({ error: "Falha na checagem com login" }, 500);
  }
});
