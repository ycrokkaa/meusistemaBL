// O que os outros mudam aparece sem recarregar, e a versão nova do site entra sozinha.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, cliente, contaNova, peloPainel } from './apoio.js';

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

test('nível: encerrar a partida dá XP, o mestre soma por fora, a ficha aberta sobe de nível e libera uma habilidade', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const id = await criar(ana, { nome: 'Isagi', numero: 11 });
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: { nome: 'Z', jogadores: [{ id, nome: 'Isagi' }] }, b: { nome: 'X', jogadores: [] }, gols: Array(3).fill({ lado: 'a', autor: id }) } }).select('id').single()).id;
  ok(await mestre.sb.rpc('contar', { pid: p, jid: id, mais_dribles: 3, mais_roubos: 1, mais_chutes: 2 }));
  const [a, m] = await Promise.all([entrar(ana, `ficha/${id}`), entrar(mestre, `ficha/${id}`)]);
  await a.getByText('0 de 15 XP, faltam 15 para o nível 2.').waitFor();
  assert.equal(await a.getByLabel('XP dado pelo mestre').count(), 0);
  ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', p));
  assert.equal(ok(await mestre.sb.from('fichas').select('feitos').eq('id', id).single()).feitos.partidas, 1); // o banco segue contando, para as cópias
  await a.getByText('14 de 15 XP, falta 1 para o nível 2.').waitFor();
  assert.equal(await a.getByText('Nas partidas encerradas').count(), 0);
  await m.getByText('gols 3, chutes sem gol 2, assistências 0, roubos 1, dribles 3').waitFor();
  await m.getByLabel('XP dado pelo mestre').fill('2');
  await a.getByRole('heading', { name: 'Nível 2', exact: true }).waitFor();
  await a.getByText('1 de 20 XP').waitFor();
  if (process.env.FOTOS) for (const [p2, n] of [[a, 'nivel-jogador'], [m, 'nivel-mestre']]) await p2.screenshot({ path: `${process.env.FOTOS}/${n}.png`, fullPage: true });
  await a.getByRole('tab', { name: 'Habilidades' }).click();
  await a.getByText('0 de 1 do nível.').waitFor();
  // Salvar a ficha pela jogadora não esbarra na trava do XP.
  await a.getByLabel('Fôlego atual').fill('7');
  await a.waitForFunction(() => document.querySelector('.estado').textContent === 'Salvo');
  assert.equal(ok(await ana.sb.from('fichas').select('dados').eq('id', id).single()).dados.xpDoMestre, 2);
  await m.goto(`${base}#/campanha/${c.id}`);
  await m.getByText(/nível 2/).waitFor();
});

test('fratura: rola na ficha depois do gasto, vale até as partidas acabarem, e só o mestre tira antes', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const id = await criar(ana, { nome: 'Isagi', numero: 11, dados: { folego: { atual: 1, max: 14 } } });
  const a = await entrar(ana, `ficha/${id}`);
  const m = await entrar(mestre, `ficha/${id}`);
  const rolar = botao(a, 'Rolar fratura');
  assert.equal(await rolar.isVisible(), false);
  await a.getByLabel('Fôlego atual').fill('-13');
  await a.getByText('Risco de fratura: role 1d20, fratura com 16 ou menos.').waitFor();
  await a.evaluate(() => { const v = [2, 1]; crypto.getRandomValues = (x) => { x[0] = v.shift() - 1; return x; }; });
  await rolar.click();
  const fratura = (p, texto) => p.getByText(texto).waitFor();
  await fratura(a, /1d20 deu 2, e fraturava com 16 ou menos\. Fratura baixa: −1 dado e −3 em tudo, no resto desta partida e em mais 1 partida\./);
  assert.equal(await rolar.isVisible(), false);
  assert.equal(await botao(a, 'Tirar fratura').isVisible(), false);
  await a.getByLabel('Fôlego atual').fill('14');
  await fratura(m, /^Fratura baixa/);
  if (process.env.FOTOS) await m.screenshot({ path: `${process.env.FOTOS}/ficha-fratura.png` });
  // Duas partidas encerradas: a em que quebrou e a do castigo.
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const jogar = async () => {
    const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
      dados: { a: { nome: 'Z', jogadores: [{ id, nome: 'Isagi' }] }, b: { nome: 'X', jogadores: [] }, gols: [] } }).select('id').single()).id;
    ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', p));
  };
  await jogar();
  await fratura(a, 'Fratura baixa: −1 dado e −3 em tudo, por mais 1 partida.');
  await jogar();
  await a.getByText(/^Fratura baixa/).waitFor({ state: 'hidden' });
  // Uma nova, tirada pelo mestre.
  const { dados } = ok(await ana.sb.from('fichas').select('dados').eq('id', id).single());
  ok(await ana.sb.from('fichas').update({ dados: { ...dados, folego: { ...dados.folego, fratura: { grau: 2, partida: 2 } } } }).eq('id', id));
  await fratura(m, /^Fratura grave/);
  await botao(m, 'Tirar fratura').click();
  await botao(m.getByRole('dialog'), 'Tirar fratura').click();
  await a.getByText(/^Fratura grave/).waitFor({ state: 'hidden' });
});

