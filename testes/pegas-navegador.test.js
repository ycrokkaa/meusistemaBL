// Aba Classes e a trava de camisa e classe repetidas entre jogadores.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, contaNova } from './apoio.js';

const FOTOS = process.env.FOTOS;
const TIPOS = { html: 'text/html', txt: 'text/plain', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
let servidor, base, navegador;

before(async () => {
  servidor = createServer(async (req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    try {
      const corpo = nome === '/config.js' ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}` : await readFile(`site${nome}`);
      res.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()] }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.close(); });

async function abrir(conta, campanha, viewport) {
  const p = await (await navegador.newContext({ viewport })).newPage();
  p.setDefaultTimeout(8000);
  await p.goto(base);
  await p.getByLabel('Usuário').fill(conta.usuario);
  await p.getByLabel('Senha').fill('senha123');
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  await p.getByRole('heading', { name: 'Campanhas' }).waitFor();
  await p.goto(`${base}#/campanha/${campanha}`);
  await p.getByRole('tab', { name: 'Classes', exact: true }).click();
  await p.getByRole('heading', { name: 'Classes já pegas' }).waitFor();
  if (FOTOS) {
    await p.evaluate(() => Promise.all([...document.querySelectorAll('.pegas img')].map((i) => { i.loading = 'eager'; return i.decode(); })));
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${FOTOS}/pegas-${conta.usuario.split('_')[0]}.png`, fullPage: true });
  }
  return p.locator('#painel-classes');
}

test('classes já pegas, para o mestre e para o jogador', async () => {
  const [mestre, ana, bia] = await Promise.all(['mestre', 'ana', 'bia'].map(contaNova));
  const classes = JSON.parse(await readFile('site/classes/classes.json', 'utf8'));
  const dados = (nome) => { const c = classes.find((x) => x.nome === nome); return { classe: c.nome, classeSlug: c.slug }; };
  const { data: c } = await mestre.sb.from('campanhas').insert({ nome: 'Projeto Blue Lock' }).select('id').single();
  const { data: cod } = await mestre.sb.rpc('codigo_da_campanha', { cid: c.id });
  for (const j of [ana, bia]) await j.sb.rpc('entrar_na_campanha', { cod });
  const criar = async (p, nome, classe, numero) => {
    const { data, error } = await p.sb.from('fichas').insert({ nome, numero, campanha_id: c.id, dados: dados(classe) }).select('id').single();
    assert.equal(error, null);
    return data.id;
  };
  await criar(ana, 'Isagi', 'Doberman', 11);
  const daBia = await criar(bia, 'Bachira', 'The Dancer', 8);
  await criar(mestre, 'Goro', 'Doberman', 11);
  await criar(mestre, 'Sota', 'A Perseguidora', 4);

  const titulos = (painel) => painel.getByRole('heading', { level: 3 }).allInnerTexts();
  const doMestre = await abrir(mestre, c.id, { width: 1280, height: 900 });
  const vistos = await titulos(doMestre);
  assert.deepEqual([vistos.slice(0, 2).sort(), vistos[2]], [['Doberman', 'The Dancer'], 'A Perseguidora']);
  const doberman = doMestre.locator('li', { hasText: 'Doberman' });
  await doberman.getByText(`${ana.usuario}: Isagi`).waitFor();
  await doberman.getByText('NPC: Goro').waitFor();
  await doMestre.getByText(`2 de ${classes.length} pegas`).waitFor();

  const daAna = await abrir(ana, c.id, { width: 390, height: 844 });
  assert.deepEqual((await titulos(daAna)).sort(), ['Doberman', 'The Dancer']);
  // Recarregando, a ordem muda: ela não diz de quem é cada classe.
  const ordens = new Set();
  for (let i = 0; i < 25 && ordens.size < 2; i++) {
    await daAna.page().reload();
    await daAna.getByText('Sua: Isagi').waitFor();
    ordens.add((await titulos(daAna)).join());
  }
  assert.equal(ordens.size, 2);
  await daAna.getByText('Sua: Isagi').waitFor();
  assert.equal(await daAna.getByText(/NPC|Goro|Sota|Perseguidora|Bachira/).count(), 0);
  assert.ok(await daAna.page().evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // A Bia tenta a camisa da Ana: o número fica preso, o resto salva, e outro número resolve.
  const b = (await abrir(bia, c.id, { width: 1280, height: 900 })).page();
  await b.goto(`${base}#/ficha/${daBia}`);
  await b.getByLabel('Número', { exact: true }).fill('11');
  await b.getByText('A camisa 11 já está em outra ficha desta campanha.').waitFor();
  await b.getByLabel('Nome do personagem').fill('Bachira Meguru');
  const noBanco = async () => (await bia.sb.from('fichas').select('nome,numero').eq('id', daBia).single()).data;
  for (let i = 0; i < 50 && (await noBanco()).nome !== 'Bachira Meguru'; i++) await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(await noBanco(), { nome: 'Bachira Meguru', numero: 8 });
  await b.getByLabel('Número', { exact: true }).fill('9');
  await b.locator('.estado', { hasText: /^Salvo$/ }).waitFor();
  assert.equal((await noBanco()).numero, 9);
  // A classe da Ana aparece travada; a que só NPC usa, não.
  await b.getByRole('tab', { name: 'Habilidades' }).click();
  await b.getByRole('button', { name: 'Trocar classe' }).click();
  const janela = b.getByRole('dialog');
  assert.equal(await janela.getByRole('radio', { name: 'Doberman, já pega' }).isDisabled(), true);
  assert.equal(await janela.getByRole('radio', { name: 'A Perseguidora', exact: true }).isDisabled(), false);
  if (FOTOS) { await janela.getByPlaceholder(/Buscar/).fill('do'); await b.waitForTimeout(500); await b.screenshot({ path: `${FOTOS}/pegas-escolha.png` }); }

  // O mestre pode repetir na ficha da Bia, e fica sabendo.
  const m = doMestre.page();
  await m.goto(`${base}#/ficha/${daBia}`);
  await m.getByLabel('Número', { exact: true }).fill('11');
  await m.getByText('Salvo, mas a camisa 11 já está com outro jogador da campanha.').waitFor();
  assert.equal((await noBanco()).numero, 11);
});
