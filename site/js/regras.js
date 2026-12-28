// Tudo o que é regra do jogo e pode mudar fica neste arquivo.

// Uma perícia pode aparecer em dois atributos (Drible, Roubo de Bola): o bônus é um só, os dados mudam.
export const ATRIBUTOS = [
  { id: 'potencia', nome: 'Potência', pericias: ['corpo', 'cabeceio', 'chute'] },
  { id: 'tecnica', nome: 'Técnica', pericias: ['pontaria', 'dominio', 'passe', 'drible', 'intuicao', 'mira'] },
  { id: 'velocidade', nome: 'Velocidade', pericias: ['corrida', 'furtividade', 'roubo', 'carrinho'] },
  { id: 'agilidade', nome: 'Agilidade', pericias: ['acrobacia', 'reflexo', 'defesa', 'roubo', 'drible'] },
  { id: 'presenca', nome: 'Presença', pericias: ['percepcao', 'intimidacao', 'predar'] },
  { id: 'conhecimento', nome: 'Conhecimento', pericias: ['diplomacia', 'enganacao', 'visao', 'estrela'] },
];

export const PERICIAS = {
  corpo: 'Corpo a Corpo', cabeceio: 'Cabeceio', chute: 'Chute',
  pontaria: 'Pontaria', dominio: 'Domínio', passe: 'Passe', drible: 'Drible', intuicao: 'Intuição',
  corrida: 'Corrida', furtividade: 'Furtividade', roubo: 'Roubo de Bola', carrinho: 'Carrinho',
  acrobacia: 'Acrobacia', reflexo: 'Reflexo', defesa: 'Defesa',
  percepcao: 'Percepção', intimidacao: 'Intimidação',
  diplomacia: 'Diplomacia', enganacao: 'Enganação', visao: 'Visão de Jogo',
  mira: 'Mira', estrela: 'Estrela', predar: 'Predar',
};
// Só aparecem na ficha de quem tem uma classe que dá a perícia.
export const PERICIAS_DE_CLASSE = ['mira', 'estrela', 'predar'];
export const MAXIMO_DA_PERICIA = { mira: 10 };

export const ATRIBUTO_INICIAL = 0;
// Antes, todo atributo começava em 1. Ficha salva naquele tempo não tem a marca atributosDeZero: perde esse 1 ao ser lida, uma vez só.
const semOUmInicial = (d) => (d.atributos && !d.atributosDeZero
  ? { ...d, atributos: Object.fromEntries(Object.entries(d.atributos).map(([id, v]) => [id, Math.max(0, v - 1)])) } : d);
// Pontos que o jogador espalha ao criar a ficha, além dos da classe. A ficha guarda onde foram, em pontosLivres.
export const PONTOS_LIVRES = 3;
export const livresQueFaltam = (f) => PONTOS_LIVRES - Object.values(f.pontosLivres).reduce((a, b) => a + b, 0);
export function porPontoLivre(f, id, quantos = 1) {
  if (quantos > livresQueFaltam(f)) return;
  f.pontosLivres[id] = (f.pontosLivres[id] ?? 0) + quantos;
  f.atributos[id] += quantos;
}
// Ficha salva antes desta regra: se passa exatamente 3 pontos da classe, são os livres, digitados à mão ou importados.
function acharLivres({ atributos, pontosDaClasse }) {
  if (!atributos || !pontosDaClasse) return {};
  const aMais = ATRIBUTOS.map(({ id }) => [id, (atributos[id] ?? ATRIBUTO_INICIAL) - ATRIBUTO_INICIAL - (pontosDaClasse.atributos[id] ?? 0)]).filter(([, v]) => v);
  return aMais.every(([, v]) => v > 0) && aMais.reduce((soma, [, v]) => soma + v, 0) === PONTOS_LIVRES ? Object.fromEntries(aMais) : {};
}
export function refazerLivres(f) {
  for (const [id, v] of Object.entries(f.pontosLivres)) f.atributos[id] = Math.max(0, f.atributos[id] - v);
  f.pontosLivres = {};
}

// ============ TREINO ============
// Cada partida encerrada da 1ª fase que o personagem jogou (feitos.fase1, contado pelo banco) dá um treino: um atributo, uma perícia ou fôlego.
// A escolha é { tipo, id, resto }. A ficha guarda em treinos { tipo, soma: { id: pontos } }, e os pontos já entram no número.
export const TREINO = { atributo: 2, pericia: 2, folego: 4 };
// O treino leva a perícia até aqui, contando a classe e sem a passiva. O que passar vai para outra perícia, a do "resto".
export const PERICIA_COM_TREINO = 5;
export const treinosQueFaltam = (f, feitos) => Math.max(0, (feitos?.fase1 ?? 0) - f.treinos.length);
const nomeDoAlvo = (tipo, id) => (tipo === 'folego' ? 'Fôlego máximo' : tipo === 'atributo' ? ATRIBUTOS.find((a) => a.id === id).nome : PERICIAS[id]);
const cabeNaPericia = (f, id) => (temPericia(f, id) ? Math.max(0, Math.min(TREINO.pericia, PERICIA_COM_TREINO - f.pericias[id])) : 0);
export const sobraDoTreino = (f, { tipo, id }) => (tipo === 'pericia' ? TREINO.pericia - cabeNaPericia(f, id) : 0);
export const opcoesDoResto = (f, treino) => Object.keys(PERICIAS).filter((id) => id !== treino.id && cabeNaPericia(f, id) >= sobraDoTreino(f, treino));
// O que este treino soma, ou nulo se ele não pode ser feito. Falta de "resto" também dá nulo.
export function somaDoTreino(f, treino) {
  const { tipo, id = 'max', resto } = treino;
  if (tipo === 'folego') return f.folego.max > 0 ? { [id]: TREINO.folego } : null; // antes de rolar o inicial não há máximo para aumentar
  if (tipo === 'atributo') return { [id]: TREINO.atributo };
  const cabe = cabeNaPericia(f, id);
  if (!cabe) return null;
  if (cabe === TREINO.pericia) return { [id]: cabe };
  return opcoesDoResto(f, treino).includes(resto) ? { [id]: cabe, [resto]: TREINO.pericia - cabe } : null;
}
export const lerSoma = (tipo, soma) => Object.entries(soma).map(([id, v]) => `${nomeDoAlvo(tipo, id)} +${v}`).join(' e ');
export function treinar(f, feitos, treino) {
  const soma = treinosQueFaltam(f, feitos) && somaDoTreino(f, treino);
  if (!soma) return;
  const { tipo } = treino;
  if (tipo === 'folego') f.folego = { ...f.folego, max: f.folego.max + soma.max, atual: f.folego.atual + soma.max };
  else for (const [id, v] of Object.entries(soma)) f[tipo === 'atributo' ? 'atributos' : 'pericias'][id] += v;
  f.treinos = [...f.treinos, { tipo, soma }];
}
export function desfazerTreino(f) {
  const ultimo = f.treinos.at(-1);
  if (!ultimo) return;
  const { tipo, soma } = ultimo;
  if (tipo === 'folego') {
    const max = Math.max(0, f.folego.max - soma.max);
    f.folego = { ...f.folego, max, atual: Math.min(max, f.folego.atual) };
  } else if (tipo === 'atributo') for (const [id, v] of Object.entries(soma)) f.atributos[id] = Math.max(0, f.atributos[id] - v);
  else for (const [id, v] of Object.entries(soma)) f.pericias[id] -= v;
  f.treinos = f.treinos.slice(0, -1);
}
// O que os treinos já somaram, por alvo: [['Chute', 4], ['Fôlego máximo', 4]].
export function somaDosTreinos(f) {
  const total = new Map();
  for (const { tipo, soma } of f.treinos) for (const [id, v] of Object.entries(soma)) {
    const nome = nomeDoAlvo(tipo, id);
    total.set(nome, (total.get(nome) ?? 0) + v);
  }
  return [...total];
}

