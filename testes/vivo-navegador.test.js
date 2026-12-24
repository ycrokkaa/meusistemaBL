// O que os outros mudam aparece sem recarregar, e a versão nova do site entra sozinha.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, contaNova } from './apoio.js';

const TIPOS = { html: 'text/html', txt: 'text/plain', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
let servidor, base, navegador;
let versao = 'um';
const erros = [];

before(async () => {
  servidor = createServer(async (req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    try {
      let corpo = nome === '/config.js' ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}`
        : nome === '/versao.txt' ? versao : await readFile(`site${nome}`);
      if (nome === '/js/vivo.js') corpo = String(corpo).replace('ritmo = 60000', 'ritmo = 500');
      res.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()] }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.close(); });

async function entrar(conta, rota) {
  const p = await (await navegador.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base);
  await p.getByLabel('Usuário').fill(conta.usuario);
  await p.getByLabel('Senha').fill('senha123');
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  await p.getByRole('heading', { name: 'Campanhas' }).waitFor();
  await p.goto(`${base}#/${rota}`);
  await p.evaluate(() => { window.semRecarregar = true; });
  return p;
}
const ok = ({ data, error }) => { assert.equal(error, null); return data; };
const botao = (p, name) => p.getByRole('button', { name, exact: true });
async function mesa() {
  const [mestre, ana] = await Promise.all(['mestre', 'ana'].map(contaNova));
  const c = ok(await mestre.sb.from('campanhas').insert({ nome: 'Projeto Blue Lock' }).select('id').single());
  ok(await ana.sb.rpc('entrar_na_campanha', { cod: ok(await mestre.sb.rpc('codigo_da_campanha', { cid: c.id })) }));
  const criar = async (p, dados) => ok(await p.sb.from('fichas').insert({ campanha_id: c.id, ...dados }).select('id').single()).id;
  return { mestre, ana, c, criar };
}

test('ficha: um vê o que o outro muda, e mudanças ao mesmo tempo se juntam', async () => {
  const { mestre, ana, criar } = await mesa();
  const id = await criar(ana, { nome: 'Isagi', numero: 11, dados: { folego: { atual: 14, max: 16 } } });
  const [a, m] = await Promise.all([entrar(ana, `ficha/${id}/atributos`), entrar(mestre, `ficha/${id}/atributos`)]);
  const folego = (p) => p.getByLabel('Fôlego atual');

  // A Ana está com o cursor na Potência, sem digitar: recebe a mudança e continua no mesmo campo.
  await a.getByLabel('Potência', { exact: true }).focus();
  await folego(m).fill('9');
  await a.waitForFunction(() => document.querySelector('[aria-label="Fôlego atual"]').value === '9');
  assert.equal(await a.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Potência');
  assert.ok(await a.getByLabel('Potência', { exact: true }).isVisible());

  // Cada um muda uma coisa no mesmo instante: ficam as duas.
  await Promise.all([a.getByLabel('Potência', { exact: true }).fill('5'), folego(m).fill('3')]);
  for (const p of [a, m]) {
    await p.waitForFunction(() => document.querySelector('[aria-label="Fôlego atual"]').value === '3'
      && document.querySelector('[aria-label="Potência"]').value === '5' && document.querySelector('.estado').textContent === 'Salvo');
  }

  // Com uma janela aberta, a tela espera ela fechar.
  await a.getByRole('tab', { name: 'Habilidades' }).click();
  await botao(a, 'Escolher classe').click();
  await folego(m).fill('8');
  await a.waitForTimeout(4500);
  assert.equal(await a.getByRole('dialog').count(), 1);
  assert.equal(await folego(a).inputValue(), '3');
  await botao(a, 'Cancelar').click();
  await a.waitForFunction(() => document.querySelector('[aria-label="Fôlego atual"]').value === '8');
  assert.deepEqual(await Promise.all([a, m].map((p) => p.evaluate(() => window.semRecarregar))), [true, true]);
});

test('campanha: fichas, classes, partida e placar chegam sozinhos, e o jogador não recebe o que é do mestre', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const [m, a] = await Promise.all([entrar(mestre, `campanha/${c.id}`), entrar(ana, `campanha/${c.id}/classes`)]);
  await a.getByText('Nenhum jogador escolheu classe ainda.').waitFor();
  const deAna = await criar(ana, { nome: 'Isagi', numero: 11, dados: { classe: 'Doberman', classeSlug: '20-doberman' } });
  await m.getByRole('link', { name: /Isagi/ }).waitFor();
  await a.getByRole('heading', { name: 'Doberman' }).waitFor();

  const marca = async () => ok(await ana.sb.rpc('novidades', { cid: c.id }));
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'Grupo 1', nome: `Time ${n}`, jogadores: [{ id: n === 'Z' ? deAna : 'x1', nome: n === 'Z' ? 'Isagi' : 'Barou' }] }))).select('id,nome,jogadores'));
  const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: times[0], b: times[1], gols: [], roubado: null } }).select('id').single()).id;
  await a.getByRole('tab', { name: 'Partidas' }).click();
  await m.goto(`${base}#/partida/${p}`);
  await botao(m, 'Gol de Isagi').click();
  await botao(m.getByRole('dialog'), 'Ninguém').click();
  await a.locator('#painel-partidas').getByText(/1\s*x\s*0/).first().waitFor();

  // NPC, drible e roubo não mexem em nada para a Ana. Para o mestre, sim.
  const antes = await marca();
  const doMestre = ok(await mestre.sb.rpc('novidades', { cid: c.id }));
  const npc = await criar(mestre, { nome: 'Goro', numero: 5, dados: { classe: 'The Dancer', classeSlug: 'x' } });
  ok(await mestre.sb.rpc('contar', { pid: p, jid: deAna, mais_dribles: 1, mais_roubos: 1 }));
  assert.equal(await marca(), antes);
  assert.notEqual(ok(await mestre.sb.rpc('novidades', { cid: c.id })), doMestre);
  await botao(m, 'Drible de Isagi').getByText('1').waitFor();
  ok(await mestre.sb.from('fichas').delete().eq('id', npc));

  // Cliques seguidos no contador não se perdem com a tela se refazendo.
  for (let i = 0; i < 12; i++) { await botao(m, 'Drible de Isagi').click(); await m.waitForTimeout(300); }
  await m.waitForTimeout(3500);
  assert.equal(await botao(m, 'Drible de Isagi').locator('b').textContent(), '13');
  assert.equal(ok(await mestre.sb.from('contagens').select('dribles').eq('partida_id', p).single()).dribles, 13);

  // Quem é de fora não recebe a marca de uma campanha alheia.
  const fora = await contaNova('fora');
  const nada = ok(await fora.sb.rpc('novidades', { cid: c.id }));
  ok(await mestre.sb.from('campanhas').update({ nome: 'Fase 2' }).eq('id', c.id));
  assert.equal(ok(await fora.sb.rpc('novidades', { cid: c.id })), nada);
  await a.getByRole('heading', { name: 'Fase 2' }).waitFor();
  assert.ok(await a.locator('#painel-partidas').isVisible());
  assert.equal(await a.evaluate(() => window.semRecarregar), true);
});

test('versão nova: entra sozinha, mas espera quem está escrevendo ou com janela aberta', async () => {
  const { ana } = await mesa();
  const a = await entrar(ana, '');
  const recarregou = () => a.evaluate(() => !window.semRecarregar);
  await a.waitForTimeout(700);
  await botao(a, 'Criar ficha').click();
  await a.getByLabel('Nome do personagem').fill('Isagi');
  versao = 'dois';
  await a.waitForTimeout(6500);
  assert.equal(await recarregou(), false);
  assert.equal(await a.getByLabel('Nome do personagem').inputValue(), 'Isagi');
  await botao(a, 'Cancelar').click();
  await a.getByText('O site foi atualizado.').waitFor();
  assert.equal(await recarregou(), true);
  assert.deepEqual(erros, []);
});
