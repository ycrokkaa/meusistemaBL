import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CLASSES, GERAIS } from './classes.js';
import * as R from '../site/js/regras.js';

test('1 dado, e mais um a cada 3 pontos de atributo', () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15].map(R.dados), [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
});
test('rolagem mostra o bônus com sinal', () => {
  const f = R.completar({ atributosDeZero: true, atributos: { potencia: 1, tecnica: 4, velocidade: 6 }, pericias: { passe: 5, corrida: -2 } });
  assert.deepEqual([R.rolagem(f, 'potencia', 'chute'), R.rolagem(f, 'tecnica', 'passe'), R.rolagem(f, 'velocidade', 'corrida')], ['1d20', '2d20 + 5', '3d20 − 2']);
});
test('sem fôlego: de 0 para baixo, -1 dado e -3 em tudo, até voltar a 1', () => {
  const com = (atual, max = 14) => R.completar({ atributosDeZero: true, atributos: { potencia: 1, tecnica: 4, velocidade: 6 }, pericias: { passe: 5, corrida: 2 }, folego: { atual, max } });
  const ve = (f) => [R.rolagem(f, 'potencia', 'chute'), R.rolagem(f, 'tecnica', 'passe'), R.deslocamento(f), R.defesaCorpo(f), R.atencao(f)];
  const bem = ['1d20', '2d20 + 5', 18, 10, 12];
  const mal = ['menor de 2d20 − 3', '1d20 + 2', 15, 7, 9];
  assert.deepEqual([1, 0, -5, -13].map((n) => ve(com(n))), [bem, mal, mal, mal]);
  assert.deepEqual(ve(com(0, 0)), bem); // ainda não rolou o fôlego inicial
  assert.equal(R.valorFixo(com(0), 'deslocamento').conta, '10 + 6 (Velocidade) + 2 (Corrida) − 3 (sem fôlego)');
  assert.equal(R.podeGastar(com(1), 14), true); // passa de -5, com risco de fratura
  assert.deepEqual([1, 0, -4, -5, -6].map((n) => R.podeFraturar(com(n))), [false, false, false, true, true]);
  assert.equal(R.podeGastar(com(0, 0), 1), false);
  assert.deepEqual(R.notas(com(-5)), R.notas(com(14))); // a carta mostra o personagem, não o cansaço
});
test('fratura: o risco cresce a cada 2 de fôlego, e só um gasto pede a rolagem', () => {
  const f = R.completar({ folego: { atual: -3, max: 14 } });
  const chances = [];
  for (let n = -4; n >= -15; n--) { R.mudarFolego(f, n); chances.push(R.faltaRolarFratura(f) ? R.riscoDeFratura(f).ate : 0); }
  assert.deepEqual(chances, [0, 4, 4, 7, 7, 10, 10, 13, 13, 16, 16, 16]);
  assert.deepEqual(R.rolarFratura(f, 0, 17, 1), { dado: 17, ate: 16, fraturou: false });
  assert.equal(R.rolarFratura(f, 0, 1, 1), null); // uma rolagem por gasto
  R.mudarFolego(f, -9);
  assert.equal(R.faltaRolarFratura(f), false); // recuperar não pede rolagem
  R.mudarFolego(f, -10);
  R.mudarFolego(f, -4);
  assert.deepEqual(f.folego, { atual: -4, max: 14 });
});
test('fratura: grau pela gravidade, sobe se fraturar de novo, não soma com o fôlego e acaba com as partidas', () => {
  const dados = { atributosDeZero: true, atributos: { tecnica: 4 }, pericias: { passe: 6 }, folego: { atual: -4, max: 14 } };
  const quebrar = (atual, gravidade) => { const f = R.completar(structuredClone(dados), { partidas: 2 }); R.mudarFolego(f, atual); R.rolarFratura(f, 2, 1, gravidade); return f; };
  assert.deepEqual([[-5, 6], [-5, 7], [-5, 10], [-7, 6], [-13, 5], [-13, 6]].map((x) => quebrar(...x).fratura.nome), ['baixa', 'média', 'grave', 'média', 'média', 'grave']);
  const f = quebrar(-5, 7);
  const passe = (x) => R.rolagem(x, 'tecnica', 'passe');
  assert.equal(passe(f), '1d20 + 2'); // vale o -4 da fratura, não o -3 do fôlego nem os dois
  assert.match(R.valorFixo(f, 'deslocamento').conta, /− 4 \(fratura média\)$/);
  R.mudarFolego(f, 10);
  assert.equal(passe(f), '1d20 + 2'); // recuperar o fôlego não cura
  // Quebrou com 2 partidas jogadas: vale até acabar a 3ª e depois na 4ª e na 5ª.
  const depois = (partidas) => R.completar(structuredClone(f), { partidas });
  assert.deepEqual([2, 3, 4, 5].map((n) => { const x = depois(n).fratura; return x && [x.nestaPartida, x.faltam]; }), [[true, 2], [false, 2], [false, 1], null]);
  assert.equal(passe(depois(5)), '2d20 + 6');
  const denovo = depois(3);
  R.mudarFolego(denovo, -5);
  assert.equal(R.rolarFratura(denovo, 3, 4, 1).nome, 'grave');
  assert.deepEqual([denovo.fratura.nestaPartida, denovo.fratura.faltam], [true, 3]);
  assert.equal(denovo.fratura.fora, false);
  // Já com a grave: sai da partida, e a contagem recomeça. Encerrada a partida, volta com o desconto.
  R.mudarFolego(denovo, -6);
  assert.equal(R.rolarFratura(denovo, 3, 1, 1).fora, true);
  assert.equal(R.textoDaFratura(denovo.fratura), 'Fratura grave de novo: fora desta partida. Depois, −1 dado e −5 em tudo por mais 3 partidas');
  const volta = R.completar(structuredClone(denovo), { partidas: 4 }).fratura;
  assert.deepEqual([volta.fora, volta.faltam], [false, 3]);
  R.curarFratura(denovo);
  assert.equal(denovo.fratura, null);
  assert.deepEqual(R.completar(structuredClone(f), { partidas: 2 }), f);
});
test('toda perícia dos atributos tem nome, e nenhuma fica fora da ficha', () => {
  assert.deepEqual([...new Set(R.ATRIBUTOS.flatMap((a) => a.pericias))].sort(), Object.keys(R.PERICIAS).sort());
});
test('ficha do tempo em que o atributo começava em 1 perde esse 1, uma vez só', () => {
  const c = { slug: 'x', nome: 'X', atributos: { tecnica: 3 }, pericias: {}, passiva: 'p', habilidades: [] };
  const salva = {
    atributos: { potencia: 1, tecnica: 6, velocidade: 2, agilidade: 0 }, pontosLivres: { tecnica: 2, velocidade: 1 },
    pontosDaClasse: { atributos: c.atributos, pericias: {}, passiva: 'p' }, classeSlug: 'x', passiva: 'p',
    folego: { atual: 16, max: 16, dado: 3, atributo: 'tecnica', soma: 3 },
  };
  const copia = structuredClone(salva);
  const f = R.completar(salva);
  assert.deepEqual(salva, copia);
  assert.deepEqual(f.atributos, { potencia: 0, tecnica: 5, velocidade: 1, agilidade: 0, presenca: 0, conhecimento: 0 });
  assert.deepEqual([f.pontosLivres, f.pontosDaClasse.atributos], [salva.pontosLivres, c.atributos]);
  assert.equal(f.folego.max, 15); // metade da Técnica passou de 3 para 2
  assert.deepEqual(R.completar(structuredClone(f)), f);
  R.atualizarTextos(f, [c]);
  assert.equal(f.atributos.tecnica, 5);
  R.refazerLivres(f);
  R.tirarClasse(f);
  assert.ok(Object.values(f.atributos).every((v) => v === 0));
});
test('ficha vazia começa com atributos em 0; a salva mantém o que tem', () => {
  assert.equal(R.completar({}).atributos.potencia, 0);
  const f = R.completar({ atributosDeZero: true, atributos: { velocidade: 4 }, pericias: { corrida: 5 } });
  assert.equal(R.deslocamento(f), 19);
  assert.deepEqual(R.deslocamentoComBola(f), { normal: 14, reta: 17 });
  // A classe pode mudar a regra. Vale ao escolher a classe e na ficha já salva, e sai com ela.
  const pantera = { slug: 'p', nome: 'P', atributos: {}, pericias: {}, passiva: 'p', habilidades: [], comBola: { normal: 0, reta: 0 } };
  const comum = { ...pantera, comBola: undefined };
  const g2 = R.completar({ atributosDeZero: true, atributos: { velocidade: 4 }, pericias: { corrida: 5 } });
  R.usarClasse(g2, comum);
  assert.deepEqual(R.deslocamentoComBola(g2), { normal: 14, reta: 17 });
  R.atualizarTextos(g2, [pantera]);
  assert.deepEqual(R.deslocamentoComBola(g2), { normal: 19, reta: 19 });
  R.atualizarTextos(g2, [comum]);
  assert.deepEqual(R.deslocamentoComBola(g2), { normal: 14, reta: 17 });
  R.usarClasse(g2, pantera);
  assert.deepEqual(R.deslocamentoComBola(g2), { normal: 19, reta: 19 });
  R.tirarClasse(g2);
  assert.deepEqual(R.deslocamentoComBola(g2), { normal: 14, reta: 17 });
  const g = R.completar({ atributosDeZero: true, atributos: { agilidade: 3, conhecimento: 4 }, pericias: { reflexo: 2, visao: 5 } });
  assert.deepEqual([R.defesaCorpo(g), R.atencao(g)], [13, 19]);
  assert.equal(R.valorFixo(g, 'defesa').conta, '10 + 1 (metade de Agilidade) + 2 (Reflexo)');
  assert.equal(R.valorFixo(f, 'deslocamento').conta, '10 + 4 (Velocidade) + 5 (Corrida)');
  assert.equal(f.atributos.tecnica, 0);
});
test('defesa no corpo usa o maior entre Reflexo e Corpo a Corpo', () => {
  const ficha = (atributos, pericias) => R.completar({ atributosDeZero: true, atributos, pericias });
  const forte = ficha({ agilidade: 3, potencia: 7 }, { reflexo: 2, corpo: 4 });
  assert.equal(R.defesaCorpo(forte), 17);
  assert.equal(R.valorFixo(forte, 'defesa').conta, '10 + 3 (metade de Potência) + 4 (Corpo a Corpo)');
  const agil = ficha({ agilidade: 6, potencia: 2 }, { reflexo: 3, corpo: 1 });
  assert.equal(R.valorFixo(agil, 'defesa').conta, '10 + 3 (metade de Agilidade) + 3 (Reflexo)');
  const empate = ficha({ agilidade: 4, potencia: 4 }, { reflexo: 1, corpo: 1 });
  assert.equal(R.valorFixo(empate, 'defesa').conta, '10 + 2 (metade de Agilidade) + 1 (Reflexo)');
});
test('DT de atenção usa o maior entre Visão de Jogo e Percepção', () => {
  const ficha = (atributos, pericias) => R.completar({ atributosDeZero: true, atributos, pericias });
  const atento = ficha({ conhecimento: 3, presenca: 7 }, { visao: 2, percepcao: 4 });
  assert.equal(R.atencao(atento), 19);
  assert.equal(R.valorFixo(atento, 'atencao').conta, '12 + 3 (metade de Presença) + 4 (Percepção)');
  const leitor = ficha({ conhecimento: 6, presenca: 2 }, { visao: 3, percepcao: 1 });
  assert.equal(R.valorFixo(leitor, 'atencao').conta, '12 + 3 (metade de Conhecimento) + 3 (Visão de Jogo)');
  const empate = ficha({ conhecimento: 4, presenca: 4 }, { visao: 1, percepcao: 1 });
  assert.equal(R.valorFixo(empate, 'atencao').conta, '12 + 2 (metade de Conhecimento) + 1 (Visão de Jogo)');
});
test('média dos dados conta o crítico', () => {
  assert.ok(Math.abs(R.mediaDosDados(1) - 10.85) < 1e-9); // 10,5 + 10 × 0,05 − 3 × 0,05
  assert.ok(Math.abs(R.mediaDosDados(1, { de: 19, soma: 5, um: 0 }) - 11) < 1e-9); // 10,5 + 5 × 0,1
  assert.ok(Math.abs(R.mediaDosDados(2) - 14.5075) < 1e-9); // 13,825 + 10 × 0,0975 − 3 × 0,0975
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
  const veloz = R.notas(R.completar({ atributosDeZero: true, atributos: { velocidade: 6 }, pericias: { corrida: 8 } })).areas;
  assert.ok(veloz[0].nota > 60);
  assert.equal(veloz[1].nota, 40);
  assert.equal(R.notas(R.completar({ atributosDeZero: true, atributos: { potencia: 50 }, pericias: { chute: 50, pontaria: 50, cabeceio: 50 } })).areas[1].nota, 99);
});
test('lê do texto da habilidade o bônus fixo de cada perícia', () => {
  const ler = (t) => R.bonusDoTexto(t).map((b) => [b.id, b.bonus, b.dados, b.parte]);
  assert.deepEqual(ler('+4 em chute ou pontaria.'), [['chute', 4, 0, 0.5], ['pontaria', 4, 0, 0.5]]);
  assert.deepEqual(ler('( +4 Defesa | +4 Roubo de Bola ) ( +2 Dados )'), [['defesa', 4, 2, 1], ['roubo', 4, 2, 1]]);
  assert.deepEqual(ler('(+5 e +1d em Reflexo)'), [['reflexo', 5, 1, 1]]);
  assert.deepEqual(ler('(+3 Cabeceio) (Caso gaste +1 de FO ganha +1 no cabeceio)'), [['cabeceio', 3, 0, 1]]);
  // Condição, fôlego extra, punição no rival e bônus de outra pessoa não contam.
  for (const t of ['Se passar, +3 em pontaria.', '(-4 em reflexo do goleiro)', '(O aliado recebe +4 em passe)', '(+4 na próxima ação de quem receber o passe)', 'Passe imediato.', '']) assert.deepEqual(ler(t), [], t);
});
test('habilidades entram na nota pelo uso: geral 2 vezes por jogo, da classe 1', () => {
  const chute = (...habilidades) => R.notas(R.completar({ habilidades })).areas[1].nota;
  const hab = (tipo, efeito) => ({ nome: 'x', custo: 5, efeito, tipo });
  const [nada, classe, geral] = [chute(), chute(hab('classe', '+20 em chute')), chute(hab('geral', '+20 em chute'))]; // bônus alto, para o arredondamento não esconder
  assert.ok(nada < classe && classe < geral);
  assert.equal(chute(hab('geral', '+20 em chute')), chute(hab('geral', '+20 em pontaria'))); // as duas pesam igual
  assert.equal(chute(hab('geral', '+20 em chute ou pontaria')), chute(hab('geral', '+20 em chute')));
  // Muitas habilidades na mesma perícia: o ganho médio não passa do bônus de uma.
  const muitas = chute(...Array.from({ length: 9 }, () => hab('geral', '+4 em chute')));
  assert.ok(muitas <= nada + Math.round(4 * R.NOTA_POR_PONTO * 0.4));
});
test('perícia em dois atributos usa o melhor', () => {
  const dri = (atributos) => R.notas(R.completar({ atributosDeZero: true, atributos })).areas[3].nota;
  assert.ok(dri({ agilidade: 9 }) > dri({}));
});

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
  assert.equal(f.habilidades.length, 1); // a classe não põe habilidade sozinha
  const [a, b] = CLASSES[0].habilidades;
  f.habilidades.push({ ...a, tipo: 'classe' }, { ...b, tipo: 'classe', daClasse: true });
  R.usarClasse(f, CLASSES[0]); // a mesma classe de novo não perde o que foi escolhido
  assert.equal(f.habilidades.length, 3);
  R.tirarClasse(f);
  assert.deepEqual(f.habilidades.map((h) => h.nome), ['Toque leve', CLASSES[0].habilidades[0].nome]);
  f.habilidades.pop();
  R.usarClasse(f, CLASSES[0], false);
  assert.deepEqual([f.classe, f.atributos, f.habilidades], [CLASSES[0].nome, antes.atributos, antes.habilidades]);
});
test('bônus da passiva soma sozinho e sai com a classe', () => {
  const classe = (bonusDaPassiva) => ({ nome: 'X', slug: 'x', atributos: {}, pericias: { corrida: 2, chute: 2 }, passiva: 'p', habilidades: [], bonusDaPassiva });
  const vale = (f, ...ids) => ids.map((id) => R.pericia(f, id));
  const f = R.completar();
  const antes = R.deslocamento(f);
  const semPassiva = R.completar();
  R.usarClasse(semPassiva, classe());
  R.usarClasse(f, classe({ pericias: { corrida: 2 } }));
  assert.deepEqual([f.pericias.corrida, ...vale(f, 'corrida', 'chute')], [2, 4, 2]);
  assert.equal(R.deslocamento(f), antes + 4);
  assert.ok(R.notas(f).areas[0].nota > R.notas(semPassiva).areas[0].nota);
  assert.equal(R.pericia(R.completar(structuredClone(f)), 'corrida'), 4); // salvar e abrir não soma de novo
  R.atualizarTextos(f, [classe({ pericias: { chute: 1 } })]); // a classe mudou depois
  assert.deepEqual(vale(f, 'corrida', 'chute'), [2, 3]);
  R.tirarClasse(f);
  assert.deepEqual(vale(f, 'corrida', 'chute'), [0, 0]);

  // O jogador escolhe, e cada despertar dá mais uma.
  R.usarClasse(f, classe({ escolher: { quantas: 1, bonus: 2, porDespertar: 1 } }));
  f.pontosDaClasse.escolhidas = ['passe', 'drible'];
  assert.deepEqual(vale(f, 'passe', 'drible'), [2, 0]);
  f.despertar = 1;
  assert.deepEqual([R.escolhasDaPassiva(f), ...vale(f, 'passe', 'drible')], [2, 2, 2]);
  f.pontosDaClasse.escolhidas = ['passe', 'passe'];
  assert.deepEqual(vale(f, 'passe'), [2]); // a mesma perícia duas vezes conta uma
  assert.ok(!R.opcoesDaPassiva(f).includes('mira'));

  // Só com o mínimo de treino: os pontos da classe não contam. A corrida tem +2 da classe, o carrinho não.
  R.usarClasse(f, classe({ comMinimo: { minimo: 5, bonus: 2, de: ['corrida', 'carrinho'] } }));
  Object.assign(f.pericias, { corrida: 2 + 4, carrinho: 4 });
  assert.deepEqual(vale(f, 'corrida', 'carrinho'), [6, 4]);
  Object.assign(f.pericias, { corrida: 2 + 5, carrinho: 5 });
  assert.deepEqual(vale(f, 'corrida', 'carrinho', 'chute'), [9, 7, 2]);
  assert.equal(R.deslocamento(f), antes + 9);
  Object.assign(f.pericias, { corrida: 2, carrinho: 0 });

  // Mira aparece para quem a passiva dá, e some com a classe.
  R.usarClasse(f, classe({ pericias: { mira: 2 } }));
  assert.deepEqual([R.temPericia(f, 'mira'), R.temPericia(f, 'predar')], [true, false]);
  R.tirarClasse(f);
  assert.equal(R.temPericia(f, 'mira'), false);
});
test('passiva que cresce com o nível: perícias, bônus e crítico', () => {
  const escolher = { quantas: 1, bonus: 1, porNivel: 1, bonusPorNivel: 1, critico: 19, somaDoCritico: 5 };
  const classes = [{ nome: 'X', slug: 'x', atributos: {}, pericias: {}, passiva: 'p', habilidades: [], bonusDaPassiva: { escolher } }];
  const dados = { classeSlug: 'x', pontosDaClasse: { atributos: {}, pericias: {}, passiva: 'p', escolhidas: ['chute', 'drible', 'passe'] } };
  const no = (xpDoMestre) => { const f = R.completar({ ...dados, xpDoMestre }); R.atualizarTextos(f, classes); return f; };
  const ve = (f) => ['chute', 'drible', 'passe'].map((id) => [R.pericia(f, id), R.criticoDaPassiva(f, id)?.de]);
  const nada = [0, undefined];
  assert.deepEqual(ve(no(0)), [[1, 19], nada, nada]);
  assert.deepEqual(ve(no(15)), [[2, 18], [2, 18], nada]);
  assert.deepEqual(ve(no(35)), [[3, 17], [3, 17], [3, 17]]);
  assert.deepEqual(R.criticoDaPassiva(no(0), 'chute'), { de: 19, soma: 5, um: 0 });
  assert.equal(R.criticoDaPassiva(no(9999), 'chute').de, 1); // sem piso, mas não passa do menor dado

  // O XP que o mestre muda com a ficha aberta vale na hora, e o nível nunca é gravado.
  const f = no(0);
  f.xpDoMestre = 15;
  assert.deepEqual(ve(f), [[2, 18], [2, 18], nada]);
  assert.ok(!('nivel' in JSON.parse(JSON.stringify(f))));

  // Outra classe com escolha não muda com o nível.
  classes[0] = { ...classes[0], bonusDaPassiva: { escolher: { quantas: 1, bonus: 2 } } };
  assert.deepEqual(ve(no(15)), [[2, undefined], nada, nada]);
});

