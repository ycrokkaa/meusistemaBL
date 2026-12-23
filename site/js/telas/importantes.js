// Aba Tabelas importantes: o que jogador e mestre consultam durante o jogo. Os dados dos goleiros ficam só no escudo.
import { h } from '../dom.js';
import { chance, dados, valoresFixos, DT_DO_DOMINIO, DT_DO_FURTIVO, MARCADO, PASSE, RECUPERAR_FOLEGO } from '../regras.js';

// A primeira coluna é o nome da linha. texto = true quando as células são frases, e não números.
export const quadro = (titulo, colunas, linhas, { texto = false, ajuda } = {}) => h('section', { className: 'folha' }, h('h2', {}, titulo),
  h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': titulo }, h('table', { className: texto ? 'tabela texto' : 'tabela' },
    h('thead', {}, h('tr', {}, colunas.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, linhas.map(([nome, ...celulas]) => h('tr', {}, h('th', { scope: 'row' }, nome), celulas.map((t) => h('td', {}, String(t)))))))),
  ajuda && h('p', { className: 'ajuda' }, ajuda));

export const passe = () => quadro('Passe: DT para dominar', ['Resultado do passe', 'até 40 m', '41 a 80 m', 'mais de 80 m'], [
  ...DT_DO_DOMINIO.map(([ate, ...dts], i) => [i ? `${DT_DO_DOMINIO[i - 1][0] + 1} a ${ate}` : `até ${ate}`, ...dts]),
  [`${PASSE.limpo} ou mais`, 'limpo', 'limpo', 'limpo'],
], {
  ajuda: `Até ${PASSE.automatico} m o passe é automático. Passe limpo chega sem teste de Domínio. Com ${PASSE.bonus} ou mais sem contar o crítico, quem recebe ganha +3 na próxima ação. Com ${PASSE.perfeito} ou mais contando o crítico, o passe é perfeito e dá +5.`,
});

const DADOS = [1, 2, 3, 4, 5];
const FALTA = [5, 8, 10, 12, 15, 18, 20];
const ATRIBUTOS_POSSIVEIS = Array.from({ length: 30 }, (_, i) => i + 1);
const faixa = (n) => { const a = ATRIBUTOS_POSSIVEIS.filter((x) => dados(x) === n); return `${a[0]} a ${a.at(-1)}`; };

const testes = () => quadro('Dados e chance de passar', ['Atributo', 'Dados', ...FALTA.map((x) => (x === 20 ? '20 a 30' : x))],
  DADOS.map((n) => [faixa(n), `${n}d20`, ...FALTA.map((x) => `${Math.round(100 * chance(n, x))}%`)]),
  { ajuda: 'Fique com o maior dado e some a perícia. 20 natural soma 10 e 1 natural tira 10. Para ler a chance, tire a sua perícia e os seus bônus da DT e procure o número que sobrou.' });

const fixos = () => quadro('Valores fixos', ['Valor', 'Conta', 'Serve para'],
  valoresFixos.map((v) => [v.nome, `${v.base} + ${v.soma}`, v.uso]), { texto: true, ajuda: 'A sua ficha já mostra os três prontos.' });

const lance = () => quadro('O lance', ['Quem', 'Tem', 'Gasta com'], [
  ['Com a bola', '3 ações', 'Conduzir, driblar, passar, chutar ou sair da marcação. O primeiro passe é grátis.'],
  ['Todos os outros', '2 reações', 'Disputar, interceptar, acompanhar ou jogar de primeira.'],
], { texto: true, ajuda: 'As ações são da bola: quem rouba joga com as que sobraram. No máximo 2 rivais reagem a cada ação. Quando as 3 acabam, tudo volta.' });

const disputas = () => quadro('Quem responde com o quê', ['Você usa', 'O rival responde', 'Atenção'], [
  ['Roubo de Bola', 'Drible ou Corpo a Corpo', 'Quem perde não reage de novo contra o mesmo jogador neste lance.'],
  ['Carrinho', 'Drible ou Acrobacia', 'Falhou: caído até o fim do próximo lance.'],
  ['Corpo a Corpo', 'Não rola: vale a defesa no corpo', 'Também serve para marcar e para sair da marcação.'],
  ['Interceptar', 'Resultado do passe', 'Reflexo ou Roubo de Bola, um teste só.'],
  ['Acompanhar corrida', 'Deslocamento ou Corrida do rival', 'Teste de Reflexo.'],
  ['Furtividade', `DT ${DT_DO_FURTIVO}`, 'Role a cada lance para manter. Para achar: Furtividade ou Visão de Jogo.'],
], { texto: true });

const mentais = () => quadro('Ações mentais', ['Ação', 'Contra', 'Efeito', 'No crítico'], [
  ['Visão de Jogo', 'Teste do rival', 'Você com +3', '+5'],
  ['Intuição', 'Intuição do rival', 'Você com +3. Se perder, o bônus é dele', '+5'],
  ['Enganação', 'DT de atenção', 'Você com +3', '+5'],
  ['Intimidação', 'Teste do rival', 'Rival com -3', '-5'],
  ['Diplomacia', 'Aliado', 'Aliado com +3', '+5'],
], { texto: true, ajuda: 'Uma por jogador em cada lance, sem gastar ação nem reação. Dura até o fim do lance e não acumula no mesmo alvo.' });

const ajustes = () => quadro('Bônus e punições', ['Situação', 'Quanto', 'Em quê'], [
  ['Dentro da sua área de gol', '+3', 'Chute'],
  ['Marcado', MARCADO.chute, 'Chute'],
  ['Marcado', MARCADO.deslocamento, 'Deslocamento'],
  ['Conduzindo a bola', '-5', 'Deslocamento'],
  ['Rival saindo do furtivo', '-5', 'Sua reação'],
  ['Segurou a bola do lance anterior', '-3 por lance', 'Drible, Corpo a Corpo e Domínio'],
], { texto: true });

const folego = () => quadro('Fôlego', ['Situação', 'Fôlego'], [
  ...RECUPERAR_FOLEGO.map((r) => [r.nome, `+${r.valor}`]),
  ['Corrida extra, 1 por lance', '-5'],
], { ajuda: 'Zerou: 2 lances fora. Volta com -5 em tudo e 1 dado a menos.' });

export const abaImportantes = () => h('div', { className: 'viva' },
  h('p', { className: 'ajuda' }, 'Números da versão 0.2 das regras, ainda em teste.'),
  testes(), passe(), lance(), disputas(), mentais(),
  h('div', { className: 'dois-times' }, ajustes(), folego()),
  fixos());
