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

1. Entre em **meu.pluggy.ai** e crie a conta.
2. Conecte os seus bancos. Cada banco pede login e autorização no app dele.
3. **Antes de ir adiante, confirme que os seus bancos aparecem na lista.** Se o
   seu banco principal não estiver, o resto não ajuda.

No plano gratuito: até **5 conexões**, todas de contas do **mesmo titular**.

## Passo 2 — Pegar as credenciais

1. Entre em **dashboard.pluggy.ai** com a mesma conta.
2. Em **Aplicações**, abra a sua aplicação e copie o **Client ID**.
3. Gere o **Client Secret**. Ele aparece **uma única vez** — copie na hora.
4. No widget de conexão, o conector a escolher é o **MeuPluggy**, não o banco
   direto e não o Sandbox. Sem isso a API devolve lista vazia.

## Passo 3 — Pegar os itemIds

Em **Dashboard > sua aplicação > Demo > Itens Conectados**, copie o id de cada
banco conectado. É preciso copiar à mão: o endpoint que lista todos os itens
não está liberado no uso pessoal.

## Passo 4 — Criar o arquivo de configuração

Copie `pluggy.config.exemplo.json` para `pluggy.config.json` e preencha:

```json
{
  "clientId": "seu-client-id",
  "clientSecret": "seu-client-secret",
  "itemIds": ["id-do-banco-1", "id-do-banco-2"]
}
```

## Passo 5 — Rodar

```
node scripts/pluggy-extrato.js
```

Opções: `--dias 180` muda o período (padrão 90), `--saida pasta` muda onde grava.

Saída esperada:

```
— Nubank
  autorização expira em 364 dia(s) (2027-11-30).
  Conta Corrente: 42 lançamento(s) → extratos/nubank-conta-corrente.ofx  | saldo no banco: R$ 419.30
```

## Passo 6 — Importar no app

**Importar extrato** → escolha a conta → selecione o `.ofx`.

Pode rodar quantas vezes quiser. O arquivo leva o id da transação da Pluggy no
campo `FITID`, e o app usa esse id para reconhecer o que já entrou. Nada duplica.

---

## O que esperar

- **Atualização a cada 24 h.** O Meu Pluggy atualiza as conexões uma vez por dia;
  não dá para forçar atualização manual.
- **A autorização expira em 1 ano.** O script avisa quantos dias faltam. Para
  renovar, refaça o login daquele banco em meu.pluggy.ai.
- **Cartões de crédito.** A tela de importar do app grava numa *conta*, não num
  cartão. Lançamentos de cartão vindos da Pluggy precisam de tratamento à parte.
- **Saldo.** O script mostra o saldo que o banco reporta, mas não mexe no saldo
  do app. Para alinhar, use **Conciliar** na tela de contas.

## Segurança

- `pluggy.config.json` e a pasta `extratos/` estão no `.gitignore`. Confira com
  `git check-ignore -v pluggy.config.json` antes de qualquer commit.
- O acesso do Meu Pluggy é **somente leitura**. Não movimenta dinheiro.
- Se o Client Secret vazar, gere um novo no dashboard: o antigo para de valer.
