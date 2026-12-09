// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  LoginRecusadoError,
  assinatura,
  checar,
  criarSessao,
  guidSbc,
  interpretarSbc,
  linkSairSbc,
  telaDeLoginSbc,
  type FonteLogin,
} from "../../supabase/functions/_shared/basesLogin";

// Estrutura conferida nas telas do SBC em 08/12/2026 (login e "Conteúdo do Informativo").
const LOGIN = `<FORM ACTION="https://informativosbc.com.br/mgw" method='POST'>
  <INPUT TYPE="HIDDEN" NAME="MGWCHD" VALUE=0><INPUT TYPE="HIDDEN" NAME="wlapp" VALUE="SBC">
  <INPUT TYPE="HIDDEN" NAME="guid" VALUE=dGvx8cJzvDE0E97pOo8OB5IESDJGFo>
  <INPUT TYPE="text" NAME="LoginSBC"><INPUT id="password_field" TYPE="password" NAME="SenhaSBC"></FORM>`;
const HOME = `<h1>Conte&uacute;do do Informativo</h1>
  <div><h3>Composições Analíticas e Insumos</h3><table><tr><th>Mês</th><th>Pesquisar</th></tr>
  <tr><td>Dezembro/2026</td><td>Insumos</td><td>Composições</td></tr>
  <tr><td>Novembro/2026</td><td>Insumos</td></tr><tr><td>Novembro/2025</td></tr></table></div>
  <div><h3>Custo do M<sup>2</sup> de Construção</h3><a>Janeiro/2027</a></div>
  <a href="mgw?wlapp=SBC&amp;ctrl=sair">Sair</a>`;

describe("SBC", () => {
  it("lê o guid do formulário de login", () => {
    expect(guidSbc(LOGIN)).toBe("dGvx8cJzvDE0E97pOo8OB5IESDJGFo");
    expect(telaDeLoginSbc(LOGIN)).toBe(true);
    expect(telaDeLoginSbc(HOME)).toBe(false);
  });

  it("versão = mês mais recente do quadro de composições (ignora o Custo do M²)", () => {
    expect(interpretarSbc(HOME).itens[0]).toMatchObject({ referencia: "2026-12", rotulo: "Dezembro/2026" });
  });

  it("acha o link Sair", () => {
    expect(linkSairSbc(HOME, "https://informativosbc.com.br/mgw")).toBe("https://informativosbc.com.br/mgw?wlapp=SBC&ctrl=sair");
  });
});

describe("checar", () => {
  const fonte = (entrar: FonteLogin["entrar"]): FonteLogin => ({
    id: "sbc", nome: "SBC", url: "https://x/", entrar,
    ler: async (_s, p) => interpretarSbc(p.html),
    sair: vi.fn(async () => undefined),
  });

  it("mesma versão e mesma assinatura → sem_mudanca, e sempre sai", async () => {
    const f = fonte(async () => ({ url: "https://x/", html: HOME, status: 200, tipo: "text/html" }));
    const anterior = { chave: "", referencia: "2026-12", assinatura: await assinatura(["Dezembro/2026"]), publicado_em: null };
    const r = await checar(f, criarSessao(), "u", "s", [anterior]);
    expect(r.resultado.status).toBe("sem_mudanca");
    expect(f.sair).toHaveBeenCalled();
  });

  it("senha recusada → falhou, pede senha nova e marca para não insistir", async () => {
    const r = await checar(fonte(async () => { throw new LoginRecusadoError("x"); }), criarSessao(), "u", "s", []);
    expect(r.resultado).toMatchObject({ status: "falhou", tipoFalha: "acesso_negado", conferenciaManual: true });
    expect(r.senhaRecusada).toBe(true);
  });

  it("página logada sem o quadro → falhou (nunca sem_mudanca)", async () => {
    const r = await checar(fonte(async () => ({ url: "https://x/", html: "<p>Sessão expirada</p>", status: 200, tipo: "text/html" })), criarSessao(), "u", "s", []);
    expect(r.resultado).toMatchObject({ status: "falhou", tipoFalha: "leitura" });
  });
});

describe("sessão HTTP", () => {
  it("guarda o cookie do login e segue o redirecionamento", async () => {
    const chamadas: { url: string; cookie?: string }[] = [];
    const fetchFalso = vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, cookie: (init.headers as Record<string, string>).Cookie });
      if (chamadas.length === 1) return new Response(null, { status: 302, headers: { location: "/home", "set-cookie": "sid=abc; Path=/" } });
      return new Response("<p>ok</p>", { status: 200, headers: { "content-type": "text/html; charset=iso-8859-1" } });
    }) as unknown as typeof fetch;
    const r = await criarSessao(fetchFalso).texto("https://x.test/login", { method: "POST", body: "a=1" });
    expect(r.url).toBe("https://x.test/home");
    expect(chamadas[1].cookie).toBe("sid=abc");
  });
});
