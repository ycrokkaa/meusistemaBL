// O que o banco conta para o XP, e quem pode mexer nele.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { contaNova } from './apoio.js';

const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };
let mestre, ana, camp, x, y, isagi, partida;

const campanha = async (dono, nome) => ok(await dono.sb.from('campanhas').insert({ nome }).select('id').single()).id;
const feitos = async (quem = ana) => ok(await quem.sb.from('fichas').select('feitos').eq('id', isagi).single()).feitos;
const mudar = async (dados, id = partida) => ok(await mestre.sb.from('partidas').update(dados).eq('id', id).select('id').single());
const contar = async (d, r, c) => ok(await mestre.sb.rpc('contar', { pid: partida, jid: isagi, mais_dribles: d, mais_roubos: r, mais_chutes: c }));
const agora = () => new Date().toISOString();
const TUDO = { partidas: 1, fase1: 1, gols: 2, assistencias: 1, dribles: 3, roubos: 1, chutes: 2 };
const ZERO = { partidas: 0, fase1: 0, gols: 0, assistencias: 0, dribles: 0, roubos: 0, chutes: 0 };

before(async () => {
  [mestre, ana] = await Promise.all(['mestre', 'ana'].map(contaNova));
  camp = await campanha(mestre, 'Seleção');
  ok(await ana.sb.rpc('entrar_na_campanha', { cod: ok(await mestre.sb.rpc('codigo_da_campanha', { cid: camp })) }));
  isagi = ok(await ana.sb.from('fichas').insert({ nome: 'Isagi', campanha_id: camp }).select('id').single()).id;
  [x, y] = ok(await mestre.sb.from('times').insert(['X', 'Y'].map((nome) => ({ campanha_id: camp, fase: 1, grupo: 'G', nome }))).select('id'));
  const gols = [{ autor: isagi }, { autor: isagi, assistencia: 'npc' }, { autor: 'npc', assistencia: isagi }, { autor: isagi, contra: true }, { autor: null }];
  partida = ok(await mestre.sb.from('partidas').insert({ campanha_id: camp, fase: 1, time_a: x.id, time_b: y.id, dados: { a: { jogadores: [{ id: isagi, nome: 'Isagi' }] }, b: { jogadores: [] }, gols } }).select('id').single()).id;
  await contar(3, 1, 2);
});

test('conta só partida encerrada, sem gol contra, e reabrir desfaz', async () => {
  assert.deepEqual(await feitos(), {});
  await mudar({ encerrada_em: agora() });
  assert.deepEqual(await feitos(), TUDO);
  await contar(1, 0, 0); // corrigir depois de encerrada
  assert.equal((await feitos()).dribles, 4);
  await contar(-1, 0, 0);
  await mudar({ encerrada_em: null });
  assert.deepEqual(await feitos(), ZERO);
  await mudar({ encerrada_em: agora() });
});

test('soma as partidas, e apagar uma tira só o que veio dela', async () => {
  const outra = ok(await mestre.sb.from('partidas').insert({ campanha_id: camp, fase: 1, time_a: x.id, time_b: y.id, dados: { gols: [{ autor: isagi }] } }).select('id').single()).id;
  await mudar({ encerrada_em: agora() }, outra);
  assert.deepEqual(await feitos(), { ...TUDO, gols: 3 });
  ok(await mestre.sb.from('partidas').delete().eq('id', outra));
  assert.deepEqual(await feitos(), TUDO);
});

test('só a 1ª fase conta para o treino', async () => {
  const times = ok(await mestre.sb.from('times').insert(['P', 'Q'].map((nome) => ({ campanha_id: camp, fase: 2, nome }))).select('id'));
  const segunda = ok(await mestre.sb.from('partidas').insert({ campanha_id: camp, fase: 2, time_a: times[0].id, time_b: times[1].id, dados: { a: { jogadores: [] }, b: { jogadores: [{ id: isagi, nome: 'Isagi' }] } } }).select('id').single()).id;
  await mudar({ encerrada_em: agora() }, segunda);
  assert.deepEqual(await feitos(), { ...TUDO, partidas: 2 });
  ok(await mestre.sb.from('partidas').delete().eq('id', segunda));
  assert.deepEqual(await feitos(), TUDO);
});

test('ninguém escreve o que foi contado, e só o mestre dá XP à mão', async () => {
  for (const p of [ana, mestre]) assert.ok((await p.sb.from('fichas').update({ feitos: { gols: 99 } }).eq('id', isagi)).error);
  assert.ok((await ana.sb.from('fichas').insert({ nome: 'x', feitos: { gols: 99 } })).error);
  const dar = (p, xpDoMestre) => p.sb.from('fichas').update({ dados: { xpDoMestre } }).eq('id', isagi).select('id');
  assert.match((await dar(ana, 5)).error.message, /xp_so_o_mestre/);
  assert.ok((await ana.sb.from('fichas').insert({ nome: 'x', dados: { xpDoMestre: 5 } })).error);
  assert.equal(ok(await dar(mestre, 5)).length, 1);
  assert.equal(ok(await dar(ana, 5)).length, 1); // salvar o resto da ficha continua valendo
  assert.ok((await ana.sb.from('fichas').update({ dados: {} }).eq('id', isagi)).error);
});

test('sair guarda o XP, outra campanha usa as partidas dela, e apagar a campanha não apaga o XP', async () => {
  const ir = async (campanha_id) => ok(await ana.sb.from('fichas').update({ campanha_id }).eq('id', isagi).select('id').single());
  const dela = await campanha(ana, 'Da Ana');
  await ir(null);
  assert.deepEqual(await feitos(), TUDO);
  await ir(dela);
  assert.deepEqual(await feitos(), ZERO);
  await ir(camp);
  assert.deepEqual(await feitos(), TUDO);
  ok(await mestre.sb.from('campanhas').delete().eq('id', camp));
  assert.deepEqual(await feitos(), TUDO);
});