test('treino: partida encerrada da 1ª fase libera uma escolha, o valor entra na ficha e só o mestre desfaz', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const id = await criar(ana, { nome: 'Isagi', numero: 11 });
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: { nome: 'Z', jogadores: [{ id, nome: 'Isagi' }] }, b: { nome: 'X', jogadores: [] }, gols: [] } }).select('id').single()).id;
  const [a, m] = await Promise.all([entrar(ana, `ficha/${id}/atributos`), entrar(mestre, `ficha/${id}/atributos`)]);
  await a.getByText('Nenhum treino para escolher agora.').waitFor();
  assert.equal(await a.getByLabel('O que treinar').isVisible(), false);
  ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', p));
  await a.getByLabel('O que treinar').waitFor();
  assert.equal(await a.getByRole('option', { name: 'Fôlego máximo +4' }).evaluate((e) => e.disabled), true); // fôlego ainda não rolado
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/treino-antes.png`, fullPage: true });
  await a.getByRole('tab', { name: 'Jogador' }).click();
  await a.getByText('1 treino para escolher na aba Atributos.').waitFor();
  await a.getByRole('tab', { name: 'Atributos' }).click();
  await a.getByLabel('O que treinar').selectOption({ label: 'Potência +2' });
  await a.getByRole('button', { name: 'Treinar', exact: true }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Treinar' }).click();
  await a.getByText('Já somados: Potência +2. Nenhum treino para escolher agora.').waitFor();
  assert.equal(await a.getByLabel('Potência', { exact: true }).inputValue(), '2');
  assert.equal(await a.getByLabel('O que treinar').isVisible(), false);
  assert.equal(await a.getByRole('button', { name: /Desfazer o último/ }).count(), 0);
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/treino-depois.png`, fullPage: true });
  await m.getByRole('button', { name: 'Desfazer o último: Potência +2' }).click();
  await a.getByLabel('O que treinar').waitFor();
  assert.equal(await a.getByLabel('Potência', { exact: true }).inputValue(), '0');
  // Perícia em 4: só cabe 1, e o outro ponto vai para onde ela escolher.
  await a.getByLabel('Chute, em Potência').fill('4');
  await a.getByLabel('Passe, em Técnica').fill('5');
  await a.getByLabel('O que treinar').selectOption({ label: 'Chute +1, e +1 em outra' });
  assert.equal(await a.getByRole('button', { name: 'Treinar', exact: true }).isDisabled(), true);
  assert.equal(await a.getByLabel('Onde pôr o que sobra').locator('option[value=passe]').evaluate((e) => e.disabled), true);
  await a.getByLabel('Onde pôr o que sobra').selectOption({ label: 'Corrida' });
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/treino-sobra.png`, fullPage: true });
  await a.getByRole('button', { name: 'Treinar', exact: true }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Treinar' }).click();
  await a.getByText('Já somados: Chute +1, Corrida +1. Nenhum treino para escolher agora.').waitFor();
  assert.deepEqual([await a.getByLabel('Chute, em Potência').inputValue(), await a.getByLabel('Corrida, em Velocidade').inputValue()], ['5', '1']);
});

test('cartão da ficha avisa quantos treinos faltam, e o aviso some depois de treinar', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const [raito, dela] = [await criar(mestre, { nome: 'Raito' }), await criar(ana, { nome: 'Isagi' })];
  await criar(mestre, { nome: 'Reserva' });
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const jogo = { campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: { nome: 'Z', jogadores: [{ id: raito, nome: 'Raito' }] }, b: { nome: 'X', jogadores: [{ id: dela, nome: 'Isagi' }] }, gols: [] } };
  const [m, a] = await Promise.all([entrar(mestre, `campanha/${c.id}/npcs`), entrar(ana, '')]);
  await m.locator('.elenco a').first().waitFor();
  assert.equal(await m.getByText(/Faltam? \d treino/).count(), 0);
  for (let i = 0; i < 2; i++) {
    const { id } = ok(await mestre.sb.from('partidas').insert(jogo).select('id').single());
    ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', id));
  }
  await a.getByText('Faltam 2 treinos').waitFor();
  await m.getByText('Faltam 2 treinos').waitFor();
  assert.equal(await m.getByText(/Faltam? \d treino/).count(), 1); // o reserva não jogou
  if (process.env.FOTOS) await m.screenshot({ path: `${process.env.FOTOS}/falta-treinar.png` });
  await m.getByRole('link', { name: /Raito/ }).click();
  for (const falta of ['1 treino para escolher.', 'Nenhum treino para escolher agora.']) {
    await m.getByLabel('O que treinar').selectOption({ label: 'Potência +2' });
    await m.getByRole('button', { name: 'Treinar', exact: true }).click();
    await m.getByRole('dialog').getByRole('button', { name: 'Treinar' }).click();
    await m.getByText(falta).waitFor();
  }
  await m.goto(`${base}#/campanha/${c.id}/npcs`);
  await m.getByRole('link', { name: /Raito/ }).waitFor();
  assert.equal(await m.getByText(/Faltam? \d treino/).count(), 0);
});

test('cópia sem campanha avisa que não ganha treino e leva para a ficha que joga', async () => {
  const { mestre, c, criar } = await mesa();
  const solta = ok(await mestre.sb.from('fichas').insert({ nome: 'Raito Narukami' }).select('id').single()).id;
  const joga = await criar(mestre, { nome: 'Raito Narukami' });
  const m = await entrar(mestre, '');
  assert.equal(await m.locator('.elenco a').first().getAttribute('href'), `#/ficha/${joga}`); // a da campanha vem antes, mesmo mais nova
  await m.goto(`${base}#/ficha/${solta}/atributos`);
  await m.getByText('Esta é uma cópia sem campanha.').waitFor();
  if (process.env.FOTOS) await m.screenshot({ path: `${process.env.FOTOS}/copia-solta.png` });
  await m.getByRole('link', { name: 'Abrir a ficha de Raito Narukami que joga em Projeto Blue Lock' }).click();
  await m.waitForURL(new RegExp(`#/ficha/${joga}`));
  await m.getByRole('tab', { name: 'Atributos' }).click();
  await m.getByRole('heading', { name: 'Treino' }).waitFor();
  await m.getByText('Esta é uma cópia sem campanha.').waitFor({ state: 'detached' }); // o endereço muda antes da tela
  // Pôr a solta na campanha tira o aviso na hora.
  await m.goto(`${base}#/ficha/${solta}/jogador`);
  await m.getByText('Esta é uma cópia sem campanha.').waitFor();
  await m.getByRole('combobox', { name: 'Campanha' }).selectOption(c.id);
  await m.getByText('Esta é uma cópia sem campanha.').waitFor({ state: 'hidden' });
});