const PONTOS_POR_DADO = 3;
// Um dado, e mais um a cada 3 pontos: 3, 6, 9...
export const dados = (atributo) => 1 + Math.floor(atributo / PONTOS_POR_DADO);

export const rolagem = (atributo, pericia) =>
  `${dados(atributo)}d20${pericia ? ` ${pericia < 0 ? '−' : '+'} ${Math.abs(pericia)}` : ''}`;

// ============ NÍVEL E XP ============
// XP não é o ponto da fase (PONTOS_DO_JOGADOR, em fases.js): são contas separadas.
// O que as partidas encerradas dão de XP. conta: o nome em fichas.feitos; cada: quantos fazem o ganho.
export const GANHOS_DE_XP = [
  { nome: 'Gol', conta: 'gols', cada: 1, xp: 3 },
  { nome: 'Chute a gol que não entrou', conta: 'chutes', cada: 1, xp: 1 },
  { nome: 'Assistência', conta: 'assistencias', cada: 1, xp: 2 },
  { nome: 'Roubo de bola, interceptar passe ou bloquear chute', conta: 'roubos', cada: 1, xp: 1 },
  { nome: 'A cada 2 dribles', conta: 'dribles', cada: 2, xp: 1 },
  { nome: 'Jogar uma partida', conta: 'partidas', cada: 1, xp: 1 },
];
// feitos é o que o banco contou nas partidas encerradas; xpDoMestre é o que ele deu ou tirou à mão, por fora.
export const xpDasPartidas = (feitos) => GANHOS_DE_XP.reduce((soma, g) => soma + Math.floor((feitos?.[g.conta] ?? 0) / g.cada) * g.xp, 0);
export const xpTotal = (feitos, xpDoMestre) => Math.max(0, xpDasPartidas(feitos) + (xpDoMestre ?? 0));
// XP para subir do nível 1 para o 2, do 2 para o 3... A contagem recomeça a cada nível.
export const XP_PARA_SUBIR = [15, 20];
// Depois do último valor da lista, cada nível custa isto a mais que o anterior.
export const XP_A_MAIS_POR_NIVEL = 5;
export const xpParaSubir = (nivel) => XP_PARA_SUBIR[nivel - 1]
  ?? XP_PARA_SUBIR.at(-1) + (nivel - XP_PARA_SUBIR.length) * XP_A_MAIS_POR_NIVEL;

// Em que nível este XP deixa o personagem, quanto ele já tem dentro do nível e quanto o próximo pede.
export function nivelDoXp(xp) {
  let nivel = 1;
  let tem = Math.max(0, xp);
  while (tem >= xpParaSubir(nivel)) tem -= xpParaSubir(nivel++);
  return { nivel, tem, precisa: xpParaSubir(nivel) };
}

// ============ BÔNUS DA PASSIVA ============
// Na classe, "bonusDaPassiva" diz o que a passiva soma sempre, sem condição:
//   pericias: { id: bônus }
//   escolher: { quantas, bonus, porDespertar, de }  o jogador escolhe as perícias; sem "de", vale qualquer uma
//     porNivel e bonusPorNivel: quantas perícias e quanto de bônus cada nível depois do 1 soma
//     critico: o dado que já é crítico nas escolhidas no nível 1, um a menos por nível; ele soma somaDoCritico, e dado 1 não tira nada
//   comMinimo: { minimo, bonus, de }                soma nas perícias com esse mínimo só de treino, sem os pontos da classe
// A ficha guarda as perícias sem esse bônus, que é somado na hora de usar.
export const escolhasDaPassiva = (f) => {
  const { quantas = 0, porDespertar = 0, porNivel = 0 } = f.pontosDaClasse?.bonusDaPassiva?.escolher ?? {};
  return quantas + porDespertar * f.despertar + porNivel * (f.nivel - 1);
};
export const bonusDaEscolha = (f) => {
  const { bonus, bonusPorNivel = 0 } = f.pontosDaClasse.bonusDaPassiva.escolher;
  return bonus + bonusPorNivel * (f.nivel - 1);
};
const escolhidasNaPassiva = (f) => new Set((f.pontosDaClasse?.escolhidas ?? []).slice(0, escolhasDaPassiva(f)).filter(Boolean));
// O crítico próprio da passiva nesta perícia, ou nulo se vale a regra geral.
export function criticoDaPassiva(f, id) {
  const { critico, somaDoCritico = CRITICO } = f.pontosDaClasse?.bonusDaPassiva?.escolher ?? {};
  return critico && escolhidasNaPassiva(f).has(id) ? { de: Math.max(1, critico - (f.nivel - 1)), soma: somaDoCritico, um: 0 } : null;
}
export const opcoesDaPassiva = (f) => f.pontosDaClasse.bonusDaPassiva.escolher.de
  ?? Object.keys(PERICIAS).filter((id) => !PERICIAS_DE_CLASSE.includes(id) || f.periciasDeClasse.includes(id));
// O que a pessoa somou na perícia além do que a classe dá.
const treino = (f, id) => f.pericias[id] - (f.pontosDaClasse?.pericias[id] ?? 0);
export function bonusDaPassiva(f) {
  const { pericias = {}, escolher, comMinimo } = f.pontosDaClasse?.bonusDaPassiva ?? {};
  const total = { ...pericias };
  const somar = (id, v) => { total[id] = (total[id] ?? 0) + v; };
  if (escolher) for (const id of escolhidasNaPassiva(f)) somar(id, bonusDaEscolha(f));
  if (comMinimo) for (const id of comMinimo.de) if (treino(f, id) >= comMinimo.minimo) somar(id, comMinimo.bonus);
  return total;
}
// Mira, Estrela e Predar só aparecem para quem as marcou ou tem uma passiva que soma nelas.
export const temPericia = (f, id) => !PERICIAS_DE_CLASSE.includes(id) || f.periciasDeClasse.includes(id) || Boolean(bonusDaPassiva(f)[id]);
// O que vale sempre: o que está na ficha mais a passiva.
const periciaFixa = (f, id) => f.pericias[id] + (bonusDaPassiva(f)[id] ?? 0);
// O que vale no teste agora, com o bônus sorteado que ainda dura.
export const pericia = (f, id) => periciaFixa(f, id) + bonusDoSorteio(f, id);

