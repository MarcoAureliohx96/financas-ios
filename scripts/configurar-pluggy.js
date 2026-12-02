#!/usr/bin/env node
/*
  Monta o pluggy.config.json perguntando os dados, sem você precisar editar
  JSON na mão. O Client Secret é digitado às cegas: não aparece na tela nem
  fica no histórico do terminal.

  Uso:  node scripts/configurar-pluggy.js
*/

'use strict';

const fs = require('fs');
const path = require('path');

const DESTINO = path.join(__dirname, '..', 'pluggy.config.json');

/* ---------- leitura de uma linha, com ou sem eco ----------
   Feito à mão em vez de readline: a versão com readline exigia mexer em
   método interno para esconder o eco, e isso quebrava as perguntas
   seguintes quando a entrada não era um terminal. */

// Sobra do que já foi lido de stdin: um único "data" pode trazer várias
// linhas de uma vez (é o que acontece quando a entrada vem de um arquivo),
// então o excedente precisa valer para a pergunta seguinte.
let resto = '';

function lerLinha(prompt, oculto) {
  return new Promise((resolve, reject) => {
    const entrada = process.stdin;
    const tty = Boolean(entrada.isTTY);
    process.stdout.write(prompt);

    const bruto = tty && oculto;

    // Já temos uma linha inteira guardada? Responde sem tocar em stdin.
    if (!bruto) {
      const j = resto.search(/\r\n|\r|\n/);
      if (j >= 0) {
        const linha = resto.slice(0, j);
        resto = resto.slice(j).replace(/^(\r\n|\r|\n)/, '');
        process.stdout.write('\n');
        resolve(linha.trim());
        return;
      }
    }

    let buf = resto;
    resto = '';

    if (bruto) entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding('utf8');

    const terminar = (valor) => {
      entrada.removeListener('data', aoDado);
      entrada.removeListener('end', aoFim);
      if (bruto) entrada.setRawMode(false);
      entrada.pause();
      process.stdout.write('\n');
      resolve(valor.trim());
    };

    const aoFim = () => terminar(buf);

    function aoDado(pedaco) {
      if (!bruto) {
        // Modo linha: o terminal (ou o arquivo) entrega a linha pronta.
        buf += pedaco;
        const i = buf.search(/\r\n|\r|\n/);
        if (i >= 0) {
          const linha = buf.slice(0, i);
          resto = buf.slice(i).replace(/^(\r\n|\r|\n)/, '');
          buf = '';
          terminar(linha);
        }
        return;
      }
      // Modo bruto: tratamos tecla a tecla para não ecoar nada.
      for (const ch of pedaco) {
        if (ch === '\r' || ch === '\n') { terminar(buf); return; }
        if (ch === '\u0003') {                 // Ctrl+C
          if (bruto) entrada.setRawMode(false);
          process.stdout.write('\n');
          reject(new Error('cancelado'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {  // backspace
          buf = buf.slice(0, -1);
          continue;
        }
        if (ch >= ' ') buf += ch;
      }
    }

    entrada.on('data', aoDado);
    entrada.on('end', aoFim);
  });
}

const perguntar = (q) => lerLinha(q, false);
const perguntarOculto = (q) => lerLinha(q, true);

const mascarar = (s) =>
  !s ? '(vazio)' : s.length <= 8 ? '*'.repeat(s.length) : s.slice(0, 4) + '…' + s.slice(-4);

const pareceUuid = (s) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function main() {
  console.log('\nConfigurar acesso à Pluggy');
  console.log('As credenciais ficam só neste computador, em pluggy.config.json.');
  console.log('Esse arquivo está no .gitignore e nunca vai para o GitHub.\n');

  if (fs.existsSync(DESTINO)) {
    const r = (await perguntar('Já existe um pluggy.config.json. Substituir? (s/N) ')).toLowerCase();
    if (r !== 's' && r !== 'sim') {
      console.log('Cancelado. Nada foi alterado.');
      return;
    }
  }

  const clientId = await perguntar('Client ID (cole e dê Enter): ');
  if (!clientId) throw new Error('Client ID vazio.');
  if (!pareceUuid(clientId)) console.log('  aviso: não parece um UUID. Confira se copiou o campo certo.');

  const clientSecret = await perguntarOculto('Client Secret (cole e dê Enter — não aparece na tela): ');
  if (!clientSecret) throw new Error('Client Secret vazio.');

  console.log('\nAgora os itemIds — um por banco conectado.');
  console.log('Se não tiver nenhum ainda, deixe vazio: o jeito de obtê-los é');
  console.log('rodar "node scripts/pluggy-conectar.js" uma vez por banco.');
  console.log('Se já tiver, cole todos separados por vírgula.');
  const brutos = await perguntar('itemIds: ');
  const itemIds = brutos.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);

  const ruins = itemIds.filter((i) => !pareceUuid(i));
  if (ruins.length) console.log('  aviso: ' + ruins.length + ' id(s) não parecem UUID.');

  fs.writeFileSync(DESTINO, JSON.stringify({ clientId, clientSecret, itemIds }, null, 2) + '\n', 'utf8');

  console.log('\nGravado em pluggy.config.json:');
  console.log('  clientId:     ' + mascarar(clientId));
  console.log('  clientSecret: ' + mascarar(clientSecret));
  console.log('  itemIds:      ' + (itemIds.length ? itemIds.length + ' conexão(ões)' : 'nenhum ainda'));
  console.log('\nPróximo passo:  node scripts/pluggy-extrato.js');
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('Erro: ' + e.message);
    process.exit(1);
  });
