# Finanças — app para iPhone (sem precisar de Mac)

O app é o mesmo `index.html` do site, empacotado com Capacitor. Como o iOS só compila em Mac,
o GitHub compila para você numa máquina Mac na nuvem e entrega um arquivo `.ipa`.
Você instala esse `.ipa` no iPhone pelo Windows com o Sideloadly (grátis, com Apple ID comum).

## Antes de começar
- Conta no GitHub (grátis) e Git instalado no PC.
- Apple ID (de preferência um só para isso).
- Apple iTunes e iCloud instalados a partir do site da Apple, NÃO da Microsoft Store.
- Cabo USB do iPhone.

## 1. Escolha o identificador do app
Abra `capacitor.config.json` e troque `"appId": "com.exemplo.financas"` por algo único seu,
por exemplo `com.marco.financas` (só letras minúsculas, números e pontos).

## 2. Suba o projeto para o GitHub
Crie um repositório vazio no GitHub (pode ser privado) e, dentro desta pasta, rode:

    git init
    git add .
    git commit -m "Finanças iOS"
    git branch -M main
    git remote add origin https://github.com/SEU_USUARIO/financas-ios.git
    git push -u origin main

## 3. Gerar o .ipa
No GitHub: aba **Actions** → **iOS — gerar IPA sem assinatura** → **Run workflow**.
Leva alguns minutos. Quando ficar verde, abra a execução e baixe o artefato
**Financas-unsigned-ipa** (vem num .zip com o `Financas-unsigned.ipa` dentro).
Se ficar vermelho, abra o passo que falhou e me mande o texto do erro.

## 4. Instalar no iPhone (Windows)
1. Instale o Sideloadly (sideloadly.io).
2. Conecte o iPhone por USB e toque em "Confiar" no aparelho.
3. No iOS 16 ou mais novo, ative **Ajustes → Privacidade e Segurança → Modo Desenvolvedor** (reinicia o aparelho). No iOS 16 em diante isso é exigido para apps instalados assim.
4. Arraste o `.ipa` para o Sideloadly, digite seu Apple ID e clique em **Start**.
5. No iPhone: **Ajustes → Geral → VPN e Gerenciamento de Dispositivo** → toque no seu Apple ID → **Confiar**.

## Limites desse caminho (conta Apple gratuita)
- O app **expira a cada 7 dias**: é preciso reinstalar pelo Sideloadly.
- Máximo de 3 apps assim ao mesmo tempo.
- Para reinstalar, use o MESMO Apple ID e o MESMO identificador e instale por cima, sem apagar o app,
  senão você perde os dados. Antes, faça **Ajustes → Exportar backup** dentro do app.
- Os dados ficam só no iPhone (modo local). Não sincronizam com o PC.

## Se quiser App Store / TestFlight / sem expirar
Precisa do Apple Developer Program (cerca de US$ 99 por ano) e de assinatura com certificado.
Esse é um segundo passo; me avise e eu monto o workflow assinado.

## Login com Supabase dentro do app
O app nativo usa o modo local. Login com Google e links de e-mail precisam de ajustes extras de
redirecionamento no app nativo; por enquanto deixe o `config.js` vazio.
