#!/usr/bin/env node
/*
  Conecta UM banco e grava o itemId em pluggy.config.json.

  Rode uma vez por banco. A tela de autorização do Meu Pluggy trata uma
  conexão de cada vez: cada item corresponde a um banco, não a todos. Com
  quatro bancos conectados em meu.pluggy.ai, são quatro execuções deste
  script e quatro itemIds no arquivo de configuração.

  Uso:
    node scripts/pluggy-conectar.js

  O que acontece:
    1. cria um item do conector MeuPluggy (connectorId 200);
    2. imprime uma URL de autorização — abra no navegador e escolha o banco;
    3. espera a autorização e grava o itemId, sem apagar os que já existem.

  A URL expira em cerca de 4 minutos. Se estourar, rode de novo.
*/

'use strict';

const fs = require('fs');
const path = require('path');

const API = 'https://api.pluggy.ai';
const ROOT = path.join(__dirname, '..');
const DESTINO = path.join(ROOT, 'pluggy.config.json');
const CONECTOR_MEU_PLUGGY = 200;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- configuração ---------- */

function lerConfig() {
  if (!fs.existsSync(DESTINO)) {
    console.error(
      'Não achei pluggy.config.json. Rode antes:\n' +
      '  node scripts/configurar-pluggy.js\n'
    );
    process.exit(1);
  }
  let cfg;
  try {
    // replace(/^﻿/) remove o BOM que o Bloco de Notas grava.
    cfg = JSON.parse(fs.readFileSync(DESTINO, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    console.error('pluggy.config.json não é um JSON válido: ' + e.message);
    process.exit(1);
  }
  const faltando = ['clientId', 'clientSecret'].filter((k) => !cfg[k]);
  if (faltando.length) {
    console.error('Faltou preencher em pluggy.config.json: ' + faltando.join(', '));
    process.exit(1);
  }
  return cfg;
}

function gravarItemId(cfg, itemId) {
  const atuais = Array.isArray(cfg.itemIds) ? cfg.itemIds : [];
  if (atuais.includes(itemId)) return atuais;
  const novos = atuais.concat(itemId);
  // Reescreve o arquivo inteiro preservando as demais chaves.
  fs.writeFileSync(
    DESTINO,
    JSON.stringify({ ...cfg, itemIds: novos }, null, 2) + '\n',
    'utf8'
  );
  return novos;
}

/* ---------- API ---------- */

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

async function criarItem(apiKey) {
  // "parameters" é obrigatório mesmo o conector não tendo credenciais:
  // sem ele a API responde 400 PARAMETERS_NOT_PROVIDED.
  const res = await fetch(API + '/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ connectorId: CONECTOR_MEU_PLUGGY, parameters: {} }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.id) {
    throw new Error(
      'Não consegui criar a conexão (HTTP ' + res.status + ')' +
      (j.message ? ' — ' + j.message : '')
    );
  }
  return j.id;
}

async function lerItem(apiKey, itemId) {
  const res = await fetch(API + '/items/' + encodeURIComponent(itemId), {
    headers: { 'X-API-KEY': apiKey },
  });
  if (!res.ok) throw new Error('Não consegui ler a conexão (HTTP ' + res.status + ').');
  return res.json();
}

async function esperarUrl(apiKey, itemId) {
  for (let i = 0; i < 24; i++) {
    const item = await lerItem(apiKey, itemId);
    if (item.parameter && item.parameter.data) return item.parameter;
    if (item.status === 'UPDATED') return null; // já autorizado, sem precisar de URL
    await espera(2500);
  }
  throw new Error('A Pluggy não devolveu a URL de autorização a tempo.');
}

async function esperarAutorizacao(apiKey, itemId, expiraEm) {
  const limite = Date.parse(expiraEm);
  for (;;) {
    const item = await lerItem(apiKey, itemId);

    if (item.status === 'UPDATED') return item;

    if (item.executionStatus === 'USER_INPUT_TIMEOUT') {
      throw new Error(
        'A janela de autorização expirou antes de você concluir.\n' +
        'Rode o script de novo — leva poucos segundos para gerar outra URL.'
      );
    }
    if (item.error) {
      throw new Error(
        (item.error.message || 'a conexão falhou') +
        (item.error.code ? ' (' + item.error.code + ')' : '')
      );
    }
    if (Number.isFinite(limite) && Date.now() > limite + 30000) {
      throw new Error('A janela de autorização expirou. Rode o script de novo.');
    }
    await espera(3000);
  }
}

async function listarContas(apiKey, itemId) {
  const res = await fetch(API + '/accounts?itemId=' + encodeURIComponent(itemId), {
    headers: { 'X-API-KEY': apiKey },
  });
  if (!res.ok) return [];
  const j = await res.json().catch(() => ({}));
  return Array.isArray(j.results) ? j.results : [];
}

/* ---------- principal ---------- */

async function main() {
  const cfg = lerConfig();

  console.log('\nConectar um banco ao app');
  console.log('Cada execução conecta UM banco. Com quatro bancos, rode quatro vezes.\n');

  const apiKey = await autenticar(cfg.clientId, cfg.clientSecret);

  const itemId = await criarItem(apiKey);
  const parametro = await esperarUrl(apiKey, itemId);

  let item;
  if (!parametro) {
    item = await lerItem(apiKey, itemId);
  } else {
    const minutos = Math.max(
      1,
      Math.round((Date.parse(parametro.expiresAt) - Date.now()) / 60000)
    );
    console.log('Abra esta URL no navegador e escolha o banco que quer conectar:\n');
    console.log('  ' + parametro.data + '\n');
    console.log('Ela expira em cerca de ' + minutos + ' minuto(s).');
    console.log('Esperando você autorizar…\n');
    item = await esperarAutorizacao(apiKey, itemId, parametro.expiresAt);
  }

  const contas = await listarContas(apiKey, itemId);
  const ids = gravarItemId(cfg, itemId);

  console.log('Conectado.');
  if (contas.length) {
    console.log('\nContas encontradas:');
    for (const c of contas) {
      const saldo = Number(c.balance);
      console.log(
        '  ' + (c.name || c.type) +
        (Number.isFinite(saldo) ? '  — R$ ' + saldo.toFixed(2) : '') +
        (c.type === 'CREDIT' ? '   (cartão de crédito)' : '')
      );
    }
  } else {
    console.log('Nenhuma conta veio nesta conexão.');
  }

  if (item.consentExpiresAt) {
    console.log('\nAutorização válida até ' + String(item.consentExpiresAt).slice(0, 10) + '.');
  }

  console.log('\nitemId gravado: ' + itemId);
  console.log('Total em pluggy.config.json: ' + ids.length + ' banco(s).');
  console.log('\nFalta algum banco? Rode este script de novo.');
  console.log('Terminou? Rode:  node scripts/pluggy-extrato.js');
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('\nErro: ' + e.message);
    process.exit(1);
  });
