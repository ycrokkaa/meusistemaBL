import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { cliente, contaNova, nomeNovo, DOMINIO } from './apoio.js';

const CAMP = 'id,nome,descricao,mestre_id';
const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };
const criarFicha = async (p, f) => ok(await p.sb.from('fichas').insert(f).select().single());

let mestre, ana, bia, fora, camp, codigo, fichaAna;

before(async () => {
  [mestre, ana, bia, fora] = await Promise.all(['mestre', 'ana', 'bia', 'fora'].map(contaNova));
  camp = ok(await mestre.sb.from('campanhas').insert({ nome: 'Seleção' }).select(CAMP).single());
  codigo = ok(await mestre.sb.rpc('codigo_da_campanha', { cid: camp.id }));
  for (const p of [ana, bia]) assert.equal(ok(await p.sb.rpc('entrar_na_campanha', { cod: ` ${codigo.toLowerCase()} ` })), camp.id);
  fichaAna = await criarFicha(ana, { nome: 'Isagi', numero: 11, campanha_id: camp.id });
});

test('visitante sem login não lê nada', async () => {
  for (const t of ['perfis', 'campanhas', 'participantes', 'fichas']) {
    assert.ok((await cliente().from(t).select('*')).error, t);
  }
  assert.ok((await cliente().rpc('entrar_na_campanha', { cod: codigo })).error);
});

test('usuário repetido ou fora do formato não cria conta', async () => {
  const criar = (email) => cliente().auth.signUp({ email, password: 'senha123' });
  assert.ok((await criar(`${ana.usuario}@${DOMINIO}`)).error);
  assert.ok((await criar(`${ana.usuario}@outro-dominio.com`)).error);
  assert.ok((await criar(`a.b@${DOMINIO}`)).error);
});

test('código errado não entra e devolve nulo', async () => {
  assert.equal(ok(await fora.sb.rpc('entrar_na_campanha', { cod: 'NAOEXISTE' })), null);
});

test('quem está de fora não vê campanha, ficha, participantes nem perfis', async () => {
  assert.deepEqual(ok(await fora.sb.from('campanhas').select(CAMP)), []);
  assert.deepEqual(ok(await fora.sb.from('fichas').select()), []);
  assert.deepEqual(ok(await fora.sb.from('participantes').select()), []);
  assert.deepEqual(ok(await fora.sb.from('perfis').select('usuario')), [{ usuario: fora.usuario }]);
});

test('jogador vê a campanha e os colegas, mas não o código nem a ficha dos outros', async () => {
  assert.equal(ok(await bia.sb.from('campanhas').select(CAMP)).length, 1);
  const nomes = ok(await bia.sb.from('perfis').select('usuario')).map((p) => p.usuario).sort();
  assert.deepEqual(nomes, [ana.usuario, bia.usuario, mestre.usuario].sort());
  assert.ok((await bia.sb.from('campanhas').select('codigo')).error);
  assert.equal(ok(await bia.sb.rpc('codigo_da_campanha', { cid: camp.id })), null);
  assert.equal(ok(await bia.sb.rpc('trocar_codigo', { cid: camp.id })), null);
  assert.deepEqual(ok(await bia.sb.from('fichas').select()), []);
  assert.deepEqual(ok(await bia.sb.from('fichas').update({ nome: 'x' }).eq('id', fichaAna.id).select()), []);
});

test('jogador não edita nem apaga a campanha, nem tira outro jogador', async () => {
  assert.deepEqual(ok(await bia.sb.from('campanhas').update({ nome: 'x' }).eq('id', camp.id).select(CAMP)), []);
  assert.deepEqual(ok(await bia.sb.from('campanhas').delete().eq('id', camp.id).select(CAMP)), []);
  assert.deepEqual(ok(await bia.sb.from('participantes').delete().eq('jogador_id', ana.id).select()), []);
});

test('mestre vê e edita a ficha do jogador, mas não apaga nem leva embora', async () => {
  const f = ok(await mestre.sb.from('fichas').update({ anotacoes: 'ok' }).eq('id', fichaAna.id).select().single());
  assert.equal(f.dono_id, ana.id);
  assert.deepEqual(ok(await mestre.sb.from('fichas').delete().eq('id', fichaAna.id).select()), []);
  assert.ok((await mestre.sb.from('fichas').update({ campanha_id: null }).eq('id', fichaAna.id)).error);
  const outra = ok(await mestre.sb.from('campanhas').insert({ nome: 'Outra' }).select(CAMP).single());
  assert.ok((await mestre.sb.from('fichas').update({ campanha_id: outra.id }).eq('id', fichaAna.id)).error);
});

