#!/usr/bin/env node
/*
  Baixa os lançamentos das suas contas no Meu Pluggy (Open Finance) e grava um
  arquivo OFX por conta, pronto para "Importar extrato" dentro do app.

  Por que OFX e não CSV: o importador do app lê o campo FITID do OFX e o usa
  como identificador único do lançamento. Com ele, rodar este script várias
  vezes nunca duplica nada — o app reconhece o que já entrou.

  A chave secreta NUNCA sai da sua máquina: fica em pluggy.config.json, que
  está no .gitignore e não é copiado para o app.

  Uso:
    node scripts/pluggy-extrato.js
    node scripts/pluggy-extrato.js --dias 180 --saida extratos

  Configuração (pluggy.config.json na raiz do projeto):
    {
      "clientId": "...",
      "clientSecret": "...",
      "itemIds": ["id-da-conexao-1", "id-da-conexao-2"]
    }
  As credenciais saem de dashboard.pluggy.ai (aba Aplicação).
  Os itemIds saem do Dashboard > sua aplicação > Demo > Itens Conectados.
*/

'use strict';

const fs = require('fs');
const path = require('path');

const API = 'https://api.pluggy.ai';
const ROOT = path.join(__dirname, '..');

/* ---------- argumentos ---------- */

function parseArgs(argv) {
  const out = { dias: 90, saida: 'extratos' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dias') out.dias = Number(argv[++i]);
    else if (a === '--saida') out.saida = argv[++i];
    else if (a === '--ajuda' || a === '-h') out.ajuda = true;
    else {
      console.error('Argumento desconhecido: ' + a);
      process.exit(2);
    }
  }
  if (!Number.isFinite(out.dias) || out.dias < 1 || out.dias > 3650) {
    console.error('--dias precisa ser um número entre 1 e 3650.');
    process.exit(2);
  }
  return out;
}

/* ---------- configuração ---------- */

function lerConfig() {
  const p = path.join(ROOT, 'pluggy.config.json');
  if (!fs.existsSync(p)) {
    console.error(
      'Não achei pluggy.config.json na raiz do projeto.\n' +
      'Crie o arquivo com este conteúdo e preencha com os seus dados:\n\n' +
      '{\n  "clientId": "",\n  "clientSecret": "",\n  "itemIds": []\n}\n'
    );
    process.exit(1);
  }
  let cfg;
  try {
    // replace(/^﻿/) remove o BOM: o Bloco de Notas do Windows grava
    // essa marca invisível no começo do arquivo e o JSON.parse rejeita.
    cfg = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    console.error('pluggy.config.json não é um JSON válido: ' + e.message);
    process.exit(1);
  }
  const faltando = ['clientId', 'clientSecret'].filter((k) => !cfg[k]);
  if (faltando.length) {
    console.error('Faltou preencher em pluggy.config.json: ' + faltando.join(', '));
    process.exit(1);
  }
  if (!Array.isArray(cfg.itemIds) || !cfg.itemIds.length) {
    console.error(
      'Preencha "itemIds" em pluggy.config.json com pelo menos uma conexão.\n' +
      'Pegue os ids em dashboard.pluggy.ai > sua aplicação > Demo > Itens Conectados.'
    );
    process.exit(1);
  }
  return cfg;
}

/* ---------- chamadas à API ---------- */

async function chamar(url, apiKey) {
  const res = await fetch(url, {
    headers: apiKey ? { 'X-API-KEY': apiKey } : {},
  });
  if (!res.ok) {
    const corpo = await res.text().catch(() => '');
    throw new Error(
      'Pluggy respondeu ' + res.status + ' em ' + url.replace(/\?.*/, '') +
      (corpo ? ' — ' + corpo.slice(0, 300) : '')
    );
  }
  return res.json();
}

async function autenticar(clientId, clientSecret) {
  const res = await fetch(API + '/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  if (!res.ok) {
    throw new Error(
      'Autenticação falhou (HTTP ' + res.status + '). ' +
      'Confira clientId e clientSecret em pluggy.config.json.'
    );
  }
  const j = await res.json();
  if (!j.apiKey) throw new Error('A resposta de /auth não trouxe apiKey.');
  return j.apiKey;
}

