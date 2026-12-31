// Marcador que fica na tela de todos: quem está com a bola e em qual ação. Só o mestre avança.
import OBR from '../vendor/obr.js';
import { h } from '../js/dom.js';
import { BOLA, avancarBola, textoDaBola } from './regras.js';

const tela = document.getElementById('tela');
let bola;
let mestre = false;

const mudar = (nova) => OBR.scene.setMetadata({ [BOLA]: nova }).catch((e) => {
  console.error(e);
  OBR.notification.show('Não deu para mudar a ação da bola. Tente de novo.', 'ERROR').catch(console.error);
});
const botao = (texto, rotulo, acao, className = '') => h('button', { type: 'button', className, 'aria-label': rotulo, title: rotulo, onclick: () => mudar(acao()) }, texto);

function desenhar() {
  if (!bola) { tela.replaceChildren(); return; }
  const { titulo, aviso, proxima } = textoDaBola(bola);
  const foco = document.activeElement?.getAttribute('aria-label');
  tela.replaceChildren(
    h('div', { className: 'vez', role: 'status' },
      h('span', { className: 'quem' }, 'Bola: ', h('b', {}, bola.nome)),
      h('strong', {}, titulo), h('span', { className: 'pontos', 'aria-hidden': 'true' }, [1, 2].map((n) => h('i', { className: n <= bola.acao ? 'cheio' : '' }))),
      h('p', {}, aviso)),
    ...(mestre ? [h('div', { className: 'mandar' },
      botao(proxima, proxima, () => avancarBola(bola), 'principal'), botao('×', 'Tirar o marcador', () => undefined))] : []));
  if (foco) [...tela.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === foco)?.focus();
}

OBR.onReady(async () => {
  const papel = (role) => { if (mestre !== (role === 'GM')) { mestre = role === 'GM'; desenhar(); } };
  OBR.scene.onMetadataChange((m) => { bola = m[BOLA]; desenhar(); });
  OBR.player.onChange(({ role }) => papel(role));
  const [dados, role] = await Promise.all([OBR.scene.getMetadata(), OBR.player.getRole()]);
  bola = dados[BOLA];
  mestre = role === 'GM';
  desenhar();
});
