# Prompt para o Lovable: publicar a sondagem em São Paulo

Copie tudo abaixo da linha e mande para o Lovable.

---

Publique a Edge Function **`bases-sondagem-br`** exatamente como está no repositório (`supabase/functions/bases-sondagem-br/index.ts`), com a entrada `verify_jwt = false` que já está em `supabase/config.toml`. **Não reescreva** o código.

É um teste temporário. Três sites de bases de preços não respondem às máquinas do GitHub, que ficam nos EUA. Um workflow vai chamar essa função forçando a região de São Paulo (`x-region: sa-east-1`) para ver se eles respondem de lá. A função usa só o secret que já existe, `BASES_WEBHOOK_SECRET`. Não crie secret novo.

Não faça migration nem altere nenhuma outra função, tabela ou arquivo do front.

Para conferir: uma chamada `POST` sem o cabeçalho `X-Webhook-Secret` deve responder **401**.
