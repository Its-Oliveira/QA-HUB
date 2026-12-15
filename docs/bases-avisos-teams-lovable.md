# Prompt para o Lovable: avisos da checagem de bases no Teams

Copie tudo abaixo da linha e mande para o Lovable.

---

## Contexto

Ao fim de cada rodada da checagem de bases (agendada ou pelo botão "Rodar automação"), o workflow do GitHub chama uma Edge Function nova, **`bases-notificar`**. Ela lê as checagens da rodada e posta um aviso num canal do Teams, por um fluxo do app Workflows (Power Automate):

- com versão nova: lista o que mudou;
- sem versão nova: "rodou tudo certo";
- falhas e rodada que não terminou: sempre avisa.

O código já está no repositório. **Não reescreva nem altere** estes arquivos:

- `supabase/functions/bases-notificar/index.ts` e `supabase/functions/_shared/basesAviso.ts`
- a entrada `[functions.bases-notificar]` em `supabase/config.toml` (`verify_jwt = false`)
- `scripts/bases/*` e `.github/workflows/*`

## 1. Secrets

Peça para eu cadastrar estes secrets pelo formulário de secrets. Eu colo os valores; você não precisa ver nem gerar nenhum deles.

- **`BASES_NOTIFICACAO_URL`** (obrigatório): o endereço do fluxo do Teams. Ele funciona como senha.
- **`QA_HUB_URL`** (opcional): o endereço publicado do QA Hub, para o botão "Abrir no QA Hub" do aviso.

## 2. Migration

Rode exatamente este SQL:

```sql
-- Um aviso por rodada: evita mandar duas vezes se o workflow chamar de novo.
create table if not exists public.bases_notificacoes (
  execucao_id text primary key,
  enviado_em timestamptz not null default now(),
  tipo text not null,
  titulo text,
  ok boolean not null default false,
  erro text
);
alter table public.bases_notificacoes enable row level security;
revoke all on public.bases_notificacoes from anon, authenticated;
grant all on public.bases_notificacoes to service_role;
```

## 3. Edge Function

Publique **`bases-notificar`** como está no repositório. Ela usa `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BASES_WEBHOOK_SECRET` (já existem), `BASES_NOTIFICACAO_URL` e `QA_HUB_URL`.

## Não faça

- Não registre em log nem devolva em resposta o valor de `BASES_NOTIFICACAO_URL`.
- Não crie policy em `bases_notificacoes`: só a função acessa.
- Não altere `bases-checagem-webhook`, as outras funções e tabelas, o front, os scripts nem o workflow.

## Para conferir

Um `POST` em `bases-notificar` sem o cabeçalho `X-Webhook-Secret` responde **401**.
