# Plano: bases com login (credenciais configuradas no QA Hub)

Objetivo: na aba **Bases de Preços**, um modal onde você cadastra o usuário e a senha de cada base que exige login. A automação entra no site com essa conta, lê a versão publicada e segue a mesma regra das outras fontes (`mudou`, `sem_mudanca` ou `falhou`; falha nunca vira "sem novidade").

## O que as páginas de login mostram (sondagem de 07/12/2026)

Visitei cada página de login uma vez, **sem** entrar com nenhuma conta.

| Base | Como é o login | Dá para automatizar? |
| --- | --- | --- |
| **CDHU** (CPOS/CDHU) | Formulário PHP simples: CPF/CNPJ, senha e um campo oculto de proteção. Sem captcha. | **Sim.** É o mais simples. |
| **FDE** | Página ASP.NET clássica (campos `__VIEWSTATE`). Pessoa jurídica entra com CNPJ e senha; pessoa física, só pelo gov.br. Sem captcha. | **Sim, com a conta de CNPJ.** |
| **SBC** | Sistema antigo (Magic xpa, `mgw?wlapp=SBC`) dentro de um frame, em ISO-8859-1. Sem captcha. | **Provavelmente.** Precisa ver o que vem depois do login e se a conta aceita duas sessões ao mesmo tempo. |
| **EMOP** | Não dá para validar. | **Não.** Fica na conferência manual (decisão de 08/12/2026). |
| **SETOP** (SICOR-MG, portal DER-MG) | Aplicação React com **Google reCAPTCHA invisível** no login, além do botão gov.br. | **Não.** Não contornamos captcha. Fica na conferência manual. |

Nenhum dos sites publica robots.txt que proíba o acesso. A SETOP fica de fora pelo captcha.

## Situação em 08/12/2026 (implementado)

- **CDHU (CPOS):** não precisa de login. A tela "Download Arquivos" preenche o combo de versões com `POST combo_boletim.php`, que responde sem sessão (e o site não tem robots.txt). Hoje está no **Boletim 203, a partir de 04/09/2026**. Entrou no coletor do GitHub como fonte `cdhu` e está ligada à CPOS no catálogo (o OrçaFascio mostra 09/2025, que é o boletim 199, de 29/09/2025).
- **SBC:** pronto para usar o login. O modal "Credenciais", a senha cifrada (AES-GCM) e as funções `bases-credenciais` e `bases-coletor-login` estão no repositório, e o workflow chama a checagem com login no fim da rodada. O leitor segue a tela inicial mostrada no print. O botão **Testar login** e a primeira rodada confirmam se está certo; se a leitura falhar, fica como `falhou`.
- **FDE:** a versão fica em "Download de Tabelas de Preços" (hoje **Outubro/2026, vigência 27/11/2026**). Mas o site **esconde o formulário de login** de quem não se identifica como navegador comum e mostra "navegador não suportado". Para automatizar, o robô teria de se passar por Chrome, o que contorna a regra do site. Fica na conferência manual, a menos que você decida diferente ou a FDE autorize (`produtos_tecnicos@fde.sp.gov.br`).
- **SETOP:** captcha. Conferência manual.
- **EMOP:** conferência manual.
- Backend: `docs/bases-login-lovable.md`.

## Depois do login (prints de 08/12/2026)

- **SBC:** a página inicial ("Conteúdo do Informativo") já mostra a versão. É a primeira linha da tabela "Composições Analíticas e Insumos", coluna **Mês** (hoje **Dezembro/2026**, e o OrçaFascio está em 10/2026). Basta entrar, ler essa linha e sair. Não precisa de mais nenhum clique.
- **FDE:** a tela "Meus produtos" só tem botões, sem versão. Falta ver "Download de Tabelas de Preços" ou "Consulta à Listagem de Preços". **A conta permite 1 acesso simultâneo** e o site pede para sair pelo menu "Sair". Então o robô **sempre** sai pelo "Sair", inclusive quando dá erro, e roda num horário em que ninguém usa a conta. Se alguém estiver logado, o robô registra `falhou` e não derruba a pessoa.
- **CDHU:** a página inicial só tem o texto de apresentação. Falta ver "Tabela de Custo" ou "Download Arquivos". A conta está no CPF de uma pessoa; se existir conta no CNPJ da empresa, é melhor usar essa.

## Onde a automação vai rodar: dentro do Supabase, não no GitHub

O repositório é público, então os logs do GitHub Actions também são. Se a senha passasse pelo runner do GitHub, qualquer erro com o conteúdo da página ou com a requisição poderia expor a conta da empresa para qualquer pessoa. Por isso:

- **As senhas nunca saem do Supabase.** Quem faz o login é uma Edge Function nova, `bases-coletor-login`, que lê a senha do cofre e conversa direto com o site.
- O workflow do GitHub só **chama** essa função no fim da rodada, com o `X-Webhook-Secret` que já existe. Ele nunca vê usuário nem senha. Assim, a checagem diária e o botão "Rodar automação" continuam iguais.
- A função entrega o resultado para a `bases-checagem-webhook`, no mesmo formato do coletor. Não duplica a lógica de gravação.

Alternativa descartada: buscar a senha no runner do GitHub e mascarar nos logs. Um único descuido (uma página de erro no resumo, um `console.log`) publicaria a senha. Só faria sentido com repositório privado ou runner próprio.

## Como a senha é guardada

