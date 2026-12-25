// Aba NPCs da campanha, só do mestre. NPC é a ficha do próprio mestre que está na campanha.
import { h, campo, avisar, dialogoFormulario } from '../dom.js';
import { emprestarFichas, minhasFichas, mudarDeCampanha } from '../banco.js';
import { mostrar } from '../app.js';
import { mudou } from '../vivo.js';
import { posicao } from '../regras.js';
import { botaoImportar } from './importar.js';
import { elenco, botaoCriarFicha } from './pecas.js';

async function trazer(c) {
  const fora = (await minhasFichas()).filter((f) => f.campanha_id !== c.id);
  if (!fora.length) { avisar('Todas as suas fichas já estão aqui. Crie uma ou importe um JSON.'); return; }
  dialogoFormulario('Trazer minhas fichas', {
    botao: 'Colocar na campanha',
    enviar: async (d) => {
      const ids = d.getAll('ficha');
      if (!ids.length) throw new Error('Escolha pelo menos uma ficha.');
      await mudarDeCampanha(ids, c.id);
      mostrar();
    },
  },
  h('p', { className: 'ajuda' }, 'Elas viram NPCs desta campanha. Cada ficha fica em uma campanha por vez.'),
  h('fieldset', { className: 'opcoes' }, h('legend', {}, 'Fichas'), fora.map((f) => h('label', { className: 'escolha' },
    h('input', { type: 'checkbox', name: 'ficha', value: f.id }), f.nome, f.campanha && h('small', {}, `Sai de ${f.campanha.nome}`)))));
}

function emprestar(npcs, participantes) {
  if (!participantes.length) { avisar('Ninguém entrou na campanha ainda. Mande o convite, na aba Elenco.'); return; }
  dialogoFormulario('Emprestar NPC', {
    botao: 'Emprestar',
    enviar: async (d) => {
      const ids = d.getAll('ficha');
      if (!ids.length) throw new Error('Escolha pelo menos um NPC.');
      await emprestarFichas(ids, d.get('jogador'));
      mudou();
    },
  },
  campo('Jogador', h('select', { name: 'jogador', required: true }, h('option', { value: '' }, 'Escolher jogador'),
    participantes.map((p) => h('option', { value: p.jogador_id }, p.jogador.usuario)))),
  h('p', { className: 'ajuda' }, 'O jogador gasta fôlego e usa as habilidades. Ele não vê as anotações nem muda o resto da ficha.'),
  h('fieldset', { className: 'opcoes' }, h('legend', {}, 'NPCs'), npcs.map((f) => h('label', { className: 'escolha' },
    h('input', { type: 'checkbox', name: 'ficha', value: f.id }), f.nome, f.emprestimo && h('small', {}, `Sai de ${f.emprestimo.jogador.usuario}`)))));
}

function emprestados(npcs) {
  const fora = npcs.filter((f) => f.emprestimo);
  const tirar = (fichas) => async (e) => {
    const bt = e.currentTarget;
    bt.disabled = true;
    try { await emprestarFichas(fichas.map((f) => f.id)); mudou(); } catch (x) { avisar(x.message); bt.disabled = false; }
  };
  return fora.length > 0 && h('section', { className: 'folha' },
    h('div', { className: 'cabeca' }, h('h2', {}, 'Emprestados agora'),
      fora.length > 1 && h('button', { type: 'button', onclick: tirar(fora) }, 'Tirar todos')),
    h('ul', { className: 'linhas' }, fora.map((f) => h('li', {}, h('div', {},
      h('span', {}, h('b', {}, f.nome), ` com ${f.emprestimo.jogador.usuario}`),
      h('button', { type: 'button', className: 'discreto', 'aria-label': `Tirar ${f.nome} de ${f.emprestimo.jogador.usuario}`, onclick: tirar([f]) }, 'Tirar'))))),
    h('p', { className: 'ajuda' }, 'Encerrar uma partida no site devolve sozinho os NPCs que estavam nos times dela. Se o jogo não foi criado na aba Partidas, tire por aqui.'));
}

export const abaNpcs = (c, npcs, participantes) => [emprestados(npcs), h('section', { className: 'folha' },
  h('div', { className: 'cabeca' }, h('h2', {}, 'NPCs da campanha'),
    h('div', { className: 'acoes' },
      npcs.length > 0 && h('button', { type: 'button', onclick: () => emprestar(npcs, participantes) }, 'Emprestar a jogador'),
      h('button', { type: 'button', onclick: () => trazer(c).catch((e) => avisar(e.message)) }, 'Trazer minhas fichas'),
      botaoImportar(npcs, c.id, true), botaoCriarFicha(c.id))),
  npcs.length
    ? [elenco(npcs, (f) => [posicao(f), f.emprestimo && `com ${f.emprestimo.jogador.usuario}`].filter(Boolean).join(', ')),
      h('p', { className: 'ajuda' }, 'Só você vê esta aba. Para sortear, vá em Classificação. A posição vem do começo das Anotações da ficha: escreva Defensor, Meio-campista ou Atacante. Sem isso, o site usa o ponto forte da ficha.')]
    : h('p', { className: 'vazio' }, 'Suas fichas nesta campanha aparecem aqui como NPCs. Crie, importe um JSON ou traga as que você já tem.'))];
