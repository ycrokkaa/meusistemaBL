import test from 'node:test';
import assert from 'node:assert/strict';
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
