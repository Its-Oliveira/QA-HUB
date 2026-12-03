// @vitest-environment node
// Fixtures reduzidas que imitam a estrutura real de cada site (conferida em 03/12/2026).
import { describe, it, expect } from "vitest";
import { interpretarSicro } from "./leitores/sicro.mjs";
import { interpretarSudecap } from "./leitores/sudecap.mjs";
import { interpretarIopes } from "./leitores/iopes.mjs";
import { configGoinfra, interpretarGoinfra } from "./leitores/goinfra.mjs";
import { interpretarDerpr } from "./leitores/derpr.mjs";
import { configCaern, interpretarCaern } from "./leitores/caern.mjs";
import { interpretarSinapi, urlApiSinapi } from "./leitores/sinapi.mjs";
import { interpretarOrse } from "./leitores/orse.mjs";
import { interpretarPaginaEmbasa, juntarEmbasa, paginasEmbasa } from "./leitores/embasa.mjs";
import { interpretarSeinfra, tabelaAtualSeinfra, vigenciaSeinfra } from "./leitores/seinfra.mjs";
import { LeituraError } from "./util.mjs";

const SICRO_BASE = "https://www.gov.br/dnit/pt-br/x/relatorios-sicro/sudeste";

describe("SICRO", () => {
  const link = (uf, ano, mes, fim = `${mes}-${ano}`) => `<a href="${SICRO_BASE}/${uf}/${ano}/${mes}/${fim}">${mes}</a>`;
  const html = `<main id="main-content">
    <span class="documentModified">Atualizado em 25/09/2026 15h29</span>
    <p>ESPÍRITO SANTO</p>${link("espirito-santo", 2026, "janeiro")}${link("espirito-santo", 2026, "julho")}${link("espirito-santo", 2025, "outubro")}
    <p>MINAS GERAIS</p>${link("minas-gerais", 2026, "abril")}${link("minas-gerais", 2026, "abril", "abril-2026-revisado")}
    <a href="https://www.gov.br/dnit/manual.pdf">clique aqui</a></main>`;

  it("lê a última versão por estado, com revisado depois do original", () => {
    const r = interpretarSicro(html, `${SICRO_BASE}/sudeste`, "sudeste");
    expect(r.itens.map((i) => [i.chave, i.referencia, i.rotulo])).toEqual([
      ["ES", "2026-07", "Julho/2026"],
      ["MG", "2026-04", "Abril/2026 - Revisado"],
    ]);
    expect(r.paginaAtualizadaEm).toBe("2026-09-25");
  });

  it("falha quando a página não traz links de relatório", () => {
    expect(() => interpretarSicro("<main id='main-content'>Sudeste</main>", SICRO_BASE, "sudeste")).toThrow(LeituraError);
  });
});

describe("SUDECAP", () => {
  const html = `<div class="content"><h4>Ano 2026</h4>
    <h6>Julho</h6><p><em><strong>Publicado em 08/09/2026</strong></em></p>
    <h5>- <a href="/f/2026.07-insumos.xls">Insumos</a></h5>
    <h6>Janeiro</h6><p>Publicado em 23/03/2026 - retificado em 30/03/2026</p>
    <h5>- <a href="/f/2026.01-insumos.xls">Insumos</a></h5>
    <h4>Ano 2025</h4><h6>Outubro</h6><p>Publicado em 27/01/2026</p><h5><a href="/f/2025.10.xls">x</a></h5></div>`;

  it("pega o mês mais recente do ano mais recente", () => {
    const [item] = interpretarSudecap(html, "https://prefeitura.pbh.gov.br/sudecap/tabela-de-precos").itens;
    expect(item).toMatchObject({ referencia: "2026-07", rotulo: "Julho/2026", publicadoEm: "2026-09-08" });
    expect(item.arquivos).toContain("https://prefeitura.pbh.gov.br/f/2026.07-insumos.xls");
  });

  it("retificação muda a data de publicação da versão", () => {
    const soJaneiro = html.replace(/<h6>Julho<\/h6>[\s\S]*?<h6>Janeiro/, "<h6>Janeiro");
    const [item] = interpretarSudecap(soJaneiro, "https://prefeitura.pbh.gov.br/").itens;
    expect(item).toMatchObject({ referencia: "2026-01", publicadoEm: "2026-03-30" });
  });

  it("falha sem blocos de ano", () => {
    expect(() => interpretarSudecap("<p>Página em manutenção</p>", "https://x/")).toThrow(LeituraError);
  });
});

