// Sorteio dos NPCs entre os times: escolher quem entra, conferir, trocar à mão e só então salvar.
import { h, campo, dialogoFormulario } from '../dom.js';
import * as banco from '../banco.js';
import { posicao } from '../regras.js';
import { POSICOES, TAMANHO_FINAL, TAMANHO_INICIAL, sortear } from '../fases.js';
import { mudou } from './partidas.js';

const comPosicao = (f) => ({ id: f.id, nome: f.nome, numero: f.numero, ficha: true, posicao: posicao(f) });
const paraOTime = ({ posicao: _, ...j }) => j;
const nomeCom = (j) => (j.numero == null ? j.nome : `${j.numero} ${j.nome}`);

const caixa = (name, value, checked, texto, detalhe) => h('label', { className: 'escolha' },
  h('input', { type: 'checkbox', name, value, checked }), texto, detalhe && h('small', {}, detalhe));

function escolherNpcs(npcs, marcado, detalhe = () => '') {
  const grupo = h('fieldset', { className: 'opcoes' }, h('legend', {}, 'NPCs no sorteio'),
    npcs.map((j) => caixa('npc', j.id, marcado(j), nomeCom(j), [j.posicao, detalhe(j)].filter(Boolean).join(', '))));
  const todos = h('button', {
    type: 'button', className: 'discreto solto',
    onclick: () => {
      const caixas = [...grupo.querySelectorAll('input')];
      const marcar = caixas.some((x) => !x.checked);
      caixas.forEach((x) => { x.checked = marcar; });
    },
  }, 'Marcar ou desmarcar todos');
  return [grupo, todos];
}

// times: [{ nome, jogadores }], com quem já está em cada um. salvar recebe a lista de sorteados de cada time.
function conferir({ sorteados, times, mesmoTamanho, salvar }) {
  let destino;
  const lista = h('div', { className: 'sorteio' });
  const aviso = h('p', { className: 'alerta', role: 'status' });
  const doTime = (i) => sorteados.filter((j) => destino.get(j.id) === i);
  const desenhar = () => {
    lista.replaceChildren(...times.map((t, i) => {
      const novos = doTime(i);
      const total = t.jogadores.length + novos.length;
      return h('section', { 'aria-label': t.nome }, h('h3', {}, t.nome, h('small', {}, ` ${total} ${total === 1 ? 'jogador' : 'jogadores'}`)),
        t.jogadores.length > 0 && h('p', { className: 'ajuda' }, `Já no time: ${t.jogadores.map((j) => j.nome).join(', ')}.`),
        h('ul', {}, novos.sort((a, b) => POSICOES.indexOf(a.posicao) - POSICOES.indexOf(b.posicao)).map((j) => h('li', {},
          h('span', {}, h('b', {}, nomeCom(j)), h('small', {}, j.posicao)),
          h('select', {
            'aria-label': `Time de ${j.nome}`,
            onchange: (e) => {
              destino.set(j.id, Number(e.target.value));
              desenhar();
              lista.querySelector(`[aria-label="${CSS.escape(`Time de ${j.nome}`)}"]`)?.focus();
            },
          }, times.map((x, n) => h('option', { value: n, selected: n === i }, x.nome)))))));
    }));
    const tamanhos = new Set(times.map((t, i) => t.jogadores.length + doTime(i).length));
    aviso.textContent = mesmoTamanho && tamanhos.size > 1 ? 'Os times ficaram de tamanhos diferentes. Na 2ª fase, só jogam entre si os do mesmo tamanho.' : '';
    aviso.hidden = !aviso.textContent;
  };
  const rolar = () => { destino = sortear(sorteados, times.map((t) => t.jogadores)); desenhar(); };
  rolar();
  dialogoFormulario('Conferir os times', {
    botao: 'Salvar times',
    enviar: async () => { await salvar(times.map((_, i) => doTime(i).map(paraOTime))); mudou(); },
  },
  h('p', { className: 'ajuda' }, 'Nada foi salvo ainda. Troque alguém de time na lista ou sorteie de novo.'),
  h('button', { type: 'button', className: 'solto', onclick: rolar }, 'Sortear de novo'), aviso, lista);
}

