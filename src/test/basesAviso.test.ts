// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dataHoraBrasilia, montarAviso, type Rodada } from "../../supabase/functions/_shared/basesAviso";

const base: Rodada = {
  checagens: [],
  nomes: { "sco-rio": "SCO-Rio", cdhu: "CPOS/CDHU (Boletim)", sudecap: "SUDECAP" },
  evento: "schedule",
  horario: "08:00",
  conclusao: "success",
  runUrl: "https://github.com/Its-Oliveira/QA-HUB/actions/runs/1",
  hubUrl: "https://qa-hub.exemplo/bases",
  agora: new Date("2026-12-15T11:07:00Z"),
};
const ok = (fonte_id: string) => ({ fonte_id, status: "sem_mudanca", motivo: null, itens: [{ rotulo: "Julho/2026", mudou: false }] });
const cartao = (a: ReturnType<typeof montarAviso>) => a.payload.attachments[0].content as { body: { text?: string; facts?: { title: string; value: string }[] }[]; actions?: { url: string }[] };
const textos = (a: ReturnType<typeof montarAviso>) => JSON.stringify(cartao(a).body);

describe("aviso da rodada", () => {
  it("sem novidade: 'rodou tudo certo', com horário e links", () => {
    const a = montarAviso({ ...base, checagens: [ok("sudecap"), ok("cdhu")] });
    expect(a.tipo).toBe("ok");
    expect(a.titulo).toBe("✅ Bases de preços: rodou tudo certo");
    expect(textos(a)).toContain("Rodada agendada das 08:00 · 15/12/2026 08:07");
    expect(textos(a)).toContain("2 bases checadas, nenhuma versão nova.");
    expect(cartao(a).actions?.map((x) => x.url)).toEqual([base.hubUrl, base.runUrl]);
    expect(a.payload.assunto).toBe("[QA Hub] Bases de preços: rodou tudo certo");
  });

  it("com versão nova: lista a mudança e as falhas", () => {
    const a = montarAviso({
      ...base,
      evento: "workflow_dispatch",
      checagens: [
        ok("sudecap"),
        { fonte_id: "sco-rio", status: "mudou", motivo: "Outubro/2026 → Novembro/2026", itens: [{ rotulo: "Novembro/2026", mudou: true }] },
        { fonte_id: "cdhu", status: "falhou", motivo: "HTTP 500 em app.cdhu.sp.gov.br", tipo_falha: "rede", itens: [] },
      ],
    });
    expect(a.tipo).toBe("novidade");
    expect(a.titulo).toBe("🆕 Bases de preços: 1 versão nova");
    const corpo = cartao(a).body;
    expect(corpo.find((b) => b.facts?.some((f) => f.title === "SCO-Rio"))?.facts).toEqual([{ title: "SCO-Rio", value: "Outubro/2026 → Novembro/2026" }]);
    expect(textos(a)).toContain("CPOS/CDHU (Boletim)");
    expect(textos(a)).toContain("Rodada pelo botão");
    expect(a.payload.html).toContain("<li><b>SCO-Rio:</b> Outubro/2026 → Novembro/2026</li>");
  });

  it("sem versão nova mas com falha: avisa a falha, não diz 'tudo certo'", () => {
    const a = montarAviso({ ...base, checagens: [ok("sudecap"), { fonte_id: "cdhu", status: "falhou", motivo: null, tipo_falha: "acesso_negado", itens: [] }] });
    expect(a.titulo).toBe("⚠️ Bases de preços: rodou, sem versão nova, com falhas");
    expect(textos(a)).toContain("acesso negado");
  });

  it("rodada sem nenhuma checagem é erro, nunca 'sem novidade'", () => {
    const a = montarAviso({ ...base, conclusao: "failure" });
    expect(a.tipo).toBe("erro");
    expect(a.titulo).toBe("❌ Bases de preços: a rodada agendada das 08:00 não terminou");
  });

  it("passo com erro aparece mesmo com bases gravadas", () => {
    const a = montarAviso({ ...base, conclusao: "failure", checagens: [ok("sudecap")] });
    expect(a.titulo).toContain("com falhas");
    expect(textos(a)).toContain("algum passo da rodada terminou com erro");
  });

  it("escapa HTML vindo dos sites no e-mail", () => {
    const a = montarAviso({ ...base, checagens: [{ fonte_id: "x<script>", status: "falhou", motivo: "<b>erro</b>", itens: [] }] });
    expect(a.payload.html).not.toContain("<script>");
    expect(a.payload.html).toContain("&lt;b&gt;erro&lt;/b&gt;");
  });

  it("data e hora de Brasília", () => {
    expect(dataHoraBrasilia(new Date("2026-12-16T02:30:00Z"))).toBe("15/12/2026 23:30");
  });
});