test('troca de perícia: só nas escolhidas, até o limite, e sai com a classe', () => {
  const classe = (mais) => ({ nome: 'X', slug: 'x', atributos: {}, pericias: {}, passiva: 'p', habilidades: [], ...mais });
  const troca = { trocaDePericia: { quantas: 2, por: 'enganacao' } };
  const trocas = (f) => ['chute', 'passe', 'drible'].map((id) => R.trocaDaPericia(f, id));
  // Ficha que já tinha a classe antes da regra: ganha a escolha, por fazer, e mais nada muda.
  const f = R.completar();
  R.usarClasse(f, classe());
  const antes = structuredClone(f);
  R.atualizarTextos(f, [classe(troca)]);
  assert.deepEqual(f, { ...antes, pontosDaClasse: { ...antes.pontosDaClasse, ...troca } });
  assert.deepEqual(trocas(f), [null, null, null]);
  assert.ok(!R.opcoesDaTroca(f).some((id) => ['enganacao', 'mira', 'estrela', 'predar'].includes(id)));
  f.pontosDaClasse.trocadas = ['chute', 'passe', 'drible'];
  assert.deepEqual(trocas(f), [null, null, null]); // só vale depois de confirmar
  R.confirmarTrocas(f);
  assert.deepEqual(trocas(f), ['enganacao', 'enganacao', null]);
  R.atualizarTextos(f, [classe(troca)]); // abrir de novo não perde a escolha
  assert.deepEqual(trocas(f), ['enganacao', 'enganacao', null]);
  R.atualizarTextos(f, [classe()]); // a classe perdeu a regra
  assert.deepEqual(trocas(f), [null, null, null]);
  R.tirarClasse(f);
  assert.deepEqual(trocas(f), [null, null, null]);
  R.usarClasse(f, classe(troca)); // tirar e pôr a classe não dá outra escolha
  assert.deepEqual(trocas(f), ['enganacao', 'enganacao', null]);
  R.liberarTrocas(f);
  assert.deepEqual([trocas(f), f.trocas], [[null, null, null], {}]);
});
test('passiva que o jogador já tinha somado à mão não conta duas vezes', () => {
  const classes = [{ slug: 'x', nome: 'X', atributos: {}, pericias: { corrida: 2, reflexo: 2, visao: 2, passe: 2, chute: 2 }, passiva: 'p', habilidades: [], bonusDaPassiva: { pericias: { corrida: 2, reflexo: 2, visao: 2, passe: 2 } } }];
  const f = R.completar({ classeSlug: 'x', pericias: { corrida: 6, reflexo: 5, visao: 2, passe: 7, chute: 5 }, pontosDaClasse: { atributos: {}, pericias: { corrida: 2, reflexo: 2, visao: 2, passe: 2, chute: 2 }, passiva: 'p' } });
  const vale = () => ['corrida', 'reflexo', 'visao', 'passe', 'chute'].map((id) => R.pericia(f, id));
  R.atualizarTextos(f, classes);
  // +4 e +3 eram a passiva; +5 é treino e fica; chute não é da passiva.
  assert.deepEqual(vale(), [4, 4, 4, 9, 5]);
  f.pericias.visao = 5; // treino posto depois não é confundido com a passiva
  R.atualizarTextos(f, classes);
  assert.deepEqual(vale(), [4, 4, 7, 9, 5]);
});
test('as classes iniciais só marcam passiva com perícia que existe', () => {
  for (const { nome, bonusDaPassiva: b } of CLASSES.filter((c) => c.bonusDaPassiva)) {
    const ids = [...Object.keys(b.pericias ?? {}), ...(b.escolher?.de ?? []), ...(b.comMinimo?.de ?? [])];
    assert.ok(ids.length || b.escolher, nome);
    assert.ok(ids.every((id) => R.PERICIAS[id]), nome);
    assert.ok(Object.keys(b).every((k) => ['pericias', 'escolher', 'comMinimo'].includes(k)), nome);
  }
});
test('endereço da imagem não aceita nada além do nome da classe', () => {
  assert.equal(R.imagemDaClasse(undefined), null); // ficha nova, ainda sem classe
  assert.equal(R.imagemDaClasse('../x'), null);
  assert.equal(R.imagemDaClasse(''), null);
});

