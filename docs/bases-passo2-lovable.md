# Prompt para o Lovable: monitor de bases de preços, passo 2 (Supabase)

Cole tudo abaixo da linha no Lovable.

---

## Contexto

O QA Hub vai ganhar um **monitor de bases de preços**. Hoje a OrçaFascio acompanha as bases de preços públicas (SICRO, SUDECAP, IOPES, GOINFRA, DERPR, CAERN e outras) abrindo site por site, e atualizações passam despercebidas. O objetivo é verificar as fontes uma vez por dia, mostrar no QA Hub a última versão publicada de cada base e avisar quando sair uma nova. A automação **só detecta**; conferir e importar a base continuam manuais.

O trabalho está dividido em 4 passos:

1. **Coletor (já pronto, fora do Lovable):** um script Node roda todo dia no GitHub Actions, visita os sites, lê a versão publicada e classifica cada fonte como `mudou`, `sem_mudanca` ou `falhou`. Ele não está neste pedido e você não deve criá-lo nem alterá-lo.
2. **Este pedido:** criar no Supabase as tabelas que guardam o resultado e uma Edge Function protegida por segredo que recebe o resultado do coletor.
3. Depois: aba "Bases", ao lado de "Automação de Testes", mostrando os dados. **Não faça nenhuma tela agora.**
4. Depois: avisos no Painel e por Teams, Slack ou e-mail.

## O que fazer agora (só backend)

### 1. Migration com 4 tabelas

**`bases_fontes`**: as fontes acompanhadas.
- `id text primary key`: identificador estável vindo do coletor, por exemplo `sicro-sudeste`.
- `nome text not null`
- `url text not null`
- `ativa boolean not null default true`
- `criado_em timestamptz not null default now()`

Já insira as 6 fontes do piloto:

| id | nome | url |
| --- | --- | --- |
| sicro-sudeste | SICRO (Sudeste) | https://www.gov.br/dnit/pt-br/assuntos/planejamento-e-pesquisa/custos-referenciais/sistemas-de-custos/sicro/relatorios/relatorios-sicro/sudeste/sudeste |
| sudecap | SUDECAP | https://prefeitura.pbh.gov.br/sudecap/tabela-de-precos |
| iopes | IOPES (DER-ES) | https://der.es.gov.br/referencial-de-precos-edificacoes |
| goinfra-civil | AGETOP Civil (GOINFRA) | https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes/ |
| derpr | DERPR | https://www.der.pr.gov.br/Pagina/Normas-e-Custos-Rodoviarios |
| caern | CAERN | https://www.caern.com.br/servicos/tabela-de-precos/ |

**`bases_checagens`**: uma linha por fonte a cada execução do coletor (histórico de checagens).
- `id uuid primary key default gen_random_uuid()`
- `fonte_id text not null references bases_fontes(id)`
- `execucao_id text not null`: id da execução do GitHub Actions.
- `checado_em timestamptz not null`
- `status text not null check (status in ('mudou','sem_mudanca','falhou'))`
- `motivo text`
- `tipo_falha text check (tipo_falha in ('acesso_negado','leitura','rede'))`
- `conferencia_manual boolean not null default false`
- `pagina_atualizada_em text`
- `observacao text`
- `duracao_ms integer`
- `itens jsonb not null default '[]'`: os itens lidos, como vieram.
- `criado_em timestamptz not null default now()`
- `unique (fonte_id, execucao_id)`: reenviar a mesma execução não pode duplicar.
- índice em `(fonte_id, checado_em desc)`.

**`bases_itens`**: o estado atual de cada base. Uma fonte pode ter vários itens: no SICRO, cada estado é um item (`chave` = `ES`, `MG`, `RJ`, `SP`). Nas outras fontes há um único item, com `chave = ''`.
- `fonte_id text not null references bases_fontes(id)`
- `chave text not null default ''`
- `primary key (fonte_id, chave)`
- `referencia text`: mês de referência no formato `AAAA-MM`.
- `rotulo text`: texto legível, por exemplo "Julho/2026".
- `publicado_em text`: pode ser `AAAA-MM-DD` ou só `AAAA-MM`, por isso é texto.
- `assinatura text`
- `detectado_em timestamptz`: quando essa versão foi vista pela primeira vez.
- `ultima_leitura_ok_em timestamptz`
- `versao_orcafascio text`: versão que está hoje no OrçaFascio, preenchida pelo time na tela (passo 3).
- `versao_orcafascio_atualizada_em timestamptz`
- `versao_orcafascio_atualizada_por uuid references auth.users(id)`

**`bases_versoes`**: o histórico de versões detectadas.
- `id uuid primary key default gen_random_uuid()`
- `fonte_id text not null references bases_fontes(id)`
- `chave text not null default ''`
- `referencia text not null`
- `rotulo text`
- `publicado_em text`
- `assinatura text not null`
- `detectado_em timestamptz not null`
- `checagem_id uuid references bases_checagens(id)`
- `unique (fonte_id, chave, referencia, assinatura)`

**RLS em todas as 4 tabelas:**
- Usuário `authenticated` pode **ler** tudo (`SELECT ... USING (true)`).
- Usuário `authenticated` pode **atualizar só** as colunas `versao_orcafascio`, `versao_orcafascio_atualizada_em` e `versao_orcafascio_atualizada_por` de `bases_itens`. Restrinja com GRANT por coluna (`revoke update on bases_itens from authenticated; grant update (versao_orcafascio, versao_orcafascio_atualizada_em, versao_orcafascio_atualizada_por) on bases_itens to authenticated;`) mais uma policy de UPDATE.
- Nenhum INSERT ou DELETE pelo front. Quem grava é só a Edge Function, com a service role.
- `anon` não tem acesso a nada.

