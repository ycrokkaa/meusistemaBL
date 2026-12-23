import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('site/temas.css', 'utf8');
const lista = [...readFileSync('site/js/tema.js', 'utf8').matchAll(/^ {2}\['(\w+)'/gm)].map((m) => m[1]);
const temas = Object.fromEntries([...css.matchAll(/\[data-tema="(\w+)"\] \{([^}]+)\}/g)].filter((m) => m[2].includes('--campo:'))
  .map(([, id, corpo]) => [id, Object.fromEntries([...corpo.matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]))]));

const luz = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('todo tema da lista tem cores, e o contrário', () => assert.deepEqual(Object.keys(temas).sort(), [...lista].sort()));

const TEXTO = [['tinta', 'folha'], ['tinta', 'papel'], ['tinta-leve', 'folha'], ['tinta-leve', 'papel'], ['acao', 'folha'], ['acao', 'papel'],
  ['perigo', 'folha'], ['sobre-campo', 'campo'], ['sobre-campo', 'campo-fundo'], ['campo', 'sobre-campo'], ['sobre-destaque', 'destaque'],
  ['sobre-quadro', 'quadro'], ['quadro-leve', 'quadro'], ['radar', 'quadro']];
for (const [id, t] of Object.entries(temas)) {
  test(`${id}: texto legível em todas as superfícies`, () => {
    for (const [frente, fundo] of TEXTO) {
      const c = contraste(t[frente], t[fundo]);
      assert.ok(c >= 4.5, `${frente} sobre ${fundo}: ${c.toFixed(2)}`);
    }
  });
}
