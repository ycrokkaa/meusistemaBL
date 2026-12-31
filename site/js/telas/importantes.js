// Aba Tabelas importantes: o que jogador e mestre consultam durante o jogo. Os dados dos goleiros ficam só no escudo.
import { h } from '../dom.js';
import { ALCANCE_DA_REACAO, CONDUZIR, CONDUZIR_RETO, FOLEGO_DA_CORRIDA, FOLEGO_DO_FURTIVO, FOLEGO_PARA_ACOMPANHAR, AREA_DE_GOL, BONUS_NA_AREA_DE_GOL, RISCO_DE_FRATURA, RISCOS, FRATURAS, chance, comSinal, textoSemFolego, dados, valoresFixos, DT_DO_FURTIVO, MARCADO, TOQUE_DE_PRIMEIRA, VISADO, PASSE, RECUPERAR_FOLEGO, contaDoFolego } from '../regras.js';

// A primeira coluna é o nome da linha. texto = true quando as células são frases, e não números.
export const quadro = (titulo, colunas, linhas, { texto = false, ajuda } = {}) => h('section', { className: 'folha' }, h('h2', {}, titulo),
  h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': titulo }, h('table', { className: texto ? 'tabela texto' : 'tabela' },
    h('thead', {}, h('tr', {}, colunas.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, linhas.map(([nome, ...celulas]) => h('tr', {}, h('th', { scope: 'row' }, nome), celulas.map((t) => h('td', {}, String(t)))))))),
  ajuda && h('p', { className: 'ajuda' }, ajuda));

// Cada distância é um título de linha inteira com os quatro resultados embaixo, para caber no celular.
export function passe() {
  const entre = (a, b) => (a === b ? String(a) : `${a} a ${b}`);
  const casos = ['Passe ruim', 'Passe médio', 'Passe bom', 'Passe limpo'];
  const distancia = (f) => h('tbody', {},
    h('tr', {}, h('th', { colSpan: casos.length, scope: 'rowgroup' }, h('b', {}, f.ate ? `${f.de} a ${f.ate} m` : `${f.de} m ou mais`),
      f.soComHabilidade && h('span', {}, 'Só com habilidade de classe ou geral. Toque leve e Passe longo não servem.'))),
    h('tr', {}, [
      ['espirra', `até ${f.media - 1}`, `espirra ${PASSE.espirra}${f.espirra ? `+${f.espirra}` : ''}\u00a0m`],
      ['media', entre(f.media, f.boa - 1), `Domínio DT ${f.dts[0]}`], ['boa', entre(f.boa, f.limpo - 1), `Domínio DT ${f.dts[1]}`], ['limpo', `${f.limpo}+`, `sem teste, +${PASSE.bonus}`],
    ].map(([caso, numeros, nota]) => h('td', { className: caso }, h('b', {}, numeros), h('small', {}, nota)))));
  return h('section', { className: 'folha' }, h('h2', {}, 'Tabela de passe'),
    h('p', { className: 'passe-gratis' }, h('b', {}, `Até ${PASSE.gratis} m`), h('span', {}, 'Sem teste. Gasta só a ação, ou uma habilidade que deixa tocar fora do turno. Ainda pode ser interceptado. Toque de primeira rola sempre.')),
    h('p', {}, 'Mais longe que isso, role Passe e procure o resultado na distância.'),
    h('table', { className: 'tabela-passe' },
      h('thead', {}, h('tr', {}, casos.map((nome) => h('th', { scope: 'col' }, nome)))),
      PASSE.faixas.map(distancia)),
    h('ul', { className: 'legenda-passe' },
      h('li', {}, h('b', {}, 'Ruim: '), 'ninguém consegue dominar. A bola espirra: vai para uma direção aleatória, os metros que saírem no dado.'),
      h('li', {}, h('b', {}, 'Médio ou bom: '), 'quem recebe rola Domínio contra a DT. Se falhar, a bola espirra com o mesmo dado do passe ruim daquela distância.'),
      h('li', {}, h('b', {}, 'Limpo: '), `chega sem teste, e quem recebe ganha +${PASSE.bonus}. Se o passe foi crítico, +${PASSE.bonusCritico}.`)));
}

const DADOS = [1, 2, 3, 4, 5];
const FALTA = [5, 8, 10, 12, 15, 18, 20];
const ATRIBUTOS_POSSIVEIS = Array.from({ length: 30 }, (_, i) => i);
const faixa = (n) => { const a = ATRIBUTOS_POSSIVEIS.filter((x) => dados(x) === n); return `${a[0]} a ${a.at(-1)}`; };