/* ---------- 1ª fase: times que já existem no grupo ---------- */
export function sortearNoGrupo(c, grupo, fichas, times) {
  const daFase = times.filter((t) => t.fase === 1);
  const doGrupo = daFase.filter((t) => t.grupo === grupo);
  const timeDe = (id) => daFase.find((t) => t.jogadores.some((j) => j.id === id));
  // Quem está em outro grupo fica de fora. Quem está neste pode ser sorteado de novo.
  const npcs = fichas.map(comPosicao).filter((j) => (timeDe(j.id)?.grupo ?? grupo) === grupo);
  const posicoes = new Map(fichas.map((f) => [f.id, posicao(f)]));
  dialogoFormulario(`Sortear NPCs no ${grupo}`, {
    botao: 'Sortear',
    enviar: async (d) => {
      const ids = new Set(d.getAll('npc'));
      const escolhidos = doGrupo.filter((t) => d.getAll('time').includes(t.id));
      if (!ids.size) throw new Error('Escolha pelo menos um NPC.');
      if (!escolhidos.length) throw new Error('Escolha pelo menos um time.');
      conferir({
        sorteados: npcs.filter((j) => ids.has(j.id)),
        times: escolhidos.map((t) => ({ nome: t.nome, jogadores: t.jogadores.filter((j) => !ids.has(j.id)).map((j) => ({ ...j, posicao: posicoes.get(j.id) })) })),
        salvar: async (listas) => {
          // Lê de novo antes de gravar, para não desfazer o que mudou enquanto a janela estava aberta.
          const agora = (await banco.listarTimes(c.id)).filter((t) => t.fase === 1);
          const sumiu = escolhidos.find((t) => !agora.some((x) => x.id === t.id));
          if (sumiu) throw new Error(`${sumiu.nome} foi apagado. Feche e sorteie de novo.`);
          for (const t of agora) {
            const novos = listas[escolhidos.findIndex((x) => x.id === t.id)] ?? [];
            const ficam = t.jogadores.filter((j) => !ids.has(j.id));
            if (novos.length || ficam.length < t.jogadores.length) await banco.editarTime(t.id, { jogadores: [...ficam, ...novos] });
          }
        },
      });
    },
  },
  ...(npcs.length
    ? escolherNpcs(npcs, (j) => !timeDe(j.id), (j) => timeDe(j.id) && `já no ${timeDe(j.id).nome}`)
    : [h('p', { className: 'alerta' }, 'Todos os NPCs já estão em times de outro grupo.')]),
  h('fieldset', { className: 'opcoes' }, h('legend', {}, 'Times que recebem'), doGrupo.map((t) => caixa('time', t.id, true, t.nome,
    t.jogadores.length ? `${t.jogadores.length} no time` : ''))),
  h('p', { className: 'ajuda' }, 'O sorteio completa primeiro os times menores e espalha defensores, meio-campistas e atacantes.'));
}

/* ---------- 2ª fase: cria os times ---------- */
export function sortearTimes(c, fichas, eliminados, existentes) {
  const npcs = fichas.map(comPosicao);
  const usados = new Set(existentes.map((t) => t.nome));
  const nomes = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((l) => `Time ${l}`).filter((n) => !usados.has(n));
  const vivos = npcs.filter((j) => !eliminados.has(j.id)).length;
  dialogoFormulario('Sortear times de NPCs', {
    botao: 'Sortear',
    enviar: async (d) => {
      const sorteados = npcs.filter((j) => d.getAll('npc').includes(j.id));
      const quantos = Number(d.get('quantos'));
      if (sorteados.length < quantos * 2 || sorteados.length > quantos * TAMANHO_FINAL) {
        throw new Error(`Um time da 2ª fase tem de 2 a ${TAMANHO_FINAL} jogadores. Para ${quantos} ${quantos === 1 ? 'time' : 'times'}, escolha de ${quantos * 2} a ${quantos * TAMANHO_FINAL} NPCs.`);
      }
      const times = nomes.slice(0, quantos).map((nome) => ({ nome, jogadores: [] }));
      conferir({
        sorteados, times, mesmoTamanho: true,
        salvar: async (listas) => {
          const ruim = listas.findIndex((l) => l.length < 2 || l.length > TAMANHO_FINAL);
          if (ruim >= 0) throw new Error(`${times[ruim].nome} precisa ter de 2 a ${TAMANHO_FINAL} jogadores.`);
          await banco.criarTimes(listas.map((jogadores, i) => ({ campanha_id: c.id, fase: 2, nome: times[i].nome, jogadores })));
        },
      });
    },
  },
  campo('Quantos times', h('input', { name: 'quantos', type: 'number', min: 1, max: nomes.length, required: true, value: Math.max(1, Math.floor(vivos / TAMANHO_INICIAL)) }), `No anime, cada time começa com ${TAMANHO_INICIAL}. Dá para mudar o nome depois.`),
  ...escolherNpcs(npcs, (j) => !eliminados.has(j.id), (j) => eliminados.has(j.id) && 'eliminado'));
}
