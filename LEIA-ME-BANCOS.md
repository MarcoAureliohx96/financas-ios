# Conectar os bancos (Open Finance via Meu Pluggy)

Traz os lançamentos do banco automaticamente, em vez de digitar um a um.

## Como funciona

```
Meu Pluggy  ──>  script no seu PC  ──>  arquivo .ofx  ──>  Importar extrato no app
(Open Finance)   (guarda a chave)       (um por conta)      (detecta duplicatas)
```

A chave secreta fica **só na sua máquina**, em `pluggy.config.json`. Esse arquivo
está no `.gitignore` e nunca vai para o GitHub. Isso é essencial: o app é uma
página estática num repositório público, então uma chave dentro dele ficaria
visível para qualquer pessoa.

---

## Passo 1 — Conectar os bancos no Meu Pluggy

1. Entre em **meu.pluggy.ai** e crie a conta. O login é por código no e-mail ou
   por conta social; **não existe senha**.
2. Conecte os seus bancos. Cada banco pede login e autorização no app dele.
3. **Antes de ir adiante, confirme que os seus bancos aparecem na lista.** Se o
   seu banco principal não estiver, o resto não ajuda.

No plano gratuito: até **5 conexões**, todas de contas do **mesmo titular**.

## Passo 2 — Pegar as credenciais

1. Entre em **dashboard.pluggy.ai** com a mesma conta.
2. Em **Aplicações**, abra a sua aplicação e copie o **Client ID**.
3. Gere o **Client Secret**. Ele aparece **uma única vez** — copie na hora.

## Passo 3 — Gravar as credenciais

```
node scripts/configurar-pluggy.js
```

Pergunta o Client ID e o Client Secret e grava o `pluggy.config.json`. O segredo
é digitado às cegas: não aparece na tela nem fica no histórico do terminal.
Quando pedir os itemIds, **deixe vazio** — eles vêm no passo seguinte.

## Passo 4 — Conectar cada banco

```
node scripts/pluggy-conectar.js
```

O script imprime uma URL. Abra no navegador, escolha o banco e autorize. Ao
terminar, ele grava o itemId no `pluggy.config.json` e lista as contas que
vieram.

**Rode uma vez por banco.** A tela de autorização trata **uma conexão de cada
vez**: cada item corresponde a um banco, não a todos. Com quatro bancos
conectados no Meu Pluggy, são quatro execuções e quatro itemIds.

A URL expira em **cerca de 4 minutos**. Se estourar, é só rodar de novo.

## Passo 5 — Baixar os extratos

```
node scripts/pluggy-extrato.js
```

Opções: `--dias 180` muda o período (padrão 90), `--saida pasta` muda onde grava.

Saída esperada:

```
— MeuPluggy
  autorização expira em 365 dia(s) (2027-12-02).
  BANCO INTER: 56 lançamento(s) → extratos\meupluggy-banco-inter.ofx  | saldo no banco: R$ 0.00
```

## Passo 6 — Importar no app

**Importar extrato** → escolha a conta → selecione o `.ofx`.

Pode rodar quantas vezes quiser. O arquivo leva o id da transação da Pluggy no
campo `FITID`, e o app usa esse id para reconhecer o que já entrou. Nada duplica.

---

## O que esperar

- **Atualização a cada 24 h.** O Meu Pluggy atualiza as conexões uma vez por dia;
  não dá para forçar atualização manual. O horário do próximo ciclo está no
  campo `nextAutoSyncAt` de cada item.
- **A autorização expira em 1 ano.** O script avisa quantos dias faltam. Para
  renovar, rode o `pluggy-conectar.js` de novo para aquele banco.
- **Cartões de crédito.** A tela de importar do app grava numa *conta*, não num
  cartão. Lançamentos de cartão vindos da Pluggy precisam de tratamento à parte.
- **Saldo.** O script mostra o saldo que o banco reporta, mas não mexe no saldo
  do app. Para alinhar, use **Conciliar** na tela de contas. Alguns bancos
  reportam R$ 0,00 pelo Open Finance mesmo tendo saldo — confira no app do banco
  antes de conciliar.

## Se der errado

**A tela de autorização não mostra campo de e-mail nem senha.** Está certo. O
conector MeuPluggy é OAuth (`credentials: []`): a autorização é por
redirecionamento, não por formulário. Não há senha para resetar — o Meu Pluggy
não usa senha.

**O widget "Conectar Conta" do Dashboard trava no Continuar.** Ele não consegue
abrir o redirecionamento. Use o `pluggy-conectar.js`; ele não depende do widget.

**Veio menos banco do que o esperado.** Cada execução conecta um banco só. Rode
o `pluggy-conectar.js` de novo para cada um que faltar.

**Em "Apps parceiros", no meu.pluggy.ai, não aparece nada.** Normal enquanto
nenhuma autorização tiver sido concluída. Depois de autorizar, atualize a página.

## Segurança

- `pluggy.config.json` e a pasta `extratos/` estão no `.gitignore`. Confira com
  `git check-ignore -v pluggy.config.json` antes de qualquer commit.
- O acesso do Meu Pluggy é **somente leitura**. Não movimenta dinheiro.
- Se o Client Secret vazar, gere um novo no dashboard: o antigo para de valer.