const testes = () => quadro('Dados e chance de passar', ['Atributo', 'Dados', ...FALTA.map((x) => (x === 20 ? '20 a 27' : x))],
  DADOS.map((n) => [faixa(n), `${n}d20`, ...FALTA.map((x) => `${Math.round(100 * chance(n, x))}%`)]),
  { ajuda: 'Fique com o maior dado e some a perícia. 20 natural soma 10. Se qualquer dado cair 1, o resultado perde 3. Para ler a chance, tire a sua perícia e os seus bônus da DT e procure o número que sobrou.' });

const fixos = () => quadro('Valores fixos', ['Valor', 'Conta', 'Serve para'],
  valoresFixos.map((v) => [v.nome, `${v.base} + ${v.soma}`, v.uso]), { texto: true, ajuda: 'A metade é arredondada para baixo. A sua ficha já mostra os três prontos, com a conta.' });

// Ações: [nome, quando, teste, efeito]. O "quando" vai embaixo do nome, para caber no celular.
const acoes = (titulo, linhas, ajuda) => quadro(titulo, ['Ação', 'Teste', 'O que acontece'],
  linhas.map(([nome, quando, ...resto]) => [[nome, quando && h('small', {}, quando)], ...resto]), { texto: true, ajuda });

const movimento = () => quadro('Quem anda, e quanto', ['Situação', 'O que acontece'], [
  ['Quem tem a bola se move ou passa', 'Todos os outros andam metade do deslocamento, sem gastar reação. A defesa move primeiro.'],
  ['Passou na 1ª ação', 'Ainda pode correr o deslocamento completo na 2ª.'],
  ['Recebeu o passe', 'Não anda nesse movimento.'],
  ['Foi superado', 'Quem perdeu um teste contra alguém, como um drible, não anda a metade na próxima ação.'],
], { texto: true, ajuda: 'O turno são as 2 ações de quem está com a bola.' });

const turno = () => quadro('Ações por turno', ['Tipo', 'Quantas', 'Quem'], [
  ['Física', 2, 'Quem está com a bola. Se a bola muda de dono, o novo dono joga com as que sobraram.'],
  ['Reação', 1, 'Todos os outros. Já reagiu? Só age de novo se correr com teste ou acompanhar.'],
  ['Mental', 1, 'Quem está com a bola, e vale para as 2 ações. Sem a bola, só quem gastou fôlego para correr com teste, acompanhar ou ficar furtivo. Habilidade não libera.'],
  ['Livre', 1, 'Todos. Cada extra custa 3 de fôlego, e mais 1 a cada nova extra.'],
], { texto: true, ajuda: 'Cada ação das tabelas gasta 1, menos correr com teste e acompanhar, que gastam só fôlego. Falar e responder a uma disputa não gastam nada. Quando as 2 físicas acabam, o turno acaba e tudo volta.' });

const fisicas = () => acoes('Ações físicas, com a bola', [
  ['Conduzir', 'Andar com a bola', 'Nenhum', `Anda o deslocamento ${CONDUZIR} m, ou ${CONDUZIR + CONDUZIR_RETO} m se for em linha reta.`],
  ['Driblar', 'Rival perto', 'Drible x Reflexo', 'Passou: o rival foi superado. Não reage mais a você neste turno e não anda a metade na próxima ação. Perdeu: ele fica com a bola.'],
  ['Passar', 'Aliado livre', `Até ${PASSE.gratis} m, nenhum. Acima, Passe`, 'Veja a Tabela de passe.'],
  ['Cruzar', 'Da lateral, 21 m ou mais', 'Passe, na mesma tabela', 'Bola alta: quem recebe usa Domínio, Acrobacia ou Cabeceio.'],
  ['Chutar', 'Perto do gol', 'Chute ou Pontaria x goleiro', `Venceu, é gol. +${BONUS_NA_AREA_DE_GOL} dentro da sua área de gol.`],
  ['Chute disfarçado', 'Fingir o chute e passar', 'Chute, depois Passe', 'Cada 10 no Chute dá +1 no Passe. Cada 20 natural dá +1 dado.'],
  ['Levantar a bola', 'Antes de finalizar pelo alto', 'Nenhum', 'A próxima finalização pode ser voleio, bicicleta ou cabeceio.'],
  ['Segurar a bola', 'Esperar o time subir', 'Nenhum', '+2 no próximo Domínio. Um aliado ganha +1 reação neste turno.'],
  ['Sair da marcação', 'Está marcado', 'Corpo a Corpo x defesa no corpo, ou Corrida x Corpo a Corpo', 'Deixa de estar marcado.'],
]);

