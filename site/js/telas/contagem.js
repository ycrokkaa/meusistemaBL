// Pontos por jogador, só para o mestre: botões de chute sem gol, drible e roubo e a soma da fase.
import { h, avisar } from '../dom.js';
import * as banco from '../banco.js';
import * as F from '../fases.js';

const chave = (pid, jid) => `${pid} ${jid}`;

// Um envio de cada vez, na ordem dos cliques.
let fila = Promise.resolve();

// Tudo o que foi contado na campanha. Espera os cliques que ainda estão indo para o banco.
export async function lerContagem(cid) {
  let linhas;
  let antes;
  do {
    antes = fila;
    await antes;
    linhas = await banco.listarContagens(cid);
  } while (fila !== antes); // clicaram durante a leitura
  return new Map(linhas.map((l) => [chave(l.partida_id, l.jogador_id), l]));
}

const NOMES = { chutes: ['Chute sem gol', 'chute sem gol'], dribles: ['Drible', 'drible'], roubos: ['Roubo', 'roubo'] };

// O número muda na hora do clique; se o banco recusar, volta.
export function contadores(p, j, contagem, aoMudar) {
  const k = chave(p.id, j.id);
  const linha = () => contagem.get(k) ?? { partida_id: p.id, jogador_id: j.id, dribles: 0, roubos: 0, chutes: 0 };
  return Object.entries(NOMES).map(([campo, [titulo, nome]]) => {
    const total = h('b', {});
    const menos = h('button', { type: 'button', className: 'menos', 'aria-label': `Desfazer ${nome} de ${j.nome}`, onclick: () => somar(-1) }, '−');
    const desenhar = () => { const n = linha()[campo]; total.textContent = String(n); menos.disabled = n === 0; };
    const mudar = (n) => {
      const l = linha();
      contagem.set(k, { ...l, [campo]: Math.max(0, l[campo] + n) });
      desenhar();
      aoMudar();
    };
    const somar = (n) => {
      mudar(n);
      fila = fila.then(() => banco.contar(p.id, j.id, campo, n)).catch((e) => { mudar(-n); avisar(`Não contei o ${nome} de ${j.nome}. ${e.message}`); });
    };
    desenhar();
    return h('span', { className: 'contador' }, menos,
      h('button', { type: 'button', 'aria-label': `${titulo} de ${j.nome}`, onclick: () => somar(1) }, titulo, ' ', total));
  });
}

export const comoPontua = `Gol vale ${F.PONTOS_DO_JOGADOR.gol}, assistência ${F.PONTOS_DO_JOGADOR.assistencia}, roubo ${F.PONTOS_DO_JOGADOR.roubo} e cada ${F.PONTOS_DO_JOGADOR.driblesPorPonto} dribles 1. Interceptar passe e bloquear chute contam como roubo. Chute sem gol não dá ponto, só XP.`;

// Uma tabela por fase, time a time, com o melhor de cada um em destaque.
export function pontosDaFase(partidas, contagem, fase) {
  const lista = F.pontuacao(partidas, [...contagem.values()], fase);
  if (!lista.length) return null;
  const times = [...new Set(lista.map((j) => j.timeId))].map((id) => lista.filter((j) => j.timeId === id))
    .sort((a, b) => a[0].time.localeCompare(b[0].time));
  return h('section', { className: 'folha' }, h('h2', {}, `Pontos da ${fase}ª fase`),
    h('p', { className: 'ajuda' }, `Só você vê. ${comoPontua} Drible que sobra soma com a partida seguinte. No empate, vale quem fez mais gols.`),
    h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': `Pontos da ${fase}ª fase` }, h('table', { className: 'tabela' },
      h('thead', {}, h('tr', {}, ['Jogador', 'Pontos', 'Gols', 'Assist.', 'Dribles', 'Roubos'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, times.flatMap((time) => {
        const melhores = F.melhoresDoTime(time);
        return time.map((j) => h('tr', { className: melhores.includes(j) ? 'passa' : '' },
          h('th', { scope: 'row' }, j.nome, h('small', {}, `${j.time}${melhores.includes(j) ? (melhores.length > 1 ? ', empate na frente' : ', na frente') : ''}`)),
          h('td', {}, h('b', {}, String(j.pontos))), [j.gols, j.assistencias, j.dribles, j.roubos].map((n) => h('td', {}, String(n)))));
      })))));
}