test('escolhas: 1 da classe e 2 gerais, mais 1 por nível, e nada pelo despertar', () => {
  const ficha = (classe, geral, despertar, outras = 0) => R.completar({ despertar, habilidades: [
    ...Array.from({ length: classe }, () => ({ nome: 'c', custo: 1, efeito: '', daClasse: true })),
    ...R.HABILIDADES_GERAIS.slice(0, geral),
    ...Array.from({ length: outras }, () => ({ nome: 'minha', custo: 1, efeito: '' }))] });
  const faltam = (classe, geral, nivel, ...resto) => { const e = R.escolhas(ficha(classe, geral, 5, ...resto), nivel); return [e.classe.faltam, e.geral.faltam, e.sobrando]; };
  assert.deepEqual(faltam(0, 0, 1, 3), [1, 2, 0]);
  assert.deepEqual(faltam(1, 2, 1), [0, 0, 0]);
  assert.deepEqual(faltam(1, 2, 2), [1, 1, 0]);
  assert.deepEqual(faltam(2, 2, 2), [0, 0, 0]);
  assert.deepEqual(faltam(4, 2, 1), [0, 0, 3]); // ficha antiga com tudo: avisa, não tira
});

test('mudar a classe chega na ficha pronta, sem mexer no que é do jogador', () => {
  const c = { slug: 'x', nome: 'X', atributos: { potencia: 2, tecnica: 1 }, pericias: { chute: 2, mira: 1 }, passiva: 'velha',
    habilidades: [{ id: '1', nome: 'Tiro', custo: '9', efeito: 'a' }, { id: '2', nome: 'Finta', custo: '8', efeito: 'b' }] };
  const f = R.completar({});
  R.usarClasse(f, c);
  f.passiva += '\n\nMinha';
  f.atributos.potencia += 1; // treino
  f.habilidades.push({ ...R.copiaDaHabilidade(c.habilidades[0]), tipo: 'classe', daClasse: true });
  R.rolarFolego(f, 'potencia', 3); // 3 de Potência: metade é 1
  const antes = structuredClone(f);
  R.atualizarTextos(f, [c]);
  assert.deepEqual(f, { ...antes, pontosDaClasse: { ...antes.pontosDaClasse, bonusDaPassiva: null } }); // nada mudou na classe

  const nova = { ...c, nome: 'Y', atributos: { potencia: 4, agilidade: 1 }, pericias: { chute: 3, passe: 2 }, passiva: 'nova',
    habilidades: [{ id: '1', nome: 'Canhão', custo: '10', efeito: 'c', antes: ['Tiro'] }] };
  for (const vez of [1, 2]) { // abrir de novo não soma de novo
    R.atualizarTextos(f, [nova]);
    assert.deepEqual([f.classe, f.atributos.potencia, f.atributos.tecnica, f.atributos.agilidade, f.pericias.chute, f.pericias.passe, f.pericias.mira], ['Y', 5, 0, 1, 3, 2, 0], vez);
    assert.deepEqual([f.passiva, f.periciasDeClasse, f.folego.max], ['nova\n\nMinha', [], 15]);
    assert.deepEqual(f.habilidades, [{ nome: 'Canhão', custo: '10', efeito: 'c', tipo: 'classe', daClasse: true }]);
    Object.assign(f, R.completar(structuredClone(f)));
  }
  // Classe que ganha passiva depois, e que perde.
  R.atualizarTextos(f, [{ ...nova, passiva: '' }]);
  assert.equal(f.passiva, 'Minha');
  R.atualizarTextos(f, [nova]);
  assert.equal(f.passiva, 'Minha\n\nnova');
  R.tirarClasse(f);
  assert.deepEqual([f.atributos.potencia, f.pericias.chute, f.passiva], [1, 0, 'Minha']);
});

