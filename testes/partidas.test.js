// Quem pode o quê nas partidas, direto no banco local.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { cliente, contaNova } from './apoio.js';

const TABELAS = ['times', 'partidas', 'provas', 'notas_do_mestre'];
const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };
let mestre, ana, fora, camp, outra, x, y, partida;

before(async () => {
  [mestre, ana, fora] = await Promise.all(['mestre', 'ana', 'fora'].map(contaNova));
  camp = ok(await mestre.sb.from('campanhas').insert({ nome: 'Seleção' }).select('id').single()).id;
  outra = ok(await fora.sb.from('campanhas').insert({ nome: 'Outra' }).select('id').single()).id;
  ok(await ana.sb.rpc('entrar_na_campanha', { cod: ok(await mestre.sb.rpc('codigo_da_campanha', { cid: camp })) }));
  [x, y] = ok(await mestre.sb.from('times').insert(['X', 'Y'].map((nome) => ({ campanha_id: camp, fase: 1, grupo: 'G', nome }))).select());
  partida = ok(await mestre.sb.from('partidas').insert({ campanha_id: camp, fase: 1, time_a: x.id, time_b: y.id }).select().single());
  ok(await mestre.sb.from('provas').upsert({ campanha_id: camp, resultados: [] }));
  for (const texto of ['a', 'segredo']) ok(await mestre.sb.from('notas_do_mestre').upsert({ campanha_id: camp, texto }));
});

test('jogador lê times, partidas e prova, mas nunca as notas do mestre', async () => {
  assert.equal(ok(await ana.sb.from('times').select()).length, 2);
  assert.equal(ok(await ana.sb.from('partidas').select()).length, 1);
  assert.equal(ok(await ana.sb.from('provas').select()).length, 1);
  assert.deepEqual(ok(await ana.sb.from('notas_do_mestre').select()), []);
  assert.equal(ok(await mestre.sb.from('notas_do_mestre').select().single()).texto, 'segredo');
});

test('quem está de fora e visitante não leem nada', async () => {
  for (const t of TABELAS) {
    assert.deepEqual(ok(await fora.sb.from(t).select()), [], t);
    assert.ok((await cliente().from(t).select()).error, t);
  }
});

test('jogador não cria, muda nem apaga', async () => {
  assert.ok((await ana.sb.from('times').insert({ campanha_id: camp, fase: 1, nome: 'Z' })).error);
  assert.ok((await ana.sb.from('partidas').insert({ campanha_id: camp, fase: 1, time_a: x.id, time_b: y.id })).error);
  assert.ok((await ana.sb.from('provas').upsert({ campanha_id: camp, resultados: [] })).error);
  assert.ok((await ana.sb.from('notas_do_mestre').insert({ campanha_id: camp, texto: 'x' })).error);
  assert.deepEqual(ok(await ana.sb.from('partidas').update({ dados: {} }).eq('id', partida.id).select()), []);
  assert.deepEqual(ok(await ana.sb.from('times').delete().eq('id', x.id).select()), []);
});

test('partida não mistura campanhas nem fases, e time que jogou não é apagado', async () => {
  assert.ok((await fora.sb.from('partidas').insert({ campanha_id: outra, fase: 1, time_a: x.id, time_b: y.id })).error);
  assert.ok((await mestre.sb.from('partidas').insert({ campanha_id: camp, fase: 2, time_a: x.id, time_b: y.id })).error);
  assert.ok((await mestre.sb.from('times').delete().eq('id', x.id)).error);
});

test('versão velha da partida não grava, e apagar a campanha leva tudo junto', async () => {
  const mudar = (dados) => mestre.sb.from('partidas').update({ dados }).eq('id', partida.id).eq('atualizada_em', partida.atualizada_em).select();
  assert.equal(ok(await mudar({ a: 1 })).length, 1);
  assert.equal(ok(await mudar({ a: 2 })).length, 0);
  ok(await mestre.sb.from('campanhas').delete().eq('id', camp));
  for (const t of TABELAS) assert.deepEqual(ok(await mestre.sb.from(t).select()), [], t);
});
