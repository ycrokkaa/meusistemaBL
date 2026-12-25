import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../site/js/fases.js';
import { rolar } from '../site/js/regras.js';

let relogio = Date.parse('2026-01-01');
const agora = () => new Date(relogio += 60000).toISOString();
const j = (nome) => ({ id: nome, nome, numero: null });
const time = (id, fase, ...jogadores) => ({ id, nome: id, fase, grupo: 'G', jogadores: jogadores.map(j) });
const gol = (lado, autor = null, assistencia = null, contra = false) => ({ lado, autor, assistencia, contra });
function jogo(a, b, gols, roubado = null) {
  const criada_em = agora();
  return {
    id: `${a.id}${b.id}${criada_em}`, fase: a.fase, time_a: a.id, time_b: b.id, criada_em, encerrada_em: agora(),
    dados: { a: { nome: a.nome, jogadores: a.jogadores }, b: { nome: b.nome, jogadores: b.jogadores }, gols, roubado },
  };
}

test('tabela do grupo: pontos, saldo, jogos que faltam e quem tem mais pontos em quem cai', () => {
  const [x, y, z] = [time('X', 1, 'Barou'), time('Y', 1, 'Niko'), time('Z', 1, 'Isagi', 'Bachira')];
  const jogos = [
    jogo(x, z, [gol('a', 'Barou'), gol('a', 'Barou'), gol('b', 'Isagi', 'Bachira')]),
    jogo(y, z, [gol('a', 'Niko'), gol('b', 'Isagi')]),
  ];
  const [g] = F.grupos([x, y, z], jogos);
  assert.deepEqual(g.linhas.map((l) => [l.time.id, l.pontos, l.saldo, l.passa]), [['X', 3, 1, true], ['Y', 1, 0, true], ['Z', 1, -1, false]]);
  assert.deepEqual(g.faltam.map((p) => p.map((t) => t.id)), [['X', 'Y']]);
  assert.deepEqual(g.linhas[2].melhores, []); // sem as contagens, que só o mestre recebe
  const quemPassa = (contagens) => F.grupos([x, y, z], jogos, contagens)[0].linhas[2].melhores.map((a) => [a.nome, a.pontos]);
  assert.deepEqual(quemPassa([]), [['Isagi', 4]]);
  // Bachira não fez gol, mas passa com 1 assistência e 4 roubos.
  assert.deepEqual(quemPassa([{ partida_id: jogos[0].id, jogador_id: 'Bachira', dribles: 0, roubos: 4 }]), [['Bachira', 5]]);
  assert.deepEqual(F.artilharia(jogos, 1).map((a) => [a.nome, a.pontos]), [['Barou', 600], ['Isagi', 600], ['Niko', 300], ['Bachira', 150]]);
});

test('pontos do jogador: drible que sobra vai para a outra partida, e empate é por gols', () => {
  const [x, y] = [time('X', 1, 'Barou', 'Kira'), time('Y', 1, 'Niko')];
  const jogos = [jogo(x, y, [gol('a', 'Barou'), gol('b', 'Barou', null, true)]), { ...jogo(x, y, []), encerrada_em: null }];
  const conta = (i, jogador_id, dribles, roubos) => ({ partida_id: jogos[i].id, jogador_id, dribles, roubos });
  const pontos = (...c) => F.pontuacao(jogos, c, 1).map((j) => [j.nome, j.pontos]);
  assert.deepEqual(pontos(conta(0, 'Kira', 1, 0), conta(1, 'Kira', 1, 1)), [['Barou', 2], ['Kira', 2]]);
  assert.deepEqual(pontos(conta(0, 'Niko', 3, 0)), [['Barou', 2], ['Niko', 1]]);
  assert.deepEqual(F.pontuacao(jogos, [], 2), []);
  assert.deepEqual(F.melhoresDoTime(F.pontuacao(jogos, [conta(0, 'Kira', 0, 2)], 1)).map((j) => j.nome), ['Barou']);
  const [a, b] = ['Kira', 'Barou'].map((nome) => ({ nome, pontos: 3, gols: 1 }));
  assert.equal(F.melhoresDoTime([a, b]).length, 2);
});

test('rodadas: cada dupla joga uma vez, ninguém joga duas vezes na rodada e a folga é justa', () => {
  assert.deepEqual(F.rodadas([time('A', 1)]), []);
  for (let n = 2; n <= 9; n++) {
    const times = [...Array(n)].map((_, i) => time(`T${i}`, 1));
    const lista = F.rodadas(times);
    assert.equal(lista.length, n % 2 ? n : n - 1);
    const duplas = lista.flatMap((r) => r.jogos.map((j) => j.map((t) => t.id).sort().join()));
    assert.equal(duplas.length, n * (n - 1) / 2);
    assert.equal(new Set(duplas).size, duplas.length);
    for (const r of lista) {
      const nela = [...r.jogos.flat(), r.folga].filter(Boolean).map((t) => t.id);
      assert.equal(new Set(nela).size, n);
      assert.equal(nela.length, n);
    }
    if (n % 2) assert.equal(new Set(lista.map((r) => r.folga.id)).size, n);
    assert.deepEqual(F.rodadas([...times].reverse()), lista); // a ordem da lista não muda o sorteio
  }
});