test('Atacante Controlador: escolhe 2 perícias e só nelas a ficha mostra o teste de Enganação', async () => {
  const { mestre, ana, criar } = await mesa();
  const dados = ok(await ana.sb.from('classes').select('dados').eq('slug', '10-atacante-controlador').single()).dados;
  // Ficha de antes da escolha existir.
  const id = await criar(ana, { nome: 'Karasu', dados: { classe: dados.nome, classeSlug: '10-atacante-controlador', passiva: dados.passiva, pericias: dados.pericias, atributos: { conhecimento: 4 },
    pontosDaClasse: { atributos: dados.atributos, pericias: dados.pericias, passiva: dados.passiva } } });
  const a = await entrar(ana, `ficha/${id}/habilidades`);
  const escolha = (n) => a.getByLabel(`Enganação no lugar de (${n} de 2)`);
  await a.getByText('Faltam 2 perícias para escolher.').waitFor();
  await escolha(1).selectOption('Chute');
  await a.getByText('Falta 1 perícia para escolher.').waitFor();
  assert.equal(await escolha(2).locator('option', { hasText: /^Chute$/ }).evaluate((o) => o.disabled), true); // não repete
  assert.equal(await escolha(2).locator('option', { hasText: /^(Enganação|Mira|Estrela|Predar)$/ }).count(), 0);
  await escolha(2).selectOption('Drible');
  await a.getByText(/para escolher\./).waitFor({ state: 'detached' });
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/troca-aberta.png`, fullPage: true });
  await botao(a, 'Confirmar escolha').click();
  await botao(a.getByRole('dialog'), 'Confirmar perícias').click();
  await a.getByText('Escolha confirmada.').waitFor();
  assert.equal(await escolha(1).count(), 0);
  const lidos = async () => ok(await ana.sb.from('fichas').select('dados').eq('id', id).single()).dados;
  const esperar = async (valor) => {
    for (let n = 0; n < 40 && JSON.stringify((await lidos()).trocas) !== JSON.stringify(valor); n++) await a.waitForTimeout(200);
    assert.deepEqual((await lidos()).trocas, valor);
  };
  const slug = '10-atacante-controlador';
  await esperar({ [slug]: ['chute', 'drible'] });
  // Nem por fora do site a jogadora troca, tira ou perde a escolha; pôr em outra classe pode.
  const gravar = async (p, trocas) => p.sb.from('fichas').update({ dados: { ...await lidos(), trocas } }).eq('id', id).select('id');
  for (const trocas of [{ [slug]: ['passe', 'drible'] }, {}, undefined, null]) assert.match((await gravar(ana, trocas)).error.message, /trocas_so_o_mestre/);
  ok(await gravar(ana, { [slug]: ['chute', 'drible'], outra: ['passe'] }));
  ok(await gravar(mestre, { [slug]: ['chute', 'drible'] }));
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/troca-escolha.png`, fullPage: true });
  await a.reload();
  await a.getByRole('tab', { name: 'Atributos' }).click();
  await a.getByText('ou Enganação: 2d20 + 2').first().waitFor();
  // Drible aparece em dois atributos.
  assert.deepEqual(await a.locator('.atributo li', { hasText: 'ou Enganação: 2d20 + 2' }).locator('span').evaluateAll((s) => s.map((x) => x.firstChild.textContent)), ['Chute', 'Drible', 'Drible']);
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/troca-atributos.png`, fullPage: true });
  // O mestre libera, e a jogadora escolhe de novo.
  const m = await entrar(mestre, `ficha/${id}/habilidades`);
  await botao(m, 'Liberar nova escolha').click();
  await esperar({});
  await a.getByRole('tab', { name: 'Habilidades' }).click();
  await escolha(1).waitFor();
  assert.equal(await escolha(1).inputValue(), 'chute');
});

test('Atacante Especializado: cada nível abre uma perícia, aumenta o bônus e baixa o crítico', async () => {
  const { mestre, ana, criar } = await mesa();
  const slug = '24-atacante-especializado';
  const dados = ok(await ana.sb.from('classes').select('dados').eq('slug', slug).single()).dados;
  const id = await criar(ana, { nome: 'Barou', dados: { classe: dados.nome, classeSlug: slug, passiva: dados.passiva, pericias: dados.pericias,
    pontosDaClasse: { atributos: dados.atributos, pericias: dados.pericias, passiva: dados.passiva } } });
  const a = await entrar(ana, `ficha/${id}/habilidades`);
  const escolha = (n) => a.getByLabel(`Perícia da passiva ${n} `);
  await a.getByLabel('Perícia da passiva 1 (+1)').selectOption('Acrobacia');
  assert.equal(await escolha(2).count(), 0);
  await a.waitForFunction(() => document.querySelector('.estado').textContent === 'Salvo');
  // O mestre dá XP, e a ficha aberta do jogador acompanha.
  const m = await entrar(mestre, `ficha/${id}/jogador`);
  await m.getByLabel('XP dado pelo mestre').fill('15');
  await a.getByLabel('Perícia da passiva 2 (+2)').waitFor();
  assert.equal(await escolha(1).inputValue(), 'acrobacia');
  assert.equal(await escolha(2).locator('option', { hasText: /^Acrobacia$/ }).evaluate((o) => o.disabled), true);
  await escolha(2).selectOption('Reflexo');
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/especializado-escolha.png`, fullPage: true });
  await a.getByRole('tab', { name: 'Atributos' }).click();
  assert.deepEqual(await a.locator('.atributo li', { hasText: 'crítico com 18 ou mais soma 5, dado 1 não tira 3' }).locator('span').evaluateAll((s) => s.map((x) => x.firstChild.textContent)), ['Acrobacia', 'Reflexo']);
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/especializado-atributos.png`, fullPage: true });
});

test('cópias do Atacante Completo: copia, troca com o limite cheio e volta ao normal quando a partida acaba', async () => {
  const { mestre, ana, c, criar } = await mesa();
  const id = await criar(ana, { nome: 'Isagi', dados: { classe: 'Atacante Completo', classeSlug: '07-atacante-completo', folego: { atual: 20, max: 20 } } });
  const times = ok(await mestre.sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id: c.id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: c.id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: { nome: 'Z', jogadores: [{ id, nome: 'Isagi' }] }, b: { nome: 'X', jogadores: [] }, gols: [] } }).select('id').single()).id;
  const a = await entrar(ana, `ficha/${id}/habilidades`);
  const copiar = async (busca, rotulo) => {
    await botao(a, 'Copiar habilidade').click();
    await a.getByLabel('Buscar habilidade ou classe').fill(busca);
    await a.getByRole('dialog').getByRole('button', { name: rotulo }).click();
  };
  await a.getByText('Copiadas: 0 de 1 de classe, 0 de 2 gerais.').waitFor();
  await copiar('kaiser', 'Copiar Kaiser Impact');
  await copiar('mid air', 'Copiar Mid air elástico');
  await a.getByText('Copiadas: 1 de 1 de classe, 1 de 2 gerais.').waitFor();
  await a.getByText('Escolhidas: 0 de 1 da classe, 0 de 2 gerais.').waitFor(); // não gastou as escolhas
  // Limite de classe cheio: escolhe qual sai.
  await copiar('perfect kick', 'Trocar por Perfect Kick Accuracy');
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/copia-troca.png` });
  await a.getByRole('dialog').getByRole('button', { name: /^Kaiser Impact/ }).click();
  assert.equal(await a.getByRole('heading', { name: 'Kaiser Impact' }).count(), 0);
  await botao(a, 'Usar Perfect Kick Accuracy, gasta 8 de fôlego').click(); // 12 vira 8
  assert.equal(await a.getByLabel('Fôlego atual').inputValue(), '12');
  await a.locator('.copia-nova', { hasText: /Pontaria \+\d/ }).waitFor();
  await a.waitForFunction(() => document.querySelector('.estado').textContent === 'Salvo');
  if (process.env.FOTOS) await a.locator('.copias').screenshot({ path: `${process.env.FOTOS}/copias.png`, style: '.fixa { position: static !important; }' });
  ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', p));
  await botao(a, 'Usar Perfect Kick Accuracy, gasta 12 de fôlego').waitFor();
  assert.equal(await a.getByText('Só nesta partida').count(), 0);
  // Copiada depois: é nova até a pessoa dizer que a partida acabou.
  await copiar('tesoura', 'Copiar Tesoura');
  await botao(a, 'Usar Tesoura, gasta 6 de fôlego').waitFor();
  await botao(a, 'A partida em que copiei Tesoura acabou').click();
  await botao(a, 'Usar Tesoura, gasta 9 de fôlego').waitFor();
  // Sair da ficha grava o que faltava; ao voltar, está tudo lá e Tesoura continua normal.
  await a.goto(`${base}#/`);
  await a.getByRole('heading', { name: 'Campanhas' }).waitFor();
  await a.goto(`${base}#/ficha/${id}/habilidades`);
  await botao(a, 'Usar Tesoura, gasta 9 de fôlego').waitFor();
  assert.deepEqual(ok(await ana.sb.from('fichas').select('dados').eq('id', id).single()).dados.habilidades.map((x) => x.nome), ['Mid air elástico', 'Perfect Kick Accuracy', 'Tesoura']);
});