async function listarTransacoes(apiKey, accountId, desde) {
  // A v1 de /transactions foi descontinuada (HTTP 410, ENDPOINT_DEPRECATED).
  // A v2 pagina por cursor no campo "next" e NÃO aceita "from" nem "pageSize"
  // (responde 400 INVALID_PARAMETERS), então o filtro de data é feito aqui.
  const todas = [];
  const base = API + '/v2/transactions?accountId=' + encodeURIComponent(accountId);
  let url = base;
  const vistas = new Set();

  for (let i = 0; i < 200; i++) {
    const j = await chamar(url, apiKey);
    const lote = Array.isArray(j.results) ? j.results : [];
    todas.push(...lote);

    if (!j.next || !lote.length) break;
    // "next" vem como query string pronta e JÁ CODIFICADA, no formato
    // "?accountId=...&after=<cursor>". Concatenar ao caminho é o certo:
    // re-encodar o cursor faz a API responder "Invalid cursor".
    const bruto = String(j.next);
    const prox = bruto.startsWith('http') ? bruto
      : bruto.startsWith('?') ? API + '/v2/transactions' + bruto
      : base + '&after=' + bruto;
    if (vistas.has(prox)) break; // guarda contra cursor repetido
    vistas.add(prox);
    url = prox;
  }

  // "desde" é YYYY-MM-DD e t.date é ISO completo; comparar os 10 primeiros
  // caracteres basta e evita fuso horário.
  return todas.filter((t) => String(t.date || '').slice(0, 10) >= desde);
}

/* ---------- geração do OFX ---------- */

