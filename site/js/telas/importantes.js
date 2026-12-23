// Aba Tabelas importantes: o que jogador e mestre consultam durante o jogo. Os dados dos goleiros ficam só no escudo.
import { h } from '../dom.js';
import { AREA_DE_GOL, BONUS_NA_AREA_DE_GOL, chance, dados, valoresFixos, DT_DO_DOMINIO, DT_DO_FURTIVO, MARCADO, PASSE, RECUPERAR_FOLEGO, contaDoFolego } from '../regras.js';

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

// Ações: [nome, quando, teste, efeito]. O "quando" vai embaixo do nome, para caber no celular.
const acoes = (titulo, linhas, ajuda) => quadro(titulo, ['Ação', 'Teste', 'O que acontece'],
  linhas.map(([nome, quando, ...resto]) => [[nome, quando && h('small', {}, quando)], ...resto]), { texto: true, ajuda });

const lance = () => quadro('Ações por lance', ['Tipo', 'Quantas', 'Quem'], [
  ['Física', 3, 'Quem está com a bola. As ações são dela: quem rouba joga com as que sobraram.'],
  ['Reação', 2, 'Todos os outros'],
  ['Mental', 1, 'Todos'],
  ['Livre', 1, 'Todos. Cada extra custa 3 de fôlego, e mais 1 a cada nova extra.'],
], { texto: true, ajuda: 'Cada ação das tabelas gasta 1. Falar e responder a uma disputa não gastam nada. Quando as 3 físicas acabam, tudo volta.' });

const fisicas = () => acoes('Ações físicas, com a bola', [
  ['Conduzir', 'Andar com a bola', 'Nenhum', 'Anda o deslocamento -5 m.'],
  ['Driblar', 'Rival perto', 'Drible x Reflexo', 'Passou: o rival não reage mais a você neste lance. Perdeu: ele fica com a bola.'],
  ['Passar', 'Aliado livre', `Até ${PASSE.automatico} m, nenhum. Acima, Passe`, 'Veja a tabela do passe.'],
  ['Cruzar', 'Da lateral, 31 m ou mais', 'Passe, na mesma tabela', 'Bola alta: quem recebe usa Domínio, Acrobacia ou Cabeceio.'],
  ['Chutar', 'Perto do gol', 'Chute ou Pontaria x goleiro', `Venceu, é gol. +${BONUS_NA_AREA_DE_GOL} dentro da sua área de gol.`],
  ['Chute disfarçado', 'Fingir o chute e passar', 'Chute, depois Passe', 'Cada 10 no Chute dá +1 no Passe. Cada 20 natural dá +1 dado.'],
  ['Levantar a bola', 'Antes de finalizar pelo alto', 'Nenhum', 'A próxima finalização pode ser voleio, bicicleta ou cabeceio.'],
  ['Segurar a bola', 'Esperar o time subir', 'Nenhum', '+2 no próximo Domínio. Um aliado ganha +1 reação neste lance.'],
  ['Sair da marcação', 'Está marcado', 'Corpo a Corpo x defesa no corpo, ou Corrida x Corpo a Corpo', 'Deixa de estar marcado.'],
]);

const reacoes = () => acoes('Reações, sem a bola', [
  ['Roubar', 'Encostou em quem tem a bola', 'Roubo de Bola x Drible ou Corpo a Corpo', 'Fica com a bola.'],
  ['Carrinho', 'Encostou em quem tem a bola', 'Carrinho x Drible ou Acrobacia', 'Fica com a bola e derruba. Falhou: caído até o fim do próximo lance.'],
  ['Corpo a Corpo', 'Encostou em quem tem a bola', 'Corpo a Corpo x defesa no corpo', 'Fica com a bola.'],
  ['Marcar', 'Rival ao lado', 'Corpo a Corpo x defesa no corpo', `Marcado: ${MARCADO.deslocamento} m no deslocamento e ${MARCADO.chute} no chute.`],
  ['Interceptar', 'Passe perto de você', 'Reflexo ou Roubo de Bola x Passe', 'Fica com a bola. Do 3º passe seguido em diante, +1 por passe.'],
  ['Cortar de cabeça', 'Passe alto ou cruzamento', 'Cabeceio x Passe', 'Venceu: rola Domínio, com -1 a cada 10 do passe, ou toca de cabeça direto.'],
  ['Acompanhar', 'Rival correu perto', 'Reflexo x deslocamento dele', 'Vai junto.'],
  ['Partir para cima', 'Quem tem a bola está dentro do seu deslocamento', 'Nenhum', 'Vai até ele. A disputa custa outra reação.'],
  ['Disputar corrida', 'Os dois correm para o mesmo ponto', 'Corrida x Corrida', 'Quem perde fica 3 m atrás a cada 2 de diferença.'],
  ['Toque de primeira', 'Acabou de receber', 'Passe com -2', 'Passa na hora até 25 m, sem gastar ação da bola.'],
  ['Finalizar de cabeça', 'Recebeu bola alta', 'Cabeceio x goleiro', 'Venceu, é gol. Alcança metade da sua área de gol.'],
  ['Proteger o gol', 'Está na linha do chute', 'Defesa x Chute', 'Venceu: a bola vai para fora.'],
  ['Ir no rebote', 'Goleiro espalmou ou bola solta', 'Reflexo DT 15', 'Entre quem passou, o maior resultado fica com a bola.'],
], 'No máximo 2 rivais reagem a cada ação. Quem perdeu a disputa não reage de novo ao mesmo jogador neste lance. Andar até metade do deslocamento entre as ações da bola não gasta reação.');