// As classes são as mesmas para todos os testes: cada um usa uma que os outros não usam e devolve no fim.
const devolver = (slug, dados) => peloPainel(`update public.classes set dados = $d$${JSON.stringify(dados)}$d$ where slug = '${slug}'; delete from public.classes_historico where slug = '${slug}';`);
const lerClasse = async (sb, slug) => ok(await sb.from('classes').select('dados,atualizada_em').eq('slug', slug).single());

test('classes: só o editor muda, o banco confere e guarda como era', async () => {
  const slug = '25-jovem-prodigio';
  const [dona, ana] = await Promise.all(['dona', 'ana'].map(contaNova));
  peloPainel(`insert into privado.editores values ('${dona.id}')`);
  const { dados } = await lerClasse(cliente(), slug);
  const gravar = (p, d) => p.sb.from('classes').update({ dados: d }).eq('slug', slug).select('slug');
  try {
    assert.deepEqual([ok(await dona.sb.rpc('edita_classes')), ok(await ana.sb.rpc('edita_classes'))], [true, false]);
    assert.deepEqual(ok(await gravar(ana, { ...dados, nome: 'Hackeada' })), []);
    assert.ok((await cliente().from('classes').update({ dados }).eq('slug', slug)).error);
    for (const p of [dona, ana]) {
      assert.ok((await p.sb.from('classes').update({ slug: 'outro' }).eq('slug', slug)).error);
      assert.ok((await p.sb.from('classes').insert({ slug: 'nova', ordem: 99, dados })).error);
      assert.ok((await p.sb.from('classes').delete().eq('slug', slug)).error);
      assert.ok((await p.sb.from('classes_historico').delete().eq('slug', slug)).error);
    }
    const [h1, h2] = dados.habilidades;
    const errados = [
      { ...dados, nome: ' ' }, { ...dados, atributos: { forca: 2 } }, { ...dados, pericias: { chute: 'x' } }, { ...dados, pericias: { chute: 1.5 } },
      { ...dados, passiva: null }, { ...dados, bonusDaPassiva: { pericias: { chute: 99 } } }, { ...dados, bonusDaPassiva: { escolher: { bonus: 2 } } },
      { ...dados, bonusDaPassiva: { escolher: { quantas: 1, bonus: 1, critico: 21 } } }, { ...dados, bonusDaPassiva: { escolher: { quantas: 1, bonus: 1, outro: 1 } } },
      { ...dados, bonusDaPassiva: { comMinimo: { bonus: 2, minimo: 2, de: ['nada'] } } }, { ...dados, habilidades: [{ ...h1, custo: 'dez' }] },
      { ...dados, habilidades: [h1, { ...h2, nome: h1.nome }] }, { ...dados, habilidades: {} }, [],
    ];
    for (const d of errados) assert.match((await gravar(dona, d)).error?.message ?? '', /classe_invalida/, JSON.stringify(d).slice(0, 90));
    for (const comBola of [{}, 0, null, [], { normal: 0 }, { normal: 0, reta: 99 }, { normal: 0.5, reta: 0 }, { normal: '0', reta: 0 }, { normal: 0, reta: 0, diagonal: 0 }]) {
      assert.match((await gravar(dona, { ...dados, comBola })).error?.message ?? '', /com_bola_valido/, JSON.stringify(comBola));
    }
    for (const deslocamento of [{}, null, 'agilidade', { atributo: 'forca' }, { atributo: 1 }, { atributo: 'agilidade', base: 12 }]) {
      assert.match((await gravar(dona, { ...dados, deslocamento })).error?.message ?? '', /deslocamento_valido/, JSON.stringify(deslocamento));
    }
    for (const desativada of [false, null, 'true', 1]) {
      assert.match((await gravar(dona, { ...dados, desativada })).error?.message ?? '', /desativada_valido/, String(desativada));
    }
    assert.match((await gravar(dona, { ...dados, nome: 'doberman' })).error.message, /classes_nome_idx/);
    assert.deepEqual(ok(await dona.sb.from('classes_historico').select('id').eq('slug', slug)), []);

    // Trocar o nome da habilidade deixa os de antes marcados, também ao voltar para a versão velha.
    ok(await gravar(dona, { ...dados, habilidades: [{ ...h1, nome: 'Nome novo' }, ...dados.habilidades.slice(1)] }));
    assert.deepEqual((await lerClasse(ana.sb, slug)).dados.habilidades[0].antes, [h1.nome]);
    const [velha] = ok(await dona.sb.from('classes_historico').select('dados').eq('slug', slug));
    assert.deepEqual(velha.dados, dados);
    assert.deepEqual(ok(await ana.sb.from('classes_historico').select('dados')), []);
    ok(await gravar(dona, velha.dados));
    const voltou = (await lerClasse(ana.sb, slug)).dados;
    assert.deepEqual(voltou.habilidades[0], { ...h1, antes: ['Nome novo'] });
    const trocados = [{ ...voltou.habilidades[0], nome: h2.nome }, { ...h2, nome: 'Outro' }];
    assert.match((await gravar(dona, { ...dados, habilidades: trocados })).error?.message ?? '', /classe_invalida/);
  } finally { devolver(slug, dados); }
});