- **AES-256-GCM nas Edge Functions** (`_shared/basesCofre.ts`). A chave fica no secret `BASES_CREDENCIAIS_CHAVE`, que só as Edge Functions enxergam, e o banco guarda só o texto cifrado (`senha_cifrada`). O Vault foi descartado em 08/12/2026 porque o Lovable bloqueia SQL que o use.
- Tabela `bases_credenciais`:
  - `fonte_id` (pk)
  - `usuario`
  - `senha_cifrada` (`v1:iv:dados`, com o id da fonte como dado autenticado)
  - `ativa`
  - `atualizado_em`, `atualizado_por`
  - `ultimo_login_ok_em`
  - `ultimo_erro`
  - `bloqueada_por_senha` (boolean)

  O RLS fica ligado e **sem policies**: o front não lê essa tabela.
- **A senha nunca volta.** Nenhuma resposta de API devolve a senha. O modal mostra só "senha salva em 07/12/2026". Para trocar, digita-se uma nova; deixar o campo vazio mantém a atual.
- **Nada de senha em log:** nenhuma função registra corpo de requisição nem HTML de página logada, que pode ter dados da conta.

## O modal no QA Hub

Um botão **"Credenciais"** ao lado de "Agendamento". Ele abre uma lista com as bases que exigem login (SBC, FDE e CDHU). Cada linha tem:

- **Usuário** (e-mail, CPF ou CNPJ) e **Senha** (campo de senha, só escrita).
- Chave **Ativa**.
- **Testar login:** só entra e sai do site. Responde "Login OK" ou o motivo da falha. Não lê versão nem grava checagem.
- **Remover.**
- Situação: último login OK, ou o erro.

Na tabela da tela, essas bases deixam de mostrar "Sem automação" e passam a mostrar o resultado da checagem, com um selo "via login".

A SETOP aparece no modal desabilitada, com o aviso "Login com captcha: não dá para automatizar". A EMOP não aparece: fica na conferência manual.

## Regras da automação com login

- **Um login por dia por base,** com logout no fim. A função atende uma base por chamada, para caber nos limites de tempo e de CPU das Edge Functions; o workflow chama uma vez para cada base.
- **Senha errada não insiste.** Se o site disser que a senha é inválida, a função marca `bloqueada_por_senha` e para de tentar até alguém salvar outra senha. Assim a conta não é bloqueada por tentativas repetidas. Na tela aparece: "Login recusado: atualize a senha".
- **Captcha, bloqueio ou página diferente:** fica como `falhou`, com conferência manual. Nunca contornar.
- **Sem credencial cadastrada:** a base continua "Sem automação".

## Fases

1. **Descoberta (depende de você).** Para cada base (CDHU, FDE e SBC), eu preciso saber onde a versão aparece depois do login. Também testo se os sites respondem aos servidores do Supabase. Se bloquearem como bloqueiam o GitHub, o plano muda antes de construir qualquer coisa.
2. **Cofre e modal.** O Lovable cria a tabela, o secret da chave e a função `bases-credenciais` (listar, salvar, remover, testar). Eu faço o modal. Ao final, você já cadastra as contas pelo QA Hub e pode **apagar as senhas da planilha**.
3. **Leitores com login,** uma base por vez, começando pela CDHU, que é a mais simples. Depois FDE e SBC.
4. **Integração.** O workflow chama `bases-coletor-login`, e a tela mostra o selo "via login" e as falhas de login.

## O que eu preciso de você

1. **Não me mande senhas.** Elas vão só pelo modal, quando ele existir.
2. **Onde está a versão:** para CDHU, FDE e SBC, entre normalmente e me mande um print da tela **depois do login** onde aparece a versão ou a data-base mais recente, cobrindo nome e dados da conta. Se der, mande também a página salva (Ctrl+S). As telas de login já recebi em 08/12/2026.
3. **Termos de uso:** confirme se as contas podem ser usadas por um robô uma vez por dia. Isso vale principalmente para o SBC, que é pago e tem parceria com o OrçaFascio.
4. **Sessão única:** se alguém do time estiver logado no SBC (ou em outra) quando o robô entrar, a pessoa é derrubada? Se sim, rodamos num horário em que ninguém usa.
5. **A planilha:** hoje ela abre sem login para quem tiver o link e mostra as senhas. Restrinja o acesso agora e troque as senhas quando o modal estiver pronto.

## Bases que só respondem do Brasil (09/12/2026)

SINAPI (403), SEDOP, EMBASA e SCO-Rio (timeout ou conexão recusada) não respondem às máquinas do GitHub, que ficam nos EUA. A ORSE responde, mas é instável. A sondagem de 09/12/2026 mostrou que as quatro respondem a uma Edge Function rodando em São Paulo (`sa-east-1`), saindo por IP da AWS. Então o bloqueio é por país, não por datacenter.

- `bases-coletor-br` lê as quatro, com os leitores de `_shared/basesBrasil.ts`. Eles espelham `scripts/bases/leitores/*` e dão a mesma assinatura, conferida contra as páginas reais em 09/12/2026.
- O workflow chama a função com `x-region: sa-east-1` (`scripts/bases/brasil.mjs`). Em outra região a função responde 421 em vez de registrar falha falsa.
- Robots.txt e a regra de uma visita por dia continuam valendo. A CAIXA pede um cookie num 302 antes de responder, e a sessão guarda esse cookie como um navegador faria.
