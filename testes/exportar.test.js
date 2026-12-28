import test from 'node:test';
import assert from 'node:assert/strict';
import { exportarFicha } from '../site/js/exportar.js';
import { lerFichas } from '../site/js/importar.js';
import { CLASSES as classes } from './classes.js';
import * as R from '../site/js/regras.js';

const comRegra = (slug, regra) => classes.map((c) => (c.slug === slug ? { ...c, ...regra } : c));
const ficha = (dados, resto = {}) => ({ nome: 'Rin', numero: 10, anotacoes: 'Atacante.\nFrio.', feitos: {}, dados, ...resto });
const voltar = (f, lista = classes, mestre = true, comFotos = false) => {
  const arquivo = exportarFicha(f, lista, comFotos);
  const lido = lerFichas(JSON.stringify(arquivo), lista, mestre);
  return { arquivo: arquivo.fichas[0], ...lido, volta: lido.fichas[0] };
};
const igual = (volta, f, menos = []) => {
  const limpar = (d) => { const c = R.completar(JSON.parse(JSON.stringify(d))); for (const k of ['xpDoMestre', 'treinos', ...menos]) delete c[k]; return c; };
  assert.deepEqual(limpar(volta.dados), limpar(f.dados));
};

test('toda classe volta igual, com pontos, passiva e habilidade', () => {
  for (const c of classes) {
    const d = R.completar({ idade: '17', altura: '1,80 m', perna: 'PD/PE' });
    R.usarClasse(d, c);
    R.porPontoLivre(d, 'tecnica', 2);
    d.atributos.potencia += 3;
    d.pericias.chute -= 1;
    R.rolarFolego(d, 'potencia', 4);
    d.folego.atual -= 5;
    d.habilidades.push({ ...R.copiaDaHabilidade(c.habilidades[0]), tipo: 'classe', daClasse: true });
    const f = ficha(d);
    const { volta, erros, arquivo } = voltar(f);
    if (c.desativada) { assert.match(erros.join(), /desativada/); continue; }
    assert.deepEqual(erros, [], c.nome);
    igual(volta, f);
    assert.deepEqual([volta.nome, volta.numero, volta.anotacoes], [f.nome, f.numero, f.anotacoes]);
    assert.equal(arquivo.passiva_inteira, undefined);
    // Mudar o atributo depois continua mexendo no fôlego, como na ficha de origem.
    for (const x of [volta.dados, d]) { x.atributos.potencia += 4; R.acompanharFolego(x); }
    assert.deepEqual(volta.dados.folego, d.folego);
  }
});

test('ficha vazia e ficha com classe escrita à mão voltam iguais', () => {
  for (const d of [R.completar(), R.completar({ classe: 'Minha classe', passiva: 'Só minha.', periciasDeClasse: ['mira'], folego: { atual: 3, max: 20 } })]) {
    const { volta, erros } = voltar(ficha(d, { numero: null }));
    assert.deepEqual(erros, []);
    igual(volta, ficha(d));
    assert.equal(volta.numero, null);
  }
});

test('texto que a pessoa mudou volta como estava', () => {
  const c = classes.find((x) => x.nome === 'Playmaker');
  for (const passiva of [`Minha.\n\n${c.passiva}`, `${c.passiva}\n\nDepois.`, 'Outra.', '']) {
    const d = R.completar();
    R.usarClasse(d, c);
    d.passiva = passiva;
    d.habilidades = [
      { nome: c.habilidades[0].nome, custo: '7', efeito: 'Mudei.', tipo: 'classe' },
      { ...R.copiaDaHabilidade(R.HABILIDADES_GERAIS[0]), custo: '3', tipo: 'geral' }, { ...R.copiaDaHabilidade(R.HABILIDADES_GERAIS[1]), tipo: 'geral' },
      { nome: 'Inventada', custo: '9/11', efeito: 'x', sorteio: { bonus: 3, minimo: 2 } }, { nome: 'Inventada', custo: 0, efeito: '' },
    ];
    const { volta, erros } = voltar(ficha(d));
    assert.deepEqual(erros, []);
    igual(volta, ficha(d));
  }
});