test('tela de editar classes: salva, chega na ficha aberta do jogador, e desfaz', async () => {
  const slug = '42-golem';
  const { mestre, ana, c, criar } = await mesa();
  peloPainel(`insert into privado.editores values ('${mestre.id}')`);
  const { dados } = await lerClasse(mestre.sb, slug);
  const [hab] = dados.habilidades;
  try {
    const id = await criar(ana, { nome: 'Isagi', numero: 11, dados: {
      classe: dados.nome, classeSlug: slug, passiva: dados.passiva, atributos: { potencia: 1 + dados.atributos.potencia + 1 },
      pontosDaClasse: { atributos: dados.atributos, pericias: dados.pericias, passiva: dados.passiva, bonusDaPassiva: dados.bonusDaPassiva ?? null },
      habilidades: [{ nome: hab.nome, custo: hab.custo, efeito: hab.efeito, tipo: 'classe', daClasse: true }],
    } });
    // Duas fichas com a mesma classe, como o mestre pode deixar: trocar o nome da classe não esbarra na trava.
    const outra = await criar(mestre, { nome: 'Rin', dados: { classe: dados.nome, classeSlug: slug } });
    const [m, a] = await Promise.all([entrar(mestre, 'classes'), entrar(ana, `ficha/${id}/habilidades`)]);
    assert.equal(await a.getByRole('link', { name: 'Editar classes' }).count(), 0);
    await m.getByRole('link', { name: 'Editar classes' }).waitFor();
    if (process.env.FOTOS) { await m.waitForTimeout(800); await m.screenshot({ path: `${process.env.FOTOS}/classes-lista.png` }); }
    await m.getByLabel('Buscar classe').fill('gole');
    await m.getByRole('link', { name: dados.nome, exact: true }).click();
    const salvar = botao(m, 'Salvar para todos');
    assert.equal(await salvar.isDisabled(), true);
    await m.getByLabel('Nome', { exact: true }).first().fill('Colosso');
    await m.getByLabel('Potência', { exact: true }).fill(String(dados.atributos.potencia + 2));
    const li = m.locator('.habilidades > li').first();
    await li.getByLabel('Nome').fill('Punho de pedra');
    await li.getByLabel('Custo').fill('11/13');
    const comBola = m.getByRole('group', { name: 'Deslocamento com a bola' }).getByRole('spinbutton');
    assert.deepEqual(await comBola.evaluateAll((x) => x.map((e) => e.value)), ['-5', '-2']);
    await comBola.first().fill('-1');
    await comBola.last().fill('0');
    await m.getByLabel('Atributo do deslocamento').selectOption('Agilidade');
    // Sair sem salvar não perde nada.
    await m.getByRole('link', { name: 'Voltar para todas as classes' }).click();
    await m.getByRole('link', { name: dados.nome, exact: true }).click();
    assert.equal(await m.getByLabel('Potência', { exact: true }).inputValue(), String(dados.atributos.potencia + 2));
    if (process.env.FOTOS) for (const [n, width] of [['pc', 1200], ['celular', 390]]) {
      await m.setViewportSize({ width, height: 800 }); await m.waitForTimeout(500);
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n);
      await m.screenshot({ path: `${process.env.FOTOS}/classe-${n}.png`, fullPage: true });
    }
    await m.setViewportSize({ width: 1200, height: 800 });
    await salvar.click();
    await m.getByRole('heading', { name: 'Colosso' }).waitFor();
    await m.getByText(`nome de ${dados.nome} para Colosso`).waitFor();
    await m.locator('.mudancas').getByText('deslocamento com a bola').waitFor();
    assert.deepEqual((await lerClasse(mestre.sb, slug)).dados.comBola, { normal: -1, reta: 0 });
    assert.deepEqual((await lerClasse(mestre.sb, slug)).dados.deslocamento, { atributo: 'agilidade' });
    await m.locator('.mudancas').getByText('atributo do deslocamento').waitFor();

    await a.locator('.classe-atual', { hasText: 'Colosso' }).waitFor();
    await a.getByRole('heading', { name: 'Punho de pedra' }).waitFor();
    await a.getByRole('tab', { name: 'Atributos' }).click();
    assert.equal(await a.getByLabel('Potência', { exact: true }).inputValue(), String(dados.atributos.potencia + 2 + 1));
    assert.equal(await a.evaluate(() => window.semRecarregar), true);
    assert.equal(ok(await mestre.sb.from('fichas').select('dados').eq('id', outra).single()).dados.classe, 'Colosso');

    if (process.env.FOTOS) await m.screenshot({ path: `${process.env.FOTOS}/classe-historico.png`, fullPage: true });
    await botao(m, 'Desfazer').click();
    await botao(m.getByRole('dialog'), 'Desfazer').click();
    await m.getByRole('heading', { name: dados.nome, exact: true }).waitFor();
    await a.waitForFunction((v) => document.querySelector('[aria-label="Potência"]').value === v, String(dados.atributos.potencia + 1));
    await a.getByRole('tab', { name: 'Habilidades' }).click();
    await a.getByRole('heading', { name: hab.nome }).waitFor();

    await a.goto(`${base}#/classes/${slug}`);
    await a.getByText('Só a conta que edita as classes e habilidades abre esta tela.').waitFor();
    ok(await mestre.sb.from('campanhas').delete().eq('id', c.id));
  } finally { devolver(slug, dados); }
});