// ============ SORTEIO DE ATRIBUTO ============
// Na habilidade da classe, "sorteio" { bonus, minimo }: ao usar, 1d6 escolhe o atributo, na ordem de ATRIBUTOS,
// e outro 1d6 diz quantos turnos o bônus dura em todas as perícias dele, no mínimo "minimo".
// A ficha guarda em sorteio o que está valendo: { nome, atributo, bonus, turnos }. Um sorteio novo troca o anterior.
export function sortear(f, hab, partidas = 0, dado = () => d(ATRIBUTOS.length)) {
  const { bonus, minimo } = hab.sorteio;
  f.sorteio = {
    nome: hab.nome,
    atributo: ATRIBUTOS[dado() - 1].id,
    bonus: copiaNova(hab, partidas) ? Math.max(0, bonus - MENOS_NA_COPIA_NOVA) : bonus,
    turnos: Math.max(minimo, dado()),
  };
}
export const atributoSorteado = (f) => ATRIBUTOS.find((a) => a.id === f.sorteio?.atributo);
export const bonusDoSorteio = (f, id) => (atributoSorteado(f)?.pericias.includes(id) ? f.sorteio.bonus : 0);
export function passarTurno(f) {
  f.sorteio = f.sorteio.turnos > 1 ? { ...f.sorteio, turnos: f.sorteio.turnos - 1 } : null;
}

// Na classe, "trocaDePericia" { quantas, por }: o jogador escolhe perícias básicas e pode rolar a perícia "por" no lugar delas.
// pontosDaClasse.trocadas é o rascunho. O que vale é f.trocas[classe], gravado ao confirmar: daí em diante só o mestre muda (o banco confere),
// e fica na ficha mesmo sem a classe, para tirar e pôr a classe não dar outra escolha.
export const opcoesDaTroca = (f) => Object.keys(PERICIAS).filter((id) => !PERICIAS_DE_CLASSE.includes(id) && id !== f.pontosDaClasse.trocaDePericia.por);
// A perícia que pode ser rolada no lugar desta, ou nulo.
export function trocaDaPericia(f, id) {
  const { quantas, por } = f.pontosDaClasse?.trocaDePericia ?? {};
  return por && trocasConfirmadas(f)?.slice(0, quantas).includes(id) ? por : null;
}
export const trocasConfirmadas = (f) => f.trocas?.[f.classeSlug];
export function confirmarTrocas(f) {
  f.trocas = { ...f.trocas, [f.classeSlug]: [...f.pontosDaClasse.trocadas] };
}
export function liberarTrocas(f) {
  const { [f.classeSlug]: antes, ...outras } = f.trocas;
  f.trocas = outras;
  f.pontosDaClasse = { ...f.pontosDaClasse, trocadas: antes };
}

// Antes de o site somar a passiva, ela valia +3 ou +4 e era somada à mão. Tira esse valor exato, para não contar duas vezes.
const PASSIVA_A_MAO = [3, 4];
function tirarPassivaDaMao(f, { pericias = {}, comMinimo }) {
  for (const id of new Set([...Object.keys(pericias), ...(comMinimo?.de ?? [])])) {
    const aMais = treino(f, id);
    if (PASSIVA_A_MAO.includes(aMais)) f.pericias[id] -= aMais;
  }
}

// Valores fixos, sem rolar dado: base + atributo + perícia. Na defesa e na atenção entra só metade do atributo, para baixo.
const metade = (v) => Math.floor(v / 2);
export const valoresFixos = [
  { id: 'deslocamento', nome: 'Deslocamento', base: 10, atributo: 'velocidade', pericia: 'corrida', unidade: ' m',
    soma: 'Velocidade + Corrida', uso: 'Metros que você corre.' },
  { id: 'defesa', nome: 'Defesa no corpo', base: 10, atributo: 'agilidade', pericia: 'reflexo', meio: true,
    ou: { atributo: 'potencia', pericia: 'corpo' },
    soma: 'metade da Agilidade + Reflexo, ou metade da Potência + Corpo a Corpo (o que for maior)', uso: 'DT de quem usa Corpo a Corpo em você.' },
  { id: 'atencao', nome: 'DT de atenção', base: 12, atributo: 'conhecimento', pericia: 'visao', meio: true,
    ou: { atributo: 'presenca', pericia: 'percepcao' },
    soma: 'metade do Conhecimento + Visão de Jogo, ou metade da Presença + Percepção (o que for maior)', uso: 'DT de quem usa Enganação em você.' },
];
export function valorFixo(f, id) {
  const v = valoresFixos.find((x) => x.id === id);
  // Uma classe pode correr com outro atributo: "deslocamento": { atributo: 'agilidade' }.
  const doValor = (id === 'deslocamento' && f.pontosDaClasse?.deslocamento?.atributo) || v.atributo;
  const conta = contaFixa(f, v, doValor, v.pericia);
  if (!v.ou) return conta;
  // Dois caminhos: vale o maior, sem o jogador escolher. No empate fica o primeiro.
  const outra = contaFixa(f, v, v.ou.atributo, v.ou.pericia);
  return outra.total > conta.total ? outra : conta;
}
function contaFixa(f, v, idDoAtributo, idDaPericia) {
  const doAtributo = v.meio ? metade(f.atributos[idDoAtributo]) : f.atributos[idDoAtributo];
  const daPericia = pericia(f, idDaPericia);
  const atributo = ATRIBUTOS.find((a) => a.id === idDoAtributo).nome;
  return {
    total: v.base + doAtributo + daPericia,
    conta: `${v.base} + ${doAtributo} (${v.meio ? `metade de ${atributo}` : atributo}) ${daPericia < 0 ? '−' : '+'} ${Math.abs(daPericia)} (${PERICIAS[idDaPericia]})`,
  };
}
export const deslocamento = (f) => valorFixo(f, 'deslocamento').total;
export const defesaCorpo = (f) => valorFixo(f, 'defesa').total;
export const atencao = (f) => valorFixo(f, 'atencao').total;

// Fôlego inicial: um dado, mais a base, mais metade de um atributo que o jogador escolhe, arredondada para baixo.
const FOLEGO_BASE = 10;
const FOLEGO_LADOS = 6;
export const ATRIBUTOS_DO_FOLEGO = ['potencia', 'agilidade', 'tecnica'];
export const contaDoFolego = `1d${FOLEGO_LADOS} + ${FOLEGO_BASE} + metade da Potência, da Agilidade ou da Técnica (o jogador escolhe), arredondada para baixo`;
export const folegoDoAtributo = (f, id) => metade(f.atributos[id]);
export function rolarFolego(f, atributo, dado = d(FOLEGO_LADOS)) {
  const max = FOLEGO_BASE + dado + TREINO.folego * f.treinos.filter((t) => t.tipo === 'folego').length; // rolar de novo não apaga o treino
  f.folego = { atual: max, max, dado, atributo, soma: 0 };
  acompanharFolego(f);
}
// O atributo escolhido soma sempre: se ele muda depois, o máximo muda junto. Soma só a diferença, para não perder treino.
// Em folego.soma fica quanto já foi somado.
// Ficha com o fôlego digitado à mão ou importado não tem dado e fica como está.
export function acompanharFolego(f) {
  const { atual, max, dado, atributo, soma } = f.folego;
  if (dado == null) return;
  const nova = folegoDoAtributo(f, atributo);
  if (soma === nova) return;
  const novo = Math.max(0, max + nova - soma);
  f.folego = { ...f.folego, max: novo, atual: atual === max ? novo : Math.min(atual, novo), soma: nova };
}
// Antes da escolha, era sempre a Potência, e o que já tinha somado ficava em folego.potencia.
function lerFolego({ potencia, ...folego } = {}) {
  const antigo = folego.dado != null && !folego.atributo;
  return { atual: 0, max: 0, ...folego, ...(antigo && { atributo: 'potencia', soma: potencia ?? 0 }) };
}

