import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as R from '../site/js/regras.js';

test('um dado a mais a cada 3 pontos de atributo', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 8, 9, 12].map(R.dados), [1, 1, 2, 2, 3, 3, 4, 5]);
});
test('rolagem mostra o bônus com sinal', () => {
  assert.deepEqual([R.rolagem(1, 0), R.rolagem(3, 5), R.rolagem(6, -2)], ['1d20', '2d20 + 5', '3d20 − 2']);
});
test('toda perícia dos atributos tem nome, e nenhuma fica fora da ficha', () => {
  assert.deepEqual([...new Set(R.ATRIBUTOS.flatMap((a) => a.pericias))].sort(), Object.keys(R.PERICIAS).sort());
});
test('ficha vazia começa com atributos em 1; a salva mantém o que tem', () => {
  assert.equal(R.completar({}).atributos.potencia, 1);
  const f = R.completar({ atributos: { velocidade: 4 }, pericias: { corrida: 5 } });
  assert.equal(R.deslocamento(f), 19);
  assert.equal(f.atributos.tecnica, 1);
});
test('média dos dados conta o crítico', () => {
  assert.equal(R.mediaDosDados(1), 10.5);
  assert.ok(Math.abs(R.mediaDosDados(2) - 14.775) < 1e-9); // 13,825 + 10 × (0,0975 − 0,0025)
});
test('pesos de cada área somam 1 e usam perícias que existem', () => {
  for (const a of R.AREAS) {
    assert.ok(Math.abs(Object.values(a.pesos).reduce((x, y) => x + y, 0) - 1) < 1e-9, a.nome);
    for (const id of Object.keys(a.pesos)) assert.ok(R.PERICIAS[id], id);
  }
});
test('notas: ficha nova dá 40, mais atributo e perícia sobem, e nunca passa de 99', () => {
  const nova = R.notas(R.completar({}));
  assert.equal(nova.geral, 40);
  assert.ok(nova.areas.every((a) => a.nota === 40 && R.letra(a.nota) === 'E'));
  const veloz = R.notas(R.completar({ atributos: { velocidade: 6 }, pericias: { corrida: 8 } })).areas;
  assert.ok(veloz[0].nota > 60);
  assert.equal(veloz[1].nota, 40);
  assert.equal(R.notas(R.completar({ atributos: { potencia: 50 }, pericias: { chute: 50, pontaria: 50, cabeceio: 50 } })).areas[1].nota, 99);
});
test('perícia em dois atributos usa o melhor', () => {
  const dri = (atributos) => R.notas(R.completar({ atributos })).areas[3].nota;
  assert.ok(dri({ agilidade: 9 }) > dri({}));
});

const CLASSES = JSON.parse(readFileSync(new URL('../site/classes/classes.json', import.meta.url)));
test('toda classe tem imagem e só usa atributos e perícias que existem', () => {
  assert.equal(CLASSES.length, 73);
  assert.equal(new Set(CLASSES.map((c) => c.slug)).size, 73);
  for (const c of CLASSES) {
    assert.ok(existsSync(new URL(`../site/${R.imagemDaClasse(c.slug)}`, import.meta.url)), c.slug);
    for (const id of Object.keys(c.atributos)) assert.ok(R.ATRIBUTOS.some((a) => a.id === id), `${c.slug} ${id}`);
    for (const id of Object.keys(c.pericias)) assert.ok(R.PERICIAS[id], `${c.slug} ${id}`);
    for (const h of c.habilidades) assert.ok(h.nome && h.efeito && R.custos(h).every((n) => n > 0 && n < 100), `${c.slug} ${h.nome}`);
  }
});
test('trocar e tirar a classe devolve o que foi digitado à mão', () => {
  const f = R.completar({ pericias: { passe: 2 }, periciasDeClasse: ['mira'], passiva: 'Minha', habilidades: [{ nome: 'Toque leve', custo: 4, efeito: 'x' }] });
  const antes = structuredClone(f);
  for (const c of CLASSES) R.usarClasse(f, c);
  const ultima = CLASSES.at(-1);
  assert.equal(f.pericias.passe, 2 + (ultima.pericias.passe ?? 0));
  R.tirarClasse(f);
  assert.deepEqual(f, antes);
  // Habilidade editada pela pessoa deixa de ser da classe e fica.
  R.usarClasse(f, CLASSES[0]);
  delete f.habilidades[1].daClasse;
  R.tirarClasse(f);
  assert.deepEqual(f.habilidades.map((h) => h.nome), ['Toque leve', CLASSES[0].habilidades[0].nome]);
  f.habilidades.pop();
  R.usarClasse(f, CLASSES[0], false);
  assert.deepEqual([f.classe, f.atributos, f.habilidades], [CLASSES[0].nome, antes.atributos, antes.habilidades]);
});
test('endereço da imagem não aceita nada além do nome da classe', () => {
  assert.equal(R.imagemDaClasse(undefined), null); // ficha nova, ainda sem classe
  assert.equal(R.imagemDaClasse('../x'), null);
  assert.equal(R.imagemDaClasse(''), null);
});