// A lista é uma só: os dois testes das gerais rodam um depois do outro e devolvem no fim.
const lerGerais = async (sb) => ok(await sb.from('habilidades_gerais').select('lista').single()).lista;
const devolverGerais = (lista) => peloPainel(`alter table public.habilidades_gerais disable trigger conferir_gerais; update public.habilidades_gerais set lista = $d$${JSON.stringify(lista)}$d$, atualizada_em = clock_timestamp(); alter table public.habilidades_gerais enable trigger conferir_gerais; truncate public.habilidades_gerais_historico;`);

test('gerais: só o editor muda, o banco confere e guarda como era', async () => {
  const [dona, ana] = await Promise.all(['dona', 'ana'].map(contaNova));
  peloPainel(`insert into privado.editores values ('${dona.id}')`);
  const lista = await lerGerais(cliente());
  const gravar = (p, l) => p.sb.from('habilidades_gerais').update({ lista: l }).eq('id', true).select('id');
  const [a, b, ...resto] = lista;
  try {
    assert.deepEqual(ok(await gravar(ana, [b])), []);
    assert.ok((await cliente().from('habilidades_gerais').update({ lista: [b] }).eq('id', true)).error);
    for (const p of [dona, ana]) {
      assert.ok((await p.sb.from('habilidades_gerais').insert({ lista })).error);
      assert.ok((await p.sb.from('habilidades_gerais').delete().eq('id', true)).error);
      assert.ok((await p.sb.from('habilidades_gerais_historico').delete().gt('id', 0)).error);
    }
    const errados = [{}, [], null, ['x'], [{ ...a, nome: ' ' }], [{ ...a, custo: 'dez' }], [{ ...a, custo: 4 }], [{ ...a, efeito: null }], [{ nome: 'x', custo: '1' }],
      [a, { ...b, nome: a.nome.toUpperCase() }], [a, { ...b, id: a.id }], [{ ...a, anteriores: {} }], [{ ...a, anteriores: [1] }]];
    for (const l of errados) assert.ok((await gravar(dona, l)).error, JSON.stringify(l)?.slice(0, 90));
    assert.deepEqual(ok(await dona.sb.from('habilidades_gerais_historico').select('id')), []);

    const versao = ({ nome, custo, efeito }) => ({ nome, custo, efeito });
    ok(await gravar(dona, [{ ...a, nome: 'Outro nome', anteriores: [] }, ...resto]));
    const [nova] = await lerGerais(ana.sb);
    assert.equal(nova.id, a.id);
    assert.equal(nova.anteriores.length, (a.anteriores ?? []).length + 1); // as velhas não se perdem
    assert.ok(nova.anteriores.some((v) => v.nome === a.nome && v.custo === a.custo && v.efeito === a.efeito));
    assert.deepEqual(ok(await ana.sb.from('habilidades_gerais_historico').select('id')), []);
    // Voltar traz a que foi tirada, com o mesmo id, e a ficha que pegou o nome de passagem ainda é reconhecida.
    const [velha] = ok(await dona.sb.from('habilidades_gerais_historico').select('lista'));
    assert.deepEqual(velha.lista, lista);
    ok(await gravar(dona, velha.lista));
    const [a2, b2] = await lerGerais(ana.sb);
    assert.deepEqual([versao(a2), b2], [versao(a), b]);
    assert.ok(a2.anteriores.some((v) => v.nome === 'Outro nome'));
  } finally { devolverGerais(lista); }
});

