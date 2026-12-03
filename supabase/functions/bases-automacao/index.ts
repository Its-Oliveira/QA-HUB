import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

// Tela Bases de Preços: estado, disparo manual e agenda do workflow fixo.
const REPO = "Its-Oliveira/QA-HUB";
const WORKFLOW = "bases-coletor.yml";
const API = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

class GhError extends Error { constructor(public status: number) { super(`GitHub ${status}`); } }
function ghMessage(s: number) {
  if (s === 401) return { status: 502, error: "Token do GitHub inválido ou expirado." };
  if (s === 403 || s === 404) return { status: 502, error: "Token do GitHub sem permissão para rodar o workflow das bases." };
  return { status: 502, error: "GitHub indisponível. Tente de novo." };
}

function token() {
  return Deno.env.get("BASES_GITHUB_TOKEN") || Deno.env.get("GITHUB_TOKEN") || Deno.env.get("GITHUB_PAT") || "";
}
async function gh(path: string, init: RequestInit = {}) {
  const t = token();
  if (!t) throw new GhError(401);
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${t}`, Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json",
    },
  });
  if (!res.ok) { console.error(`GitHub ${res.status}: ${(await res.text()).slice(0, 300)}`); throw new GhError(res.status); }
  return res.status === 204 ? null : res.json();
}
async function ultimaExecucao() {
  const d = await gh("/runs?event=workflow_dispatch&per_page=1");
  const r = d?.workflow_runs?.[0];
  return r ? { id: r.id, status: r.status, conclusion: r.conclusion, created_at: r.created_at, html_url: r.html_url } : null;
}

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

  try {
    switch (body?.action) {
      case "estado": {
        const { data: agenda, error } = await db.from("bases_agenda").select("hora, ativa, atualizado_em").eq("id", 1).maybeSingle();
        if (error) throw error;
        return json({ agenda, execucao: await ultimaExecucao() });
      }
      case "rodar": {
        const ult = await ultimaExecucao();
        if (ult && ult.status !== "completed") return json({ error: "Já tem uma checagem rodando. Aguarde terminar." }, 409);
        await gh("/dispatches", { method: "POST", body: JSON.stringify({ ref: "main" }) });
        return json({ ok: true });
      }
      case "salvar_agenda": {
        const { hora, ativa } = body;
        if (!Number.isInteger(hora) || hora < 0 || hora > 23 || typeof ativa !== "boolean")
          return json({ error: "Horário inválido." }, 400);
        const { data: agenda, error } = await db.from("bases_agenda")
          .update({ hora, ativa, atualizado_em: new Date().toISOString(), atualizado_por: u.user.id })
          .eq("id", 1).select("hora, ativa, atualizado_em").single();
        if (error) throw error;
        return json({ agenda });
      }
      default:
        return json({ error: "Ação inválida." }, 400);
    }
  } catch (e) {
    if (e instanceof GhError) { const m = ghMessage(e.status); return json({ error: m.error }, m.status); }
    console.error("bases-automacao", e);
    return json({ error: "Erro interno. Tente de novo." }, 500);
  }
});