describe("IOPES", () => {
  const linha = (nome, data) => `<tr><td><a href="/media/${encodeURIComponent(nome)}.zip?v=1">${nome}</a></td><td>${data}</td><td>zip</td><td>7 MB</td></tr>`;
  const html = `
    <div class="accordion-item"><h2 class="accordion-header"><button>TABELA REFERENCIAL DE SERVIÇOS - PROJETOS</button></h2>
      <table><tbody>${linha("TABELA REFERENCIAL DE PREÇOS DE PROJETOS 2026", "23/03/2026")}</tbody></table></div>
    <div class="accordion-item"><h2 class="accordion-header"><button>TABELA REFERENCIAL DE SERVIÇOS - OBRAS - 2026</button></h2>
      <table><thead><tr><th>Conteúdo</th><th>Atualização</th></tr></thead><tbody>
      ${linha("TABELA REFERENCIAL OBRAS - DER-ES - 2026-04 - ABR", "09/06/2026")}
      ${linha("TABELA REFERENCIAL OBRAS - DER-ES - 2026-05 - SET.zip", "06/11/2026")}
      ${linha("TABELA REFERENCIAL OBRAS - DER-ES - 2026-05 - JUL.zip", "06/11/2026")}
      </tbody></table></div>
    <div class="accordion-item"><h2 class="accordion-header"><button>TABELA REFERENCIAL DE SERVIÇOS - OBRAS - 2025</button></h2>
      <table><tbody>${linha("TABELA REFERENCIAL OBRAS - DER-ES - 2025-12 - DEZ", "10/02/2026")}</tbody></table></div>`;

  it("usa a sigla do mês, não o número parado no nome do arquivo", () => {
    const [item] = interpretarIopes(html, "https://der.es.gov.br/referencial-de-precos-edificacoes").itens;
    expect(item).toMatchObject({ referencia: "2026-09", rotulo: "SET/2026", publicadoEm: "2026-11-06" });
  });

  it("ignora a tabela de projetos e falha se não houver obras", () => {
    const soProjetos = html.split('<div class="accordion-item">').slice(0, 2).join('<div class="accordion-item">');
    expect(() => interpretarIopes(soProjetos, "https://der.es.gov.br/")).toThrow(LeituraError);
  });
});

describe("GOINFRA", () => {
  const pagina = `<div class="la-wrap" id="la_1" data-base="/wp-content/uploads/sites/77/tabela-de-composicao/118"></div>
    <script>const ajaxUrl  = 'https://goias.gov.br/goinfra/wp-admin/admin-ajax.php';</script>`;
  const arq = (nome) => `<li><a href="https://goias.gov.br/goinfra/wp-content/uploads/118/arquivos/${encodeURIComponent(nome)}">${nome}</a></li>`;
  const lista = (...extras) => `<div class="la-branch"><ul>
    ${arq("Tabela de Preços - JUNHO-2012 Clique aqui para download.pdf")}
    ${arq("OBRAS CIVIS - TABELA 337 - ABRIL-2026 - SEM DESONERAÇÃO - Publicada em 01-07-2026. Clique aqui.xls")}
    ${arq("OBRAS CIVIS - TABELA 336 - ABRIL-2026 - COM DESONERAÇÃO - Publicada em 01-07-2026. Clique aqui.pdf")}
    ${arq("OBRAS CIVIS - TABELA 334 - FEVEREIRO-2026 - SEM DESONERAÇÃO - Publicada em 05-05-2026. Clique aqui.xls")}
    ${arq("OBRAS CIVIS - TABELA 206 - MAIO-2023 - SEM DESONERAÇÃO - REVISADA Clique aqui.xls")}
    ${extras.map(arq).join("")}</ul><a href="#" class="la-page">2</a></div>`;
  const AJAX = "https://goias.gov.br/goinfra/wp-admin/admin-ajax.php";

  it("lê da página o endpoint e a pasta da lista", () => {
    expect(configGoinfra(pagina, "https://goias.gov.br/goinfra/x/")).toEqual({
      ajaxUrl: AJAX, base: "/wp-content/uploads/sites/77/tabela-de-composicao/118",
    });
  });

  it("separa mês de referência da data de publicação e agrupa as tabelas do mês", () => {
    const [item] = interpretarGoinfra(lista(), AJAX).itens;
    expect(item).toMatchObject({ referencia: "2026-04", rotulo: "Abril/2026 (tabelas 336, 337)", publicadoEm: "2026-07-01" });
  });

  it("nota revisional nova muda a assinatura da versão atual", () => {
    const antes = interpretarGoinfra(lista(), AJAX).itens[0].arquivos;
    const depois = interpretarGoinfra(lista("Nota Revisional 04-09-2026.pdf"), AJAX);
    expect(depois.itens[0].arquivos.length).toBe(antes.length + 1);
    expect(depois.observacao).toMatch(/1 nota/);
  });
});

