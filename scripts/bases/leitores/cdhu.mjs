// CPOS/CDHU (Boletim Referencial de Custos): a tela de download do boletim (app.cdhu.sp.gov.br/boletim)
// preenche o combo de versões com POST combo_boletim.php (desonera=1|2), que devolve JSON
// [["203","203 - A partir de 04/09/2026"], …]. Esse endpoint responde sem login e não tem robots.txt.
// A versão é o maior número de boletim; o mês de referência é o do início da vigência (o OrçaFascio
// mostra "09/2025" para o boletim 199, de 29/09/2025).

import { dataBr, LeituraError } from "../util.mjs";

export const URL_COMBO_CDHU = "https://app.cdhu.sp.gov.br/boletim/combo_boletim.php";

export function interpretarCdhu(corpo) {
  let lista;
  try {
    lista = JSON.parse(corpo);
  } catch {
    throw new LeituraError("combo de boletins não devolveu JSON (a sessão pode ter sido exigida)");
  }
  const boletins = (Array.isArray(lista) ? lista : [])
    .map((par) => ({ numero: Number(par?.[0]), texto: String(par?.[1] ?? ""), inicio: dataBr(par?.[1]) }))
    .filter((b) => Number.isInteger(b.numero) && b.numero > 0 && b.inicio);
  if (!boletins.length) throw new LeituraError("nenhum boletim 'NNN - A partir de DD/MM/AAAA' no combo");

  const atual = boletins.reduce((a, b) => (b.numero > a.numero ? b : a));
  return {
    itens: [{
      chave: null,
      referencia: atual.inicio.slice(0, 7),
      rotulo: `Boletim ${atual.numero}`,
      publicadoEm: atual.inicio,
      arquivos: [atual.texto],
    }],
    arquivosGerais: boletins.map((b) => b.texto),
  };
}
