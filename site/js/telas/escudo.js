// Escudo do mestre: goleiro, dados, tabelas de consulta, fôlego do elenco e notas que só o mestre lê.
import { h, campo } from '../dom.js';
import * as banco from '../banco.js';
import { completar, d, dados, deslocamento, defesaCorpo, atencao, rolar, DT_DO_DOMINIO, DT_DO_FURTIVO, GOLEIROS, MARCADO, PASSE, RECUPERAR_FOLEGO } from '../regras.js';
import { viva } from './partidas.js';

const CONSULTA = [
  ['Testes', ['Role os d20 do atributo, fique com o maior e some a perícia.', '20 natural soma 10. 1 natural tira 10.', 'Chute ou disputa com crítico: rola de novo.']],
  ['Disputa pela bola', ['Roubo de Bola: o alvo responde com Drible ou Corpo a Corpo.', 'Corpo a Corpo: contra a defesa no corpo do alvo, que não rola.', 'Contra Carrinho, só Drible ou Acrobacia. Quem perde fica 1 turno fora.', `Marcado: ${MARCADO.deslocamento} no deslocamento e ${MARCADO.chute} no chute.`, 'Acompanhar corrida: Reflexo contra a Corrida do outro.']],
  ['Ações mentais', ['Visão de Jogo, Enganação e Intuição: +3 contra o alvo, +5 no crítico.', 'Enganação: contra a DT de atenção do alvo, que não rola.', 'Intimidação: alvo com -3, ou -5 no crítico. Diplomacia: aliado com +3, ou +5.', 'Perder a Intuição dá o bônus ao rival.']],
  ['Furtividade', [`DT ${DT_DO_FURTIVO}, rolada a cada turno para manter.`, 'Quem reage a alguém saindo do furtivo tem -5.', 'Achar: Furtividade ou Visão de Jogo.']],
  ['Interceptar passe', ['Encostado: Reflexo contra o passe, depois Roubo ou Corpo.', 'Até 5 m: Reflexo, depois Roubo.', 'Mais longe: Reflexo, depois Domínio com DT igual à diferença + 5.']],
  ['Fôlego', [`${RECUPERAR_FOLEGO.map((r) => `${r.nome} +${r.valor}`).join(', ')}.`, 'Zerou: 2 rodadas sem agir nem reagir. Volta com -5 em tudo e 1 dado a menos.']],
  ['Depois da partida', ['Treino: 1d30 contra DT 15. Passou: 1d3 de atributos, 1d5 de perícias ou 1d10 de fôlego.', 'No crítico, soma 1d8.']],
];

const sinal = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
const conta = (r, bonus) => `Dados ${r.faces.join(', ')}. Maior ${r.maior} ${sinal(bonus)}${r.critico ? ` ${sinal(r.critico)} do ${r.maior} natural` : ''}.`;

const numero = (name, value, min, max) => h('input', { name, type: 'number', min, max, value, required: true, inputMode: 'numeric' });

function dado() {
  const saida = h('p', { className: 'resultado', role: 'status' });
  return h('section', { className: 'folha' }, h('h2', {}, 'Rolar teste'),
    h('form', {
      className: 'em-linha',
      onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const bonus = Number(f.get('bonus'));
        const r = rolar(Number(f.get('dados')), bonus);
        saida.replaceChildren(h('b', {}, String(r.total)), h('span', {}, conta(r, bonus)));
      },
    }, campo('Dados (d20)', numero('dados', 2, 1, 20)), campo('Bônus', numero('bonus', 5, -50, 99)), h('button', { type: 'submit', className: 'principal' }, 'Rolar')),
    saida);
}

function goleiro() {
  const saida = h('p', { className: 'resultado', role: 'status' });
  return h('section', { className: 'folha' }, h('h2', {}, 'Goleiro'),
    h('form', {
      className: 'em-linha',
      onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const n = d(5);
        const [q, bonus] = GOLEIROS[f.get('fase')][n - 1] ?? [Number(f.get('dados')), Number(f.get('bonus'))];
        const r = rolar(q, bonus);
        saida.replaceChildren(h('b', {}, String(r.total)), h('span', {}, `Goleiro ${n}${n === 5 ? ', com o dado do atacante' : ''}: ${q}d20 ${sinal(bonus)}. ${conta(r, bonus)}`));
      },
    },
    campo('Fase', h('select', { name: 'fase' }, h('option', { value: 1 }, '1ª fase'), h('option', { value: 2 }, '2ª fase'))),
    campo('Dados do chute', numero('dados', 2, 1, 20)), campo('Bônus do chute', numero('bonus', 5, -50, 99)),
    h('button', { type: 'submit', className: 'principal' }, 'Sortear e defender')),
    saida,
    h('p', { className: 'ajuda' }, 'Sorteia 1d5. No 5, o goleiro usa os dados e o bônus do chute. Os números são da proposta nova, ainda sem teste em jogo.'),
    h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'Dados dos goleiros' }, h('table', { className: 'tabela' },
      h('thead', {}, h('tr', {}, ['Goleiro', '1ª fase', '2ª fase'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, [0, 1, 2, 3].map((i) => h('tr', {}, h('th', { scope: 'row' }, String(i + 1)), [1, 2].map((f) => h('td', {}, `${GOLEIROS[f][i][0]}d20 + ${GOLEIROS[f][i][1]}`)))),
        h('tr', {}, h('th', { scope: 'row' }, '5'), h('td', { colSpan: 2 }, 'Dado do atacante'))))));
}

