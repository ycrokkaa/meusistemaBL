// Decisões da extensão, sem falar com o Owlbear nem com o banco.
import { ATRIBUTOS, PERICIAS, SITUACOES, bonusDoTexto, dados, dadosComDesconto, resultado, MENOS_NA_COPIA_NOVA, atualizarTextos, comSinal, completar, copiaNova, criticoDaPassiva, custos, dadosAgora, desconto, faltaRolarFratura, mudarFolego, nomeDaFratura, riscoDeFratura, rolarFratura, textoDaFratura, deslocamento, defesaCorpo, atencao, pericia, podeFraturar, podeGastar, semFolego, sortear, temPericia, trocaDaPericia } from '../js/regras.js';

const ID = 'app.netlify.meusistemabl';
// O que fica gravado no token todos na sala conseguem ler: por isso só o vínculo, nunca os números da ficha.
export const FICHA = `${ID}/ficha`;
export const FURTIVO = `${ID}/furtivo`; // 'entrar' e 'sair' são pedidos; o mestre atende e deixa 'sim' ou nada
export const CONTA = `${ID}/conta`; // no jogador: a conta do site com que ele entrou
export const EMPRESTADO = `${ID}/emprestado`; // no token: a conta do jogador que está com o NPC, para saber quando tirar dele
export const BOLA = `${ID}/bola`; // na cena: { token, nome, acao }, quem está com a bola e se é a 1ª ou a 2ª ação
// Só em itens locais, que existem apenas na tela de quem os criou:
export const COPIA = `${ID}/copia`; // cópia do token furtivo na tela do dono
export const SELO = `${ID}/selo`; // números acima do token
export const REGUA = `${ID}/regua`; // régua furtiva

// Texto da régua, na mesma conta do Owlbear: casas da grade vezes a escala da cena.
export const medida = (casas, { parsed: { multiplier, unit, digits } }) => `${(casas * multiplier).toFixed(digits)}${unit}`;

export const fichaDoToken = (item) => item.metadata[FICHA];
export const ehToken = (item) => item.type === 'IMAGE' && item.layer === 'CHARACTER';
export const estaFurtivo = (item) => item.metadata[FURTIVO] === 'sim' || item.metadata[FURTIVO] === 'entrar';

// Com a lista de classes, a ficha recebe os textos e o bônus de passiva atuais, como quando abre no site.
function emDia(ficha, classes) {
  const f = completar(ficha.dados, ficha.feitos);
  atualizarTextos(f, classes);
  return f;
}
export function numeros(ficha, classes = []) {
  const f = emDia(ficha, classes);
  return { folego: `${comSinal(f.folego.atual)}/${f.folego.max}`, aviso: faltaRolarFratura(f) ? 'rolar fratura' : f.fratura ? nomeDaFratura(f.fratura) : podeFraturar(f) ? 'risco de fratura' : semFolego(f) ? 'sem fôlego' : '', defesa: defesaCorpo(f), atencao: atencao(f), deslocamento: deslocamento(f) };
}
// O fôlego como a cola mostra, e quais gastos cabem nele.
export function folegoDaFicha(ficha, classes = []) {
  const f = emDia(ficha, classes);
  const { atual, max } = f.folego;
  return { atual, max, texto: `${comSinal(atual)}/${max}`, sem: semFolego(f), desconto: desconto(f), fratura: f.fratura ? textoDaFratura(f.fratura) : '', rolar: faltaRolarFratura(f) ? riscoDeFratura(f).ate : 0, cabe: (quanto) => (quanto > 0 ? podeGastar(f, quanto) : atual < max) };
}
// O que muda em dados ao gastar (ou devolver, com número negativo) fôlego. Com o nome da habilidade, também faz o sorteio dela.
export function gastar(ficha, classes, quanto, habilidade) {
  const f = emDia(ficha, classes);
  const { atual, max } = f.folego;
  if (quanto > 0 && !podeGastar(f, quanto)) throw new Error(`${ficha.nome} ainda não rolou o fôlego inicial na ficha.`);
  const hab = habilidade && f.habilidades.find((x) => x.nome === habilidade);
  if (hab?.sorteio) sortear(f, hab, ficha.feitos?.partidas);
  mudarFolego(f, Math.min(Math.max(max, atual), atual - quanto));
  return { folego: f.folego, sorteio: f.sorteio };
}
// A rolagem de fratura que ficou pendente: o que saiu e o que muda em dados.
export function fraturar(ficha, classes, ...dados) {
  const f = emDia(ficha, classes);
  const saiu = rolarFratura(f, ficha.feitos?.partidas, ...dados);
  if (!saiu) throw new Error(`${ficha.nome} não tem fratura para rolar. Alguém já rolou ou o fôlego subiu.`);
  return { saiu, novo: { folego: f.folego } };
}
const nomeNaCola = (f, id) => {
  const troca = trocaDaPericia(f, id);
  const critico = criticoDaPassiva(f, id);
  const avisos = [troca && `ou ${PERICIAS[troca]}`, critico && `crítico ${critico.de}+`].filter(Boolean);
  return avisos.length ? `${PERICIAS[id]} (${avisos.join(', ')})` : PERICIAS[id];
};
// Cola das perícias: os dados são do atributo, então aparecem uma vez só; cada perícia mostra o bônus.
export function cola(ficha, classes = []) {
  const f = emDia(ficha, classes);
  return ATRIBUTOS.map((a) => ({ a, ...dadosAgora(f, a.id) })).map(({ a, n, menor }) => ({
    nome: a.nome,
    dados: `${n}d20${menor ? '↓' : ''}`,
    pericias: a.pericias.filter((id) => temPericia(f, id)).map((id) => ({ nome: nomeNaCola(f, id), bonus: `${pericia(f, id) < 0 ? '−' : '+'}${Math.abs(pericia(f, id))}` })),
  }));
}
// Segunda aba da cola.
export function colaDasHabilidades(ficha, classes) {
  const f = emDia(ficha, classes);
  const partidas = ficha.feitos?.partidas;
  return [
    ...f.habilidades.map((hab) => ({
      nome: hab.nome || 'Habilidade sem nome',
      custo: custos(hab, partidas).join('/'),
      efeito: copiaNova(hab, partidas) ? `(Cópia desta partida: cada bônus vale ${MENOS_NA_COPIA_NOVA} a menos)\n${hab.efeito}` : hab.efeito,
    })),
    ...(f.passiva.trim() ? [{ nome: 'Passiva', custo: '', efeito: f.passiva.trim() }] : []),
  ];
}