test('só o mestre da campanha muda o despertar', async () => {
  const mudar = (p, id, despertar, resto = {}) => p.sb.from('fichas').update({ dados: { despertar }, ...resto }).eq('id', id).select();
  const f = await criarFicha(ana, { nome: 'Nagi', campanha_id: camp.id, dados: { despertar: 0 } });
  assert.match((await mudar(ana, f.id, 1)).error.message, /despertar_so_o_mestre/);
  assert.equal(ok(await mudar(mestre, f.id, 2)).length, 1);
  assert.equal(ok(await mudar(ana, f.id, 2)).length, 1); // salvar o resto da ficha continua valendo
  assert.ok((await ana.sb.from('fichas').update({ dados: {} }).eq('id', f.id)).error); // nem apagar o número
  assert.ok((await ana.sb.from('fichas').insert({ nome: 'x', dados: { despertar: 3 } })).error);
  // Nem levando a ficha para uma campanha própria na mesma gravação.
  const minha = ok(await ana.sb.from('campanhas').insert({ nome: 'Da Ana' }).select(CAMP).single());
  assert.ok((await mudar(ana, f.id, 9, { campanha_id: minha.id })).error);
  assert.equal(ok(await mestre.sb.from('fichas').select('dados').eq('id', f.id).single()).dados.despertar, 2);
  ok(await ana.sb.from('fichas').delete().eq('id', f.id));
  ok(await ana.sb.from('campanhas').delete().eq('id', minha.id));
});

test('ninguém muda o dono, nem cria ficha ou campanha em nome de outro', async () => {
  assert.ok((await ana.sb.from('fichas').update({ dono_id: bia.id }).eq('id', fichaAna.id)).error);
  assert.ok((await ana.sb.from('fichas').insert({ nome: 'x', dono_id: bia.id })).error);
  assert.ok((await ana.sb.from('campanhas').insert({ nome: 'x', mestre_id: bia.id })).error);
  assert.ok((await ana.sb.from('participantes').insert({ campanha_id: camp.id, jogador_id: fora.id })).error);
});

test('ficha não entra em campanha da qual o dono não participa', async () => {
  assert.ok((await fora.sb.from('fichas').insert({ nome: 'Intruso', campanha_id: camp.id })).error);
});

test('mestre cria ficha própria na campanha (NPC)', async () => {
  assert.equal((await criarFicha(mestre, { nome: 'NPC', campanha_id: camp.id })).campanha_id, camp.id);
});

test('edição em cima de versão velha não grava nada', async () => {
  const f = await criarFicha(bia, { nome: 'Bachira' });
  const editar = (nome) => bia.sb.from('fichas').update({ nome }).eq('id', f.id).eq('atualizada_em', f.atualizada_em).select();
  assert.equal(ok(await editar('A')).length, 1);
  assert.equal(ok(await editar('B')).length, 0);
});

test('trocar o código invalida o antigo', async () => {
  const novo = ok(await mestre.sb.rpc('trocar_codigo', { cid: camp.id }));
  assert.notEqual(novo, codigo);
  assert.equal(ok(await fora.sb.rpc('entrar_na_campanha', { cod: codigo })), null);
});

test('sair da campanha solta as fichas; apagar a campanha também', async () => {
  const caio = await contaNova('caio');
  const c = ok(await mestre.sb.from('campanhas').insert({ nome: nomeNovo('c') }).select(CAMP).single());
  const cod = ok(await mestre.sb.rpc('codigo_da_campanha', { cid: c.id }));
  const entrar = () => caio.sb.rpc('entrar_na_campanha', { cod });
  const daFicha = async (id) => ok(await caio.sb.from('fichas').select().eq('id', id).single()).campanha_id;

  ok(await entrar());
  const f = await criarFicha(caio, { nome: 'Chigiri', campanha_id: c.id });
  ok(await mestre.sb.from('participantes').delete().eq('campanha_id', c.id).eq('jogador_id', caio.id));
  assert.equal(await daFicha(f.id), null);

  ok(await entrar());
  ok(await caio.sb.from('fichas').update({ campanha_id: c.id }).eq('id', f.id));
  assert.equal(ok(await mestre.sb.from('campanhas').delete().eq('id', c.id).select(CAMP)).length, 1);
  assert.equal(await daFicha(f.id), null);
});