test('tela de editar gerais: salva, chega na ficha aberta do jogador, cria, tira e desfaz', async () => {
  const { mestre, ana, criar } = await mesa();
  peloPainel(`insert into privado.editores values ('${mestre.id}')`);
  const lista = await lerGerais(mestre.sb);
  const rabona = lista.find((x) => x.nome === 'Rabona');
  const tesoura = lista.find((x) => x.nome === 'Tesoura');
  try {
    const id = await criar(ana, { nome: 'Isagi', dados: { habilidades: [
      { nome: rabona.nome, custo: Number(rabona.custo), efeito: rabona.efeito, tipo: 'geral' }, { nome: tesoura.nome, custo: 9, efeito: 'Do meu jeito', tipo: 'geral' }] } });
    const [m, a] = await Promise.all([entrar(mestre, 'gerais'), entrar(ana, `ficha/${id}/habilidades`)]);
    assert.equal(await a.getByRole('link', { name: 'Editar gerais' }).count(), 0);
    await m.getByRole('link', { name: 'Editar gerais' }).waitFor();
    const salvar = botao(m, 'Salvar para todos');
    assert.equal(await salvar.isDisabled(), true);
    const itens = m.locator('.editar-classe .habilidades > li');
    const item = (nome) => itens.filter({ has: m.getByRole('button', { name: `Tirar a habilidade ${nome}`, exact: true }) });
    assert.equal(await itens.count(), lista.length);
    await m.getByLabel('Buscar habilidade').fill('rabo');
    assert.equal(await itens.filter({ visible: true }).count(), 1);
    await item('Rabona').getByLabel('Nome').fill('Rabona dupla');
    await item('Rabona').getByLabel('Custo').fill('11');
    await item('Rabona').getByLabel('Efeito').fill('+6 em enganação.');
    // Criar limpa a busca e põe o cursor no nome.
    await botao(m, 'Criar habilidade').click();
    assert.equal(await itens.filter({ visible: true }).count(), lista.length + 1);
    await m.keyboard.type('Chute com curva');
    await itens.last().getByLabel('Custo').fill('3');
    await itens.last().getByLabel('Efeito').fill('+2 em pontaria.');
    await botao(m, 'Tirar a habilidade Tesoura').click();
    // Sair sem salvar não perde nada.
    await m.getByRole('link', { name: 'Editar classes' }).click();
    await m.getByRole('heading', { name: 'Editar classes' }).waitFor();
    await m.getByRole('link', { name: 'Editar gerais' }).click();
    assert.equal(await item('Rabona dupla').getByLabel('Custo').inputValue(), '11');
    // Campo errado escondido pela busca volta a aparecer.
    await item('Rabona dupla').getByLabel('Custo').fill('dez');
    await m.getByLabel('Buscar habilidade').fill('cavadinha');
    await salvar.click();
    assert.equal(await item('Rabona dupla').isVisible(), true);
    await item('Rabona dupla').getByLabel('Custo').fill('11');
    if (process.env.FOTOS) for (const [n, width] of [['pc', 1200], ['celular', 390]]) {
      await m.setViewportSize({ width, height: 800 }); await m.waitForTimeout(500);
      assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n);
      await m.evaluate(() => scrollTo(0, 0));
      await m.screenshot({ path: `${process.env.FOTOS}/gerais-${n}.png` });
    }
    await m.setViewportSize({ width: 1200, height: 800 });
    await salvar.click();
    const mudancas = m.locator('.mudancas');
    await mudancas.getByText('Rabona passou a se chamar Rabona dupla; custo de Rabona dupla de 9 para 11; efeito de Rabona dupla').waitFor();
    await mudancas.getByText('habilidade nova: Chute com curva').waitFor();
    await mudancas.getByText('tirou Tesoura').waitFor();
    assert.equal((await lerGerais(ana.sb))[0].nome, 'Chute com curva'); // em ordem de custo

    // A ficha aberta recebe sem recarregar; o que a jogadora escreveu fica.
    await a.getByRole('heading', { name: 'Rabona dupla' }).waitFor();
    await botao(a, 'Usar Rabona dupla, gasta 11 de fôlego').waitFor();
    await a.getByText('Do meu jeito').waitFor();
    assert.equal(await a.evaluate(() => window.semRecarregar), true);
    // O nível 1 já tem as 2 gerais: tira uma para abrir a escolha.
    await a.locator('.habilidades > li', { hasText: 'Tesoura' }).getByRole('button', { name: 'Editar' }).click();
    await a.locator('.habilidades > li', { hasText: 'Tesoura' }).getByRole('button', { name: 'Tirar habilidade' }).click();
    await botao(a, 'Escolher geral').click();
    await botao(a, 'Escolher Chute com curva').waitFor();
    assert.equal(await botao(a, 'Escolher Tesoura').count(), 0);
    await botao(a, 'Pronto').click();

    await botao(m, 'Desfazer').click();
    await botao(m.getByRole('dialog'), 'Desfazer').click();
    await item('Tesoura').waitFor();
    await a.getByRole('heading', { name: 'Rabona', exact: true }).waitFor();
    await a.goto(`${base}#/gerais`);
    await a.getByText('Só a conta que edita as classes e habilidades abre esta tela.').waitFor();
  } finally { devolverGerais(lista); }
});