test('ficha salva recebe os textos novos, menos no que a pessoa editou', () => {
  const c = CLASSES.find((x) => x.passiva);
  const [a, b] = c.habilidades;
  const f = R.completar({
    classe: c.nome, classeSlug: c.slug, passiva: 'Minha\n\nvelha', pontosDaClasse: { atributos: {}, pericias: {}, passiva: 'velha' },
    habilidades: [{ ...a, custo: '1', efeito: 'velho', tipo: 'classe', daClasse: true }, { ...b, efeito: 'meu', tipo: 'classe' },
      { nome: 'Tesoura', custo: 9, efeito: '+7 em carrinho.', tipo: 'geral' }, { nome: 'Rabona', custo: 9, efeito: 'meu', tipo: 'geral' }],
  });
  R.atualizarTextos(f, CLASSES);
  assert.deepEqual(f.habilidades.map((h) => h.efeito), [a.efeito, 'meu', R.HABILIDADES_GERAIS.find((g) => g.nome === 'Tesoura').efeito, 'meu']);
  assert.equal(f.habilidades[0].custo, a.custo);
  assert.equal(f.passiva, `Minha\n\n${c.passiva}`);
  const denovo = structuredClone(f);
  R.atualizarTextos(denovo, CLASSES);
  assert.deepEqual(denovo, f);
  R.tirarClasse(f);
  assert.equal(f.passiva, 'Minha');
});