describe("DERPR", () => {
  const a = (t, pasta, f) => `<a href="https://www.der.pr.gov.br/sites/der/arquivos_restritos/files/documento/${pasta}/${f}">${t}</a>`;
  const html = `<section id="main-content">
    ${a("Instrução Normativa 036/2026 - Reequilíbrio", "2026-11", "IN036.pdf")}
    <h3>Referencial de Preços de Serviços</h3>
    ${a("Deliberação 354_2026_Conselho Diretor", "2026-10", "d.pdf")}
    ${a("Referencial de Custos - Agosto 2026 - Com Desoneração", "2026-11", "com.zip")}
    ${a("Referencial de Custos - Agosto 2026 - Sem Desoneração", "2026-11", "sem.zip")}
    ${a("Referencial de Custos - Março 2025 - Com desoneração", "2025-05", "m.zip")}</section>`;

  it("considera só o Referencial de Custos, não portarias e instruções normativas", () => {
    const r = interpretarDerpr(html, "https://www.der.pr.gov.br/Pagina/Normas-e-Custos-Rodoviarios");
    expect(r.itens[0]).toMatchObject({ referencia: "2026-08", rotulo: "Agosto/2026", publicadoEm: "2026-11" });
    expect(r.arquivosGerais.join()).not.toMatch(/IN036/);
  });
});

describe("CAERN", () => {
  const pagina = `<script>fmBase = 'https://api.mziq.com/mzfilemanager'; fmId = '2a1a75a3-21f9-46ef-9aa4-487f2d2b709b';</script>
    <script>"dateModified":"2026-07-03T21:31:27+00:00"</script>
    <script>var categories = [{"title":"Tabela - 2026","internal_name":"tab_2026"},{"title":"Tabela - 2025","internal_name":"tab_2025"}];</script>`;
  const doc = (titulo, data, pub) => ({ id: titulo, file_title: titulo, file_date: data, file_published_date: pub, file_size: "1", is_published: true });

  it("lê a configuração da API a partir da página", () => {
    expect(configCaern(pagina)).toMatchObject({ base: "https://api.mziq.com/mzfilemanager", categorias: ["tab_2026", "tab_2025"], modificada: "2026-07-03" });
  });

  it("escolhe o mês mais recente, fora de ordem na resposta", () => {
    const r = interpretarCaern({ success: true, data: { document_metas: [
      doc("Janeiro 2026", "2026-01-31T00:00:00.000Z", "2026-03-04T00:00:00.000Z"),
      doc("Julho 2026", "2026-07-31T00:00:00.000Z", "2026-09-10T00:00:00.000Z"),
    ] } });
    expect(r.itens[0]).toMatchObject({ referencia: "2026-07", rotulo: "Julho 2026", publicadoEm: "2026-09-10" });
  });

  it("falha com resposta vazia ou inválida", () => {
    expect(() => interpretarCaern({ success: false })).toThrow(LeituraError);
    expect(() => interpretarCaern({ success: true, data: { document_metas: [] } })).toThrow(LeituraError);
  });
});

describe("SINAPI", () => {
  const lista = (...itens) => JSON.stringify({ d: { results: itens.map(([FileLeafRef, Modified]) => ({ FileLeafRef, Modified, Title: FileLeafRef })) } });

  it("pega o mês mais recente e a primeira data de publicação dele", () => {
    const r = interpretarSinapi(lista(
      ["SINAPI-2026-10-formato-pdf.zip", "2026-11-12T19:46:35Z"],
      ["SINAPI-2026-10-formato-xlsx.zip", "2026-11-12T19:46:35Z"],
      ["SINAPI-2026-09-formato-xlsx.zip", "2026-11-11T15:04:26Z"],
      ["SINAPI-2026-02-formato-xlsx_Retificacao01.zip", "2026-03-25T14:32:10Z"],
      ["SINAPI_2024_09_formato_xlsx.zip", "2024-10-28T19:25:34Z"],
      ["Manual SINAPI.pdf", "2026-12-01T10:00:00Z"],
    ));
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026", publicadoEm: "2026-11-12" });
    expect(r.itens[0].arquivos).toHaveLength(2);
    expect(r.arquivosGerais).toHaveLength(5);
  });

  it("retificação do mês atual entra nos arquivos do mês", () => {
    const r = interpretarSinapi(lista(
      ["SINAPI-2026-10-formato-xlsx.zip", "2026-11-12T19:46:35Z"],
      ["SINAPI-2026-10-formato-xlsx_Retificacao01.zip", "2026-11-20T10:00:00Z"],
    ));
    expect(r.itens[0].arquivos).toHaveLength(2);
    expect(r.itens[0].publicadoEm).toBe("2026-11-12");
  });

  it("resposta sem arquivos reconhecíveis ou que não é JSON é falha de leitura", () => {
    expect(() => interpretarSinapi(lista(["Manual.pdf", "2026-01-01"]))).toThrow(LeituraError);
    expect(() => interpretarSinapi("<html>manutenção</html>")).toThrow(LeituraError);
  });

  it("consulta só a categoria 888 pela API do SharePoint", () => {
    const u = new URL(urlApiSinapi());
    expect(u.pathname).toBe("/_api/web/lists/getbytitle('Downloads')/Items");
    expect(u.searchParams.get("$filter")).toContain("Categoria/ID eq 888");
  });
});

