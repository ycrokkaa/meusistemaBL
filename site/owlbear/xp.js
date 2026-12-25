// Aba XP do painel: nível e XP de cada ficha ligada. O mestre soma na hora da jogada; o jogador só acompanha o dele.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { GANHOS_DE_XP, XP_A_MAIS_POR_NIVEL, nivelDoXp, xpParaSubir } from '../js/regras.js';
import { OBR, comErro } from './mesa.js';

// Um clique de cada vez, na ordem: cada soma parte do que a anterior gravou.
let fila = Promise.resolve();
const somar = (ficha, quanto, aoGravar) => {
  const vez = fila.then(async () => {
    const { antes, agora } = await banco.somarXp(ficha.id, quanto);
    const [de, para] = [antes, agora].map((xp) => nivelDoXp(xp).nivel);
    if (para > de) OBR.notification.show(`${ficha.nome} subiu para o nível ${para}!`.slice(0, 250), 'SUCCESS').catch(console.error);
    await aoGravar();
  });
  fila = vez.catch(() => {}); // um erro não trava os próximos cliques
  return vez;
};

function cartao(ficha, aoGravar) {
  const xp = ficha.dados.xpDoMestre ?? 0;
  const { nivel, tem, precisa } = nivelDoXp(xp);
  const falta = precisa - tem;
  const barra = h('span', {});
  barra.style.scale = `${tem / precisa} 1`;
  const botao = (rotulo, quanto, nome) => h('button', {
    type: 'button', 'aria-label': `${nome}: ${quanto > 0 ? 'dar' : 'tirar'} ${Math.abs(quanto)} de XP ${quanto > 0 ? 'para' : 'de'} ${ficha.nome}`,
    disabled: xp + quanto < 0, onclick: comErro(() => somar(ficha, quanto, aoGravar)),
  }, rotulo, h('b', {}, quanto > 0 ? `+${quanto}` : `−${-quanto}`));
  return h('section', { className: 'folha nivel' },
    h('div', { className: 'topo-xp' }, h('h2', {}, ficha.nome), h('b', {}, `Nível ${nivel}`)),
    h('p', {}, h('b', {}, `${tem} de ${precisa} XP`), `, ${falta === 1 ? 'falta' : 'faltam'} ${falta} para o nível ${nivel + 1}.`),
    h('div', { className: 'tanque', 'aria-hidden': 'true' }, barra),
    ficha.campanha?.mestre_id === banco.quemSou()?.id && h('div', { className: 'dar-xp' },
      GANHOS_DE_XP.map((g) => botao(g.curto, g.xp, g.nome)), botao('Avulso', 1, 'Avulso'), botao('Corrigir', -1, 'Corrigir')));
}

const colinha = () => h('section', { className: 'folha colinha' },
  h('h2', {}, 'Como ganha XP'),
  h('dl', {}, GANHOS_DE_XP.map((g) => h('div', {}, h('dt', {}, g.nome), h('dd', {}, `+${g.xp}`)))),
  h('p', { className: 'ajuda' }, `Para subir: ${[1, 2, 3].map((n) => `nível ${n + 1}, ${xpParaSubir(n)} XP`).join('; ')}; depois, sempre ${XP_A_MAIS_POR_NIVEL} a mais. A contagem recomeça a cada nível, e cada nível dá 1 habilidade.`));

// Dois tokens podem ter a mesma ficha: ela aparece uma vez só.
export const abaXp = (fichas, aoGravar) => [...new Set(fichas)].map((f) => cartao(f, aoGravar)).concat(colinha());
