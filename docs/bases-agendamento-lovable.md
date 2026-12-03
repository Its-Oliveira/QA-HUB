# Prompt para o Lovable: botão "Rodar automação" e horário da checagem de bases

Copie tudo abaixo da linha e mande para o Lovable.

---

## Contexto

A aba **Bases de Preços** (`/bases`, arquivo `src/pages/Bases.tsx`) mostra o resultado da checagem diária das bases de preços. A checagem roda no GitHub Actions, no workflow `.github/workflows/bases-coletor.yml` do repositório `Its-Oliveira/QA-HUB`, e envia o resultado para a Edge Function `bases-checagem-webhook` (que você já criou, junto com as tabelas `bases_fontes`, `bases_checagens`, `bases_itens` e `bases_versoes`).

Agora a tela ganhou dois botões. O código do front e do workflow já está no repositório; **não altere** `src/pages/Bases.tsx`, `src/components/bases/AutomacaoBases.tsx`, `src/lib/basesAutomacao.ts`, `scripts/bases/*` nem o workflow.

1. **Rodar automação.** Dispara o workflow na hora (`workflow_dispatch`), a qualquer momento.
2. **Agendamento.** Abre um modal para escolher o horário da checagem diária (00:00 a 23:00, horário de Brasília) e para pausá-la.

O GitHub não deixa mudar o horário de um agendamento sem editar o arquivo do workflow. Por isso o workflow agora roda **de hora em hora** e, antes de qualquer coisa, pergunta ao QA Hub qual é o horário escolhido. Se não for a hora, ele termina em segundos sem visitar nenhum site.

Falta o backend: uma tabela e duas Edge Functions.

## 1. Tabela `bases_agenda` (migration)

Uma linha só, com o horário da checagem diária.

| coluna | tipo | regra |
| --- | --- | --- |
| `id` | smallint | PK, default 1, `check (id = 1)` |
| `hora` | smallint | not null, default 8, `check (hora between 0 and 23)`; horário de Brasília |
| `ativa` | boolean | not null, default true; false = agendamento pausado |
| `atualizado_em` | timestamptz | default now() |
| `atualizado_por` | uuid | null, id do usuário que salvou (sem FK, igual a `versao_orcafascio_atualizada_por`) |

- Insira a linha inicial: `(1, 8, true)`.
- RLS ligado, **sem** policies para `anon` nem `authenticated`. Só as Edge Functions (service role) leem e gravam. O front não acessa essa tabela direto.

## 2. Edge Function `bases-agenda` (chamada pelo workflow)

- `verify_jwt = false` no `supabase/config.toml` (igual à `bases-checagem-webhook`).
- Só aceita `GET`. Exige o header `X-Webhook-Secret` igual ao secret **`BASES_WEBHOOK_SECRET`** (o mesmo que já existe), comparado com `safeEqual` de `supabase/functions/_shared/auth.ts`. Sem o header ou com valor errado: 401.
- Resposta 200:

```json
{ "hora": 8, "ativa": true, "ultima_checagem_em": "2026-12-03T11:09:12Z" }
```

`ultima_checagem_em` é o maior `checado_em` de `bases_checagens`, ou `null` se não houver nenhum. O workflow usa esse valor para rodar só uma vez por dia.

## 3. Edge Function `bases-automacao` (chamada pela tela)

- Exige usuário logado: pegue o token do header `Authorization` e chame `auth.getUser(token)`, como em `supabase/functions/github-actions/index.ts`. Sem usuário: 401 `{ "error": "Entre novamente." }`.
- CORS igual às outras funções. Só `POST`, corpo JSON com `action`.
- Erros sempre como `{ "error": "mensagem em português" }` com o status adequado. O front mostra essa mensagem.

### Token do GitHub

Use o secret **`BASES_GITHUB_TOKEN`**. Se ele não existir, caia para `GITHUB_TOKEN` / `GITHUB_PAT` (os que a aba Automação de Testes já usa), **mas sempre** no repositório fixo `Its-Oliveira/QA-HUB` e no workflow fixo `bases-coletor.yml`. Não use `GITHUB_OWNER`/`GITHUB_REPO`, porque eles podem apontar para outro repositório. Não aceite repositório, workflow ou branch vindos do corpo da requisição.

Headers para a API do GitHub: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`.

### `action: "estado"`

Lê `bases_agenda` e a última execução disparada pelo botão:
`GET https://api.github.com/repos/Its-Oliveira/QA-HUB/actions/workflows/bases-coletor.yml/runs?event=workflow_dispatch&per_page=1`

Resposta:

```json
{
  "agenda": { "hora": 8, "ativa": true, "atualizado_em": "2026-12-03T15:00:00Z" },
  "execucao": {
    "id": 123,
    "status": "in_progress",
    "conclusion": null,
    "created_at": "2026-12-03T15:01:00Z",
    "html_url": "https://github.com/Its-Oliveira/QA-HUB/actions/runs/123"
  }
}
```

`execucao` é `null` se não houver nenhuma. Devolva só esses campos do run.

### `action: "rodar"`

1. Consulte a última execução manual, igual ao `estado`. Se ela não estiver `completed`, responda 409 `{ "error": "Já tem uma checagem rodando. Aguarde terminar." }`.
2. `POST https://api.github.com/repos/Its-Oliveira/QA-HUB/actions/workflows/bases-coletor.yml/dispatches` com corpo `{ "ref": "main" }`. O GitHub responde 204.
3. Responda `{ "ok": true }`.

Traduza os erros do GitHub: 401 → "Token do GitHub inválido ou expirado."; 403/404 → "Token do GitHub sem permissão para rodar o workflow das bases."; outros → "GitHub indisponível. Tente de novo.". Não devolva o corpo do erro do GitHub nem o token.

### `action: "salvar_agenda"`

Corpo: `{ "action": "salvar_agenda", "hora": 14, "ativa": true }`.

- `hora` precisa ser inteiro de 0 a 23 e `ativa`, booleano. Caso contrário: 400 `{ "error": "Horário inválido." }`.
- Atualize a linha `id = 1` com `hora`, `ativa`, `atualizado_em = now()` e `atualizado_por = <id do usuário>`.
- Responda `{ "agenda": { "hora": 14, "ativa": true, "atualizado_em": "..." } }`.

## 4. Secret

Crie o secret **`BASES_GITHUB_TOKEN`** e me peça o valor pelo formulário seguro. Eu gero um *fine-grained personal access token* no GitHub com acesso só ao repositório `Its-Oliveira/QA-HUB` e permissão **Actions: Read and write**.

## Não faça

- Não altere o front, o workflow nem os scripts em `scripts/bases/`.
- Não altere `bases-checagem-webhook` nem as tabelas `bases_*` que já existem.
- Não exponha `bases_agenda` ao front por RLS; o acesso é só pelas Edge Functions.
- Não coloque token, segredo nem URL com credencial em código, log ou resposta.

## Para conferir

1. `GET /functions/v1/bases-agenda` sem header → 401. Com `X-Webhook-Secret` correto → `{ "hora": 8, "ativa": true, ... }`.
2. Na aba Bases de Preços, **Agendamento** abre o modal com 08:00. Salvar 14:00 mostra a mensagem de sucesso, e o texto do topo passa a dizer "às 14:00".
3. **Rodar automação** muda para "Rodando…". Em uns 2 minutos aparece "Checagem concluída", e a coluna "Última checagem" é atualizada.
