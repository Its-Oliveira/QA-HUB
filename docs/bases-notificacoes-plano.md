# Plano: avisos da checagem de bases no Teams e por e-mail

Objetivo: a cada rodada da checagem, agendada ou pelo botão, chega uma mensagem num canal do Teams e por e-mail.

- **Com versão nova:** a mensagem destaca quais bases mudaram, de qual versão para qual, com link.
- **Sem versão nova:** chega um "rodou tudo certo", que serve de registro de que a automação está viva.
- **Falhas:** sempre aparecem na mensagem, com o motivo.
- **Erro antes de gravar qualquer coisa:** se a automação quebrar no meio, chega um aviso de erro. Silêncio nunca quer dizer "sem novidade".

## Como funciona

```
GitHub Actions (rodada)                          Supabase                       Microsoft 365
 1. coletor + login + bases do Brasil  ─────►  grava bases_checagens
 2. último passo (sempre roda)  ──POST──►  bases-notificar
                                              lê as checagens da rodada
                                              monta o relatório      ──POST──►  Fluxo do Teams (Workflows)
                                              registra o envio                    ├─ posta o cartão no canal
                                                                                  └─ envia o e-mail (Outlook)
```

- **Quem envia é o Supabase, não o GitHub.** O repositório é público e os logs do Actions também. O endereço do fluxo do Teams funciona como senha: quem tiver o endereço posta no canal. Por isso ele fica num secret do Supabase (`BASES_NOTIFICACAO_URL`) e nunca passa pelo GitHub.
- **Uma mensagem por rodada.** As três etapas da rodada (coletor, bases com login, bases do Brasil) já gravam com o mesmo `execucao_id` (o id da rodada no GitHub). A `bases-notificar` junta tudo e manda um relatório só. Uma tabela `bases_notificacoes` guarda o que já foi enviado, para uma rodada repetida não mandar duas vezes.
- **Teams e e-mail num lugar só.** No próprio Teams, o app **Workflows** (Power Automate) cria um fluxo "quando receber uma requisição HTTP". Ele substitui os antigos Incoming Webhooks. Esse fluxo posta o cartão no canal **e** manda o e-mail pelo Outlook da empresa. Assim não precisa de provedor de e-mail nem de mexer no DNS do domínio, e a lista de destinatários fica no fluxo, não no código.
  - Alternativa, se o fluxo não puder mandar e-mail: um provedor como o Resend, chamado pela própria `bases-notificar`. Isso exige verificar o domínio no DNS. Só vale se a opção do fluxo não servir.

## A mensagem

**Com versão nova**

> 🆕 **Bases de preços: 2 versões novas** (rodada das 08:00, 15/12/2026)
>
> - **SCO-Rio:** Outubro/2026 → Novembro/2026, publicada em 12/2026 · [abrir fonte]
> - **SICRO (Sudeste) SP:** Julho/2026 → Outubro/2026 · [abrir fonte]
>
> ⚠️ 1 falha: CDHU (erro 500 no site), conferir manualmente.
>
> 18 bases checadas · [Abrir no QA Hub] · [Ver a rodada no GitHub]

**Sem novidade**

> ✅ **Bases de preços: rodou tudo certo** (rodada das 14:00, 15/12/2026)
>
> 18 bases checadas, nenhuma versão nova. [Abrir no QA Hub]

**Erro na automação**

> ❌ **Bases de preços: a rodada das 08:00 não terminou.** Nenhuma base foi registrada. [Ver a rodada no GitHub]

- **"Versão nova"** é quando o mês ou o número da tabela muda.
- **"Arquivos republicados"** é quando a versão continua a mesma, mas a lista de arquivos muda. Aparece numa linha separada, mais discreta, porque às vezes é só uma retificação.

## O que muda no QA Hub

Botão **Notificações**, ao lado de "Agendamento", com:

- **Avisos ligados ou desligados.**
- **Mandar também quando não houver novidade** (ligado por padrão, como você pediu).
- **Avisar nas rodadas pelo botão** (ligado por padrão).
- **Enviar teste:** manda uma mensagem de exemplo para conferir o canal e o e-mail.
- **Último envio:** data e se deu certo.

A configuração fica numa tabela `bases_notificacao_config`, com RLS. O endereço do fluxo não aparece na tela.

## Fases

1. **Vários horários no agendamento.** Pronto no código; falta o Lovable aplicar `docs/bases-horarios-lovable.md`.
2. **Canal e fluxo no Teams** (com você, passo a passo abaixo).
3. **`bases-notificar` + último passo do workflow + tabela de envios.** A partir daqui, toda rodada manda mensagem.
4. **Modal Notificações** com o botão de teste.
5. **Refinos:** quantas bases ainda estão pendentes no OrçaFascio, resumo semanal e menção de pessoas no Teams.

## O que eu preciso de você

1. **Confirmar que o Workflows (Power Automate) está liberado** no Teams da empresa. Em alguns tenants, o TI bloqueia.
2. **Criar o lugar no Teams:** uma equipe, ou um canal numa equipe que já existe (sugestão: canal "Bases de preços"), com as pessoas que devem ver os avisos.
3. **Criar o fluxo** nesse canal, seguindo os passos que eu mando na fase 2:
   - menu do canal → **Workflows** → modelo "Postar em um canal quando uma solicitação de webhook for recebida";
   - incluir a ação **"Enviar um email (V2)"** do Outlook, com os destinatários.
4. **Destinatários do e-mail:** quem recebe. Pode ser uma lista de distribuição. Você configura no fluxo, não precisa me mandar.
5. **Colar o endereço do fluxo** no formulário de secret do Lovable (`BASES_NOTIFICACAO_URL`). **Não me mande esse endereço** nem cole no chat do Lovable ou no repositório.

## Decisões (15/12/2026)

**E-mail fica para depois:** por enquanto, os avisos vão só para o canal do Teams. A mensagem já leva `assunto` e `html`, então o e-mail entra depois só com uma ação a mais no fluxo, sem mexer na automação.


**Bases com login (SBC) em vários horários:** rodam em **todos** os horários, como as públicas. Com 4 horários, o robô entra no SBC até 4 vezes por dia. Se o SBC reclamar ou derrubar sessão de alguém do time, voltamos para uma vez por dia.
