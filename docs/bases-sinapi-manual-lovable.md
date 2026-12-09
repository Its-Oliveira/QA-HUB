# Prompt para o Lovable: SINAPI de volta à conferência manual

Copie tudo abaixo da linha e mande para o Lovable.

---

A CAIXA negou o acesso (HTTP 403) à leitura automática do SINAPI. Para respeitar o bloqueio, a fonte `sinapi` saiu da Edge Function `bases-coletor-br` e volta para a conferência manual. O código já está no repositório. **Não reescreva** `supabase/functions/bases-coletor-br/index.ts` nem `supabase/functions/_shared/basesBrasil.ts`.

1. Publique de novo **`bases-coletor-br`** como está no repositório, para ela parar de visitar o site da CAIXA.
2. Rode este SQL. Ele desativa a fonte e mantém o histórico:

```sql
update public.bases_fontes set ativa = false where id = 'sinapi';
```

Não altere nenhuma outra função, tabela, o front, os scripts nem o workflow.