test('nenhum texto de classe ou habilidade geral guarda bônus acima da escala nova (o maior é +11, só em custo 14)', () => {
  const textos = [...CLASSES.flatMap((c) => c.habilidades.map((h) => [`${c.nome}, ${h.nome}`, h.efeito])), ...R.HABILIDADES_GERAIS.map((h) => [h.nome, h.efeito])];
  const altos = textos.filter(([, t]) => /\+ ?(1[2-9]|[2-9]\d)\b/.test(t));
  assert.deepEqual(altos, []);
  assert.ok(textos.every(([, t]) => !/editado|às \d\d:\d\d/.test(t)));
});

test('3 pontos livres vão para onde o jogador quiser e não se perdem com a classe', () => {
  const f = R.completar({});
  R.usarClasse(f, CLASSES[0]);
  const antes = { ...f.atributos };
  R.porPontoLivre(f, 'potencia');
  R.porPontoLivre(f, 'potencia', 2);
  R.porPontoLivre(f, 'presenca'); // já acabaram
  assert.equal(R.livresQueFaltam(f), 0);
  assert.deepEqual(f.atributos, { ...antes, potencia: antes.potencia + 3 });
  assert.deepEqual(R.completar(structuredClone(f)), f);
  R.tirarClasse(f);
  assert.equal(f.atributos.potencia, R.ATRIBUTO_INICIAL + 3);
  R.refazerLivres(f);
  assert.deepEqual([f.atributos.potencia, R.livresQueFaltam(f)], [R.ATRIBUTO_INICIAL, 3]);
  // Ficha de antes da regra: 3 pontos além da classe já são os livres; fora disso, ainda pode distribuir.
  const antiga = (potencia, resto) => R.completar({ atributos: { potencia, tecnica: 4 }, pontosDaClasse: { atributos: { tecnica: 3 }, pericias: {}, passiva: '' }, ...resto });
  assert.deepEqual(antiga(4).pontosLivres, { potencia: 3 });
  for (const f of [antiga(1), antiga(5), antiga(0), antiga(4, { pontosLivres: {} }), antiga(4, { pontosDaClasse: null })]) assert.equal(R.livresQueFaltam(f), 3);
});

