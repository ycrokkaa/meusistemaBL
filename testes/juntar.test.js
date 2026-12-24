import test from 'node:test';
import assert from 'node:assert/strict';
import { bate, igual, trazer } from '../site/js/juntar.js';

const base = { folego: { atual: 14, max: 16 }, atributos: { agilidade: 3 }, despertar: 0, habilidades: [{ nome: 'A' }] };
const com = (mais) => ({ ...structuredClone(base), ...mais });

test('cada um mexeu numa coisa: ficam as duas, no mesmo objeto da tela', () => {
  const meu = com({ folego: { atual: 6, max: 16 } });
  const [folego, habilidades] = [meu.folego, meu.habilidades];
  const deles = com({ folego: { atual: 14, max: 20 }, despertar: 1 });
  assert.equal(bate(base, meu, deles), false);
  trazer(base, meu, deles);
  assert.deepEqual(meu, com({ folego: { atual: 6, max: 20 }, despertar: 1 }));
  assert.ok(meu.folego === folego && meu.habilidades === habilidades);
});
test('os dois mudaram a mesma coisa: só bate se ficou diferente', () => {
  const meu = com({ folego: { atual: 6, max: 16 } });
  assert.equal(bate(base, meu, com({ folego: { atual: 10, max: 16 } })), true);
  assert.equal(bate(base, meu, com({ folego: { atual: 6, max: 16 } })), false);
  assert.equal(bate(base, com({ habilidades: [] }), com({ habilidades: [{ nome: 'A' }, { nome: 'B' }] })), true);
});
test('igual não liga para a ordem das chaves', () => {
  assert.ok(igual({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 }));
  assert.ok(!igual([1], { 0: 1 }));
  assert.ok(!igual(null, {}));
});