test('classe desativada: some da escolha, fica com quem já usa, e volta ao ativar', async () => {
  const slug = '42-golem';
  const { mestre, ana, c, criar } = await mesa();
  peloPainel(`insert into privado.editores values ('${mestre.id}')`);
  const { dados } = await lerClasse(mestre.sb, slug);
  try {
    const nova = await criar(ana, { nome: 'Isagi', numero: 11 });
    const m = await entrar(mestre, `classes/${slug}`);
    await m.getByLabel('Desativar esta classe').check();
    await botao(m, 'Salvar para todos').click();
    await m.locator('.mudancas').getByText('Mudou a classe para desativada').waitFor();
    assert.deepEqual((await lerClasse(mestre.sb, slug)).dados, { ...dados, desativada: true });
    await m.getByRole('link', { name: 'Voltar para todas as classes' }).click();
    await m.locator('.desativada', { hasText: dados.nome }).getByText('Desativada').waitFor();
    if (process.env.FOTOS) { await m.getByLabel('Buscar classe').fill('gol'); await m.waitForTimeout(500); await m.screenshot({ path: `${process.env.FOTOS}/desativada.png` }); }

    const a = await entrar(ana, `ficha/${nova}/habilidades`);
    const opcao = () => a.getByRole('dialog').getByRole('radio', { name: dados.nome, exact: true });
    await botao(a, 'Escolher classe').click();
    await a.getByRole('dialog').getByRole('radio', { name: 'Doberman' }).waitFor();
    assert.equal(await opcao().count(), 0);
    await botao(a, 'Cancelar').click();

    // Quem já usa continua com ela e ainda a vê na lista.
    ok(await ana.sb.from('fichas').update({ dados: { classe: dados.nome, classeSlug: slug } }).eq('id', nova));
    await a.locator('.classe-atual', { hasText: dados.nome }).waitFor();
    await botao(a, 'Trocar classe').click();
    await opcao().waitFor();
    assert.equal(await opcao().isChecked(), true);

    await m.goto(`${base}#/classes/${slug}`);
    await m.getByLabel('Desativar esta classe').uncheck();
    await botao(m, 'Salvar para todos').click();
    await m.locator('.mudancas').getByText('Mudou a classe para ativada').waitFor();
    assert.deepEqual((await lerClasse(mestre.sb, slug)).dados, dados);
    ok(await mestre.sb.from('campanhas').delete().eq('id', c.id));
  } finally { devolver(slug, dados); }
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

test('Herói: usar o Modo Aleatório gasta fôlego, soma +3 no atributo sorteado e sai no fim dos turnos', async () => {
  const { ana, criar } = await mesa();
  const classe = ok(await ana.sb.from('classes').select('dados').eq('slug', '11-heroi').single()).dados;
  const { nome, custo, efeito, sorteio } = classe.habilidades.find((x) => x.nome === 'Modo Aleatório');
  assert.deepEqual(sorteio, { bonus: 3, minimo: 2 });
  // Escolhida antes de o sorteio existir: a ficha recebe ao abrir.
  const id = await criar(ana, { nome: 'Herói', dados: { classe: classe.nome, classeSlug: '11-heroi', folego: { atual: 16, max: 16 }, habilidades: [{ nome, custo, efeito, tipo: 'classe', daClasse: true }] } });
  const a = await entrar(ana, `ficha/${id}/habilidades`);
  const guardado = async () => ok(await ana.sb.from('fichas').select('dados').eq('id', id).single()).dados.sorteio;
  const faixa = a.locator('.sorteado');
  assert.equal(await faixa.isVisible(), false);
  await a.getByRole('button', { name: /^Usar Modo Aleatório/ }).click();
  await faixa.waitFor();
  assert.equal(await a.getByLabel('Fôlego atual').inputValue(), String(16 - custo));
  for (let n = 0; n < 40 && !(await guardado()); n++) await a.waitForTimeout(200);
  const { atributo, turnos, bonus } = await guardado();
  assert.ok(bonus === 3 && turnos >= 2 && turnos <= 6);
  if (process.env.FOTOS) await a.screenshot({ path: `${process.env.FOTOS}/sorteio-habilidades.png` });

  await a.reload(); // continua valendo depois de recarregar
  await a.getByRole('tab', { name: 'Atributos' }).click();
  const { ATRIBUTOS } = await import('../site/js/regras.js');
  const doAtributo = ATRIBUTOS.find((x) => x.id === atributo);
  assert.match(await faixa.innerText(), new RegExp(`\\+3 em ${doAtributo.nome}, faltam ${turnos} turnos`));
  const somadas = a.locator('.atributo li:visible', { hasText: '+3 de Modo Aleatório' });
  assert.ok(await somadas.count() >= doAtributo.pericias.filter((x) => !['mira', 'estrela', 'predar'].includes(x)).length);
  assert.match(await somadas.first().locator('output').innerText(), /\+ 3$/);
  if (process.env.FOTOS) {
    await a.screenshot({ path: `${process.env.FOTOS}/sorteio-atributos.png` });
    await a.setViewportSize({ width: 390, height: 780 });
    await a.screenshot({ path: `${process.env.FOTOS}/sorteio-celular.png` });
  }
  for (let n = 0; n < turnos; n++) await botao(a, 'Passou 1 turno').click();
  await faixa.waitFor({ state: 'hidden' });
  assert.equal(await somadas.count(), 0);
});