test('fôlego inicial: 1d6 + 10 + metade do atributo escolhido para baixo, que continua somando', () => {
  const f = R.completar({ atributosDeZero: true, atributos: { potencia: 3 } });
  const folego = () => [f.folego.atual, f.folego.max];
  R.rolarFolego(f, 'potencia', 1);
  assert.deepEqual(folego(), [12, 12]);
  R.rolarFolego(f, 'potencia', 6);
  assert.deepEqual(folego(), [17, 17]);
  f.atributos.potencia = 6; // cheio continua cheio
  R.acompanharFolego(f);
  assert.deepEqual(folego(), [19, 19]);
  f.folego.max += 6; // treino, digitado à mão
  f.folego.atual = 3;
  f.atributos.potencia = 8;
  R.acompanharFolego(f);
  R.acompanharFolego(f);
  assert.deepEqual(folego(), [3, 26]);
  assert.deepEqual(R.completar(structuredClone(f)).folego, f.folego);
  for (let i = 0; i < 200; i++) { R.rolarFolego(f, 'potencia'); assert.ok(f.folego.max >= 15 && f.folego.max <= 20); }
  // Quem rolou quando a Potência inteira somava se corrige ao abrir, uma vez só e sem perder o treino.
  const rolou = R.completar({ atributosDeZero: true, atributos: { potencia: 5 }, folego: { atual: 21, max: 21, dado: 3, potencia: 5 } });
  assert.deepEqual([rolou.folego.atual, rolou.folego.max], [18, 18]);
  assert.deepEqual(R.completar(rolou), rolou);
  // Só o atributo escolhido conta.
  const outra = R.completar({ atributosDeZero: true, atributos: { potencia: 9, agilidade: 5, tecnica: 2 } });
  R.rolarFolego(outra, 'agilidade', 4);
  assert.equal(outra.folego.max, 16);
  outra.atributos.potencia = 1;
  outra.atributos.agilidade = 6;
  assert.equal(R.completar(structuredClone(outra)).folego.max, 17);
  R.rolarFolego(outra, 'tecnica', 4);
  assert.equal(outra.folego.max, 15);
  // Fôlego que já estava digitado não muda.
  const antiga = R.completar({ atributosDeZero: true, atributos: { potencia: 4 }, folego: { atual: 5, max: 14 } });
  R.acompanharFolego(antiga);
  assert.deepEqual(antiga.folego, { atual: 5, max: 14 });
});

test('habilidade geral salva com qualquer texto antigo passa para o atual', () => {
  const geral = (nome, custo, efeito) => ({ nome, custo, efeito, tipo: 'geral' });
  const golden = R.HABILIDADES_GERAIS.find((g) => g.nome === 'Golden Zone');
  const f = R.completar({ habilidades: [
    geral('Golden Zone', 9, '+7 em chute, pontaria ou cabeceio e +1 dado na área de gol.'),
    geral('Golden Zone', 9, '+5 em chute, pontaria ou cabeceio e +1 dado na área de gol.'),
    geral('Golden Zone', 6, '+5 em chute, pontaria ou cabeceio e +1 dado na área de gol.'),
    geral('Golden Zone', 9, 'Do meu jeito'),
  ] });
  assert.equal(golden.custo, '10');
  assert.deepEqual(f.habilidades.map((h) => [h.custo, h.efeito]), [['10', golden.efeito], ['10', golden.efeito], [6, golden.efeito], [9, 'Do meu jeito']]);
});

test('geral editada pelo site chega na ficha pronta, com nome e custo novos, menos no que a pessoa mudou', () => {
  const [a, b] = GERAIS;
  const versao = ({ nome, custo, efeito }) => ({ nome, custo, efeito });
  const editada = { ...a, nome: 'Chute seco', custo: '6', efeito: 'novo', anteriores: [...a.anteriores, versao(a)] };
  try {
    R.usarGerais([editada, b]);
    const { habilidades } = R.completar({ habilidades: [
      { ...versao(a), custo: Number(a.custo), tipo: 'geral' }, { ...versao(a), custo: 2, tipo: 'geral' }, { ...versao(a), efeito: 'meu', tipo: 'geral' },
      { ...versao(a), nome: 'Meu nome', tipo: 'geral' }, { ...versao(b), custo: Number(b.custo), tipo: 'geral' }, versao(a),
      { ...versao(a), tipo: 'copia', copia: { tipo: 'geral', slug: null, classe: null, em: null } }, { ...versao(a), tipo: 'classe', daClasse: true },
    ] });
    assert.deepEqual(habilidades.map((h) => [h.nome, h.custo, h.efeito === a.efeito ? 'velho' : h.efeito === b.efeito ? 'b' : h.efeito, h.tipo]), [
      ['Chute seco', '6', 'novo', 'geral'], ['Chute seco', 2, 'novo', 'geral'], [a.nome, a.custo, 'meu', 'geral'],
      ['Meu nome', a.custo, 'velho', 'geral'], [b.nome, Number(b.custo), 'b', 'geral'], ['Chute seco', '6', 'novo', 'geral'],
      ['Chute seco', '6', 'novo', 'copia'], [a.nome, a.custo, 'velho', 'classe'],
    ]);
  } finally { R.usarGerais(GERAIS); }
});

test('a nota lê o bônus certo das gerais que mudaram de forma', () => {
  const ler = (nome) => R.bonusDoTexto(R.HABILIDADES_GERAIS.find((g) => g.nome === nome).efeito).map((b) => [b.id, b.bonus, b.dados]);
  assert.deepEqual(ler('Chute direto simples'), [['chute', 2, 0], ['pontaria', 2, 0]]);
  assert.deepEqual(ler('Chute de precisão'), [['chute', 4, 0], ['pontaria', 4, 0]]);
  assert.deepEqual(ler('Golden Zone'), [['chute', 4, 1], ['pontaria', 4, 1], ['cabeceio', 4, 1]]);
  assert.deepEqual(ler('Mid air elástico'), [['drible', 4, 0], ['acrobacia', 4, 0]]);
  assert.deepEqual(ler('Shield Zone'), [['defesa', 6, 1]]);
  assert.deepEqual(ler('Rabona'), [['enganacao', 3, 0]]);
  assert.deepEqual(ler('Drible imóvel'), [['enganacao', 4, 0]]);
  assert.deepEqual(ler('Controle avançado'), [['dominio', 4, 0]]);
  assert.deepEqual(ler('Passes chaves'), [['passe', 4, 0]]);
});

test('ficha salva com a distância antiga de uma habilidade geral recebe a nova, menos no texto editado', () => {
  const f = R.completar({ habilidades: [
    { nome: 'Passe longo', custo: 5, efeito: '+3 em passe, de 60 a 120 m, fora da vez.', tipo: 'geral' },
    { nome: 'Toque leve', custo: 4, efeito: 'Passe imediato ao aliado próximo, fora da vez.', tipo: 'geral' },
    { nome: 'Passe longo', custo: 5, efeito: 'Do meu jeito', tipo: 'geral' },
  ] });
  assert.deepEqual(f.habilidades.map((h) => h.efeito), [
    ...['Passe longo', 'Toque leve'].map((nome) => R.HABILIDADES_GERAIS.find((g) => g.nome === nome).efeito), 'Do meu jeito',
  ]);
});

