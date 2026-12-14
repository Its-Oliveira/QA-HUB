# Prompt para o Lovable: SCO-Rio lido da página da Controladoria

Copie tudo abaixo da linha e mande para o Lovable.

---

A fonte `sco-rio` mudou de endereço. Ela era lida da pesquisa de serviços (`www2.rio.rj.gov.br/sco`) e agora é lida da página de tabelas da Controladoria Geral do Município, que é onde saem os arquivos usados para importar no OrçaFascio. O código já está no repositório. **Não reescreva** `supabase/functions/_shared/basesBrasil.ts` nem `supabase/functions/bases-coletor-br/index.ts`.

## 1. SQL

Rode exatamente este SQL:

```sql
update public.bases_fontes
set url = 'https://controladoria.prefeitura.rio/tabelas-do-sistema-de-custos-para-obras-e-servicos-de-engenharia-sco-rio/'
where id = 'sco-rio';

-- A pesquisa de serviços registrou novembro/2026 antes de a Controladoria publicar os arquivos.
-- Apaga só esse registro do histórico. A versão atual é corrigida na próxima checagem.
delete from public.bases_versoes where fonte_id = 'sco-rio' and referencia = '2026-11';
```

## 2. Edge Function

Publique de novo **`bases-coletor-br`** como está no repositório. Não crie secret novo.

Não altere nenhuma outra função, tabela, o front, os scripts nem o workflow.