// Área de gol, em metros a partir do centro do gol: [atributo, raio com Potência, à frente com Técnica, para cada lado com Técnica].
export const AREA_DE_GOL = [
  ['até 3', 5.5, 3, 11],
  ['4 a 6', 11, 7.5, 16],
  ['7 ou mais', 16.5, 13, 20],
];
export const BONUS_NA_AREA_DE_GOL = 3;

export const RECUPERAR_FOLEGO = [
  { nome: 'Gol', curto: 'Gol', valor: 6 },
  { nome: 'Parado', curto: 'Parado', valor: 4 },
  { nome: 'Metade do deslocamento', curto: 'Metade', valor: 2 },
];

// [nome, custo de fôlego, efeito]
export const HABILIDADES_GERAIS = [
  ['Chute direto simples', 4, '+2 em chute ou pontaria, fora da vez, na hora em que você recebe um passe. +1 para cada passe seguido do time neste turno, até +2 a mais.'],
  ['Cavadinha', 4, '+2 em enganação contra DT 20. Se passar, +3 em pontaria, e o goleiro é sorteado 2 vezes: vale o menor número.'],
  ['Domínio simples', 4, '+1 dado em domínio. Se passar, você anda 3 m com a bola sem gastar ação.'],
  ['Toque leve', 4, 'Passe imediato a um aliado a 10 até 20 m, fora da vez, sem rolar: chega limpo, mas não dá bônus.'],
  ['Passe longo', 5, '+3 em passe, de 21 a 35 m, fora da vez. Os rivais a até 10 m de você não andam a metade nesse passe.'],
  ['Triangulação', 6, '3 jogadores: +4 em passe entre si. Se a bola passar pelos 3 no mesmo turno, o último tem +3 na próxima ação.'],
  ['Defesa contra sorte', 6, 'Quando um rival chuta, escolha 2 números de 1 a 5. Se o goleiro sorteado for um deles, ele rola 1 dado a mais.'],
  ['Bola giratória', 7, '+3 em enganação e +3 em passe. Quem interceptar rola de novo e fica com o pior resultado.'],
  ['Chute de calcanhar', 7, '+2 em pontaria, e você não perde os 5 por estar marcado.'],
  ['Poder de salto', 7, '+4 em acrobacia. Você pode usar acrobacia para pular um carrinho ou um corpo a corpo.'],
  ['Desarme rápido', 7, '+4 em roubo de bola. Se roubar, pode passar na hora até 10 m, sem gastar ação.'],
  ['Físico de diamante', 7, '+4 em corpo a corpo. Você não cai nem é empurrado até o fim do turno.'],
  ['Controle avançado', 7, '+4 em domínio. Se passar, guarda +4 para usar em qualquer teste até o fim do próximo turno.'],
  ['Shield Zone', 8, '+6 em defesa e +1 dado para bloquear chute na sua grande área. Mesmo se falhar, o goleiro ganha +2.'],
  ['Chute de precisão', 8, 'Escolha antes de rolar: +4 em chute ou pontaria, ou +6 no ângulo, mas se algum dado cair 1 a bola vai para fora.'],
  ['Drible evasivo', 8, '+4 em drible. Se passar, você anda 5 m para o lado ou para trás, e quem foi driblado não pode te acompanhar.'],
  ['Passos sombrios', 9, '+4 em furtividade, -4 para acharem você e +3 em qualquer teste na saída. Ao ficar furtivo, você se solta de quem te marca.'],
  ['Mid air elástico', 9, '+4 em drible ou acrobacia com a bola no ar: você dribla direto do passe alto, sem dominar.'],
  ['Tesoura', 9, '+5 em carrinho. Se falhar, você não fica caído.'],
  ['Rabona', 9, '+3 em enganação. Se passar, você escolhe depois se era chute, drible ou passe, com +4.'],
  ['Golden Zone', 10, '+4 em chute, pontaria ou cabeceio e +1 dado na sua área de gol, que cresce 3 m nesse chute.'],
  ['Drible imóvel', 10, 'Parado com a bola, +4 em enganação. Se passar, o rival perde a reação. Se falhar, você ainda dribla com +4 em drible.'],
  ['Emular arma', 10, 'Copia a última habilidade que alguém usou neste turno ou no anterior, com os bônus 2 menores. 2 usos por jogo.'],
  ['Enfiada', 10, '+4 em visão de jogo e +5 em passe. Se passar na visão de jogo, os rivais entre você e quem recebe contam como superados.'],
  ['Passes chaves', 10, '+4 em passe. O companheiro ganha +2 dados na próxima ação dele. Se ele tiver sucesso nela, você recupera 4 de fôlego. Em ação sem adversário, como correr, sucesso é tirar mais que o próprio deslocamento no teste de corrida.'],
  ['Interceptação de mestre', 10, '+5 em reflexo ou roubo de bola para interceptar. Se conseguir, domina sem teste e começa com 2 ações novas.'],
  ['Chute estrondoso', 12, '+4 em chute ou pontaria mesmo marcado. Rivais: -4 em reflexo. Se o goleiro defender, a bola rebate e sobra a até 10 m, na sorte.'],
  ['Velocidade aumentada', 12, '+5 em corrida e +5 em drible. Você pode driblar no meio da corrida, sem gastar outra ação.'],
  ['Jogo aéreo', 12, '+4 em acrobacia e +6 em cabeceio. Você cabeceia até passe ruim, sem domínio.'],
  ['Técnica espacial de drible', 12, '1 teste só, com +5 em drible, contra até 3 rivais no caminho. Você passa por quem perder.'],
].map(([nome, custo, efeito]) => ({ nome, custo, efeito }));

