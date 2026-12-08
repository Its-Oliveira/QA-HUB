// @vitest-environment node
// Fixtures reduzidas que imitam a estrutura real de cada site (conferida em 03/12/2026).
import { describe, it, expect } from "vitest";
import { interpretarSicro } from "./leitores/sicro.mjs";
import { interpretarSudecap } from "./leitores/sudecap.mjs";
import { interpretarIopes } from "./leitores/iopes.mjs";
import { interpretarGoinfra } from "./leitores/goinfra.mjs";
import { interpretarDerpr } from "./leitores/derpr.mjs";
import { configCaern, interpretarCaern } from "./leitores/caern.mjs";
import { interpretarSinapi, urlApiSinapi } from "./leitores/sinapi.mjs";
import { interpretarOrse } from "./leitores/orse.mjs";
import { interpretarPaginaEmbasa, juntarEmbasa, paginasEmbasa } from "./leitores/embasa.mjs";
import { interpretarSeinfra, tabelaAtualSeinfra, vigenciaSeinfra } from "./leitores/seinfra.mjs";
import { dataPorExtenso, interpretarSiurb } from "./leitores/siurb.mjs";
import { interpretarDersp } from "./leitores/dersp.mjs";
import { interpretarCompesa } from "./leitores/compesa.mjs";
import { interpretarAgesul } from "./leitores/agesul.mjs";
import { interpretarSedop } from "./leitores/sedop.mjs";
import { interpretarCdhu } from "./leitores/cdhu.mjs";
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
  const CDN = "http://cdn.goinfra.go.gov.br/site/arquivos/arquivos";
  const bloco = (t, pasta) => `<p>${t}<a href="${CDN}/${pasta}/Custo.pdf">Clique aqui para download em PDF</a> <a href="${CDN}/${pasta}/Custo.xls">XLS</a></p>`;
  const civil = (...extras) => `<main><p><a href="https://goias.gov.br/goinfra/categoria/obras-civis/">Obras Civis</a></p>
    ${extras.join("")}
    ${bloco("OBRAS CIVIS – TABELA 349 – AGOSTO/2026 – SEM DESONERAÇÃO – Publicada em 09/11/2026.", "Obras%20Civis/T349_S")}
    ${bloco("OBRAS CIVIS – TABELA 348 – AGOSTO/2026 – COM DESONERAÇÃO – Publicada em 09/11/2026.", "Obras%20Civis/T348_C")}
    ${bloco("OBRAS CIVIS – TABELA 343 – JUNHO/2026 – SEM DESONERAÇÃO – Publicada em 09/09/2026.", "Obras%20Civis/T343_S")}
    <p>NOTA REVISIONAL – T336 E T337 – SETEMBRO/2026 – Publicada em 04/09/2026.<a href="${CDN}/Obras%20Civis/Nota_06.pdf">PDF</a></p></main>`;
  const URL_GO = "https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes-118/";

  it("Civil: agrupa as tabelas do mês mais recente e ignora o mês da nota revisional", () => {
    const r = interpretarGoinfra(civil(), URL_GO);
    expect(r.itens[0]).toMatchObject({ referencia: "2026-08", rotulo: "Agosto/2026 (tabelas 348, 349)", publicadoEm: "2026-11-09" });
    expect(r.observacao).toMatch(/1 nota/);
  });

  it("nota revisional nova muda a assinatura da versão atual", () => {
    const antes = interpretarGoinfra(civil(), URL_GO).itens[0].arquivos;
    const depois = interpretarGoinfra(civil(`<p>NOTA REVISIONAL 07 – Publicada em 01/12/2026.<a href="${CDN}/Nota_07.pdf">PDF</a></p>`), URL_GO);
    expect(depois.itens[0].arquivos.length).toBe(antes.length + 1);
  });

  it("Rodoviária: número da tabela vem da pasta no CDN", () => {
    const html = `<main>${bloco("Custos de Referencial de Serviços – AGOSTO/2026 – Publicada em 04/11/2026.", "Obras%20Rodoviarias/T345")}
      ${bloco("Custos de Referencial de Serviços – JUNHO/2026 – Publicada em 09/09/2026.", "Obras%20Rodoviarias/T339")}</main>`;
    expect(interpretarGoinfra(html, URL_GO).itens[0]).toMatchObject({ referencia: "2026-08", rotulo: "Agosto/2026 (tabela 345)", publicadoEm: "2026-11-04" });
  });

  it("falha sem parágrafo de tabela com link", () => {
    expect(() => interpretarGoinfra("<main><p>Serviço temporariamente indisponível</p></main>", URL_GO)).toThrow(LeituraError);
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

describe("SIURB", () => {
  const URL_SP = "https://prefeitura.sp.gov.br/web/obras/w/tabelas_de_custos/355179";
  const doc = (f) => `<a href="https://prefeitura.sp.gov.br/documents/d/obras/${f}">x</a>`;
  const html = (rev = 2) => `<div class="psp-agencies-content__subtitle">Data-Base:&nbsp;Julho de 2026</div>
    <p>As tabelas data-base Julho de 2026 são as últimas versões disponíveis e foram publicadas no dia 16 de setembro de 2026, com rerratificação publicada no dia 1 de outubro de 2026.</p>
    ${doc("onerada-sem-des-bdi-julho-2026-1-xls")}
    ${doc(`onerada-sem-des-comp-custos-unit-infra-julho-2026-${rev}-xls`)}
    ${doc("desonerada-com-des-comp-custos-unid-infra-jul26-2-xls")}
    ${doc("onerada-sem-des-comp-custos-unit-edif-julho-2026-2-xls")}
    ${doc("desonerada-com-des-comp-custos-unit-edif-jul26-2-xls")}
    <a href="https://www.prefeitura.sp.gov.br/cidade/secretarias/upload/infraestrutura/x.xls">antigo</a>
    ${doc("onerada-sem-des-comp-custos-unit-infra-jan-26-2-xls")}`;

  it("um item por base, só com arquivos da data-base atual", () => {
    const r = interpretarSiurb(html(), URL_SP);
    expect(r.itens.map((i) => [i.chave, i.referencia, i.publicadoEm, i.arquivos.length])).toEqual([
      ["edif", "2026-07", "2026-10-01", 2],
      ["infra", "2026-07", "2026-10-01", 2],
    ]);
    expect(r.observacao).toBe("rerratificada em 01/10/2026");
  });

  it("revisão de um arquivo muda só a assinatura da base dele", () => {
    const [edif1, infra1] = interpretarSiurb(html(2), URL_SP).itens;
    const [edif2, infra2] = interpretarSiurb(html(3), URL_SP).itens;
    expect(edif2.arquivos).toEqual(edif1.arquivos);
    expect(infra2.arquivos).not.toEqual(infra1.arquivos);
  });

  it("data por extenso", () => {
    expect(dataPorExtenso("1 de outubro de 2026")).toBe("2026-10-01");
  });

  it("falha sem o subtítulo da data-base", () => {
    expect(() => interpretarSiurb("<p>Tabelas de custos</p>", URL_SP)).toThrow(LeituraError);
  });
});

describe("DERSP", () => {
  const html = `<select name="cboTPU" id="cboTPU"><option value="">Selecione uma data</option>
    <option value="TPU_07_2026.zip">31/07/2026</option><option value="TPU_04_2026.zip">30/04/2026</option></select>`;

  it("a tabela mais recente do select", () => {
    expect(interpretarDersp(html, "http://200.144.30.103/tpu-internet/").itens[0]).toMatchObject({ referencia: "2026-07", rotulo: "Julho/2026" });
  });

  it("falha sem opções de TPU", () => {
    expect(() => interpretarDersp("<select id='cboTPU'><option value=''>Selecione</option></select>", "http://x/")).toThrow(LeituraError);
  });
});

describe("COMPESA", () => {
  const up = "https://servicos.compesa.com.br/wp-content/uploads";
  const html = `<a href="${up}/2025/10/Formulario-de-Due-Diligence.zip">x</a>
    <a href="${up}/2026/12/T.C.-2026.DB-10.2026_ANALITICA-COM-DESONERACAO-1-1-39.pdf">a</a>
    <a href="${up}/2026/12/T.C.2026.DB-10.2026_SINTETICA-SEM-DESONERACAO.xlsx">b</a>`;

  it("data-base do nome do arquivo, mês do envio na observação", () => {
    const r = interpretarCompesa(html, "https://servicos.compesa.com.br/engenharia/");
    expect(r.itens[0]).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026" });
    expect(r.itens[0].arquivos).toHaveLength(2);
    expect(r.observacao).toBe("arquivos enviados em 12/2026");
  });

  it("falha sem arquivos da tabela", () => {
    expect(() => interpretarCompesa(`<a href="${up}/2025/06/caderno.pdf">x</a>`, "https://x/")).toThrow(LeituraError);
  });
});

describe("AGESUL", () => {
  const boletim = (t, f) => `<div class="boletim-info"><h2>${t}</h2><p class="boletim-info-data">30/06/2026</p>
    <a class="btn-visualizar" href="https://www.agesul.ms.gov.br/wp-content/uploads/${f}">Visualizar</a></div>`;
  const html = boletim("Boletim Junho 2026 com Desoneração", "2026/09/JUN_COM.pdf")
    + boletim("Boletim Junho 2026 sem Desoneração", "2026/09/JUN_SEM.pdf")
    + boletim("Boletim de Serviços Agesul Janeiro 2026 com Desoneração", "2026/04/JAN.pdf");

  it("maior mês entre os títulos", () => {
    const [item] = interpretarAgesul(html, "https://www.agesul.ms.gov.br/informativos/boletins/").itens;
    expect(item).toMatchObject({ referencia: "2026-06", rotulo: "Junho/2026" });
    expect(item.arquivos).toHaveLength(2);
  });

  it("falha sem boletins", () => {
    expect(() => interpretarAgesul("<p>Em manutenção</p>", "https://x/")).toThrow(LeituraError);
  });
});

describe("SEDOP", () => {
  const html = `<article><div class="field-name-body">
    <p><strong>2025</strong></p><p><em>Outubro</em></p><p><a href="/f/out25.pdf">- Planilha de custo</a></p>
    <div><strong>2026</strong></div><div>&nbsp;</div><div><em>Março</em></div>
    <div><a href="/f/mar26.pdf">- Planilha de custo</a></div>
    <div><strong><em>Outubro</em></strong></div><div><a href="/f/out26.pdf">- Planilha</a></div><div><a href="/f/cpus26.pdf">- CCU</a></div>
    <div><em>Dezembro:</em></div>
  </div></article>`;

  it("último ano → mês com link (mês sem link ainda não conta)", () => {
    const [item] = interpretarSedop(html, "https://www.seop.pa.gov.br/planilha-de-custo-0").itens;
    expect(item).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026" });
    expect(item.arquivos).toHaveLength(2);
  });

  it("falha sem a estrutura ano → mês → link", () => {
    expect(() => interpretarSedop("<article><p>Planilha de custo</p></article>", "https://x/")).toThrow(LeituraError);
  });
});

describe("CDHU", () => {
  const combo = JSON.stringify([["203", "203 - A partir de 04/09/2026"], ["202", "202 - A partir de 30/06/2026"], ["199", "199 - A partir de 29/09/2025"]]);

  it("maior boletim, com o mês do início da vigência", () => {
    expect(interpretarCdhu(combo).itens[0]).toMatchObject({ referencia: "2026-09", rotulo: "Boletim 203", publicadoEm: "2026-09-04" });
  });

  it("falha se vier HTML (tela de login) em vez do JSON", () => {
    expect(() => interpretarCdhu("<html><form>login</form></html>")).toThrow(LeituraError);
    expect(() => interpretarCdhu("[]")).toThrow(LeituraError);
  });
});
