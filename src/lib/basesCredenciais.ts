// Cliente da Edge Function bases-credenciais: usuário e senha das bases que exigem login.
// A senha só vai do modal para o backend (cifrada no servidor); nenhuma resposta a devolve.

import { supabase } from "@/integrations/supabase/client";

export interface Credencial {
  fonte_id: string;
  usuario: string;
  ativa: boolean;
  tem_senha: boolean;
  atualizado_em: string | null;
  ultimo_login_ok_em: string | null;
  ultimo_erro: string | null;
  bloqueada_por_senha: boolean;
}

export interface BaseComLogin {
  fonteId: string;
  nome: string;
  rotuloUsuario: string;
  /** Sem suporte: o motivo aparece no modal e a base segue na conferência manual. */
  semSuporte?: string;
}

export const BASES_COM_LOGIN: BaseComLogin[] = [
  { fonteId: "sbc", nome: "SBC (Informativo SBC)", rotuloUsuario: "Usuário ou e-mail" },
  {
    fonteId: "fde", nome: "FDE (Produtos Técnicos)", rotuloUsuario: "CNPJ",
    semSuporte: "O site só mostra o formulário de login para navegadores comuns. Fica na conferência manual.",
  },
  {
    fonteId: "setop", nome: "SETOP (SICOR-MG)", rotuloUsuario: "CPF/CNPJ",
    semSuporte: "O login tem captcha. Fica na conferência manual.",
  },
];

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("bases-credenciais", { body });
  if (error) {
    let message = error.message;
    if ("context" in error && error.context instanceof Response) {
      try {
        message = (await error.context.json()).error || message;
      } catch {
        /* resposta sem JSON */
      }
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const listarCredenciais = () => chamar<{ credenciais: Credencial[] }>({ action: "listar" }).then((r) => r.credenciais);
/** `senha` vazia mantém a senha salva. */
export const salvarCredencial = (fonte_id: string, usuario: string, senha: string, ativa: boolean) =>
  chamar<{ ok: true }>({ action: "salvar", fonte_id, usuario, senha, ativa });
export const removerCredencial = (fonte_id: string) => chamar<{ ok: true }>({ action: "remover", fonte_id });
export const testarCredencial = (fonte_id: string) => chamar<{ ok: boolean; mensagem: string }>({ action: "testar", fonte_id });

/** Situação curta da credencial para o modal. */
export function situacaoCredencial(c: Credencial | undefined): { texto: string; tom: "ok" | "erro" | "neutro" } {
  if (!c) return { texto: "Sem credencial: fica sem automação.", tom: "neutro" };
  if (c.bloqueada_por_senha) return { texto: "Login recusado: salve a senha nova.", tom: "erro" };
  if (!c.ativa) return { texto: "Pausada.", tom: "neutro" };
  if (c.ultimo_erro) return { texto: c.ultimo_erro, tom: "erro" };
  if (c.ultimo_login_ok_em) return { texto: `Último login OK em ${new Date(c.ultimo_login_ok_em).toLocaleString("pt-BR")}.`, tom: "ok" };
  return { texto: "Salva. Ainda não testada.", tom: "neutro" };
}
