// Aba XP do painel: nível e XP de cada ficha ligada. As jogadas entram sozinhas quando a partida é encerrada; o mestre dá ou tira o que for por fora.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { GANHOS_DE_XP, XP_A_MAIS_POR_NIVEL, nivelDoXp, xpDasPartidas, xpParaSubir, xpTotal } from '../js/regras.js';
import { OBR, comErro, naFila } from './mesa.js';

// Só o mestre pode; o banco recusa os outros.
const somar = (ficha, quanto, aoGravar) => naFila(async () => {
  let antes;
  let agora;
  await banco.mexerNaFicha(ficha.id, ({ feitos, dados }) => {
    antes = xpTotal(feitos, dados.xpDoMestre);
    agora = Math.max(0, antes + quanto);
    return { xpDoMestre: agora - xpDasPartidas(feitos) }; // negativo quando o mestre tirou do que veio das partidas
  });
  const [de, para] = [antes, agora].map((xp) => nivelDoXp(xp).nivel);
  if (para > de) OBR.notification.show(`${ficha.nome} subiu para o nível ${para}!`.slice(0, 250), 'SUCCESS').catch(console.error);
  await aoGravar();
});

function cartao(ficha, aoGravar) {
  const xp = xpTotal(ficha.feitos, ficha.dados.xpDoMestre);
  const { nivel, tem, precisa } = nivelDoXp(xp);
  const falta = precisa - tem;
  const barra = h('span', {});
  barra.style.scale = `${tem / precisa} 1`;
  const botao = (quanto) => h('button', {
    type: 'button', 'aria-label': `${quanto > 0 ? 'Dar' : 'Tirar'} ${Math.abs(quanto)} de XP ${quanto > 0 ? 'para' : 'de'} ${ficha.nome}`,
    disabled: xp + quanto < 0, onclick: comErro(() => somar(ficha, quanto, aoGravar)),
  }, quanto > 0 ? `+${quanto}` : `−${-quanto}`);
  return h('section', { className: 'folha nivel' },
    h('div', { className: 'topo-xp' }, h('h2', {}, ficha.nome), h('b', {}, `Nível ${nivel}`)),
    h('p', {}, h('b', {}, `${tem} de ${precisa} XP`), `, ${falta === 1 ? 'falta' : 'faltam'} ${falta} para o nível ${nivel + 1}.`),
    h('div', { className: 'tanque', 'aria-hidden': 'true' }, barra),
    ficha.campanha?.mestre_id === banco.quemSou()?.id && h('div', { className: 'dar-xp' }, h('span', {}, 'XP por fora'), [-1, 1, 2, 3].map(botao)));
}

const colinha = () => h('section', { className: 'folha colinha' },
  h('h2', {}, 'Como ganha XP'),
  h('dl', {}, GANHOS_DE_XP.map((g) => h('div', {}, h('dt', {}, g.nome), h('dd', {}, `+${g.xp}`)))),
  h('p', { className: 'ajuda' }, 'As jogadas marcadas na partida do site entram sozinhas quando o mestre encerra a partida.'),
  h('p', { className: 'ajuda' }, `Para subir: ${[1, 2, 3].map((n) => `nível ${n + 1}, ${xpParaSubir(n)} XP`).join('; ')}; depois, sempre ${XP_A_MAIS_POR_NIVEL} a mais. A contagem recomeça a cada nível, e cada nível dá 1 habilidade.`));

// Dois tokens podem ter a mesma ficha: ela aparece uma vez só.
export const abaXp = (fichas, aoGravar) => [...new Set(fichas)].map((f) => cartao(f, aoGravar)).concat(colinha());