// Os textos vêm da API; o leitor de OFX do app corta em "<" e em quebra de
// linha, então removemos os dois e limitamos o tamanho.
const limpar = (s, max = 120) =>
  String(s == null ? '' : s)
    .replace(/[\r\n<>&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const soData = (iso) => String(iso || '').slice(0, 10).replace(/-/g, '');

function valorAssinado(t) {
  const bruto = Number(t.amount);
  if (!Number.isFinite(bruto)) return null;
  // A Pluggy manda type DEBIT/CREDIT. Quando vier, ele manda no sinal;
  // sem ele, respeitamos o sinal que já veio no amount.
  const tipo = String(t.type || '').toUpperCase();
  if (tipo === 'DEBIT') return -Math.abs(bruto);
  if (tipo === 'CREDIT') return Math.abs(bruto);
  return bruto;
}

function montarOfx(conta, transacoes) {
  const linhas = [];
  const agora = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  let usadas = 0;

  linhas.push('OFXHEADER:100', 'DATA:OFXSGML', 'VERSION:102', 'SECURITY:NONE',
    'ENCODING:UTF-8', 'CHARSET:NONE', 'COMPRESSION:NONE', 'OLDFILEUID:NONE',
    'NEWFILEUID:NONE', '', '<OFX>', '<BANKMSGSRSV1>', '<STMTTRNRS>', '<STMTRS>',
    '<CURDEF>BRL', '<BANKTRANLIST>', '<DTSTART>' + agora, '<DTEND>' + agora);

  for (const t of transacoes) {
    const data = soData(t.date);
    const valor = valorAssinado(t);
    if (data.length !== 8 || valor === null) continue;
    const desc = limpar(t.description || t.descriptionRaw || 'Sem descrição');
    const fitid = limpar(t.id, 60) || (data + '-' + valor);
    linhas.push(
      '<STMTTRN>',
      '<TRNTYPE>' + (valor < 0 ? 'DEBIT' : 'CREDIT'),
      '<DTPOSTED>' + data,
      '<TRNAMT>' + valor.toFixed(2),
      '<FITID>' + fitid,
      '<MEMO>' + (desc || 'Sem descrição'),
      '</STMTTRN>'
    );
    usadas++;
  }

  linhas.push('</BANKTRANLIST>', '</STMTRS>', '</STMTTRNRS>', '</BANKMSGSRSV1>', '</OFX>');
  return { ofx: linhas.join('\n'), usadas };
}

const nomeArquivo = (s) =>
  limpar(s, 60).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'conta';

/* ---------- principal ---------- */

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.ajuda) {
    console.log('node scripts/pluggy-extrato.js [--dias 90] [--saida extratos]');
    return;
  }

  const cfg = lerConfig();
  const desde = new Date(Date.now() - args.dias * 864e5).toISOString().slice(0, 10);
  const destino = path.resolve(ROOT, args.saida);
  fs.mkdirSync(destino, { recursive: true });

  console.log('Autenticando na Pluggy…');
  const apiKey = await autenticar(cfg.clientId, cfg.clientSecret);
  console.log('Autenticado. Buscando lançamentos desde ' + desde + '.\n');

  let arquivos = 0;

  for (const itemId of cfg.itemIds) {
    let item = null;
    try {
      item = await chamar(API + '/items/' + encodeURIComponent(itemId), apiKey);
    } catch (e) {
      console.error('Conexão ' + itemId + ': não consegui ler. ' + e.message + '\n');
      continue;
    }

    const banco = limpar(item.connector && item.connector.name) || itemId;
    console.log('— ' + banco);

    if (item.status && item.status !== 'UPDATED') {
      console.log('  atenção: status "' + limpar(item.status) + '"' +
        (item.executionStatus ? ' (' + limpar(item.executionStatus) + ')' : '') +
        ' — os dados podem estar desatualizados.');
    }
    if (item.consentExpiresAt) {
      const dias = Math.round((new Date(item.consentExpiresAt) - Date.now()) / 864e5);
      if (Number.isFinite(dias)) {
        console.log('  autorização expira em ' + dias + ' dia(s) (' +
          String(item.consentExpiresAt).slice(0, 10) + ').');
      }
    }

    let contas;
    try {
      const j = await chamar(API + '/accounts?itemId=' + encodeURIComponent(itemId), apiKey);
      contas = Array.isArray(j.results) ? j.results : [];
    } catch (e) {
      console.error('  não consegui listar as contas: ' + e.message + '\n');
      continue;
    }
    if (!contas.length) {
      console.log('  nenhuma conta nesta conexão.\n');
      continue;
    }

    for (const conta of contas) {
      const rotulo = limpar(conta.name || conta.type || conta.id);
      let txs;
      try {
        txs = await listarTransacoes(apiKey, conta.id, desde);
      } catch (e) {
        console.error('  ' + rotulo + ': falhou — ' + e.message);
        continue;
      }

      const { ofx, usadas } = montarOfx(conta, txs);
      if (!usadas) {
        console.log('  ' + rotulo + ': nenhum lançamento no período.');
        continue;
      }

      const arquivo = path.join(destino,
        nomeArquivo(banco) + '-' + nomeArquivo(rotulo) + '.ofx');
      fs.writeFileSync(arquivo, ofx, 'utf8');
      arquivos++;

      const saldo = Number(conta.balance);
      console.log('  ' + rotulo + ': ' + usadas + ' lançamento(s) → ' +
        path.relative(ROOT, arquivo) +
        (Number.isFinite(saldo) ? '  | saldo no banco: R$ ' + saldo.toFixed(2) : ''));
    }
    console.log('');
  }

  if (!arquivos) {
    console.log('Nenhum arquivo gerado.');
    return;
  }
  console.log(arquivos + ' arquivo(s) em ' + path.relative(ROOT, destino) + '/');
  console.log('\nNo app: Importar extrato → escolha a conta → selecione o .ofx.');
  console.log('Lançamentos que já entraram são detectados e ignorados.');
}

if (require.main === module) {
  main().catch((e) => {
    console.error('\nErro: ' + e.message);
    process.exit(1);
  });
}

// Exportados para teste.
module.exports = { montarOfx, valorAssinado, limpar, soData, nomeArquivo };
