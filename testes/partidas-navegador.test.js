// O mestre monta as duas fases e joga; o jogador só acompanha.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, contaNova } from './apoio.js';

const FOTOS = process.env.FOTOS;
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
let servidor, base, navegador;
const erros = [];

before(async () => {
  const csp = (await readFile('netlify.toml', 'utf8')).match(/Content-Security-Policy = "(.+)"/)[1].replace("connect-src 'self'", `connect-src 'self' ${URL_LOCAL}`);
  servidor = createServer(async (req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    try {
      const corpo = nome === '/config.js' ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}` : await readFile(`site${nome}`);
      res.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()], 'Content-Security-Policy': csp }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.close(); });

const botao = (p, name) => p.getByRole('button', { name, exact: true });
const foto = (p, nome) => FOTOS && p.screenshot({ path: `${FOTOS}/${nome}.png`, fullPage: true });
async function entrar(conta, tamanho) {
  const p = await (await navegador.newContext({ viewport: tamanho, acceptDownloads: true })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erros.push(`${m.text()} ${m.location().url}`); });
  await p.goto(base);
  await p.getByLabel('Usuário').fill(conta.usuario);
  await p.getByLabel('Senha').fill('senha123');
  await botao(p, 'Entrar').click();
  await p.getByRole('heading', { name: 'Campanhas' }).waitFor();
  return p;
}
async function gol(p, autor, assistencia = 'Ninguém') {
  await botao(p, `Gol de ${autor}`).click();
  await botao(p.getByRole('dialog'), assistencia).click();
  await p.getByRole('dialog').waitFor({ state: 'detached' });
}
async function baixar(p, nome, titulo) {
  const secao = p.locator('section', { has: p.getByRole('heading', { name: titulo }) });
  const [arquivo] = await Promise.all([p.waitForEvent('download'), botao(secao, 'Baixar imagem').click()]);
  if (FOTOS) await arquivo.saveAs(`${FOTOS}/${nome}.png`);
  return arquivo.suggestedFilename();
}
async function novoTime(p, nome, npcs, marcar = []) {
  await botao(p, 'Criar time').click();
  const d = p.getByRole('dialog');
  await d.getByLabel('Nome do time').fill(nome);
  for (const j of marcar) await d.getByLabel(j).check();
  await d.getByLabel('Personagens sem ficha').fill(npcs);
  await botao(d, 'Criar time').click();
  await d.waitFor({ state: 'detached' });
}
async function criarPartida(p, a, b) {
  await botao(p, 'Criar partida').click();
  const d = p.getByRole('dialog');
  await d.getByLabel('Time', { exact: true }).selectOption({ label: a });
  await d.getByLabel('Rival').selectOption({ label: b });
  await botao(d, 'Escolher jogadores').click();
  await botao(p, 'Começar partida').click();
  await botao(p, 'Encerrar partida').waitFor();
}

test('duas fases, da criação dos times até as artes', async () => {
  const [mestre, ana] = await Promise.all(['mestre', 'ana'].map(contaNova));
  const { data: c } = await mestre.sb.from('campanhas').insert({ nome: 'Projeto Blue Lock' }).select('id').single();
  await ana.sb.rpc('entrar_na_campanha', { cod: (await mestre.sb.rpc('codigo_da_campanha', { cid: c.id })).data });
  await ana.sb.from('fichas').insert({ nome: 'Isagi', numero: 11, campanha_id: c.id });
  const m = await entrar(mestre, { width: 1200, height: 800 });
  const ir = async (p, aba) => { await p.goto(`${base}#/campanha/${c.id}/${aba}`); };

  // 1ª fase: o grupo já vem com os times do anime.
  await ir(m, 'partidas');
  await m.getByText('Primeiro monte os times').waitFor();
  await m.getByRole('tab', { name: 'Classificação' }).click();
  await botao(m, 'Criar grupo').click();
  await botao(m.getByRole('dialog'), 'Criar grupo').click();
  await botao(m, 'Editar Time Z').click();
  await m.getByLabel('11 Isagi').check();
  await m.getByLabel('Personagens sem ficha').fill('8 Bachira\nKunigami');
  await botao(m, 'Salvar time').click();
  await botao(m, 'Editar Time X').click();
  assert.equal(await m.getByLabel('11 Isagi').count(), 0); // já está no Time Z
  await m.getByLabel('Personagens sem ficha').fill('10 Barou');
  await botao(m, 'Salvar time').click();
  await m.getByText('Faltam 10 jogos').waitFor();

  // Criar na Classificação atualiza a aba Partidas sem recarregar.
  await m.getByRole('tab', { name: 'Partidas' }).click();
  await criarPartida(m, 'Time Z (Grupo 1)', 'Time X (Grupo 1)');
  await gol(m, 'Barou');
  await gol(m, 'Isagi', '8 Bachira');
  await gol(m, 'Isagi');
  await gol(m, 'Barou');
  await botao(m, 'Tirar o gol 4').click();
  await m.getByRole('heading', { name: 'Time Z 2, Time X 1' }).waitFor();
  await foto(m, 'p1-partida');
  await ir(m, 'partidas');
  await botao(m, 'Baixar imagem').waitFor();
  assert.equal(await baixar(m, 'arte-times', 'Tabela de times'), 'tabela-de-times.png');
  await foto(m, 'p2-partidas');
  await m.getByRole('link', { name: /Time Z/ }).click();
  await botao(m, 'Encerrar partida').click();
  await botao(m, 'Encerrar e criar a arte').click();
  assert.equal(await baixar(m, 'arte-resultado', 'Arte do resultado'), 'resultado.png');
  await foto(m, 'p3-encerrada');

  await ir(m, 'tabelas');
  await m.getByText('Faltam 9 jogos').waitFor();
  assert.match(await m.locator('table').first().locator('tbody tr').first().innerText(), /Time Z[\s\S]*3\s+1\s+1\s+0\s+0\s+2\s+1\s+1/);
  await foto(m, 'p4-primeira');

  // 2ª fase: prova, times, partida e jogador roubado.
  await m.getByRole('radio', { name: '2ª fase' }).check();
  await botao(m, 'Colocar jogadores').click();
  await m.getByLabel('11 Isagi').check();
  await botao(m, 'Colocar na prova').click();
  await botao(m, 'Resultado de Isagi').click();
  await m.getByLabel('Gols').fill('100');
  await m.getByLabel('Minuto em que parou').fill('61');
  await botao(m, 'Salvar resultado').click();
  await novoTime(m, 'Time Branco', 'Nagi', ['11 Isagi', '8 Bachira']);
  await novoTime(m, 'Time Vermelho', 'Rin\nAryu\nTokimitsu');
  await m.getByRole('tab', { name: 'Partidas' }).click();
  await criarPartida(m, 'Time Branco (3 jogadores)', 'Time Vermelho (3 jogadores)');
  await botao(m, 'Encerrar partida').click();
  await m.getByText('Na 2ª fase não há empate.').waitFor();
  for (let i = 0; i < 5; i++) await gol(m, 'Rin', i ? 'Aryu' : undefined);
  await botao(m, 'Encerrar partida').click();
  await m.getByRole('radio', { name: '8 Bachira' }).check();
  await botao(m, 'Encerrar e criar a arte').click();
  await m.getByText('Time Vermelho levou Bachira.').waitFor();
  assert.equal(await baixar(m, 'arte-resultado-2', 'Arte do resultado'), 'resultado.png');
  assert.equal(await baixar(m, 'arte-classificacao', 'Arte da classificação'), 'classificacao-rodada-1.png');
  await ir(m, 'tabelas');
  const etapa = (nome) => m.locator('.etapas > li', { hasText: nome });
  await etapa('4 contra 4').getByText('Bachira').waitFor();
  assert.equal(await etapa('2 contra 2').getByText('Isagi').count(), 1);
  await foto(m, 'p5-segunda');

  // Escudo: rola, sorteia e guarda as notas.
  await m.getByRole('tab', { name: 'Escudo do mestre' }).click();
  await botao(m, 'Sortear e defender').click();
  await botao(m, 'Rolar').click();
  await m.getByText(/^Goleiro [1-5]/).waitFor();
  await m.getByLabel('Só você lê').fill('Rin vai sair do time.');
  await m.getByText('Salvo', { exact: true }).waitFor();
  await foto(m, 'p6-escudo');
  await m.reload();
  assert.equal(await m.getByLabel('Só você lê').inputValue(), 'Rin vai sair do time.');

  await m.getByRole('tab', { name: 'Tabelas importantes' }).click();
  await foto(m, 'p10-importantes');

  // A jogadora vê tudo isso, menos o escudo e os botões, e o celular não rola para o lado.
  const j = await entrar(ana, { width: 390, height: 844 });
  await ir(j, 'tabelas');
  await j.getByText('Batalha de rivais').waitFor();
  assert.equal(await j.getByRole('tab', { name: 'Escudo do mestre' }).count(), 0);
  assert.equal(await botao(j, 'Criar time').count(), 0);
  await j.getByRole('radio', { name: '1ª fase' }).check();
  await j.getByText('1ª fase: grupos').waitFor();
  await foto(j, 'p7-tabela-celular');
  await j.getByRole('tab', { name: 'Tabelas importantes' }).click();
  await j.getByRole('heading', { name: 'Dados e chance de passar' }).waitFor();
  await j.getByText('Com 27 ou mais').waitFor();
  await botao(j, 'Ações livres').click();
  await j.waitForFunction(() => {
    const titulo = [...document.querySelectorAll('#painel-importantes h2')].find((x) => x.textContent === 'Ações livres').getBoundingClientRect();
    return titulo.top >= document.querySelector('.fixa').getBoundingClientRect().bottom - 1 && titulo.top < innerHeight / 2;
  });
  assert.equal(await j.locator('#painel-importantes').getByText(/\dd20 \+ \d/).count(), 0);
  assert.equal(await j.locator('#painel-importantes').getByRole('row', { name: '4 a 6 11 m 7,5 m à frente, 16 m para cada lado' }).count(), 1);
  assert.ok(await j.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Nenhuma tabela de frases fica cortada no celular.
  assert.equal(await j.evaluate(() => [...document.querySelectorAll('#painel-importantes .rolar:has(.texto)')].filter((x) => x.scrollWidth > x.clientWidth).length), 0);
  await foto(j, 'p9-importantes-celular');
  await ir(j, 'partidas');
  await j.getByRole('link', { name: /Time Z/ }).click();
  await botao(j, 'Baixar imagem').waitFor();
  assert.equal(await botao(j, 'Reabrir partida').count(), 0);
  assert.ok(await j.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await foto(j, 'p8-partida-celular');
  assert.deepEqual(erros, []);
});
