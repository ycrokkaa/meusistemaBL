// NPC emprestado: o que o banco deixa, e as telas do mestre e do jogador.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, cliente, contaNova } from './apoio.js';

const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };
const SEGREDO = 'Atacante. Traiu o time antigo.';
const DADOS = {
  atributosDeZero: true, atributos: { potencia: 4 }, pericias: { chute: 5 }, classe: 'Golem', passiva: 'Não cai.', folego: { atual: 14, max: 16 },
  habilidades: [{ nome: 'Muralha', custo: '6', efeito: 'Fecha o caminho.' }],
};
let mestre, ana, bia, camp;

const emprestar = (quem, fids, jid) => quem.sb.rpc('emprestar_fichas', { fids, jid });
const recebidas = async (quem) => ok(await quem.sb.rpc('fichas_emprestadas'));
const novoNpc = async (nome, mais = {}) => ok(await mestre.sb.from('fichas').insert({ nome, campanha_id: camp.id, anotacoes: SEGREDO, dados: DADOS, ...mais }).select().single());
const lerNpc = async (id) => ok(await mestre.sb.from('fichas').select().eq('id', id).single());

before(async () => {
  [mestre, ana, bia] = await Promise.all(['mestre', 'ana', 'bia'].map(contaNova));
  camp = ok(await mestre.sb.from('campanhas').insert({ nome: 'Emprestimos' }).select('id').single());
  const cod = ok(await mestre.sb.rpc('codigo_da_campanha', { cid: camp.id }));
  for (const p of [ana, bia]) ok(await p.sb.rpc('entrar_na_campanha', { cod }));
});

test('só o mestre empresta, só NPC dele, só para quem está na campanha', async () => {
  const npc = await novoNpc('Goro');
  const deBia = ok(await bia.sb.from('fichas').insert({ nome: 'Bachira', campanha_id: camp.id }).select('id').single());
  const fora = await contaNova('fora');
  for (const pedido of [emprestar(ana, [npc.id], ana.id), emprestar(mestre, [deBia.id], ana.id), emprestar(mestre, [npc.id], fora.id), emprestar(mestre, [npc.id, deBia.id], ana.id)]) {
    assert.match((await pedido).error.message, /emprestimo_invalido/);
  }
  assert.ok((await ana.sb.from('emprestimos').insert({ ficha_id: npc.id, campanha_id: camp.id, jogador_id: ana.id })).error);
  assert.ok((await cliente().rpc('fichas_emprestadas')).error);
  assert.deepEqual(await recebidas(ana), []);
});

test('quem recebe não recebe as anotações e só grava fôlego e sorteio', async () => {
  const npc = await novoNpc('Ryo');
  const marca = async (p) => ok(await p.sb.rpc('novidades', { cid: camp.id }));
  const [antesAna, antesBia] = [await marca(ana), await marca(bia)];
  ok(await emprestar(mestre, [npc.id], ana.id));
  assert.notEqual(await marca(ana), antesAna);
  assert.equal(await marca(bia), antesBia);

  const [f] = await recebidas(ana);
  assert.equal(f.nome, 'Ryo');
  assert.equal(f.anotacoes, '');
  assert.ok(!JSON.stringify(ok(await ana.sb.rpc('fichas_emprestadas').select('*'))).includes('Traiu'));
  assert.deepEqual(ok(await ana.sb.from('fichas').select('id,anotacoes').eq('id', npc.id)), []);
  assert.deepEqual(ok(await ana.sb.from('fichas').update({ nome: 'x' }).eq('id', npc.id).select('id')), []);
  assert.deepEqual(ok(await ana.sb.from('fichas').delete().eq('id', npc.id).select('id')), []);
  assert.deepEqual(await recebidas(bia), []);
  assert.deepEqual(ok(await bia.sb.from('emprestimos').select()), []);

  const gravar = (p, versao, novos) => p.sb.rpc('gravar_emprestada', { fid: npc.id, versao, novos });
  const novos = { folego: { atual: 8, max: 16 }, sorteio: null, xpDoMestre: 99, atributos: { potencia: 50 } };
  assert.equal(ok(await gravar(bia, f.atualizada_em, novos)), null);
  const nova = ok(await gravar(ana, f.atualizada_em, novos));
  assert.ok(nova);
  assert.equal(ok(await gravar(ana, f.atualizada_em, novos)), null); // versão velha
  assert.ok((await gravar(ana, nova, { folego: 'x' })).error);
  const depois = await lerNpc(npc.id);
  assert.deepEqual(depois.dados, { ...DADOS, folego: { atual: 8, max: 16 }, sorteio: null });
  assert.equal(depois.anotacoes, SEGREDO);

  // Passar para outra pessoa tira da primeira; tirar acaba na hora.
  ok(await emprestar(mestre, [npc.id], bia.id));
  assert.deepEqual([(await recebidas(ana)).length, (await recebidas(bia)).length], [0, 1]);
  assert.equal(ok(await gravar(ana, (await lerNpc(npc.id)).atualizada_em, novos)), null);
  ok(await emprestar(mestre, [npc.id], null));
  assert.deepEqual(await recebidas(bia), []);
});