test('XP vira do mestre e mantém as habilidades do nível; para o jogador, avisa', () => {
  const d = R.completar({ habilidades: R.HABILIDADES_GERAIS.slice(0, 3).map((x) => ({ ...R.copiaDaHabilidade(x), tipo: 'geral' })), despertar: 0, xpDoMestre: 1 }, { gols: 5 });
  const f = ficha(d, { feitos: { gols: 5 } });
  const { volta, erros, arquivo } = voltar(f);
  assert.deepEqual(erros, []);
  assert.equal(arquivo.xp, 16);
  assert.equal(volta.dados.xpDoMestre, 16);
  assert.equal(R.completar(volta.dados).nivel, d.nivel);
  igual(volta, f);

  d.habilidades.pop();
  const doJogador = voltar(f, classes, false);
  assert.deepEqual(doJogador.erros, []);
  assert.match(doJogador.avisos[0], /XP do arquivo \(16\) não entra/);
  assert.equal(doJogador.volta.dados.xpDoMestre, 0);
});

test('treino vai somado, sem a ficha nova ficar devendo treino', () => {
  const d = R.completar({ folego: { atual: 10, max: 10 } }, { fase1: 2 });
  R.treinar(d, { fase1: 2 }, { tipo: 'atributo', id: 'potencia' });
  R.treinar(d, { fase1: 2 }, { tipo: 'folego' });
  const { volta } = voltar(ficha(d));
  assert.equal(volta.dados.atributos.potencia, 2);
  assert.equal(volta.dados.folego.max, 14);
  assert.equal(R.treinosQueFaltam(volta.dados, { fase1: 1 }), 1);
});

test('escolhas da passiva, perícias trocadas e cópias voltam', () => {
  const slug = '07-atacante-completo';
  const lista = comRegra(slug, { trocaDePericia: { quantas: 2, por: 'reflexo' }, bonusDaPassiva: { escolher: { quantas: 2, bonus: 2 } } });
  const c = lista.find((x) => x.slug === slug);
  const outra = lista.find((x) => x.nome === 'Playmaker');
  const d = R.completar();
  R.usarClasse(d, c);
  Object.assign(d.pontosDaClasse, { escolhidas: ['passe', 'chute'], trocadas: ['drible', 'roubo'] });
  R.confirmarTrocas(d);
  d.habilidades = [
    R.novaCopia({ hab: outra.habilidades[0], tipo: 'classe', slug: outra.slug, classe: outra.nome }, null),
    R.novaCopia({ hab: R.HABILIDADES_GERAIS[0], tipo: 'geral' }, null),
    R.novaCopia({ hab: { nome: 'Mudada', custo: '4', efeito: 'y' }, tipo: 'geral' }, null),
  ];
  const f = ficha(d);
  const { volta, erros, arquivo } = voltar(f, lista);
  assert.deepEqual(erros, []);
  igual(volta, f);
  assert.deepEqual(arquivo.habilidades[0], { nome: outra.habilidades[0].nome, copia: 'classe', de: 'Playmaker' });
  // Cópia só vale para a classe que copia, e dentro do limite.
  const ler = (o) => lerFichas(JSON.stringify(o), lista, true).erros.join();
  assert.match(ler({ ...arquivo, habilidades: Array(2).fill(arquivo.habilidades[0]) }), /2 cópia\(s\).*máximo é 1/);
  assert.match(ler({ nome: 'A', habilidades: [arquivo.habilidades[1]] }), /1 cópia\(s\).*máximo é 0/);
  assert.match(ler({ nome: 'A', pericias_trocadas: ['Passe'] }), /não vale para ficha sem classe/);
  assert.match(ler({ ...arquivo, pericias_da_passiva: ['Passe', 'passe'] }), /repetida/);
});

test('fotos só vão quando pedidas, e imagem estranha é recusada', () => {
  const img = 'data:image/png;base64,iVBORw0KGgo=';
  const d = R.completar({ token: { borda: 'aro', cor: '#1f5bff', zoom: 1.5, x: 0, y: 0.7 } });
  const f = ficha(d, { foto: img, foto_carta: null, foto_token: null, token_pronto: img });
  assert.equal(voltar(f).arquivo.foto, undefined);
  const { volta, erros } = voltar(f, classes, true, true);
  assert.deepEqual(erros, []);
  assert.deepEqual([volta.foto, volta.token_pronto, 'foto_carta' in volta], [img, img, false]);
  igual(volta, f);
  for (const o of [{ foto: 'https://x.y/z.png' }, { foto: 5 }, { token_pronto: 'data:image/jpeg;base64,AA' }, { token: { borda: 'aro', cor: 'red' } }]) {
    assert.equal(lerFichas(JSON.stringify({ nome: 'A', ...o }), classes).erros.length, 1);
  }
});
