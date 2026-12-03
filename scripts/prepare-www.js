// Copia os arquivos do app web para a pasta www/ (webDir do Capacitor).
// Não copia sw.js nem _headers: o service worker só serve para o site na web.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
// icon.svg saiu na troca de ícone de 02/12 (o favicon agora usa o PNG).
const files = ['index.html', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of files) {
  const src = path.join(root, f);
  if (!fs.existsSync(src)) { console.error('Arquivo faltando: ' + f); process.exit(1); }
  fs.copyFileSync(src, path.join(out, f));
}
console.log('www/ pronto com ' + files.length + ' arquivos');
