// O mestre monta as duas fases e joga; o jogador só acompanha.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, contaNova } from './apoio.js';

const FOTOS = process.env.FOTOS;
const TIPOS = { html: 'text/html', txt: 'text/plain', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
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
  await m.getByRole('dialog').waitFor({ state: 'detached' });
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
  // Dribles e roubos: na partida e no escudo, com desfazer.
  for (let i = 0; i < 4; i++) await botao(m, 'Drible de Bachira').click();
  await botao(m, 'Desfazer drible de Bachira').click();
  await botao(m, 'Roubo de Barou').click();
  for (let i = 0; i < 3; i++) await botao(m, 'Chute sem gol de Barou').click();
  await botao(m, 'Desfazer chute sem gol de Barou').click();
  await foto(m, 'p1-partida');
  await ir(m, 'escudo');
  await m.getByRole('heading', { name: 'Time Z 2 x 1 Time X' }).waitFor();
  assert.match(await botao(m, 'Drible de Bachira').innerText(), /3/);
  assert.match(await botao(m, 'Chute sem gol de Barou').innerText(), /2/); // só XP: os pontos dele seguem 7
  for (let i = 0; i < 4; i++) await botao(m, 'Roubo de Bachira').click();
  await gol(m, 'Barou');
  await m.getByRole('heading', { name: 'Time Z 2 x 2 Time X' }).waitFor();
  const linha = (nome) => m.getByRole('region', { name: 'Pontos da 1ª fase' }).getByRole('row', { name: new RegExp(nome) });
  assert.match(await linha('Bachira').innerText(), /na frente\s+7\s+0\s+1\s+3\s+4/);
  assert.match(await linha('Barou').innerText(), /na frente\s+7\s+2\s+0\s+0\s+1/);
  await foto(m, 'c1-escudo');
  await ir(m, 'partidas');
  await m.getByRole('link', { name: /Time Z/ }).first().click();
  await botao(m, 'Tirar o gol 4').click();
  await m.getByRole('heading', { name: 'Time Z 2, Time X 1' }).waitFor();
  await ir(m, 'partidas');
  await botao(m, 'Baixar imagem').waitFor();
  assert.equal(await baixar(m, 'arte-times', 'Tabela de times'), 'tabela-de-times.png');
  await foto(m, 'p2-partidas');
  await m.getByRole('link', { name: /Time Z/ }).first().click();
  await botao(m, 'Encerrar partida').click();
  await botao(m, 'Encerrar e criar a arte').click();
  assert.equal(await baixar(m, 'arte-resultado', 'Arte do resultado'), 'resultado.png');
  await foto(m, 'p3-encerrada');

  await ir(m, 'tabelas');
  await m.getByText('Faltam 9 jogos').waitFor();
  assert.match(await m.locator('table').first().locator('tbody tr').first().innerText(), /Time Z[\s\S]*3\s+1\s+1\s+0\s+0\s+2\s+1\s+1/);
  await m.getByText('Só você vê esta lista').waitFor();
  await foto(m, 'p4-primeira');

  // Jogos do grupo: 5 rodadas de 2, com folga. O que já foi jogado aparece, e a rodada cria só o que falta.
  await m.getByRole('link', { name: 'Ver os jogos, rodada por rodada' }).click();
  await m.getByText('1 de 10 feitos').waitFor();
  assert.equal(await m.locator('.rodadas > section').count(), 5);
  assert.equal(await m.getByText(/^Folga: Time/).count(), 5);
  assert.equal(await m.getByRole('button', { name: /^Criar partida Time/ }).count(), 9);
  const naRodada = await m.locator('.rodadas > .atual').getByRole('button', { name: /^Criar partida Time/ }).count();
  await foto(m, 'j1-jogos');
  await botao(m, 'Criar jogos da rodada 1').click();
  await botao(m, 'Criar jogos').click();
  await m.getByRole('dialog').waitFor({ state: 'detached' });
  await m.waitForFunction((n) => document.querySelectorAll('.rodadas div.jogo').length === n, 9 - naRodada);
  assert.equal(await m.getByRole('button', { name: /^Criar jogos da rodada/ }).count(), 0);
  const { data: criadas } = await mestre.sb.from('partidas').select('id').is('encerrada_em', null);
  assert.equal(criadas.length, naRodada);
  for (const { id } of criadas) await mestre.sb.from('partidas').delete().eq('id', id);
  await ir(m, 'tabelas');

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
  if (FOTOS) await m.locator('#painel-importantes section', { has: m.locator('.tabela-passe') }).screenshot({ path: `${FOTOS}/t1-passe.png` });

  // A jogadora vê tudo isso, menos o escudo e os botões, e o celular não rola para o lado.
  const j = await entrar(ana, { width: 390, height: 844 });
  const pedidos = [];
  j.on('request', (r) => pedidos.push(r.url()));
  await ir(j, 'tabelas');
  await j.getByText('Batalha de rivais').waitFor();
  assert.equal(await j.getByRole('tab', { name: 'Escudo do mestre' }).count(), 0);
  assert.equal(await botao(j, 'Criar time').count(), 0);
  await j.getByRole('radio', { name: '1ª fase' }).check();
  await j.getByText('1ª fase: grupos').waitFor();
  assert.equal(await j.getByText('Só você vê').count(), 0);
  await foto(j, 'p7-tabela-celular');
  await j.getByRole('tab', { name: 'Tabelas importantes' }).click();
  await j.getByRole('heading', { name: 'Dados e chance de passar' }).waitFor();
  // A tabela de passe vem primeiro e cabe no celular sem rolar para o lado.
  const passe = j.locator('.tabela-passe');
  assert.equal(await j.locator('#painel-importantes h2').first().innerText(), 'Tabela de passe');
  assert.deepEqual((await passe.locator('td b').allInnerTexts()).slice(0, 8), ['até 7', '8 a 16', '17 a 19', '20+', 'até 11', '12 a 19', '20 a 21', '22+']);
  assert.deepEqual((await passe.locator('td small').allInnerTexts()).slice(0, 6).map((t) => t.replace(/\s/g, ' ')), ['espirra 1d10 m', 'Domínio DT 11', 'Domínio DT 7', 'sem teste, +2', 'espirra 1d10+2 m', 'Domínio DT 13']);
  assert.ok(await passe.evaluate((t) => [t, ...t.querySelectorAll('td')].every((x) => x.scrollWidth <= x.clientWidth)));
  if (FOTOS) await passe.locator('xpath=..').screenshot({ path: `${FOTOS}/t2-passe-celular.png` });
  assert.equal(await j.locator('#painel-importantes').getByText(/\blances?\b/i).count(), 0);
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
  await j.getByText('1 de 10 feitos').waitFor();
  assert.equal(await j.getByRole('button', { name: /Criar/ }).count(), 0);
  assert.ok(await j.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await foto(j, 'j2-jogos-celular');
  await j.getByRole('link', { name: /Time Z/ }).first().click();
  await botao(j, 'Baixar imagem').waitFor();
  assert.equal(await botao(j, 'Reabrir partida').count(), 0);
  assert.ok(await j.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await foto(j, 'p8-partida-celular');
  // Os pontos nem chegam ao navegador da jogadora.
  assert.equal(await j.getByRole('button', { name: /Drible|Roubo|Chute/ }).count(), 0);
  assert.ok(pedidos.some((u) => u.includes('partidas')) && !pedidos.some((u) => /contagens|contar/.test(u)));

  // Os botões cabem no celular do mestre, com partida aberta.
  const mc = await entrar(mestre, { width: 390, height: 844 });
  await ir(mc, 'partidas');
  await mc.getByRole('link', { name: /Time Z/ }).first().click();
  await botao(mc, 'Reabrir partida').click();
  await botao(mc.getByRole('dialog'), 'Reabrir').click();
  await botao(mc, 'Gol de Barou').waitFor();
  await ir(mc, 'escudo');
  await botao(mc, 'Roubo de Barou').click();
  assert.ok(await mc.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Os botões de cada jogador ocupam no máximo duas linhas.
  assert.ok(await mc.evaluate(() => [...document.querySelectorAll('.contar')].every((x) => new Set([...x.children].map((b) => b.offsetTop)).size <= 2)));
  await foto(mc, 'c2-escudo-celular');
  assert.deepEqual(erros, []);
});

test('NPCs: aba do mestre e sorteio nos times das duas fases', async () => {
  const [mestre, ana] = await Promise.all(['mestre', 'ana'].map(contaNova));
  const { data: c } = await mestre.sb.from('campanhas').insert({ nome: 'Projeto Blue Lock' }).select('id').single();
  await ana.sb.rpc('entrar_na_campanha', { cod: (await mestre.sb.rpc('codigo_da_campanha', { cid: c.id })).data });
  await ana.sb.from('fichas').insert({ nome: 'Isagi', numero: 11, campanha_id: c.id });
  const npc = (nome, posicao, campanha_id = c.id) => ({ nome, anotacoes: `${posicao}: teste.`, campanha_id });
  const { error } = await mestre.sb.from('fichas').insert([
    ...['D1', 'D2', 'D3', 'D4'].map((n) => npc(n, 'Defensor')), npc('M1', 'Meio-campista'), npc('M2', 'Meio-campista'),
    ...['A1', 'A2', 'A3', 'A4', 'A5'].map((n) => npc(n, 'Atacante')), npc('A6', 'Atacante', null),
  ]);
  assert.equal(error, null);
  const m = await entrar(mestre, { width: 1200, height: 800 });
  const times = async (fase) => (await mestre.sb.from('times').select().eq('campanha_id', c.id).eq('fase', fase).order('nome')).data;

  // Os que já estavam na campanha aparecem sozinhos; o que estava só na conta é trazido.
  await m.goto(`${base}#/campanha/${c.id}/elenco`);
  await m.getByRole('link', { name: /Isagi/ }).waitFor();
  assert.equal(await m.locator('#painel-elenco').getByRole('link', { name: /D1/ }).count(), 0);
  await m.getByRole('tab', { name: 'NPCs' }).click();
  await m.getByRole('link', { name: /D1.*Defensor/ }).waitFor();
  assert.equal(await m.locator('#painel-npcs').getByRole('link', { name: /Isagi/ }).count(), 0);
  await botao(m, 'Trazer minhas fichas').click();
  await m.getByRole('dialog').getByLabel('A6').check(); // só na janela: o nome sorteado da conta pode conter "a6"
  await botao(m, 'Colocar na campanha').click();
  await m.getByRole('link', { name: /A6.*Atacante/ }).waitFor();
  await foto(m, 'n1-npcs');

  // 1ª fase: o grupo nasce com 4 times e 3 NPCs em cada um, com um defensor por time.
  await m.getByRole('tab', { name: 'Classificação' }).click();
  await botao(m, 'Criar grupo').click();
  await m.getByRole('textbox', { name: 'Times' }).fill('Time V\nTime W\nTime X\nTime Z');
  await botao(m.getByRole('dialog'), 'Criar grupo').click();
  await m.getByRole('heading', { name: 'Sortear NPCs no Grupo 1' }).waitFor();
  await foto(m, 'n2-sortear');
  await botao(m, 'Sortear').click();
  await m.getByRole('heading', { name: 'Conferir os times' }).waitFor();
  await foto(m, 'n3-conferir');
  assert.ok((await times(1)).every((t) => !t.jogadores.length)); // só grava ao salvar
  await botao(m, 'Sortear de novo').click();
  await botao(m, 'Salvar times').click();
  await m.getByRole('dialog').waitFor({ state: 'detached' });
  let salvos = await times(1);
  assert.deepEqual(salvos.map((t) => t.jogadores.length), [3, 3, 3, 3]);
  assert.ok(salvos.every((t) => t.jogadores.filter((j) => j.nome.startsWith('D')).length === 1));
  assert.deepEqual(Object.keys(salvos[0].jogadores[0]).sort(), ['ficha', 'id', 'nome', 'numero']);

  // Sortear de novo só um deles, e trocar à mão: ele sai do time antigo e entra no escolhido.
  await botao(m, 'Sortear NPCs no Grupo 1').click();
  await m.getByRole('dialog').getByLabel(/^D1/).check();
  await botao(m, 'Sortear').click();
  await m.getByLabel('Time de D1').selectOption({ label: 'Time Z' });
  await botao(m, 'Salvar times').click();
  await m.getByRole('dialog').waitFor({ state: 'detached' });
  salvos = await times(1);
  assert.equal(salvos.flatMap((t) => t.jogadores).length, 12);
  assert.ok(salvos.find((t) => t.nome === 'Time Z').jogadores.some((j) => j.nome === 'D1'));

  // 2ª fase: cria os times já sorteados, de 3 em 3.
  await m.getByRole('radio', { name: '2ª fase' }).check();
  await botao(m, 'Sortear times de NPCs').click();
  assert.equal(await m.getByLabel('Quantos times').inputValue(), '4');
  await m.getByLabel('Quantos times').fill('7');
  await botao(m, 'Sortear').click();
  await m.getByText('escolha de 14 a 35 NPCs').waitFor();
  await m.getByLabel('Quantos times').fill('4');
  await botao(m, 'Sortear').click();
  await botao(m, 'Salvar times').click();
  await m.getByRole('dialog').waitFor({ state: 'detached' });
  assert.deepEqual((await times(2)).map((t) => [t.nome, t.jogadores.length]), [['Time A', 3], ['Time B', 3], ['Time C', 3], ['Time D', 3]]);
  await botao(m, 'Sortear times de NPCs').click();
  await m.getByText('Faltam NPCs livres.').waitFor();
  await foto(m, 'n4-segunda');

  // A jogadora não vê a aba nem os botões.
  const j = await entrar(ana, { width: 390, height: 844 });
  await j.goto(`${base}#/campanha/${c.id}/tabelas`);
  await j.getByText('Batalha de rivais').waitFor();
  assert.equal(await j.getByRole('tab', { name: 'NPCs' }).count(), 0);
  assert.equal(await j.getByRole('button', { name: /Sortear/ }).count(), 0);

  // No celular do mestre, a janela de conferir cabe na tela.
  const mc = await entrar(mestre, { width: 390, height: 844 });
  await mc.goto(`${base}#/campanha/${c.id}/tabelas`);
  await mc.getByRole('radio', { name: '1ª fase' }).check();
  await botao(mc, 'Sortear NPCs no Grupo 1').click();
  await botao(mc, 'Marcar ou desmarcar todos').click();
  await botao(mc, 'Sortear').click();
  await mc.getByRole('heading', { name: 'Conferir os times' }).waitFor();
  assert.ok(await mc.evaluate(() => { const d = document.querySelector('dialog[open]'); return d.scrollWidth <= d.clientWidth; }));
  await foto(mc, 'n5-conferir-celular');
  assert.deepEqual(erros, []);
});
