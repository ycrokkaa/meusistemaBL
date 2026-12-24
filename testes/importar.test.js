import test from 'node:test';
import assert from 'node:assert/strict';
import { lerFichas, MODELO } from '../site/js/importar.js';
import { CLASSES as classes } from './classes.js';
import * as R from '../site/js/regras.js';
const ler = (v, mestre) => lerFichas(typeof v === 'string' ? v : JSON.stringify(v), classes, mestre);

test('o modelo que o site oferece importa sem erro', () => assert.deepEqual(ler(MODELO).erros, []));

test('soma a classe e os pontos a mais, sem ligar para acento e maiúscula', () => {
  const c = classes.find((x) => x.nome === 'Playmaker');
  const { fichas: [f], erros } = ler({ nome: ' Rin ', numero: 9, classe: 'PLAYMAKER', perna: 'esquerda', pontos_livres: { TECNICA: 1, potencia: 2 }, atributos_a_mais: { tecnica: 1 }, pericias_a_mais: { 'visao de jogo': 1, Mira: 3 }, folego: 15, passiva: 'Minha.', habilidades: [c.habilidades[0].nome.toUpperCase(), 'cavadinha', { nome: 'Inventada', custo: '9/11', efeito: 'x' }] });
  assert.deepEqual(erros, []);
  assert.equal(f.nome, 'Rin');
  const d = f.dados;
  assert.equal(d.atributos.tecnica, R.ATRIBUTO_INICIAL + c.atributos.tecnica + 2);
  assert.equal(d.pericias.visao, c.pericias.visao + 1);
  assert.deepEqual(d.periciasDeClasse, ['mira']);
  assert.deepEqual(d.folego, { atual: 15, max: 15 });
  assert.equal(d.perna, 'PE');
  assert.ok(d.passiva.startsWith('Minha.') && d.passiva.endsWith(c.passiva));
  assert.deepEqual(d.habilidades.map((h) => h.tipo), ['classe', 'geral', undefined]);
  // Reabrir não muda nada, e trocar de classe devolve só o que é da pessoa.
  assert.deepEqual(R.completar(structuredClone(d)), d);
  R.tirarClasse(d);
  assert.equal(d.atributos.tecnica, R.ATRIBUTO_INICIAL + 2);
  assert.deepEqual(d.pontosLivres, { tecnica: 1, potencia: 2 });
});

test('classe desativada não entra pela importação', () => {
  const lista = classes.map((c) => (c.nome === 'Playmaker' ? { ...c, desativada: true } : c));
  assert.match(lerFichas(JSON.stringify({ nome: 'Rin', classe: 'playmaker' }), lista, true).erros.join(), /Playmaker" está desativada/);
});

test('um erro em uma ficha impede todas, e cada erro diz onde está', () => {
  const casos = [
    ['{"fichas": [\n{"nome": "A",}\n]}', /JSON válido.*linha 2/],
    ['[]', /nenhuma ficha/],
    [[{ nome: 'Bom' }, {}], /^Ficha 2: falta o "nome"/],
    [{ nome: 'A', forca: 3 }, /não conheço o campo "forca"/],
    [{ nome: 'A', classe: 'Nada' }, /não existe a classe "Nada"/],
    [{ nome: 'A', numero: '7' }, /"numero" precisa ser um número/],
    [{ nome: 'A', pontos_livres: { Potência: 2, Agilidade: 2 } }, /soma 4. O máximo é 3/],
    [{ nome: 'A', pontos_livres: { Potência: -1 } }, /inteiro de 0 a 3/],
    [{ nome: 'A', pontos_livres: { Força: 1 } }, /"Força", que não existe/],
    [{ nome: 'A', atributos_a_mais: { Força: 1 } }, /"Força", que não existe/],
    [{ nome: 'A', atributos_a_mais: { Potência: 50 } }, /Potência ficaria com 51/],
    [{ nome: 'A', pericias_a_mais: { Mira: 11 } }, /Mira ficaria com 11/],
    [{ nome: 'A', habilidades: ['Voar'] }, /habilidade "Voar"/],
    [{ nome: 'A', habilidades: ['Tesoura', 'tesoura'] }, /repetida/],
    [{ nome: 'A', habilidades: ['Tesoura', 'Rabona', 'Cavadinha'] }, /1 habilidade\(s\) a mais/],
    [{ nome: 'A', habilidades: [{ nome: 'X', custo: 'muito' }] }, /escrita à mão/],
    [{ nome: 'A', perna: 'boa' }, /"perna"/],
    [[null], /objeto entre chaves/],
  ];
  for (const [entrada, esperado] of casos) {
    const { fichas, erros } = ler(entrada);
    assert.equal(fichas.length, 0);
    assert.match(erros.join('\n'), esperado);
  }
});

test('despertar só entra pelo mestre, e não libera habilidade', () => {
  const o = { nome: 'A', despertar: 1, habilidades: ['Tesoura', 'Rabona'] };
  assert.match(ler(o).erros[0], /só o mestre/);
  assert.deepEqual(ler(o, true).erros, []);
  assert.match(ler({ ...o, habilidades: [...o.habilidades, 'Cavadinha'] }, true).erros[0], /1 habilidade\(s\) a mais/);
});