test('classe que corre com outro atributo: vale na ficha nova, na salva e com a bola, e sai com a classe', () => {
  const comum = { slug: 'x', nome: 'X', atributos: {}, pericias: {}, passiva: 'p', habilidades: [] };
  const agil = { ...comum, deslocamento: { atributo: 'agilidade' } };
  const f = R.completar({ atributosDeZero: true, atributos: { velocidade: 2, agilidade: 6 }, pericias: { corrida: 3 } });
  R.usarClasse(f, comum);
  assert.equal(R.deslocamento(f), 15);
  R.atualizarTextos(f, [agil]);
  assert.equal(R.valorFixo(f, 'deslocamento').conta, '10 + 6 (Agilidade) + 3 (Corrida)');
  assert.deepEqual(R.deslocamentoComBola(f), { normal: 14, reta: 17 });
  assert.equal(R.defesaCorpo(f), 13);
  R.atualizarTextos(f, [comum]);
  assert.equal(R.deslocamento(f), 15);
  R.usarClasse(f, agil);
  assert.equal(R.deslocamento(f), 19);
  R.tirarClasse(f);
  assert.equal(R.deslocamento(f), 15);
});

test('chance de passar conta o crítico e o 1 natural', () => {
  assert.ok(Math.abs(R.chance(1, 20) - 0.05) < 1e-9);
  assert.ok(Math.abs(R.chance(1, 30) - 0.05) < 1e-9);
  assert.ok(Math.abs(R.chance(1, 31) - 0) < 1e-9);
  assert.ok(Math.abs(R.chance(1, 2) - 0.95) < 1e-9);
  // Confere com todas as combinações de 2 e de 3 dados.
  const lados = Array.from({ length: 20 }, (_, i) => i + 1);
  const pares = lados.flatMap((a) => lados.map((b) => [a, b]));
  const trios = pares.flatMap((p) => lados.map((c) => [...p, c]));
  for (const todas of [pares, trios]) {
    const totais = todas.map((faces) => { let i = 0; return R.rolar(faces.length, 0, () => faces[i++]).total; });
    const n = todas[0].length;
    for (const x of [-2, 5, 12, 15, 17, 20, 27, 28, 30, 31]) {
      assert.ok(Math.abs(R.chance(n, x) - totais.filter((t) => t >= x).length / todas.length) < 1e-9, `${n} dados, DT ${x}`);
    }
    assert.ok(Math.abs(R.mediaDosDados(n) - totais.reduce((a, b) => a + b) / todas.length) < 1e-9);
  }
});

test('posição vem das anotações e, sem elas, do ponto forte da ficha', () => {
  const ficha = (anotacoes, pericias = {}) => R.posicao({ anotacoes, dados: { pericias } });
  assert.equal(ficha('Defensor: zagueiro de força.', { chute: 9 }), 'Defensor');
  assert.equal(ficha('  meio-campista'), 'Meio-campista');
  assert.equal(ficha('Atacante: homem de área'), 'Atacante');
  assert.equal(ficha('', { roubo: 9, defesa: 9 }), 'Defensor');
  assert.equal(ficha('', { passe: 9 }), 'Meio-campista');
  assert.equal(ficha('', { chute: 9 }), 'Atacante');
});

test('classes pegas: junta a repetida, aceita a escrita à mão e ignora ficha sem classe', () => {
  const lista = R.juntarClasses([
    { slug: '02-b', nome: 'Volante', dono: 'Ana' }, { slug: '', nome: 'Ágil', dono: 'Bia' }, { slug: '02-b', nome: 'Volante', dono: 'NPC' },
    { nome: 'ágil ' }, { slug: '', nome: '' }, {},
  ]);
  assert.deepEqual(lista, [{ slug: '02-b', nome: 'Volante', donos: ['Ana', 'NPC'] }, { slug: '', nome: 'Ágil', donos: ['Bia'] }]);
});

test('repetidos: camisa e classe iguais às de outra ficha', () => {
  const outras = [{ numero: 10, dados: { classe: 'Doberman', classeSlug: '20-doberman' } }, { numero: null, dados: {} }];
  assert.deepEqual(R.repetidos({ numero: 10, dados: { classe: 'doberman ', classeSlug: '' } }, outras), ['a camisa 10', 'a classe doberman']);
  assert.deepEqual(R.repetidos({ numero: null, dados: { classe: '', classeSlug: '' } }, outras), []);
});
test('nível: 15 de XP para o 2, mais 20 para o 3, e a contagem recomeça', () => {
  const n = (xp) => Object.values(R.nivelDoXp(xp));
  assert.deepEqual([0, 14, 15, 34, 35].map(n), [[1, 0, 15], [1, 14, 15], [2, 0, 20], [2, 19, 20], [3, 0, 25]]);
  assert.deepEqual(n(-10), [1, 0, 15]); // não fica devendo
  assert.deepEqual([3, 4, 5].map(R.xpParaSubir), [25, 30, 35]);
});
test('XP soma as partidas e o que o mestre deu, e dribles valem de 2 em 2', () => {
  assert.equal(R.xpTotal({}, 0), 0);
  assert.equal(R.xpTotal({ gols: 2, assistencias: 1, roubos: 3, dribles: 5, partidas: 2 }), 6 + 2 + 3 + 2 + 2);
  assert.equal(R.xpTotal({ chutes: 2, partidas: 1 }), 3); // chute que não entrou e jogar valem 1 cada
  assert.equal(R.xpTotal({ gols: 1 }, 4), 7);
  assert.equal(R.xpTotal({ gols: 1 }, -10), 0); // não fica devendo
  assert.equal(R.completar({ xpDoMestre: 12 }, { gols: 1 }).nivel, 2);
});
test('cópias: limite por nível, sem gastar escolha, e mais baratas e fracas só na partida em que foram feitas', () => {
  const f = R.completar({ classeSlug: '07-atacante-completo' });
  const conta = (nivel) => { const l = R.limiteDeCopias(f, nivel); return [l.classe.pode, l.classe.faltam, l.geral.pode, l.geral.faltam]; };
  assert.deepEqual([conta(1), conta(3)], [[1, 1, 2, 2], [3, 3, 4, 4]]);
  assert.equal(R.limiteDeCopias(R.completar({ classeSlug: '01-playmaker' }), 5), null);
  const hab = { nome: 'Tiro', custo: '10/12/14', efeito: '(+9 em pontaria/passe)\n(+1 em drible)' };
  f.habilidades.push(R.novaCopia({ hab, tipo: 'classe', slug: 'x', classe: 'X' }, 2), R.novaCopia({ hab: R.HABILIDADES_GERAIS[0], tipo: 'geral' }, 2));
  assert.deepEqual(conta(1), [1, 0, 2, 1]);
  const e = R.escolhas(f);
  assert.deepEqual([e.classe.faltam, e.geral.faltam, e.sobrando], [1, 2, 0]);
  const [c] = f.habilidades;
  assert.deepEqual([R.custos(c, 2), R.custos(c, 3)], [[7, 8, 10], [10, 12, 14]]);
  assert.deepEqual(R.bonusDaCopiaNova(c).map((b) => [b.id, b.bonus]).sort(), [['drible', 0], ['passe', 7], ['pontaria', 7]]);
  assert.deepEqual(R.completar(structuredClone(f)).habilidades, f.habilidades); // abrir a ficha não muda a cópia
  R.atualizarTextos(f, [{ slug: 'x', nome: 'Y', habilidades: [{ nome: 'Tiro novo', custo: '9', efeito: 'e', antes: ['Tiro'] }] }]);
  assert.deepEqual([c.nome, c.custo, c.copia.classe, c.tipo], ['Tiro novo', '9', 'Y', 'copia']);
  R.tirarClasse(f);
  assert.deepEqual(f.habilidades, []);
});