// ============ AÇÕES DA BOLA ============
// Se a bola muda de dono no meio, o novo dono joga com as ações que sobraram: por isso a ação não volta para a 1ª.
const nomeDoToken = (item) => (item.text?.type === 'PLAIN' && item.text.plainText.trim()) || item.name;
export const darBola = (bola, item) => ({ token: item.id, nome: nomeDoToken(item).slice(0, 60), acao: bola?.acao ?? 1 });
export const avancarBola = (bola) => ({ ...bola, acao: bola.acao === 1 ? 2 : 1 });
export const textoDaBola = ({ acao }) => (acao === 1
  ? { titulo: '1ª ação', aviso: 'Depois dela, todos andam metade.', proxima: 'Ir para a 2ª ação' }
  : { titulo: '2ª ação', aviso: 'Nesta, todos podem reagir.', proxima: 'Novo turno' });

// ============ CALCULADORA ============
const comMais = (n) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
const MAIS_USADOS = ['chute', 'pontaria', 'drible', 'passe', 'roubo', 'dominio', 'corpo'];
const abrirTeste = (valor) => valor.split(':'); // atributo:perícia, porque Drible e Roubo de Bola estão em dois atributos
export function testesDaFicha(ficha, classes) {
  const f = emDia(ficha, classes);
  const ordem = ({ id }) => (MAIS_USADOS.includes(id) ? MAIS_USADOS.indexOf(id) : MAIS_USADOS.length);
  return ATRIBUTOS.flatMap((a) => a.pericias.filter((id) => temPericia(f, id))
    .map((id) => ({ id, valor: `${a.id}:${id}`, nome: `${PERICIAS[id]} (${a.nome})`, usado: MAIS_USADOS.includes(id) })))
    .sort((a, b) => ordem(a) - ordem(b));
}
// O que dá para marcar num teste: as situações da mesa e as habilidades da ficha em que o site consegue ler o bônus.
export function ajustesDoTeste(ficha, classes, valor) {
  const f = emDia(ficha, classes);
  const [, id] = abrirTeste(valor);
  const habilidades = f.habilidades.flatMap((hab) => {
    const lido = bonusDoTexto(hab.efeito).find((b) => b.id === id);
    if (!lido) return [];
    const bonus = lido.bonus && copiaNova(hab, ficha.feitos?.partidas) ? Math.max(0, lido.bonus - MENOS_NA_COPIA_NOVA) : lido.bonus;
    return bonus || lido.dados ? [{ nome: hab.nome || 'Habilidade sem nome', bonus, dados: lido.dados }] : [];
  });
  return [...SITUACOES.filter(([, , ids]) => ids.includes(id)).map(([nome, bonus]) => ({ nome, bonus, dados: 0 })), ...habilidades]
    .map((a) => ({ ...a, texto: [a.bonus && comMais(a.bonus), a.dados && `+${a.dados}d`].filter(Boolean).join(' ') }));
}
// caiu: um valor por dado, nulo no que ainda falta. Sem todos, não há total.
export function calcular(ficha, classes, valor, extras, caiu = []) {
  const f = emDia(ficha, classes);
  const [atributo, id] = abrirTeste(valor);
  const soma = (campo) => extras.reduce((t, x) => t + x[campo], 0);
  const { n, menor } = dadosComDesconto(f, dados(f.atributos[atributo]) + soma('dados'));
  const bonus = pericia(f, id) + soma('bonus');
  const formula = `${n}d20 ${comMais(bonus)}${menor ? ', fica o menor' : ''}`;
  if (caiu.length !== n || caiu.includes(null)) return { n, menor, bonus, formula, total: null, conta: `Faltam os dados. ${menor ? 'Vale o menor' : 'Vale o maior'}.` };
  const r = resultado(caiu, bonus, { menor, regra: criticoDaPassiva(f, id) });
  return { n, menor, bonus, formula, total: r.total, conta: [`Dado ${r.vale}, bônus ${comMais(bonus)}`, r.critico && `crítico +${r.critico}`, r.um && `caiu 1: ${comMais(r.um)}`].filter(Boolean).join(', ') };
}

