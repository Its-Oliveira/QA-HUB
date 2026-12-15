# Passo a passo: canal e fluxo do Teams para os avisos das bases

Ao final você terá um canal no Teams e um fluxo (app **Workflows**, que é o Power Automate dentro do Teams) que recebe a mensagem da automação, posta no canal e manda o mesmo aviso por e-mail.

Os nomes dos menus podem variar um pouco conforme a versão e o idioma do Teams. O que importa é o modelo do fluxo e as duas ações.

## 1. Criar o canal

1. No Teams, abra a equipe onde os avisos devem ficar, ou crie uma em **Equipes → Ingressar ou criar uma equipe → Criar equipe**.
2. Nos **⋯** da equipe, clique em **Adicionar canal**.
3. Nome: **Bases de preços**. Privacidade: **Padrão**, para todos da equipe verem.
4. Adicione na equipe as pessoas que devem receber os avisos.

## 2. Criar o fluxo a partir do modelo

1. No canal **Bases de preços**, clique nos **⋯** ao lado do nome do canal e depois em **Fluxos de trabalho** (Workflows).
2. Escolha o modelo **"Postar em um canal quando uma solicitação de webhook for recebida"**. Em inglês: *Post to a channel when a webhook request is received*.
3. Dê um nome ao fluxo, por exemplo **Avisos das bases (QA Hub)**, e confirme a conexão com a sua conta.
4. Confira a equipe e o canal (**Bases de preços**) e clique em **Adicionar fluxo de trabalho**.
5. O Teams mostra um **endereço (URL)**. **Guarde esse endereço em lugar seguro.** Ele funciona como senha: quem tiver o endereço posta no canal.
   - Não me mande, não cole no chat do Lovable e não coloque no repositório.

Até aqui o fluxo já posta no canal. Falta o e-mail.

## 3. Incluir o e-mail (opcional; fora por enquanto, decisão de 15/12/2026)

Pule este passo por enquanto. Os avisos vão só para o Teams. A mensagem já leva `assunto` e `html`; quando o e-mail entrar, é só incluir a ação abaixo no fluxo, sem mudar nada na automação.

1. Abra o fluxo para edição: no app **Workflows** do Teams, ou em [make.powerautomate.com](https://make.powerautomate.com) → **Meus fluxos** → *Avisos das bases (QA Hub)* → **Editar**.
2. No gatilho (o primeiro bloco, *Quando uma solicitação de webhook do Teams for recebida*), confira se **"Quem pode disparar o fluxo"** está como **Qualquer pessoa**. A automação chama de fora da empresa, e a proteção é o próprio endereço.
3. Logo depois do gatilho, clique em **+ → Adicionar uma ação**, procure **Office 365 Outlook** e escolha **Enviar um email (V2)**.
4. Preencha:
   - **Para:** os e-mails de quem recebe, separados por ponto e vírgula, ou uma lista de distribuição.
   - **Assunto:** clique no campo, abra **Expressão** (*fx*), cole e confirme:
     ```
     triggerBody()?['assunto']
     ```
   - **Corpo:** do mesmo jeito, com a expressão:
     ```
     triggerBody()?['html']
     ```
   - Em **Mostrar opções avançadas**, se aparecer **"É HTML"**, marque **Sim**.
5. **Salve** o fluxo.

O cartão do canal sai do campo `attachments` e o e-mail sai dos campos `assunto` e `html`. É isso que a automação vai mandar (exemplo em `docs/exemplos/aviso-bases-teste.json`).

## 4. Testar você mesmo

No terminal, na pasta do QA Hub. O comando pede o endereço sem mostrar na tela e sem gravar no histórico:

```bash
read -rsp "Endereço do fluxo: " URL && echo && curl -sS -o /dev/null -w "HTTP %{http_code}\n" -X POST "$URL" -H "Content-Type: application/json" --data @docs/exemplos/aviso-bases-teste.json; unset URL
```

Deve aparecer **HTTP 202** (ou 200). Em até um minuto, chega no canal o cartão "🧪 Bases de preços: teste do aviso" (e o e-mail, se você fez o passo 3).

Se não chegar, abra o fluxo em **make.powerautomate.com → Meus fluxos → Histórico de execuções**. Lá aparece qual passo falhou.

## 5. Guardar o endereço no QA Hub

Quando eu mandar o prompt da fase 3 (função `bases-notificar`), o Lovable vai abrir o formulário do secret **`BASES_NOTIFICACAO_URL`**. Cole o endereço **só nesse formulário**.

## O que me mandar

- Se o teste chegou no canal (sim ou não, e o print do erro se der).
- Se o Teams não mostrou a opção **Fluxos de trabalho** ou o modelo do passo 2. Nesse caso, provavelmente o TI bloqueou e é preciso pedir liberação.
