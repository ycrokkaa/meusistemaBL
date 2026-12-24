// Aba NPCs da campanha, só do mestre. NPC é a ficha do próprio mestre que está na campanha.
import { h, avisar, dialogoFormulario } from '../dom.js';
import { minhasFichas, mudarDeCampanha } from '../banco.js';
import { mostrar } from '../app.js';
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

export const abaNpcs = (c, npcs) => h('section', { className: 'folha' },
  h('div', { className: 'cabeca' }, h('h2', {}, 'NPCs da campanha'),
    h('div', { className: 'acoes' },
      h('button', { type: 'button', onclick: () => trazer(c).catch((e) => avisar(e.message)) }, 'Trazer minhas fichas'),
      botaoImportar(npcs, c.id, true), botaoCriarFicha(c.id))),
  npcs.length
    ? [elenco(npcs, posicao),
      h('p', { className: 'ajuda' }, 'Só você vê esta aba. Para sortear, vá em Classificação. A posição vem do começo das Anotações da ficha: escreva Defensor, Meio-campista ou Atacante. Sem isso, o site usa o ponto forte da ficha.')]
    : h('p', { className: 'vazio' }, 'Suas fichas nesta campanha aparecem aqui como NPCs. Crie, importe um JSON ou traga as que você já tem.'));
