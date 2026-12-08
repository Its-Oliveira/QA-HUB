import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { FONTES_LOGIN, criarSessao, LoginRecusadoError } from "../_shared/basesLogin.ts";

// Modal "Credenciais" da aba Bases de Preços: usuário e senha das bases que exigem login.
// A senha fica no Vault (funções bases_credencial_* da migration) e NUNCA é devolvida nem logada.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const CAMPOS = "fonte_id, usuario, ativa, atualizado_em, ultimo_login_ok_em, ultimo_erro, bloqueada_por_senha, segredo_id";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const jwt = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!jwt) return json({ error: "Entre novamente." }, 401);
  const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data: u, error: uErr } = await anon.auth.getUser(jwt);
  if (uErr || !u.user) return json({ error: "Entre novamente." }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Requisição inválida." }, 400); }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const fonte = FONTES_LOGIN.find((f) => f.id === body?.fonte_id);
  if (body?.action !== "listar" && !fonte) return json({ error: "Base sem suporte a login." }, 400);

  try {
    switch (body?.action) {
      case "listar": {
        const { data, error } = await db.from("bases_credenciais").select(CAMPOS);
        if (error) throw error;
        // tem_senha no lugar do id do segredo: o front nunca vê nada do Vault.
        return json({ credenciais: (data ?? []).map(({ segredo_id, ...c }) => ({ ...c, tem_senha: !!segredo_id })) });
      }
      case "salvar": {
        const usuario = typeof body.usuario === "string" ? body.usuario.trim() : "";
        const senha = typeof body.senha === "string" && body.senha.length ? body.senha : null;
        if (!usuario || usuario.length > 200) return json({ error: "Informe o usuário." }, 400);
        if (senha && senha.length > 200) return json({ error: "Senha longa demais." }, 400);
        if (typeof body.ativa !== "boolean") return json({ error: "Requisição inválida." }, 400);
        const { data: atual } = await db.from("bases_credenciais").select("segredo_id").eq("fonte_id", fonte!.id).maybeSingle();
        if (!senha && !atual?.segredo_id) return json({ error: "Informe a senha." }, 400);
        const { error } = await db.rpc("bases_credencial_salvar", {
          p_fonte: fonte!.id, p_usuario: usuario, p_senha: senha, p_ativa: body.ativa, p_usuario_id: u.user.id,
        });
        if (error) throw error;
        return json({ ok: true });
      }
      case "remover": {
        const { error } = await db.rpc("bases_credencial_remover", { p_fonte: fonte!.id });
        if (error) throw error;
        return json({ ok: true });
      }
      case "testar": {
        const { data: cred } = await db.from("bases_credenciais").select("usuario").eq("fonte_id", fonte!.id).maybeSingle();
        const { data: senha, error } = await db.rpc("bases_credencial_senha", { p_fonte: fonte!.id });
        if (error) throw error;
        if (!cred || !senha) return json({ error: "Salve usuário e senha antes de testar." }, 400);
        const s = criarSessao();
        let ok = false;
        let mensagem: string;
        try {
          const pagina = await fonte!.entrar(s, cred.usuario, senha);
          ok = true;
          mensagem = "Login OK.";
          await fonte!.sair(s, pagina);
        } catch (e) {
          mensagem = e instanceof LoginRecusadoError ? "O site recusou usuário ou senha." : `Não deu para entrar: ${(e as Error).message}`;
        }
        await db.from("bases_credenciais").update(ok
          ? { ultimo_login_ok_em: new Date().toISOString(), ultimo_erro: null, bloqueada_por_senha: false }
          : { ultimo_erro: mensagem.slice(0, 300) }).eq("fonte_id", fonte!.id);
        return json({ ok, mensagem });
      }
      default:
        return json({ error: "Ação inválida." }, 400);
    }
  } catch (e) {
    console.error("bases-credenciais", (e as Error).message); // nunca o corpo da requisição
    return json({ error: "Falha ao acessar as credenciais." }, 500);
  }
});
