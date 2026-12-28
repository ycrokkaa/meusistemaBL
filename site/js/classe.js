// Contas da tela de editar classes, sem tela: arrumar o que vai para o banco e dizer o que mudou de uma versão para outra.
import { ATRIBUTOS, COM_BOLA, PERICIAS } from './regras.js';

const semZeros = (pontos = {}) => Object.fromEntries(Object.entries(pontos).filter(([id, v]) => id && v));

// Tira espaços e campos vazios. O banco confere o resto.
export function arrumarClasse({ livres, bonusDaPassiva, comBola, deslocamento, desativada, ...d }) {
  const { pericias, escolher, comMinimo } = bonusDaPassiva ?? {};
  const bonus = {};
  if (Object.keys(semZeros(pericias)).length) bonus.pericias = semZeros(pericias);
  if (escolher?.quantas && escolher.bonus) bonus.escolher = semZeros(escolher);
  if (comMinimo?.bonus && comMinimo.minimo) bonus.comMinimo = comMinimo;
  return {
    ...d,
    nome: d.nome.trim(),
    passiva: d.passiva.trim(),
    atributos: semZeros(d.atributos),
    pericias: semZeros(d.pericias),
    ...(desativada && { desativada }),
    ...(livres && { livres }),
    ...(Object.keys(bonus).length && { bonusDaPassiva: bonus }),
    ...(comBola && !iguais(comBola, COM_BOLA) && { comBola }),
    ...(deslocamento && deslocamento.atributo !== 'velocidade' && { deslocamento }),
    habilidades: arrumarHabilidades(d.habilidades),
  };
}
const arrumarHabilidades = (lista) => lista.map((h) => ({ ...h, nome: h.nome.trim(), efeito: h.efeito.trim() }));
// A lista das gerais fica em ordem de custo, que é como o jogador a vê.
export const arrumarGerais = (lista) => arrumarHabilidades(lista).sort((a, b) => parseInt(a.custo, 10) - parseInt(b.custo, 10));

const NOMES = { ...PERICIAS, ...Object.fromEntries(ATRIBUTOS.map((a) => [a.id, a.nome])) };
// A ordem das chaves muda ao passar pelo banco e não conta.
const emOrdem = (x) => (Array.isArray(x) ? x.map(emOrdem) : x && typeof x === 'object'
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, emOrdem(x[k])])) : x);
export const iguais = (a, b) => JSON.stringify(emOrdem(a)) === JSON.stringify(emOrdem(b));

const mudancasDePontos = (antes = {}, depois = {}) => Object.keys(NOMES).filter((id) => (antes[id] ?? 0) !== (depois[id] ?? 0))
  .map((id) => `${NOMES[id]} de ${antes[id] ?? 0} para ${depois[id] ?? 0}`);

// Frases curtas para o histórico.
export function oQueMudou(antes, depois) {
  const frases = [];
  if (antes.nome !== depois.nome) frases.push(`nome de ${antes.nome} para ${depois.nome}`);
  if (Boolean(antes.desativada) !== Boolean(depois.desativada)) frases.push(depois.desativada ? 'a classe para desativada' : 'a classe para ativada');
  frases.push(...mudancasDePontos(antes.atributos, depois.atributos), ...mudancasDePontos(antes.pericias, depois.pericias));
  if ((antes.livres ?? 0) !== (depois.livres ?? 0)) frases.push(`perícias livres de ${antes.livres ?? 0} para ${depois.livres ?? 0}`);
  if (antes.passiva !== depois.passiva) frases.push('texto da passiva');
  if (!iguais(antes.bonusDaPassiva ?? null, depois.bonusDaPassiva ?? null)) frases.push('bônus da passiva');
  if (!iguais(antes.trocaDePericia ?? null, depois.trocaDePericia ?? null)) frases.push('troca de perícias da passiva');
  if (!iguais(antes.comBola ?? null, depois.comBola ?? null)) frases.push('deslocamento com a bola');
  if (!iguais(antes.deslocamento ?? null, depois.deslocamento ?? null)) frases.push('atributo do deslocamento');
  frases.push(...oQueMudouNasHabilidades(antes.habilidades, depois.habilidades));
  return frases.length ? frases : ['ordem das habilidades'];
}

export function oQueMudouNasHabilidades(antes, depois) {
  const frases = [];
  for (const h of depois) {
    const a = antes.find((x) => x.id === h.id);
    if (!a) { frases.push(`habilidade nova: ${h.nome}`); continue; }
    if (a.nome !== h.nome) frases.push(`${a.nome} passou a se chamar ${h.nome}`);
    if (a.custo !== h.custo) frases.push(`custo de ${h.nome} de ${a.custo} para ${h.custo}`);
    if (a.efeito !== h.efeito) frases.push(`efeito de ${h.nome}`);
    if (!iguais(a.sorteio ?? null, h.sorteio ?? null)) frases.push(`sorteio de ${h.nome}`);
  }
  for (const a of antes) if (!depois.some((x) => x.id === a.id)) frases.push(`tirou ${a.nome}`);
  return frases;
}
