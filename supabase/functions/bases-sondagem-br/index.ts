import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { safeEqual } from "../_shared/auth.ts";

// Sondagem: os sites que dão timeout ou 403 no GitHub (EUA) respondem a uma Edge Function rodando em
// São Paulo? Chamada pelo workflow bases-sondagem-br.yml com X-Webhook-Secret e "x-region:
// sa-east-1". Faz uma visita a cada endereço fixo abaixo e devolve só status e tempo, nunca o
// conteúdo das páginas. Os endereços são fixos no servidor; o corpo da requisição é ignorado.

const ALVOS: { id: string; url: string; accept?: string }[] = [
  { id: "sedop", url: "https://www.seop.pa.gov.br/planilha-de-custo-0" },
  { id: "orse", url: "https://orse.cehop.se.gov.br/" },
  { id: "embasa", url: "https://www.embasa.ba.gov.br/" },
  // SINAPI: a API de downloads da CAIXA que o leitor usa (GitHub recebe 403). A CAIXA primeiro
  // devolve 302 com um cookie "security" para o mesmo endereço; o cookie é reenviado uma vez.
  { id: "sinapi", url: "https://www.caixa.gov.br/_api/web/lists/getbytitle('Downloads')/Items?%24select=Title%2CModified%2CFileLeafRef%2CDescricao%2CCategoria%2FID&%24expand=Categoria&%24filter=Categoria%2FID%20eq%20888%20and%20FSObjType%20eq%200%20and%20OData__ModerationStatus%20eq%200&%24top=5000", accept: "application/json;odata=verbose" },
  { id: "controle", url: "https://www.gov.br/" }, // se este falhar, o problema é a rede da função
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function visitar(url: string, accept?: string) {
  const inicio = Date.now();
  try {
    const headers: Record<string, string> = { "User-Agent": "QA-Hub-Bases/1.0 (monitor de bases de precos)" };
    if (accept) headers.Accept = accept;
    let r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(25_000), headers });
    const cookie = r.headers.get("set-cookie")?.split(";")[0];
    const destino = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && cookie && destino && new URL(destino, url).href === new URL(url).href) {
      await r.body?.cancel();
      r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(25_000), headers: { ...headers, Cookie: cookie } });
    }
    const tipo = r.headers.get("content-type")?.split(";")[0] ?? null;
    await r.body?.cancel();
    return { ok: r.status < 400, status: r.status, tipo, ms: Date.now() - inicio };
  } catch (e) {
    return { ok: false, status: null, ms: Date.now() - inicio, erro: `${(e as Error).name}: ${(e as Error).message}`.slice(0, 200) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  const segredo = Deno.env.get("BASES_WEBHOOK_SECRET");
  if (!segredo || !safeEqual(req.headers.get("x-webhook-secret"), segredo)) return json({ error: "Unauthorized" }, 401);

  const resultados = await Promise.all(ALVOS.map(async (a) => ({ id: a.id, ...(await visitar(a.url, a.accept)) })));
  let ipSaida: string | null = null;
  try {
    ipSaida = (await (await fetch("https://api.ipify.org", { signal: AbortSignal.timeout(10_000) })).text()).trim().slice(0, 64);
  } catch { /* só informativo */ }
  return json({ regiao: Deno.env.get("SB_REGION") ?? null, ipSaida, resultados });
});