### 2. Edge Function `bases-checagem-webhook`

Siga o mesmo padrão de `supabase/functions/test-run-webhook/index.ts`:
- Em `supabase/config.toml`, adicione `[functions.bases-checagem-webhook]` com `verify_jwt = false`. Quem chama é o GitHub Actions, que não tem login.
- Autenticação pelo header `X-Webhook-Secret`, comparado com o segredo `BASES_WEBHOOK_SECRET` usando `safeEqual` de `supabase/functions/_shared/auth.ts`. Se o segredo estiver ausente ou não bater, responda 401. **Não** coloque o valor do segredo em código; eu cadastro em *Supabase > Edge Functions > Secrets*.
- Só aceite `POST`, além do `OPTIONS` de CORS.
- Grave com o client criado pela `SUPABASE_SERVICE_ROLE_KEY`.

**Corpo que o coletor envia** (formato exato, gerado pelo script):

```json
{
  "execucao_id": "47119734597",
  "geradoEm": "2026-12-03T13:49:40.000Z",
  "requisicoes": 16,
  "resultados": [
    {
      "id": "sicro-sudeste",
      "nome": "SICRO (Sudeste)",
      "url": "https://www.gov.br/...",
      "checadoEm": "2026-12-03T13:49:20.000Z",
      "status": "mudou",
      "motivo": "ES: Abril/2026 → Julho/2026",
      "tipoFalha": null,
      "conferenciaManual": false,
      "paginaAtualizadaEm": "2026-09-25",
      "observacao": null,
      "duracaoMs": 1380,
      "assinaturaGeral": "9f2c...",
      "itens": [
        {
          "chave": "ES",
          "referencia": "2026-07",
          "rotulo": "Julho/2026",
          "publicadoEm": null,
          "assinatura": "a1b2c3d4e5f60718",
          "mudou": true,
          "anterior": "Abril/2026"
        }
      ]
    },
    {
      "id": "caern",
      "nome": "CAERN",
      "url": "https://www.caern.com.br/servicos/tabela-de-precos/",
      "checadoEm": "2026-12-03T13:49:39.000Z",
      "status": "falhou",
      "motivo": "acesso negado (HTTP 403) em www.caern.com.br",
      "tipoFalha": "acesso_negado",
      "conferenciaManual": true,
      "itens": [],
      "duracaoMs": 900
    }
  ]
}
```

Nos itens, `chave` vem `null` quando a fonte não tem subdivisão. Grave como `''`.

**Validação** (responda 400 com mensagem clara se falhar):
- `execucao_id` é string não vazia; `resultados` é array com no máximo 100 elementos.
- Cada resultado tem `id` string, `status` em `mudou`/`sem_mudanca`/`falhou` e `itens` array com no máximo 50 elementos.
- Em cada item, `referencia` segue `^\d{4}-\d{2}$` e `assinatura` é string.
- Limite os textos (`motivo`, `observacao`, `rotulo`) a 1000 caracteres.
- Se o `id` não existir em `bases_fontes`, ignore esse resultado (não crie a fonte) e informe na resposta.

**Processamento de cada resultado:**
1. Faça upsert em `bases_checagens`, com conflito em `(fonte_id, execucao_id)`, para que reenvios não dupliquem.
2. **Se `status = 'falhou'`: não mexa em `bases_itens` nem em `bases_versoes`.** Regra central do projeto: falha nunca vira "sem novidade" e nunca apaga a última versão conhecida.
3. Se `status` for `mudou` ou `sem_mudanca`, para cada item:
   - Faça upsert em `bases_itens` (`fonte_id`, `chave`) com `referencia`, `rotulo`, `publicado_em`, `assinatura` e `ultima_leitura_ok_em = checadoEm`. Só troque `detectado_em` (para `checadoEm`) quando a `assinatura` ou a `referencia` forem diferentes das que estão gravadas. **Nunca** sobrescreva as colunas `versao_orcafascio*`.
   - Quando `item.mudou = true`, insira em `bases_versoes` com `on conflict do nothing`, ligando à checagem criada.

**Resposta:** `200` com `{ "ok": true, "gravadas": N, "ignoradas": ["id-desconhecido"] }`.

### 3. Tipos

Atualize `src/integrations/supabase/types.ts` com as novas tabelas.

## O que NÃO fazer

- Não crie tela, aba, menu nem componente. Isso fica para o passo 3.
- Não crie script de coleta, cron, `pg_cron` nem workflow do GitHub. O coletor já existe e roda no GitHub Actions.
- Não altere outras tabelas, Edge Functions ou a sincronização do Jira.
- Não coloque segredo, token nem URL de planilha em código ou migration. O repositório é público.

## O que acontece depois (para você entender o fluxo)

1. Eu cadastro `BASES_WEBHOOK_SECRET` no Supabase e o mesmo valor nos secrets do GitHub.
2. O coletor passa a enviar o resultado diário para `bases-checagem-webhook`.
3. No passo 3, a aba "Bases" vai ler `bases_itens` (última versão, versão no OrçaFascio, última leitura boa), `bases_checagens` (status e última checagem) e `bases_versoes` (histórico). Ela vai alertar quando a última checagem tiver mais de 1 dia útil, porque o GitHub desativa agendamentos de repositórios públicos sem atividade.