// Textos de antes das mudanças de 23, 24 e 25/12/2026: a ficha que ainda guarda um destes passa para o atual.
const GERAIS_ANTIGAS = {
  'Chute direto simples': ['+2 em chute ou pontaria, fora da vez.'],
  'Cavadinha': ['+2 em enganação. Se passar, +3 em pontaria.'],
  'Domínio simples': ['+1 dado em domínio.'],
  'Toque leve': [
    'Passe imediato ao aliado próximo, fora da vez.',
    'Passe imediato a um aliado a 10 até 20 m, fora da vez.',
  ],
  'Passe longo': [
    '+3 em passe, de 60 a 120 m, fora da vez.',
    '+3 em passe, de 21 a 35 m, fora da vez.',
  ],
  'Triangulação': [
    '3 jogadores: +5 em passe entre si.',
    '3 jogadores: +4 em passe entre si.',
  ],
  'Defesa contra sorte': ['Escolhe 2 números na sorte.'],
  'Bola giratória': ['+3 em enganação, +3 em passe e segunda chance.'],
  'Chute de calcanhar': [
    '+5 em pontaria. Requer Chute direto.',
    '+4 em pontaria. Requer Chute direto.',
  ],
  'Poder de salto': [
    '+6 em acrobacia.',
    '+4 em acrobacia.',
  ],
  'Desarme rápido': [
    '+6 em roubo de bola.',
    '+4 em roubo de bola.',
  ],
  'Físico de diamante': [
    '+5 em corpo a corpo.',
    '+4 em corpo a corpo.',
  ],
  'Controle avançado': [
    '+5 em domínio. Se passar, +5 na próxima.',
    '+4 em domínio. Se passar, +4 na próxima.',
  ],
  'Shield Zone': [
    '+10 de defesa física na área defensiva e +1 dado.',
    '+6 de defesa física na área defensiva e +1 dado.',
  ],
  'Chute de precisão': [
    '+6 em chute ou pontaria.',
    '+4 em chute ou pontaria.',
  ],
  'Drible evasivo': [
    '+6 em drible e deslocamento curto.',
    '+4 em drible e deslocamento curto.',
  ],
  'Passos sombrios': [
    '+5 em furtividade, -5 para acharem você e +3 em pontaria na saída.',
    '+4 em furtividade, -4 para acharem você e +3 em pontaria na saída.',
  ],
  'Mid air elástico': [
    '+7 em drible.',
    '+5 em drible.',
  ],
  'Tesoura': [
    '+7 em carrinho.',
    '+5 em carrinho.',
  ],
  'Rabona': [
    '+5 em enganação e +5 em pontaria ou drible.',
    '+4 em enganação e +4 em pontaria ou drible.',
  ],
  'Golden Zone': [
    '+7 em chute, pontaria ou cabeceio e +1 dado na área de gol.',
    '+5 em chute, pontaria ou cabeceio e +1 dado na área de gol.',
  ],
  'Drible imóvel': [
    '+6 em drible e enganação.',
    '+4 em drible e enganação.',
  ],
  'Emular arma': ['Copia armas, 2 usos por jogo.'],
  'Enfiada': [
    '+5 em visão de jogo e +7 em passe.',
    '+4 em visão de jogo e +5 em passe.',
  ],
  'Passes chaves': [
    '+6 em passe. O companheiro ganha +2 dados.',
    '+4 em passe. O companheiro ganha +2 dados.',
    '+4 em passe. O companheiro ganha +2 dados se finalizar. Se for gol, você recupera 4 de fôlego.',
  ],
  'Interceptação de mestre': [
    '+7 em reflexo, domínio e roubo de bola.',
    '+5 em reflexo, domínio e roubo de bola.',
  ],
  'Chute estrondoso': [
    '+6 em chute ou pontaria mesmo marcado. Rivais: -5 em reflexo. Goleiro: -5 em reflexo e -2 em defesa.',
    '+4 em chute ou pontaria mesmo marcado. Rivais: -4 em reflexo. Goleiro: -4 em reflexo e -2 em defesa.',
  ],
  'Velocidade aumentada': [
    '+7 em corrida e +8 em drible.',
    '+5 em corrida e +5 em drible.',
  ],
  'Jogo aéreo': [
    '+6 em acrobacia e +11 em cabeceio.',
    '+4 em acrobacia e +6 em cabeceio.',
  ],
  'Técnica espacial de drible': [
    '+8 em enganação ou drible.',
    '+5 em enganação ou drible.',
  ],
};
const CUSTOS_ANTIGOS = { 'Golden Zone': 9 };
function atualizarGeral(h) {
  const atual = GERAIS_ANTIGAS[h.nome]?.includes(h.efeito) && HABILIDADES_GERAIS.find((g) => g.nome === h.nome);
  if (!atual) return h;
  return { ...h, efeito: atual.efeito, custo: Number(h.custo) === CUSTOS_ANTIGOS[h.nome] ? atual.custo : h.custo };
}

// ============ CARTA E GRÁFICO ============
// Cada área junta perícias com um peso (a soma dá 1).
export const AREAS = [
  { sigla: 'VEL', nome: 'Velocidade', pesos: { corrida: 0.6, reflexo: 0.25, furtividade: 0.15 } },
  { sigla: 'CHU', nome: 'Chute', pesos: { chute: 0.4, pontaria: 0.4, cabeceio: 0.2 } },
  { sigla: 'PAS', nome: 'Passe', pesos: { passe: 0.7, visao: 0.3 } },
  { sigla: 'DRI', nome: 'Drible', pesos: { drible: 0.6, dominio: 0.25, enganacao: 0.15 } },
  { sigla: 'DEF', nome: 'Defesa', pesos: { roubo: 0.35, defesa: 0.25, reflexo: 0.2, carrinho: 0.2 } },
  { sigla: 'FIS', nome: 'Físico', pesos: { corpo: 0.75, acrobacia: 0.25 } },
];
const NOTA_INICIAL = 40; // quem tem atributo 1 e perícia 0
export const NOTA_POR_PONTO = 4; // cada ponto a mais no resultado médio do teste
const LETRAS = [[90, 'S'], [80, 'A'], [70, 'B'], [60, 'C'], [50, 'D'], [0, 'E']];
export const letra = (nota) => LETRAS.find(([minimo]) => nota >= minimo)[1];

// O maior dado com 20 natural soma 10. Se qualquer dado cair 1, o resultado perde 3. As duas regras valem juntas.
export const CRITICO = 10;
export const PUNICAO_DO_UM = -3;
const REGRA_GERAL = { de: 20, soma: CRITICO, um: PUNICAO_DO_UM };
// Média do maior de n d20, já com as duas regras, ou com o crítico próprio de uma passiva.
export function mediaDosDados(n, { de, soma, um } = REGRA_GERAL) {
  const ate = (v) => (v / 20) ** n; // chance de o maior dado ser no máximo v
  let media = soma * (1 - ate(de - 1)) + um * (1 - ate(19));
  for (let v = 1; v <= 20; v++) media += v * (ate(v) - ate(v - 1));
  return media;
}
// Chance de n d20 (fica o maior, com as duas regras) chegarem a x, sem bônus.
export function chance(n, x) {
  let soma = 0;
  for (let v = 1; v <= 20; v++) {
    const total = v + (v === 20 ? CRITICO : 0);
    const maiorEh = (v / 20) ** n - ((v - 1) / 20) ** n;
    const semUm = v === 1 ? 0 : ((v - 1) / 20) ** n - ((v - 2) / 20) ** n;
    if (total >= x) soma += semUm;
    if (total + PUNICAO_DO_UM >= x) soma += maiorEh - semUm;
  }
  return soma;
}

// ============ HABILIDADES NA NOTA ============
// Quantas vezes por jogo se usa cada habilidade. A escrita à mão conta como a da classe.
const USOS_POR_JOGO = { geral: 2, classe: 1 };
// Quantas vezes por jogo cada perícia é testada, em média, num jogo de umas 3 horas. Se for menor, as habilidades pesam mais.
export const TESTES_POR_JOGO = 15;