test('calendário aproveita a partida que já existe, em qualquer lado', () => {
  const [x, y, z] = ['X', 'Y', 'Z'].map((n) => time(n, 1));
  const jogos = [jogo(z, x, [gol('a')]), { ...jogo(x, y, []), encerrada_em: null }];
  const todos = F.calendario([x, y, z], jogos).flatMap((r) => r.jogos);
  const de = (...ids) => todos.find((j) => ids.includes(j.a.id) && ids.includes(j.b.id)).partida;
  assert.deepEqual([de('X', 'Z'), de('X', 'Y'), de('Y', 'Z')], [jogos[0], jogos[1], null]);
  assert.equal(F.calendario([x, y, z], jogos).filter((r) => r.feita).length, 1);
});

test('empate total no corte é avisado; partida aberta e gol contra não contam para jogador', () => {
  const [x, y, z] = [time('X', 1, 'Barou'), time('Y', 1), time('Z', 1)];
  const jogos = [jogo(x, y, [gol('a')]), jogo(x, z, [gol('a')]), { ...jogo(y, z, [gol('a')]), encerrada_em: null }];
  assert.equal(F.grupos([x, y, z], jogos)[0].empateNoCorte, true);
  const contra = [jogo(x, y, [gol('b', 'Barou', null, true)])];
  assert.deepEqual(F.artilharia(contra, 1), []);
  assert.equal(F.vencedor(contra[0].dados), 'b');
});

test('prova: passa quem faz os 100 gols, na ordem do tempo', () => {
  const r = F.classificarProva([{ nome: 'A', gols: 100, minuto: 80 }, { nome: 'B', gols: 99, minuto: 90 }, { nome: 'C', gols: 100, minuto: 50 }]);
  assert.deepEqual(r.map((x) => [x.nome, x.passou]), [['C', true], ['A', true], ['B', false]]);
});

test('2ª fase: o vencedor leva um jogador, e quem sobra sozinho no 2x2 cai', () => {
  const [rin, isagi, barou] = [time('Rin', 2, 'Rin', 'Aryu', 'Tokimitsu'), time('Isagi', 2, 'Isagi', 'Nagi', 'Bachira'), time('Barou', 2, 'Barou', 'Naruhaya')];
  const times = [rin, isagi, barou];
  const primeiro = jogo(rin, isagi, [gol('a', 'Rin')], 'Bachira');
  const segundo = jogo({ ...isagi, jogadores: [j('Isagi'), j('Nagi')] }, barou, [gol('a', 'Nagi')], 'Barou');
  const { times: atuais, eliminados } = F.segundaFase(times, [segundo, primeiro]);
  assert.deepEqual(atuais.map((t) => t.jogadores.map((x) => x.id)), [['Rin', 'Aryu', 'Tokimitsu', 'Bachira'], ['Isagi', 'Nagi', 'Barou']]);
  assert.deepEqual(eliminados.map((x) => x.id), ['Naruhaya']);
  assert.equal(isagi.jogadores.length, 3); // não mexe no que veio do banco
  assert.equal(F.temPartidaDepois(primeiro, [primeiro, segundo]), true);
  assert.equal(F.temPartidaDepois(segundo, [primeiro, segundo]), false);
  // Wild Card: volta num time novo e sai da lista de eliminados.
  assert.deepEqual(F.segundaFase([...times, time('Novo', 2, 'Naruhaya', 'Kunigami')], [primeiro, segundo]).eliminados, []);
});

test('dado do escudo: maior face, 20 soma 10 e qualquer 1 tira 3', () => {
  const fixo = (...faces) => () => faces.shift();
  assert.equal(rolar(2, 5, fixo(7, 12)).total, 17);
  assert.equal(rolar(2, 5, fixo(20, 1)).total, 32);
  assert.equal(rolar(2, 5, fixo(1, 1)).total, 3);
});

test('sorteio divide as pessoas e as posições por igual, sem perder ninguém', () => {
  const pessoas = ['Defensor', 'Meio-campista', 'Atacante'].flatMap((posicao, i) => Array.from({ length: [3, 2, 11][i] }, (_, n) => ({ id: `${posicao}${n}`, posicao })));
  for (let vez = 0; vez < 200; vez++) {
    const destino = F.sortear(pessoas, [[], [], [], []]);
    assert.equal(destino.size, 16);
    const contar = (filtro) => [0, 1, 2, 3].map((t) => pessoas.filter((p) => destino.get(p.id) === t && filtro(p)).length);
    assert.deepEqual(contar(() => true), [4, 4, 4, 4]);
    for (const posicao of F.POSICOES) {
      const n = contar((p) => p.posicao === posicao);
      assert.ok(Math.max(...n) - Math.min(...n) <= 1, `${posicao}: ${n}`);
    }
  }
});

test('sorteio completa primeiro o time menor e varia de uma vez para outra', () => {
  const tres = [1, 2, 3].map((n) => ({ id: `${n}`, posicao: 'Atacante' }));
  assert.deepEqual([...F.sortear(tres, [[{}, {}, {}], []]).values()], [1, 1, 1]);
  const vistos = new Set(Array.from({ length: 60 }, () => JSON.stringify([...F.sortear(tres, [[], [], []])].sort())));
  assert.equal(vistos.size, 6);
});