export function textoDoSelo(ficha, classes) {
  const n = numeros(ficha, classes);
  return `Fôlego ${n.folego}${n.aviso && ` (${n.aviso})`}\nDefesa ${n.defesa} | Atenção ${n.atencao} | ${n.deslocamento} m`;
}

// O que o mestre precisa mudar no token, ou nulo. O Owlbear só deixa o mestre esconder e mostrar.
export function atenderFurtivo(item) {
  const pedido = item.metadata[FURTIVO];
  if (pedido === 'entrar') return { visible: false, furtivo: 'sim' };
  if (pedido === 'sair') return { visible: true, furtivo: undefined };
  if (pedido === 'sim' && item.visible) return { visible: true, furtivo: undefined }; // o mestre mostrou pelo menu do Owlbear
  return null;
}

// Quem deve ser o dono do token no Owlbear, ou nulo se já está certo ou se o dono da ficha não está na sala.
export function donoCerto(item, ficha, jogadores) {
  const daConta = jogadores.filter((j) => j.role === 'PLAYER' && j.metadata[CONTA] === (ficha.emprestimo?.jogador_id ?? ficha.dono_id));
  return daConta.length && !daConta.some((j) => j.id === item.createdUserId) ? daConta[0].id : null;
}

// O dono novo do token, contando o NPC emprestado, ou nulo. Quando o empréstimo acaba, o token volta para o mestre.
// Sem ficha (ainda não lida, ou de outra campanha) não mexe, a menos que o token tenha sido desligado dela.
export function posseCerta(item, ficha, jogadores, mestre) {
  const marca = item.metadata[EMPRESTADO];
  if (!ficha) return marca && !fichaDoToken(item) ? { dono: mestre } : null;
  const para = ficha.emprestimo?.jogador_id;
  const dono = donoCerto(item, ficha, jogadores);
  if (dono) return { dono, emprestado: para };
  return marca && marca !== para ? { dono: mestre } : null;
}

export const devoVerCopia = (item, eu) => eu.role === 'PLAYER' && ehToken(item) && !item.visible
  && item.metadata[FURTIVO] === 'sim' && item.createdUserId === eu.id;

const LUGAR = ['position', 'rotation', 'scale'];
export const lugar = (item) => structuredClone(Object.fromEntries(LUGAR.map((k) => [k, item[k]])));
const igual = (a, b) => a.rotation === b.rotation && a.position.x === b.position.x && a.position.y === b.position.y
  && a.scale.x === b.scale.x && a.scale.y === b.scale.y;
// O dono arrasta a cópia e o mestre arrasta o original. "antes" é onde os dois estavam na última vez que bateram.
export function quemMexeu(original, copia, antes) {
  if (igual(original, copia)) return null;
  return antes && !igual(copia, antes) ? 'copia' : 'original';
}

// O Owlbear mantém o texto do mesmo tamanho na tela em qualquer zoom, então de longe ele fica enorme perto do token.
// Este é o limite: o quadro dos números nunca passa muito da largura do token, e de longe encolhe junto com ele.
const LARGURA_DO_SELO = 200; // px do quadro em tamanho normal, com fonte 14
const SOBRA = 1.25;
export const limiteDoSelo = ({ scale, image, grid }, dpi) => (SOBRA * image.width * (dpi / grid.dpi) * Math.abs(scale.x)) / LARGURA_DO_SELO;

export function acimaDoToken({ position, scale, image, grid }, dpi) {
  const px = dpi / grid.dpi;
  return {
    x: position.x + (image.width / 2 - grid.offset.x) * px * scale.x,
    y: position.y - grid.offset.y * px * Math.abs(scale.y),
  };
}