const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NA_CARTA = new Set(AREAS.flatMap((a) => Object.keys(a.pesos)));
const NOMES_NO_TEXTO = Object.entries({
  corrida: 'corrida', reflexo: 'reflexos?', furtividade: 'furtividade', chute: 'chutes?', pontaria: 'pontaria', cabeceio: 'cabeceio',
  passe: 'passes?', visao: 'visao de jogo', drible: 'dribles?', dominio: 'dominio', enganacao: 'enganacao',
  roubo: 'roubo(?: de bola)?', defesa: 'defesa', carrinho: 'carrinho', corpo: 'corpo a corpo', acrobacia: 'acrobacia|acobracia',
}).map(([id, nome]) => [id, new RegExp(`\\b(?:${nome})\\b`)]);
// Bônus que depende de condição, de fôlego extra ou que é de outra pessoa não conta.
const CONDICAO = /\b(caso|se|quando|cada|gast\w*|enquanto|em vez)\b/;
const DE_OUTRO = /\b(aliad\w*|companheir\w*|oponentes?|inimig\w*|adversari\w*|rivais|goleiro|alvos?|quem|pessoas?)\b/;

// Lê o texto do efeito e devolve [{ id, bonus, dados, parte }]. Em "chute ou pontaria" cada uso serve a uma só, então parte = 1/2.
export function bonusDoTexto(efeito) {
  const achados = new Map();
  let dadosSoltos = 0;
  for (const trecho of semAcento(efeito).split(/[()[\].;\n]/)) {
    const vale = trecho.split(CONDICAO)[0];
    let espera = []; // "+5 e +1 dado em drible": o primeiro número espera o nome que vem depois
    for (const [, sinal, valor, dado, resto] of vale.matchAll(/([+-])\s*(\d+)(\s*d(?:ados?)?\b)?([^+-]*)/g)) {
      if (sinal === '-' || DE_OUTRO.test(vale.slice(0, vale.indexOf(sinal)))) { espera = []; continue; }
      espera.push(dado ? { bonus: 0, dados: Number(valor) } : { bonus: Number(valor), dados: 0 });
      const onde = resto.split(/:|\b(?:contra|para|ao|apos|depois|proxim[ao]|quem|que|na hora)\b/)[0];
      let ids = NOMES_NO_TEXTO.filter(([, nome]) => nome.test(onde)).map(([id]) => id);
      // "testes de Agilidade e Velocidade": vale para todas as perícias desses atributos.
      if (!ids.length) ids = [...new Set(ATRIBUTOS.filter((a) => onde.includes(semAcento(a.nome))).flatMap((a) => a.pericias))].filter((id) => NA_CARTA.has(id));
      if (!ids.length) {
        if (dado) { dadosSoltos += Number(valor); espera.pop(); } else if (!/^\s*e\s*$/.test(resto)) espera = [];
        continue;
      }
      const parte = /\bou\b|\//.test(onde) ? 1 / ids.length : 1;
      for (const id of ids) {
        const soma = espera.reduce((t, x) => ({ bonus: t.bonus + x.bonus, dados: t.dados + x.dados }), { bonus: 0, dados: 0 });
        const antes = achados.get(id); // o primeiro valor de cada tipo é o básico
        achados.set(id, antes ? { ...antes, bonus: antes.bonus || soma.bonus, dados: antes.dados || soma.dados } : { id, ...soma, parte });
      }
      espera = [];
    }
  }
  // "+1 dado" sem perícia vale para as perícias da habilidade.
  return [...achados.values()].map((x) => ({ ...x, dados: x.dados + dadosSoltos }));
}

// O que cada habilidade da ficha soma na nota: [{ nome, usos, bonus }].
export const habilidadesNaNota = (f) => f.habilidades.map((hab) => ({
  nome: hab.nome, usos: USOS_POR_JOGO[hab.copia?.tipo ?? hab.tipo] ?? USOS_POR_JOGO.classe, bonus: bonusDoTexto(hab.efeito),
}));

// Quanto as habilidades somam, em média, em cada teste da perícia que rola n dados.
function ganhoDasHabilidades(lidas, id, n, critico) {
  let vezes = 0;
  let soma = 0;
  for (const { usos, bonus } of lidas) {
    const b = bonus.find((x) => x.id === id);
    if (!b) continue;
    vezes += usos * b.parte;
    soma += usos * b.parte * (b.bonus + mediaDosDados(n + b.dados, critico) - mediaDosDados(n, critico));
  }
  return soma / Math.max(TESTES_POR_JOGO, vezes);
}

// Perícia que está em dois atributos usa o melhor deles.
const mediaDoTeste = (f, id, lidas) => {
  const n = dados(Math.max(...ATRIBUTOS.filter((a) => a.pericias.includes(id)).map((a) => f.atributos[a.id])));
  const critico = criticoDaPassiva(f, id) ?? REGRA_GERAL;
  return periciaFixa(f, id) + mediaDosDados(n, critico) + ganhoDasHabilidades(lidas, id, n, critico);
};

const media = (lista) => lista.reduce((a, b) => a + b, 0) / lista.length;
export function notas(f) {
  const lidas = habilidadesNaNota(f);
  const areas = AREAS.map(({ pesos, ...area }) => {
    const resultado = Object.entries(pesos).reduce((soma, [id, peso]) => soma + peso * mediaDoTeste(f, id, lidas), 0);
    const nota = Math.round(NOTA_INICIAL + NOTA_POR_PONTO * (resultado - mediaDosDados(1)));
    return { ...area, nota: Math.min(99, Math.max(1, nota)) };
  });
  const ordem = areas.map((a) => a.nota).sort((a, b) => b - a);
  // Metade é a média das seis e metade a das três melhores: um especialista não é punido por ser especialista.
  return { areas, geral: Math.round((media(ordem) + media(ordem.slice(0, 3))) / 2) };
}

// Posição para o sorteio dos times. Vale o começo das anotações ("Defensor: zagueiro de força").
// Sem isso, sai da área mais forte entre Defesa, Passe e Chute.
const POSICAO_ESCRITA = [
  [/^(defens|zagueir|lateral|libero|líbero)/i, 'Defensor'],
  [/^(meio|meia|volante|armador)/i, 'Meio-campista'],
  [/^(atacante|ponta|centroavante|pivô)/i, 'Atacante'],
];
export function posicao(ficha) {
  const escrita = POSICAO_ESCRITA.find(([re]) => re.test((ficha.anotacoes ?? '').trim()));
  if (escrita) return escrita[1];
  const nota = Object.fromEntries(notas(completar(ficha.dados, ficha.feitos)).areas.map((a) => [a.sigla, a.nota]));
  if (nota.DEF > nota.PAS && nota.DEF > nota.CHU) return 'Defensor';
  return nota.PAS > nota.CHU ? 'Meio-campista' : 'Atacante';
}

// O custo pode ter vários valores, como '9/11/15': um botão para cada.
// Na partida em que foi copiada, a habilidade custa menos; partidas é quantas o personagem já terminou.
export const custos = (h, partidas = 0) => String(h.custo).split('/').map(Number)
  .map((c) => (copiaNova(h, partidas) ? Math.ceil((c * 2) / 3) : c));

