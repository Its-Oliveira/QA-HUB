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
const MAX_HORARIOS = 4;

/** Horários válidos (0-23, sem repetição, até 4), em ordem; null se a lista for inválida. */
function lerHoras(v: unknown): number[] | null {
  if (!Array.isArray(v) || !v.length || v.length > MAX_HORARIOS) return null;
  if (!v.every((h) => Number.isInteger(h) && h >= 0 && h <= 23)) return null;
  const horas = [...new Set(v as number[])].sort((a, b) => a - b);
  return horas.length === v.length ? horas : null;
}

/** Agenda no formato da tela; `horas` cai para [hora] enquanto a coluna nova não existir. */
function agendaDaLinha(l: Record<string, unknown> | null) {
  const horas = Array.isArray(l?.horas) && (l!.horas as number[]).length ? (l!.horas as number[]) : [Number(l?.hora ?? 8)];
  return { hora: horas[0], horas, ativa: l?.ativa !== false, atualizado_em: (l?.atualizado_em as string) ?? null };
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
        const { data, error } = await db.from("bases_agenda").select("*").eq("id", 1).maybeSingle();
        if (error) throw error;
        return json({ agenda: agendaDaLinha(data), execucao: await ultimaExecucao() });
      }
      case "rodar": {
        const ult = await ultimaExecucao();
        if (ult && ult.status !== "completed") return json({ error: "Já tem uma checagem rodando. Aguarde terminar." }, 409);
        await gh("/dispatches", { method: "POST", body: JSON.stringify({ ref: "main" }) });
        return json({ ok: true });
      }
      case "salvar_agenda": {
        // `horas` (até 4); aceita ainda `hora` sozinha, do front antigo.
        const horas = lerHoras(body.horas ?? (body.hora !== undefined ? [body.hora] : null));
        const { ativa } = body;
        if (!horas || typeof ativa !== "boolean") return json({ error: `Escolha de 1 a ${MAX_HORARIOS} horários diferentes.` }, 400);
        const { data, error } = await db.from("bases_agenda")
          .update({ hora: horas[0], horas, ativa, atualizado_em: new Date().toISOString(), atualizado_por: u.user.id })
          .eq("id", 1).select("*").single();
        if (error) throw error;
        return json({ agenda: agendaDaLinha(data) });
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
