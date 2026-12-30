// Escudo do mestre: goleiro, dados, tabelas de consulta, fôlego do elenco e notas que só o mestre lê.
import { h, campo } from '../dom.js';
import * as banco from '../banco.js';
import { atualizarTextos, completar, pericia, d, dadosAgora, comSinal, desconto, nomeDaFratura, RISCO_DE_FRATURA, textoSemFolego, deslocamento, defesaCorpo, atencao, rolar, GOLEIROS, RECUPERAR_FOLEGO } from '../regras.js';
import * as F from '../fases.js';
import { viva, mudou } from '../vivo.js';
import { marcarGol } from './partidas.js';
import { comoPontua, contadores, lerContagem, pontosDaFase } from './contagem.js';
import { lerClasses } from './classes.js';
import { areaDeGol, fratura, passe, tabelasDeAcoes } from './importantes.js';

const CONSULTA = [
  ['Testes', ['Role os d20 do atributo, fique com o maior e some a perícia.', '20 natural soma 10. Se qualquer dado cair 1, tira 3.', 'Chute ou disputa com crítico: rola de novo.']],
  ['Fôlego', [`${RECUPERAR_FOLEGO.map((r) => `${r.nome} +${r.valor}`).join(', ')}.`, `De 0 para baixo: ${textoSemFolego}. Quem só tem 1 dado rola 2 e fica com o menor. De ${comSinal(RISCO_DE_FRATURA)} para baixo, cada gasto pede uma rolagem de fratura.`]],
  ['Depois da partida', ['Treino: 1d30 contra DT 15. Passou: 1d3 de atributos, 1d5 de perícias ou 1d10 de fôlego.', 'No crítico, soma 1d8.']],
];

const sinal = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
const conta = (r, bonus) => `Dados ${r.faces.join(', ')}. Maior ${r.maior} ${sinal(bonus)}${r.critico ? ` ${sinal(r.critico)} do 20 natural` : ''}${r.um ? ` ${sinal(r.um)} porque caiu 1` : ''}.`;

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

function elenco(fichas, classes) {
  const linhas = fichas.map((f) => {
    const dados = completar(f.dados, f.feitos);
    atualizarTextos(dados, classes);
    return { ...f, d: dados };
  });
  return h('section', { className: 'folha' }, h('h2', {}, 'Elenco num olhar'),
    linhas.length
      ? h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'Elenco' }, h('table', { className: 'tabela' },
        h('thead', {}, h('tr', {}, ['Personagem', 'Fôlego', 'Desloc.', 'Defesa no corpo', 'DT de atenção', 'Reflexo', 'Roubo', 'Visão', 'Intuição'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, linhas.map(({ id: ficha, nome, d: f }) => {
          const teste = (id, ...atributos) => { const { n, menor } = dadosAgora(f, ...atributos); return `${menor ? 'menor de ' : ''}${n}d ${sinal(pericia(f, id))}`; };
          return h('tr', { className: desconto(f).tudo ? 'fora' : '' }, h('th', { scope: 'row' }, h('a', { href: `#/ficha/${ficha}` }, nome)),
            [`${comSinal(f.folego.atual)} de ${f.folego.max}${f.fratura ? `, ${nomeDaFratura(f.fratura)}` : ''}`, `${deslocamento(f)} m`, defesaCorpo(f), atencao(f), teste('reflexo', 'agilidade'), teste('roubo', 'velocidade', 'agilidade'), teste('visao', 'conhecimento'), teste('intuicao', 'tecnica')].map((t) => h('td', {}, t)));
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

// Botões das partidas abertas e, embaixo, a soma de cada fase, que muda a cada clique.
async function pontos(c) {
  const [partidas, contagem] = await Promise.all([banco.listarPartidas(c.id), lerContagem(c.id)]);
  const abertas = partidas.filter((p) => !p.encerrada_em);
  const somas = h('div', { className: 'viva' });
  const somar = () => somas.replaceChildren(...[2, 1].map((fase) => pontosDaFase(partidas, contagem, fase)).filter(Boolean));
  somar();
  const jogo = (p) => {
    const [a, b] = F.placar(p.dados);
    const gol = (lado, j) => marcarGol(p, lado, j, async (gol) => { await banco.salvarPartida(p, { dados: { ...p.dados, gols: [...p.dados.gols, gol] } }); mudou(); });
    return h('section', { className: 'folha' },
      h('div', { className: 'cabeca' }, h('h2', {}, `${p.dados.a.nome} ${a} x ${b} ${p.dados.b.nome}`), h('a', { href: `#/partida/${p.id}` }, 'Abrir partida')),
      h('p', { className: 'ajuda' }, `Clique quando acontecer. O botão − desfaz. ${comoPontua}`),
      h('div', { className: 'dois-times' }, ['a', 'b'].map((lado) => h('div', {}, h('h3', {}, p.dados[lado].nome),
        p.dados[lado].jogadores.length
          ? h('ul', { className: 'escalacao' }, p.dados[lado].jogadores.map((j) => h('li', {}, h('b', {}, j.nome),
            h('span', { className: 'contar' },
              h('button', { type: 'button', 'aria-label': `Gol de ${j.nome}`, onclick: () => gol(lado, j) }, 'Gol'),
              contadores(p, j, contagem, somar)))))
          : h('p', { className: 'vazio' }, 'Sem jogadores marcados.')))));
  };
  return [...abertas.map(jogo), somas,
    !abertas.length && h('section', { className: 'folha' }, h('h2', {}, 'Contar pontos'),
      h('p', { className: 'vazio' }, 'Os botões de gol, chute, drible e roubo aparecem aqui quando houver uma partida em andamento.'))];
}

export async function abaEscudo(c) {
  const texto = await banco.lerNotas(c.id);
  return h('div', { className: 'viva' },
    await viva(() => pontos(c)),
    h('div', { className: 'dois-times' }, goleiro(), dado()),
    passe(),
    // Sem a lista de classes, vale o que cada ficha tem guardado.
    await viva(async () => [elenco(...await Promise.all([banco.fichasDaCampanha(c.id), lerClasses().catch((e) => { console.error(e); return []; })]))]),
    notas(c, texto),
    areaDeGol(),
    ...fratura(),
    ...tabelasDeAcoes(),
    h('section', { className: 'folha' }, h('h2', {}, 'Consulta rápida'),
      h('div', { className: 'consulta' }, CONSULTA.map(([titulo, itens]) => h('div', {}, h('h3', {}, titulo), h('ul', {}, itens.map((t) => h('li', {}, t))))))));
}