describe("ORSE", () => {
  const pagina = (...hrefs) => `<html><body><p>Liberada a base de dados do m&ecirc;s de Setembro do ORSE.</p>${hrefs.map((h) => `<a href="${h}">Clique aqui</a>`).join("")}</body></html>`;

  it("lê o mês do arquivo da base mais recente", () => {
    const r = interpretarOrse(pagina("downloads.asp", "downloads/20260801-00.ORSE", "downloads/20260901-00.ORSE"), "https://orse.cehop.se.gov.br/");
    expect(r.itens[0]).toMatchObject({ referencia: "2026-09", rotulo: "Setembro/2026", publicadoEm: null });
    expect(r.observacao).toBeNull();
  });

  it("revisão do mesmo mês troca a lista de arquivos", () => {
    const a = interpretarOrse(pagina("downloads/20260901-00.ORSE"), "https://o/");
    const b = interpretarOrse(pagina("downloads/20260901-01.ORSE"), "https://o/");
    expect(a.itens[0].arquivos).not.toEqual(b.itens[0].arquivos);
  });

  it("sem link de base é falha de leitura", () => {
    expect(() => interpretarOrse(pagina("downloads.asp"), "https://o/")).toThrow(LeituraError);
  });
});

describe("EMBASA", () => {
  const home = `<ul><li><a href="/fornecedores/semestres">Semestres</a><ul>
    <li><a href="/2026.11">2026.1</a></li><li><a href="/559">2026</a></li><li><a href="/2025.1">2025</a></li></ul></li></ul>`;
  const tabela = (mes, ano, sufixo = "") =>
    `<main><p>TABELA DE REFERÊNCIA DE PREÇOS – EMBASA (DATA BASE – ${mes} ${ano})</p>
     <a href="/documents/d/guest/fator-m${sufixo}">Fator M</a></main>`;

  it("lê só as páginas do ano mais recente do menu", () => {
    expect(paginasEmbasa(home, "https://www.embasa.ba.gov.br/").map((p) => p.rotulo)).toEqual(["2026.1", "2026"]);
  });

  it("fica com a maior data base entre as páginas", () => {
    const r = juntarEmbasa([
      interpretarPaginaEmbasa(tabela("JUNHO", 2026, "-r2"), "https://e/2026.11"),
      interpretarPaginaEmbasa(tabela("JANEIRO", 2026), "https://e/559"),
    ]);
    expect(r.itens[0]).toMatchObject({ referencia: "2026-06", rotulo: "Junho/2026" });
    expect(r.itens[0].arquivos).toEqual(["Fator M|/documents/d/guest/fator-m-r2"]);
  });

  it("página sem data base ou menu sem semestres é falha de leitura", () => {
    expect(() => interpretarPaginaEmbasa("<main>Página não encontrada</main>", "https://e/x")).toThrow(LeituraError);
    expect(() => paginasEmbasa("<ul></ul>", "https://e/")).toThrow(LeituraError);
  });
});

describe("SEINFRA", () => {
  const custos = `<a href="https://sin/onerada">Tabela 028 Sem Desoneração</a><a href="https://sin/desonerada">Tabela 028.1 Com Desoneração</a>`;
  const anteriores = `<table><tr><td>Tabela</td><td>Insumos</td><td>Vigência</td></tr>
    <tr><td>028</td><td>028 SEM DESONERAÇÃO</td><td>24/10/2023 atual</td></tr>
    <tr><td>027</td><td>027 SEM DESONERAÇÃO</td><td>30/03/2021 a 23/10/2023</td></tr></table>`;

  it("versão é o número da tabela; referência é o mês do início da vigência", () => {
    const tabela = tabelaAtualSeinfra(custos, "https://www.ce.gov.br/seinfra/tabela-de-custos/");
    expect(tabela.atual).toBe("028");
    const r = interpretarSeinfra(tabela, vigenciaSeinfra(anteriores, "https://x/", tabela.atual));
    expect(r.itens[0]).toMatchObject({ referencia: "2023-10", rotulo: "Tabela 028", publicadoEm: "2023-10-24" });
  });

  it("tabela nova sem vigência publicada é falha de leitura", () => {
    expect(() => vigenciaSeinfra(anteriores, "https://x/", "029")).toThrow(LeituraError);
    expect(() => tabelaAtualSeinfra("<p>em manutenção</p>", "https://x/")).toThrow(LeituraError);
  });
});