test('sorteio: soma em todas as perícias do atributo, dura no mínimo 2 turnos e some no fim', () => {
  const hab = { nome: 'Modo Aleatório', custo: '8', efeito: '', tipo: 'classe', sorteio: { bonus: 3, minimo: 2 } };
  const dados = (...faces) => () => faces.shift();
  const f = R.completar({ pericias: { corrida: 2 } });
  const [antes, nota] = [R.deslocamento(f), R.notas(f)];
  R.sortear(f, hab, 0, dados(3, 1)); // 3 = Velocidade; 1 vira 2 turnos
  assert.deepEqual(f.sorteio, { nome: 'Modo Aleatório', atributo: 'velocidade', bonus: 3, turnos: 2 });
  assert.deepEqual(['corrida', 'furtividade', 'roubo', 'carrinho', 'chute', 'drible'].map((id) => R.pericia(f, id)), [5, 3, 3, 3, 0, 0]);
  assert.equal(f.pericias.corrida, 2); // a perícia guardada não muda
  assert.equal(R.deslocamento(f), antes + 3);
  assert.deepEqual(R.notas(f), nota); // bônus de poucos turnos não muda a carta
  assert.deepEqual(R.completar(structuredClone(f)).sorteio, f.sorteio);
  R.passarTurno(f);
  assert.equal(R.pericia(f, 'corrida'), 5);
  R.passarTurno(f);
  assert.equal(f.sorteio, null);
  assert.equal(R.pericia(f, 'corrida'), 2);

  R.sortear(f, hab, 0, dados(6, 5));
  assert.equal(f.sorteio.turnos, 5);
  assert.equal(R.temPericia(f, 'estrela'), false); // o bônus não dá perícia de classe a quem não tem
  R.sortear(f, hab, 0, dados(1, 6)); // o novo troca o anterior
  assert.deepEqual([R.pericia(f, 'visao'), R.pericia(f, 'chute')], [0, 3]);
  R.tirarClasse(f);
  assert.equal(f.sorteio, null);

  const copia = R.novaCopia({ hab, tipo: 'classe', slug: '11-heroi', classe: 'Herói' }, 4);
  R.sortear(f, copia, 4, dados(1, 4));
  assert.equal(f.sorteio.bonus, 1); // na partida da cópia vale 2 a menos
  R.sortear(f, copia, 5, dados(1, 4));
  assert.equal(f.sorteio.bonus, 3);
});

test('treino: um por partida da 1ª fase, soma na ficha e desfaz', () => {
  const f = R.completar({});
  const feitos = { fase1: 3 };
  const chute = { tipo: 'pericia', id: 'chute' };
  R.treinar(f, {}, chute); // sem partida, sem treino
  R.treinar(f, feitos, { tipo: 'folego' }); // sem fôlego rolado, não há o que aumentar
  R.treinar(f, feitos, { tipo: 'pericia', id: 'mira' }); // só de quem tem a perícia
  assert.equal(R.treinosQueFaltam(f, feitos), 3);
  R.rolarFolego(f, 'potencia', 4);
  R.treinar(f, feitos, { tipo: 'folego' });
  R.treinar(f, feitos, chute);
  R.treinar(f, feitos, { tipo: 'atributo', id: 'potencia' });
  R.treinar(f, feitos, chute); // acabaram
  R.acompanharFolego(f);
  assert.deepEqual([f.folego.max, f.folego.atual, f.pericias.chute, f.atributos.potencia], [19, 19, 2, 2]); // 14 + 4, e +1 da metade da Potência
  assert.deepEqual(R.somaDosTreinos(f), [['Fôlego máximo', 4], ['Chute', 2], ['Potência', 2]]);
  R.rolarFolego(f, 'potencia', 1); // rolar de novo guarda o treino
  assert.equal(f.folego.max, 16);
  assert.equal(R.treinosQueFaltam(R.completar(JSON.parse(JSON.stringify(f))), { fase1: 1 }), 0); // partida reaberta não deixa treino negativo
  for (let i = 0; i < 4; i++) R.desfazerTreino(f);
  R.acompanharFolego(f);
  assert.deepEqual([f.folego.max, f.pericias.chute, f.atributos.potencia, f.treinos], [11, 0, 0, []]);
});

test('treino: a perícia vai até +5, e o que sobra vai para outra', () => {
  const f = R.completar({ pericias: { chute: 4, passe: 5, drible: 4, corpo: 7 } });
  const feitos = { fase1: 9 };
  const chute = { tipo: 'pericia', id: 'chute' };
  for (const t of [chute, { ...chute, resto: 'passe' }, { ...chute, resto: 'chute' }, { ...chute, resto: 'mira' }, { tipo: 'pericia', id: 'passe', resto: 'corrida' }, { tipo: 'pericia', id: 'corpo', resto: 'corrida' }]) R.treinar(f, feitos, t);
  assert.equal(f.treinos.length, 0); // sem onde pôr a sobra, ou já no limite
  R.treinar(f, feitos, { ...chute, resto: 'drible' });
  assert.deepEqual([f.pericias.chute, f.pericias.drible, f.pericias.corpo], [5, 5, 7]);
  assert.deepEqual(R.somaDosTreinos(f), [['Chute', 1], ['Drible', 1]]);
  R.desfazerTreino(f);
  assert.deepEqual([f.pericias.chute, f.pericias.drible, f.treinos], [4, 4, []]);
  R.treinar(f, feitos, { tipo: 'pericia', id: 'corrida', resto: 'chute' }); // cabe tudo: o resto não conta
  assert.deepEqual([f.pericias.corrida, f.pericias.chute], [2, 4]);
});

test('tabela de passe: as faixas se emendam, e longe nunca é mais fácil', () => {
  const { gratis, faixas } = R.PASSE;
  faixas.forEach((f, i) => {
    const antes = faixas[i - 1];
    assert.equal(f.de, (antes?.ate ?? gratis) + 1);
    assert.ok(f.media < f.boa && f.boa < f.limpo && f.dts[0] > f.dts[1]);
    for (const c of ['media', 'boa', 'limpo', 'espirra']) assert.ok(!antes || f[c] > antes[c], c);
  });
  assert.equal(faixas.at(-1).ate, null);
});
