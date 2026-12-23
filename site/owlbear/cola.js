// Cola das perícias, dentro do menu que o Owlbear abre ao clicar no token.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { OBR, naMesa } from './mesa.js';
import { cola, fichaDoToken } from './regras.js';

const tela = document.getElementById('tela');
const avisar = (texto) => tela.replaceChildren(h('p', {}, texto));
let vez = 0;

async function mostrar() {
  const minha = ++vez;
  if (!banco.quemSou()) { avisar('Entre com a conta do site no painel Fichas Blue Lock para ver as perícias.'); return; }
  const escolhidos = (await OBR.player.getSelection()) ?? [];
  // O dono de um token furtivo clica na cópia, que é um item local.
  const itens = [...await OBR.scene.items.getItems(escolhidos), ...await OBR.scene.local.getItems(escolhidos)];
  const id = itens.map(fichaDoToken).find(Boolean);
  const [ficha] = id ? await banco.fichasPorId([id]) : [];
  if (minha !== vez) return;
  if (!ficha) { avisar('Só o dono da ficha e o mestre veem as perícias.'); return; }
  tela.replaceChildren(...cola(ficha).map((a) => h('section', {},
    h('h2', {}, a.nome, h('b', {}, a.dados)),
    h('dl', {}, a.pericias.map((p) => h('div', {}, h('dt', {}, p.nome), h('dd', {}, p.bonus)))))));
}
const tentar = () => mostrar().catch((e) => { console.error(e); avisar('Não deu para ler a ficha. Clique no token de novo.'); });

await naMesa();
await banco.iniciarSessao(tentar);
let antes;
OBR.player.onChange(({ selection }) => {
  const agora = String(selection);
  if (agora !== antes) tentar();
  antes = agora;
});
tentar();