// ============ ESCOLHA DE HABILIDADES ============
// O jogador começa com 1 da classe e 2 gerais, e cada nível dá mais 1, da classe ou geral ('livre'). O despertar não dá habilidade.
export const ESCOLHAS_INICIAIS = { classe: 1, geral: 2 };
export const LIVRES_POR_NIVEL = 1; // a partir do nível 2

// Habilidade escrita à mão não tem tipo e não gasta escolha.
export function escolhas(f, nivel = 1) {
  const [classe, geral] = ['classe', 'geral'].map((tipo) => ({
    tem: f.habilidades.filter((h) => h.tipo === tipo).length,
    pode: ESCOLHAS_INICIAIS[tipo],
  }));
  const livres = (nivel - 1) * LIVRES_POR_NIVEL;
  const usadas = [classe, geral].reduce((soma, t) => soma + Math.max(0, t.tem - t.pode), 0);
  for (const t of [classe, geral]) t.faltam = Math.max(0, t.pode - t.tem) + Math.max(0, livres - usadas);
  return { classe, geral, livres, livresUsadas: Math.min(usadas, livres), sobrando: Math.max(0, usadas - livres) };
}

// ============ HABILIDADES COPIADAS ============
// Classes que guardam habilidades de outros jogadores: quantas no nível 1 e quantas a mais por nível, de cada tipo.
// Na ficha, a cópia é uma habilidade de tipo 'copia', que não gasta escolha, com copia = { tipo, slug, classe, em }:
// de onde veio e quantas partidas o personagem tinha terminado ao copiar. em nulo: já vale o normal.
export const COPIAS = { '07-atacante-completo': { classe: 1, geral: 2, porNivel: 1 } };
export const MENOS_NA_COPIA_NOVA = 2;

export const copiasDe = (f, tipo) => f.habilidades.filter((h) => h.copia?.tipo === tipo);
export function limiteDeCopias(f, nivel) {
  const regra = COPIAS[f.classeSlug];
  if (!regra) return null;
  return Object.fromEntries(['classe', 'geral'].map((tipo) => {
    const tem = copiasDe(f, tipo).length;
    const pode = regra[tipo] + (nivel - 1) * regra.porNivel;
    return [tipo, { tem, pode, faltam: Math.max(0, pode - tem) }];
  }));
}
// Ainda é a partida em que ela foi copiada? Quando o mestre encerra, o número de partidas muda.
export const copiaNova = (h, partidas = 0) => Boolean(h.copia) && h.copia.em === partidas;
export const novaCopia = ({ hab, tipo, slug = null, classe = null }, partidas = 0) =>
  ({ ...copiaDaHabilidade(hab), tipo: 'copia', copia: { tipo, slug, classe, em: partidas } });
// Os bônus que o site consegue ler no texto, já com os 2 a menos: [{ id, bonus }].
export const bonusDaCopiaNova = (h) => bonusDoTexto(h.efeito).filter((b) => b.bonus)
  .map(({ id, bonus }) => ({ id, bonus: Math.max(0, bonus - MENOS_NA_COPIA_NOVA) }));

// ============ CLASSES ============
export const BONUS_DA_CLASSE = 2;

// A lista fica no banco e muda pela tela Classes. A ficha guarda o que a classe pôs nela, para tirar só isso ao trocar.
export const imagemDaClasse = (slug) => (/^[a-z0-9-]+$/.test(slug ?? '') ? `classes/${slug}.webp` : null);

// Junta a mesma classe de várias fichas numa linha só. Entra { slug, nome, dono? }, sai { slug, nome, donos } em ordem alfabética.
export function juntarClasses(lista) {
  const juntas = new Map();
  for (const { slug, nome, dono } of lista) {
    if (!nome?.trim()) continue;
    const chave = slug || nome.trim().toLowerCase(); // classe escrita à mão não tem slug
    if (!juntas.has(chave)) juntas.set(chave, { slug: slug || '', nome: nome.trim(), donos: [] });
    if (dono) juntas.get(chave).donos.push(dono);
  }
  return [...juntas.values()];
}

// O que esta ficha tem igual a outra: 'a camisa 10', 'a classe Doberman'. A mesma conta do banco, para avisar o mestre.
const mesmaClasse = (a, b) => (a.classeSlug && a.classeSlug === b.classeSlug)
  || Boolean(a.classe?.trim()) && a.classe.trim().toLowerCase() === b.classe?.trim().toLowerCase();
export const repetidos = ({ numero, dados }, outras) => [
  numero != null && outras.some((o) => o.numero === numero) && `a camisa ${numero}`,
  outras.some((o) => mesmaClasse(dados, o.dados)) && `a classe ${dados.classe.trim()}`,
].filter(Boolean);

export function tirarClasse(f) {
  for (const grupo of ['atributos', 'pericias']) {
    for (const [id, v] of Object.entries(f.pontosDaClasse?.[grupo] ?? {})) f[grupo][id] -= v;
  }
  const passiva = f.pontosDaClasse?.passiva;
  if (passiva && f.passiva.includes(passiva)) f.passiva = f.passiva.split(passiva).join('').trim();
  // O que a pessoa editou fica, e deixa de contar como escolha da classe.
  // As cópias saem junto: são da classe.
  f.habilidades = f.habilidades.filter((h) => !h.daClasse && !h.copia).map(({ tipo, ...h }) => (tipo === 'geral' ? { ...h, tipo } : h));
  f.periciasDeClasse = f.periciasDeClasse.filter((id) => !f.pontosDaClasse?.pericias[id]);
  Object.assign(f, { classe: '', classeSlug: '', pontosDaClasse: null, sorteio: null });
}

// Regras que só algumas classes têm. A ficha copia as que a classe tiver.
const REGRAS_PROPRIAS = ['comBola', 'deslocamento', 'trocaDePericia'];
const regrasProprias = (c) => Object.fromEntries(REGRAS_PROPRIAS.filter((k) => c[k]).map((k) => [k, { ...c[k] }]));

// preencher = false: a pessoa já tinha digitado os pontos e a passiva na ficha.
// As habilidades não entram sozinhas: o jogador escolhe.
export function usarClasse(f, c, preencher = true) {
  const mesma = f.classeSlug === c.slug && f.habilidades;
  tirarClasse(f);
  if (mesma) f.habilidades = [...mesma];
  Object.assign(f, { classe: c.nome, classeSlug: c.slug });
  const extras = PERICIAS_DE_CLASSE.filter((id) => c.pericias[id]);
  f.periciasDeClasse = [...new Set([...f.periciasDeClasse, ...extras])];
  if (!preencher) return;
  f.pontosDaClasse = { atributos: { ...c.atributos }, pericias: { ...c.pericias }, passiva: c.passiva, bonusDaPassiva: c.bonusDaPassiva ?? null, ...regrasProprias(c) };
  f.passiva = [f.passiva, c.passiva].filter(Boolean).join('\n\n');
  for (const grupo of ['atributos', 'pericias']) {
    for (const [id, v] of Object.entries(c[grupo])) f[grupo][id] += v;
  }
}

// O que a ficha copia de uma habilidade da classe.
export const copiaDaHabilidade = ({ nome, custo, efeito, sorteio }) => ({ nome, custo, efeito, ...(sorteio && { sorteio: { ...sorteio } }) });