const reacoes = () => acoes('Reações, sem a bola', [
  ['Roubar', 'Encostou em quem tem a bola', 'Roubo de Bola x Drible ou Corpo a Corpo', 'Fica com a bola.'],
  ['Carrinho', `A até ${ALCANCE_DA_REACAO} m de quem tem a bola`, 'Carrinho x Drible ou Acrobacia', 'Fica com a bola e derruba. Falhou: caído até o fim do próximo turno.'],
  ['Corpo a Corpo', 'Encostou em quem tem a bola', 'Corpo a Corpo x defesa no corpo', 'Fica com a bola.'],
  ['Marcar', 'Rival ao lado', 'Corpo a Corpo x defesa no corpo', `Marcado: ${MARCADO.deslocamento} m no deslocamento e ${MARCADO.chute} no chute.`],
  ['Interceptar', 'Passe perto de você', 'Reflexo ou Roubo de Bola x Passe', 'Fica com a bola. Do 3º passe seguido em diante, +1 por passe.'],
  ['Cortar de cabeça', 'Passe alto ou cruzamento', 'Cabeceio x Passe', 'Venceu: rola Domínio, com -1 a cada 10 do passe, ou toca de cabeça direto.'],
  ['Correr com teste', 'Sem a bola, no lugar da metade', 'Corrida', `Custa ${FOLEGO_DA_CORRIDA} de fôlego. Anda o resultado em metros, nunca menos que o seu deslocamento. Depois pode agir contra o rival, mesmo que já tenha reagido.`],
  ['Acompanhar', `A até ${ALCANCE_DA_REACAO} m de quem corre`, 'Reflexo x Corrida dele', `Custa ${FOLEGO_PARA_ACOMPANHAR} de fôlego. Passou: vai junto e pode agir contra ele, mesmo que já tenha reagido.`],
  ['Ficar furtivo', 'Sem a bola', `Furtividade DT ${DT_DO_FURTIVO}`, `Custa ${FOLEGO_DO_FURTIVO} de fôlego. Some do mapa e não se move no turno. Só tenta de novo depois que a bola gastar as 2 ações.`],
  ['Disputar corrida', 'Os dois correm para o mesmo ponto', 'Corrida x Corrida', 'Quem perde fica 3 m atrás a cada 2 de diferença.'],
  ['Toque de primeira', 'Acabou de receber', `Passe com ${TOQUE_DE_PRIMEIRA}, sempre`, `Passa na hora até 12 m, sem gastar ação da bola. Até ${PASSE.gratis} m também rola, na linha de ${PASSE.faixas[0].de} a ${PASSE.faixas[0].ate} m da tabela.`],
  ['Finalizar de cabeça', 'Recebeu bola alta', 'Cabeceio x goleiro', 'Venceu, é gol. Alcança metade da sua área de gol.'],
  ['Proteger o gol', 'Está na linha do chute', 'Defesa x Chute', 'Venceu: a bola vai para fora.'],
  ['Ir no rebote', 'Goleiro espalmou ou bola solta', 'Reflexo DT 15', 'Entre quem passou, o maior resultado fica com a bola.'],
], `Para reagir a alguém, encoste no token dele. Só Carrinho e Acompanhar alcançam ${ALCANCE_DA_REACAO} m. Correr com teste, acompanhar e ficar furtivo: só 1 dos três por turno. Quem perdeu a disputa não reage de novo ao mesmo jogador neste turno.`);

const mentais = () => acoes('Ações mentais', [
  ['Visão de Jogo', 'Contra um rival', 'x Visão de Jogo', '+2 contra o alvo, ou +4 no crítico.'],
  ['Visão de Jogo', 'No campo', 'DT 20', '+2 para correr nas 2 ações, ou +4 no crítico.'],
  ['Enganação', '', 'x DT de atenção', '+3 contra o alvo, ou +5 no crítico. Sem a bola, também serve para sair da marcação.'],
  ['Intuição', '', 'x Intuição', '+3 contra o alvo, ou +5 no crítico. Se perder, o rival ganha +3.'],
  ['Intimidação', '', 'x teste do rival', 'Alvo com -3, ou -5 no crítico.'],
  ['Diplomacia', '', 'Diplomacia', 'Aliado com +3, ou +5 no crítico.'],
  ['Estudar o campo', '', 'Visão de Jogo, com DT do mestre', 'O mestre dá uma dica ou informação.'],
  ['Preparar ação', '', 'Nenhum', 'Escolhe 1 ação. No próximo turno ela sai sem gastar.'],
], 'O bônus dura até o fim do turno e não acumula no mesmo alvo.');