const passe = () => h('section', { className: 'folha' }, h('h2', {}, 'DT para dominar o passe'),
  h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'DT do domínio' }, h('table', { className: 'tabela' },
    h('thead', {}, h('tr', {}, ['Passe', 'até 40 m', '41 a 80 m', 'mais de 80 m'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, DT_DO_DOMINIO.map(([ate, ...dts], i) => h('tr', {}, h('th', { scope: 'row' }, i ? `${DT_DO_DOMINIO[i - 1][0] + 1} a ${ate}` : `até ${ate}`), dts.map((x) => h('td', {}, String(x)))))))),
  h('p', { className: 'ajuda' }, `Até ${PASSE.automatico} m o passe é automático. Com ${PASSE.limpo} ou mais, chega limpo, sem teste de Domínio. Com ${PASSE.bonus} ou mais sem contar o crítico, quem recebe ganha +3. Passe perfeito: ${PASSE.perfeito}, contando o crítico.`));

function elenco(fichas) {
  const linhas = fichas.map((f) => ({ ...f, d: completar(f.dados) }));
  return h('section', { className: 'folha' }, h('h2', {}, 'Elenco num olhar'),
    linhas.length
      ? h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'Elenco' }, h('table', { className: 'tabela' },
        h('thead', {}, h('tr', {}, ['Personagem', 'Fôlego', 'Desloc.', 'Defesa no corpo', 'DT de atenção', 'Reflexo', 'Roubo', 'Visão', 'Intuição'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, linhas.map(({ id, nome, d: f }) => {
          const teste = (pericia, ...atributos) => `${dados(Math.max(...atributos.map((a) => f.atributos[a])))}d ${sinal(f.pericias[pericia])}`;
          return h('tr', { className: f.folego.max > 0 && f.folego.atual === 0 ? 'fora' : '' }, h('th', { scope: 'row' }, h('a', { href: `#/ficha/${id}` }, nome)),
            [`${f.folego.atual} de ${f.folego.max}`, `${deslocamento(f)} m`, defesaCorpo(f), atencao(f), teste('reflexo', 'agilidade'), teste('roubo', 'velocidade', 'agilidade'), teste('visao', 'conhecimento'), teste('intuicao', 'tecnica')].map((t) => h('td', {}, t)));
        }))))
      : h('p', { className: 'vazio' }, 'As fichas da campanha aparecem aqui.'));
}

function notas(c, texto) {
  const estado = h('p', { className: 'estado', role: 'status' }, 'Salvo');
  let relogio;
  let gravado = texto;
  const area = h('textarea', { rows: 8, maxLength: 20000, value: texto });
  const gravar = async () => {
    clearTimeout(relogio);
    if (area.value === gravado) return;
    const agora = area.value;
    try { await banco.salvarNotas(c.id, agora); gravado = agora; if (area.value === agora) estado.textContent = 'Salvo'; } catch (e) { estado.textContent = `Não salvou. ${e.message}`; }
  };
  area.addEventListener('input', () => { estado.textContent = 'Salvando…'; clearTimeout(relogio); relogio = setTimeout(gravar, 700); });
  area.addEventListener('blur', gravar);
  return h('section', { className: 'folha' }, h('div', { className: 'cabeca' }, h('h2', {}, 'Notas secretas'), estado),
    campo('Só você lê', area));
}

export async function abaEscudo(c) {
  const texto = await banco.lerNotas(c.id);
  return h('div', { className: 'viva' },
    h('div', { className: 'dois-times' }, goleiro(), dado()),
    await viva(async () => [elenco(await banco.fichasDaCampanha(c.id))]),
    notas(c, texto),
    passe(),
    h('section', { className: 'folha' }, h('h2', {}, 'Consulta rápida'),
      h('p', { className: 'ajuda' }, 'Já com os números da versão 0.2, ainda sem teste em jogo. O turno de 3 ações e 2 reações não está aqui.'),
      h('div', { className: 'consulta' }, CONSULTA.map(([titulo, itens]) => h('div', {}, h('h3', {}, titulo), h('ul', {}, itens.map((t) => h('li', {}, t))))))));
}