test('encerrar a partida devolve só quem jogou nela; sair da campanha também devolve', async () => {
  const [joga, fica] = [await novoNpc('Joga'), await novoNpc('Fica')];
  ok(await emprestar(mestre, [joga.id, fica.id], ana.id));
  const time = (id) => ({ nome: 'T', jogadores: id ? [{ id, nome: 'x' }] : [] });
  const times = ok(await mestre.sb.from('times').insert(['A', 'B'].map((nome) => ({ campanha_id: camp.id, fase: 2, nome }))).select('id'));
  const p = ok(await mestre.sb.from('partidas').insert({ campanha_id: camp.id, fase: 2, time_a: times[0].id, time_b: times[1].id, dados: { a: time(joga.id), b: time(), gols: [] } }).select('id').single());
  assert.equal((await recebidas(ana)).length, 2);
  ok(await mestre.sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', p.id));
  assert.deepEqual((await recebidas(ana)).map((f) => f.nome), ['Fica']);

  // O NPC sai da campanha e volta: não continua emprestado.
  ok(await mestre.sb.from('fichas').update({ campanha_id: null }).eq('id', fica.id));
  ok(await mestre.sb.from('fichas').update({ campanha_id: camp.id }).eq('id', fica.id));
  assert.deepEqual(await recebidas(ana), []);

  const caio = await contaNova('caio');
  const cod = ok(await mestre.sb.rpc('codigo_da_campanha', { cid: camp.id }));
  ok(await caio.sb.rpc('entrar_na_campanha', { cod }));
  ok(await emprestar(mestre, [fica.id], caio.id));
  ok(await caio.sb.from('participantes').delete().eq('campanha_id', camp.id).eq('jogador_id', caio.id));
  ok(await caio.sb.rpc('entrar_na_campanha', { cod }));
  assert.deepEqual(await recebidas(caio), []);
  // Apagar um NPC emprestado funciona.
  ok(await emprestar(mestre, [fica.id], ana.id));
  assert.equal(ok(await mestre.sb.from('fichas').delete().eq('id', fica.id).select('id')).length, 1);
});

/* ---------- telas ---------- */
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp' };
const erros = [];
let servidor, base, navegador;
after(async () => { await navegador?.close(); servidor?.close(); });

async function entrar(conta, rota, largura = 1200) {
  const p = await (await navegador.newContext({ viewport: { width: largura, height: 800 }, deviceScaleFactor: 2 })).newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => erros.push(e.message));
  await p.goto(base);
  await p.getByLabel('Usuário').fill(conta.usuario);
  await p.getByLabel('Senha').fill('senha123');
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  await p.getByRole('heading', { name: 'Campanhas' }).waitFor();
  await p.goto(`${base}#/${rota}`);
  return p;
}
const foto = (p, nome) => process.env.FOTOS && p.screenshot({ path: `${process.env.FOTOS}/${nome}.png`, fullPage: true });

test('o mestre empresta pela aba NPCs, o jogador controla, e tirar fecha a ficha dele', async () => {
  servidor = createServer(async (req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    try {
      const corpo = nome === '/config.js' ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}` : await readFile(`site${nome}`);
      res.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()] ?? 'text/plain' }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();

  const npc = await novoNpc('Tetsu Kuroda', { numero: 5 });
  const [m, a] = await Promise.all([entrar(mestre, `campanha/${camp.id}/npcs`), entrar(ana, `campanha/${camp.id}`, 390)]);
  await a.getByRole('heading', { name: 'Minhas fichas nesta campanha' }).waitFor();
  assert.equal(await a.getByText('NPCs emprestados a você').count(), 0);

  await m.getByRole('button', { name: 'Emprestar a jogador' }).click();
  await m.getByRole('dialog').getByRole('combobox').selectOption({ label: ana.usuario });
  await m.getByRole('checkbox', { name: 'Tetsu Kuroda' }).check();
  await foto(m, 'emprestar-janela');
  await m.getByRole('button', { name: 'Emprestar', exact: true }).click();
  await m.getByRole('heading', { name: 'Emprestados agora' }).waitFor();
  await foto(m, 'emprestar-mestre');

  // Chega sozinho na tela da jogadora.
  await a.getByRole('heading', { name: 'NPCs emprestados a você' }).waitFor();
  await foto(a, 'emprestar-elenco');
  await a.getByRole('link', { name: /Tetsu Kuroda/ }).click();
  await a.getByRole('button', { name: 'Usar Muralha, gasta 6 de fôlego' }).click();
  await a.waitForFunction(() => document.querySelector('[aria-label="Fôlego atual"]').value === '8');
  for (let i = 0; i < 40 && (await lerNpc(npc.id)).dados.folego.atual !== 8; i++) await a.waitForTimeout(100);
  assert.equal((await lerNpc(npc.id)).dados.folego.atual, 8);
  assert.deepEqual(await a.getByRole('tab').allInnerTexts().then((t) => t.map((x) => x.toLowerCase())), ['habilidades', 'atributos']);
  for (const nome of ['Editar', 'Trocar classe', 'Escrever outra habilidade', 'Tirar classe']) assert.equal(await a.getByRole('button', { name: nome }).count(), 0, nome);
  assert.ok(!(await a.content()).includes('Traiu'));
  await foto(a, 'emprestar-habilidades');
  await a.getByRole('tab', { name: 'Atributos' }).click();
  assert.equal(await a.getByLabel('Potência', { exact: true }).isDisabled(), true);
  assert.equal(await a.locator('html').evaluate((el) => el.scrollWidth <= innerWidth), true);
  await foto(a, 'emprestar-atributos');

  // O mestre muda o fôlego com a ficha aberta na mão dela: as duas telas se acertam.
  const agora = await lerNpc(npc.id);
  ok(await mestre.sb.from('fichas').update({ dados: { ...agora.dados, folego: { atual: 3, max: 16 } } }).eq('id', npc.id));
  await a.waitForFunction(() => document.querySelector('[aria-label="Fôlego atual"]').value === '3');

  await m.getByRole('button', { name: `Tirar Tetsu Kuroda de ${ana.usuario}` }).click();
  await m.getByRole('heading', { name: 'Emprestados agora' }).waitFor({ state: 'detached' });
  await a.getByText('não existe mais ou você não tem acesso').waitFor();
  assert.deepEqual(erros, []);
});