const mentais = () => acoes('Ações mentais', [
  ['Visão de Jogo', '', 'x Visão de Jogo', '+3 contra o alvo, ou +5 no crítico.'],
  ['Enganação', '', 'x DT de atenção', '+3 contra o alvo, ou +5 no crítico. Sem a bola, também serve para sair da marcação.'],
  ['Intuição', '', 'x Intuição', '+3 contra o alvo, ou +5 no crítico. Se perder, o rival ganha +3.'],
  ['Intimidação', '', 'x teste do rival', 'Alvo com -3, ou -5 no crítico.'],
  ['Diplomacia', '', 'Diplomacia', 'Aliado com +3, ou +5 no crítico.'],
  ['Estudar o campo', '', 'Visão de Jogo, com DT do mestre', 'O mestre dá uma dica ou informação.'],
  ['Preparar ação', '', 'Nenhum', 'Escolhe 1 ação. No próximo lance ela sai sem gastar.'],
], 'O bônus dura até o fim do lance e não acumula no mesmo alvo.');

const livres = () => acoes('Ações livres', [
  ['Ficar furtivo', 'Sem a bola', `Furtividade DT ${DT_DO_FURTIVO}`, 'Some do mapa e anda +5 m. Role a cada lance para manter. Quem reage à sua saída tem -5.'],
  ['Perceber', 'Tem alguém furtivo', 'Percepção x Furtividade', 'Acha quem está furtivo.'],
  ['Usar habilidade', 'A habilidade não diz qual ação gasta', 'O da habilidade', 'Fora da vez, gasta 1 reação.'],
]);

const bolaParada = () => quadro('Bola parada', ['Lance', 'Como resolve'], [
  ['Falta', 'O mestre decide pelo contato ou por um resultado muito baixo. Vira tiro livre.'],
  ['Tiro livre', 'Pontaria x goleiro, ou Passe. Barreira de 0 a 4: cada um dá -1 na Pontaria ou +1 ao goleiro.'],
  ['Pênalti', 'Chute DT 10 para não isolar. Depois, cobrador e goleiro escolhem em segredo 1 de 5 direções. Iguais, defendeu. Diferentes, gol.'],
  ['Escanteio', 'Passe para a área, ou Pontaria x goleiro direto.'],
], { texto: true });

// O escudo mostra as mesmas tabelas, para os dois nunca discordarem.
export const tabelasDeAcoes = () => [lance(), fisicas(), reacoes(), mentais(), livres(), bolaParada()];

const ajustes = () => quadro('Bônus e punições', ['Situação', 'Quanto', 'Em quê'], [
  ['Dentro da sua área de gol', `+${BONUS_NA_AREA_DE_GOL}`, 'Chute ou Pontaria'],
  ['Marcado', MARCADO.chute, 'Chute'],
  ['Marcado', MARCADO.deslocamento, 'Deslocamento'],
  ['Conduzindo a bola', '-5', 'Deslocamento'],
  ['Rival saindo do furtivo', '-5', 'Sua reação'],
  ['Segurou a bola do lance anterior', '-3 por lance', 'Drible, Corpo a Corpo e Domínio'],
], { texto: true });

const metros = (v) => `${String(v).replace('.', ',')} m`;
export const areaDeGol = () => quadro('Área de gol', ['Atributo', 'Chute, com Potência', 'Pontaria, com Técnica'],
  AREA_DE_GOL.map(([atributo, raio, frente, lado]) => [atributo, metros(raio), `${metros(frente)} à frente, ${metros(lado)} para cada lado`]), {
    texto: true,
    ajuda: `Conte a partir do centro do gol. A de Potência é um meio círculo; a de Técnica é achatada e larga. Dentro da sua área de gol, +${BONUS_NA_AREA_DE_GOL} no chute. No resto da grande área, sem bônus nem punição. Mais longe que isso tem punição, e o mestre diz quanto.`,
  });

const folego = () => quadro('Fôlego', ['Situação', 'Fôlego'], [
  ['Inicial', contaDoFolego],
  ...RECUPERAR_FOLEGO.map((r) => [r.nome, `+${r.valor}`]),
  ['Corrida extra, 1 por lance', '-5'],
], { ajuda: 'Zerou: 2 lances fora. Volta com -5 em tudo e 1 dado a menos.' });

export function abaImportantes() {
  const partes = [...tabelasDeAcoes(), testes(), passe(), areaDeGol(), ajustes(), folego(), fixos()];
  return h('div', { className: 'viva importantes' },
    h('p', { className: 'ajuda' }, 'Regras novas, ainda em teste.'),
    h('nav', { className: 'atalhos', 'aria-label': 'Ir para a tabela' }, partes.map((parte) => h('button', {
      type: 'button', onclick: () => parte.scrollIntoView(),
    }, parte.querySelector('h2').textContent))),
    partes);
}