const livres = () => acoes('Ações livres', [
  ['Perceber', 'Tem alguém furtivo', 'Percepção x Furtividade', 'Acha quem está furtivo.'],
  ['Usar habilidade', 'A habilidade não diz qual ação gasta', 'O da habilidade', 'Fora da vez, gasta 1 reação.'],
]);

const bolaParada = () => quadro('Bola parada', ['Situação', 'Como resolve'], [
  ['Falta', 'O mestre decide pelo contato ou por um resultado muito baixo. Vira tiro livre.'],
  ['Tiro livre', 'Pontaria x goleiro, ou Passe. Barreira de 0 a 4: cada um dá -1 na Pontaria ou +1 ao goleiro.'],
  ['Pênalti', 'Chute DT 10 para não isolar. Depois, cobrador e goleiro escolhem em segredo 1 de 5 direções. Iguais, defendeu. Diferentes, gol.'],
  ['Escanteio', 'Passe para a área, ou Pontaria x goleiro direto.'],
], { texto: true });

// O escudo mostra as mesmas tabelas, para os dois nunca discordarem.
export const tabelasDeAcoes = () => [turno(), movimento(), fisicas(), reacoes(), mentais(), livres(), bolaParada()];

const ajustes = () => quadro('Bônus e punições', ['Situação', 'Quanto', 'Em quê'], [
  ['Dentro da sua área de gol', `+${BONUS_NA_AREA_DE_GOL}`, 'Chute ou Pontaria'],
  ['Marcado', MARCADO.chute, 'Chute'],
  ['Marcado', MARCADO.deslocamento, 'Deslocamento'],
  ['Conduzindo a bola', CONDUZIR, 'Deslocamento'],
  ['Conduzindo em linha reta', `+${CONDUZIR_RETO}`, `Deslocamento, junto com o ${CONDUZIR}`],
  ['Visado: da 4ª ação com a bola em diante', VISADO, 'Drible e Corpo a Corpo'],
  ['Qualquer dado caiu 1', '-3', 'Resultado do teste'],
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
  ['Correr com teste, acompanhar ou furtivo: 1 dos três por turno', `-${FOLEGO_DA_CORRIDA}`],
  ['Corrida extra, 1 por turno', '-5'],
], { ajuda: `O fôlego pode ficar negativo. De 0 para baixo: ${textoSemFolego}, de qualquer forma que seja. Vale também para deslocamento, defesa no corpo e DT de atenção. Quem só tem 1 dado rola 2 e fica com o menor. De ${comSinal(RISCO_DE_FRATURA)} para baixo, cada gasto pede uma rolagem de fratura.` });

export const fratura = () => [
  quadro('Risco de fratura', ['Fôlego depois do gasto', 'Fratura no 1d20', 'Gravidade'],
    RISCOS.map(({ folego: n, ate, soma }, i) => [i === RISCOS.length - 1 ? `${comSinal(n)} ou menos` : `${comSinal(n)} e ${comSinal(n - 1)}`, `1 a ${ate} (${ate * 5}%)`, `1d10${soma ? ` + ${soma}` : ''}`]),
    { ajuda: `Role a cada gasto que deixar o fôlego em ${comSinal(RISCO_DE_FRATURA)} ou menos. Fraturou, role a gravidade na tabela seguinte.` }),
  quadro('Tipos de fratura', ['Gravidade', 'Fratura', 'Em todos os testes', 'Dura'],
    FRATURAS.map(({ gravidade, nome, dados: n, tudo, partidas }) => [gravidade, nome[0].toUpperCase() + nome.slice(1), `−${n} dado e −${tudo}`, `${partidas} partida${partidas > 1 ? 's' : ''}`]),
    { ajuda: 'Vale no resto da partida em que aconteceu e depois pelas partidas da tabela, mesmo mudando de fase. Só conta partida que o personagem jogou. Não soma com o fôlego negativo: vale o pior dos dois. Fraturou de novo, sobe um grau e a contagem recomeça. Quem já está com a grave e fratura de novo sai da partida.' }),
];

export function abaImportantes() {
  const partes = [passe(), ...tabelasDeAcoes(), testes(), areaDeGol(), ajustes(), folego(), ...fratura(), fixos()];
  return h('div', { className: 'viva importantes' },
    h('nav', { className: 'atalhos', 'aria-label': 'Ir para a tabela' }, partes.map((parte) => h('button', {
      type: 'button', onclick: () => parte.scrollIntoView(),
    }, parte.querySelector('h2').textContent))),
    partes);
}