// Se a habilidade mudou de nome, a ficha a reconhece por um dos nomes de antes.
const habilidadeAtual = (c, nome) => c.habilidades.find((x) => x.nome === nome) ?? c.habilidades.find((x) => x.antes?.includes(nome));

// A ficha guarda cópia do que veio da classe: nome, pontos, passiva e habilidades. Traz o que vale hoje, menos no texto que a pessoa editou.
export function atualizarTextos(f, classes) {
  for (const h of f.habilidades) {
    const origem = h.copia?.slug && classes.find((x) => x.slug === h.copia.slug);
    if (!origem) continue;
    h.copia = { ...h.copia, classe: origem.nome };
    const atual = habilidadeAtual(origem, h.nome);
    if (atual) Object.assign(h, copiaDaHabilidade(atual));
  }
  const c = classes.find((x) => x.slug === f.classeSlug);
  if (!c) return;
  f.classe = c.nome;
  for (const h of f.habilidades) {
    const atual = h.daClasse && habilidadeAtual(c, h.nome);
    if (atual) Object.assign(h, copiaDaHabilidade(atual));
  }
  if (!f.pontosDaClasse) return;
  const p = { ...f.pontosDaClasse };
  const bonus = c.bonusDaPassiva ?? null;
  if (bonus && p.bonusDaPassiva === undefined) tirarPassivaDaMao(f, bonus);
  p.bonusDaPassiva = bonus;
  for (const k of REGRAS_PROPRIAS) delete p[k];
  Object.assign(p, regrasProprias(c));

  const antiga = p.passiva ?? '';
  if (antiga !== c.passiva && f.passiva.includes(antiga)) {
    f.passiva = antiga ? f.passiva.split(antiga).join(c.passiva).trim() : [f.passiva, c.passiva].filter(Boolean).join('\n\n');
    p.passiva = c.passiva;
  }

  // Soma só a diferença, para não mexer no que o jogador pôs por conta própria.
  for (const grupo of ['atributos', 'pericias']) {
    const antes = p[grupo];
    for (const id of new Set([...Object.keys(antes), ...Object.keys(c[grupo])])) f[grupo][id] += (c[grupo][id] ?? 0) - (antes[id] ?? 0);
    p[grupo] = { ...c[grupo] };
    if (grupo === 'pericias') {
      f.periciasDeClasse = PERICIAS_DE_CLASSE.filter((id) => (Boolean(c.pericias[id]) === Boolean(antes[id]) ? f.periciasDeClasse.includes(id) : c.pericias[id]));
    }
  }
  f.pontosDaClasse = p;
  acompanharFolego(f);
}

// Completa o que falta numa ficha nova ou salva antes de uma regra mudar.
// O nível é calculado na hora e, por não ser enumerável, nunca é gravado. feitos é a coluna do banco com o que conta para o XP.
export function completar(salva = {}, feitos = {}) {
  const d = semOUmInicial(salva);
  const base = (ids, valor, atual = {}) => ({ ...Object.fromEntries(ids.map((id) => [id, valor])), ...atual });
  const f = {
    idade: '', altura: '', perna: '', despertar: 0, xpDoMestre: 0, classe: '', classeSlug: '', pontosDaClasse: null, passiva: '', sorteio: null,
    ...d,
    atributosDeZero: true,
    atributos: base(ATRIBUTOS.map((a) => a.id), ATRIBUTO_INICIAL, d.atributos),
    pericias: base(Object.keys(PERICIAS), 0, d.pericias),
    pontosLivres: { ...(d.pontosLivres ?? acharLivres(d)) },
    periciasDeClasse: [...(d.periciasDeClasse ?? [])],
    folego: lerFolego(d.folego),
    treinos: [...(d.treinos ?? [])],
    // Ficha salva antes de existir a escolha: descobre o tipo de cada habilidade.
    habilidades: (d.habilidades ?? []).map(atualizarGeral).map((h) => {
      const tipo = h.tipo ?? (h.daClasse ? 'classe' : HABILIDADES_GERAIS.some((g) => g.nome === h.nome) ? 'geral' : null);
      return tipo ? { ...h, tipo } : { ...h };
    }),
  };
  Object.defineProperty(f, 'nivel', { get: () => nivelDoXp(xpTotal(feitos, f.xpDoMestre)).nivel });
  acompanharFolego(f);
  return f;
}

// ============ ESCUDO DO MESTRE ============
// Números de proposta v0.4, do jeito que a mesa joga.
// [dados, bônus] dos goleiros 1 a 4. O 5 rola o dado do atacante.
export const GOLEIROS = { 1: [[2, 6], [3, 9], [3, 13], [4, 15]], 2: [[3, 10], [4, 13], [4, 17], [5, 19]] };
// Tabela de passe da pessoa. As faixas de 36 m em diante são proposta e podem mudar.
export const PASSE = {
  gratis: 6, // metros sem teste, só com a ação
  bonus: 2, // de quem recebe o passe limpo
  bonusCritico: 4,
  espirra: '1d10', // metros, mais o "espirra" da faixa. Vale para o passe ruim e para o Domínio que falha
  // media, boa e limpo: o menor resultado do passe em cada caso. dts: a do passe médio e a do bom.
  faixas: [
    { de: 7, ate: 20, media: 8, boa: 17, limpo: 22, dts: [11, 7], espirra: 0 },
    { de: 21, ate: 35, media: 12, boa: 20, limpo: 24, dts: [13, 9], espirra: 2 },
    { de: 36, ate: 45, media: 16, boa: 23, limpo: 26, dts: [13, 9], espirra: 4 },
    { de: 46, ate: null, media: 20, boa: 26, limpo: 28, dts: [13, 9], espirra: 6, soComHabilidade: true },
  ],
};
export const MARCADO = { deslocamento: -3, chute: -5 };
export const DT_DO_FURTIVO = 20;
export const FOLEGO_DO_FURTIVO = 4;
export const FOLEGO_PARA_ACOMPANHAR = 4;
export const FOLEGO_DA_CORRIDA = 4; // correr com teste, sem a bola
// Só para quem anda com a bola, em metros: a linha reta soma ao desconto de conduzir.
export const CONDUZIR = -5;
export const CONDUZIR_RETO = 3;
// Uma classe pode trocar esses números com "comBola", no mesmo formato.
export const COM_BOLA = { normal: CONDUZIR, reta: CONDUZIR + CONDUZIR_RETO };
export function deslocamentoComBola(f) {
  const { normal, reta } = f.pontosDaClasse?.comBola ?? COM_BOLA;
  return { normal: Math.max(0, deslocamento(f) + normal), reta: Math.max(0, deslocamento(f) + reta) };
}
export const ALCANCE_DA_REACAO = 5; // metros, só para Carrinho e Acompanhar; o resto pede encostar

export const d = (lados) => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % lados);
export function rolar(quantos, bonus, dado = () => d(20)) {
  const faces = Array.from({ length: quantos }, dado);
  const maior = Math.max(...faces);
  const critico = maior === 20 ? CRITICO : 0;
  const um = faces.includes(1) ? PUNICAO_DO_UM : 0;
  return { faces, maior, critico, um, total: maior + bonus + critico + um };
}
