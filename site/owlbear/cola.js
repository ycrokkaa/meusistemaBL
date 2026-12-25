// Cola das perícias e das habilidades, dentro do menu que o Owlbear abre ao clicar no token.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { OBR, naMesa } from './mesa.js';
import { lerClasses } from '../js/telas/classes.js';
import { cola, colaDasHabilidades, fichaDoToken } from './regras.js';

const tela = document.getElementById('tela');
const avisar = (texto) => tela.replaceChildren(h('p', {}, texto));
let vez = 0;

const ABAS = { pericias: ['Perícias', verPericias], habilidades: ['Habilidades', verHabilidades] };
// A última aba aberta vale para o próximo token.
const CHAVE = 'owlbear-cola';
let aba = 'pericias';
try { if (localStorage.getItem(CHAVE) in ABAS) aba = localStorage.getItem(CHAVE); } catch { /* sem armazenamento: começa nas perícias */ }

function verPericias(ficha, classes) {
  return h('div', { className: 'pericias' }, cola(ficha, classes).map((a) => h('section', {},
    h('h2', {}, a.nome, h('b', {}, a.dados)),
    h('dl', {}, a.pericias.map((p) => h('div', {}, h('dt', {}, p.nome), h('dd', {}, p.bonus)))))));
}
function verHabilidades(ficha, classes) {
  const lista = colaDasHabilidades(ficha, classes);
  if (!lista.length) return h('p', {}, 'Esta ficha ainda não tem habilidades nem passiva.');
  return h('div', { className: 'habs' }, lista.map((hab) => h('details', { name: 'hab' },
    h('summary', {}, h('span', {}, hab.nome), hab.custo && h('b', { title: 'Custo de fôlego' }, `−${hab.custo}`)),
    h('p', {}, hab.efeito || 'Sem efeito escrito na ficha.'))));
}

function desenhar(ficha, classes) {
  const corpo = h('div', {});
  const botoes = Object.entries(ABAS).map(([id, [nome]]) => h('button', { type: 'button', onclick: () => abrir(id) }, nome));
  function abrir(id) {
    aba = id;
    try { localStorage.setItem(CHAVE, id); } catch { /* só não lembra da aba */ }
    Object.keys(ABAS).forEach((k, i) => botoes[i].setAttribute('aria-pressed', String(k === id)));
    corpo.replaceChildren(ABAS[id][1](ficha, classes));
  }
  tela.replaceChildren(h('div', { className: 'trocar' }, botoes), corpo);
  abrir(aba);
}

async function mostrar() {
  const minha = ++vez;
  if (!banco.quemSou()) { avisar('Entre com a conta do site no painel Fichas Blue Lock para ver a cola.'); return; }
  const escolhidos = (await OBR.player.getSelection()) ?? [];
  // O dono de um token furtivo clica na cópia, que é um item local.
  const itens = [...await OBR.scene.items.getItems(escolhidos), ...await OBR.scene.local.getItems(escolhidos)];
  const id = itens.map(fichaDoToken).find(Boolean);
  const [[ficha], classes] = await Promise.all([
    id ? banco.fichasPorId([id]) : [],
    lerClasses().catch((e) => { console.error(e); return []; }), // sem a lista, ficam os textos guardados na ficha
  ]);
  if (minha !== vez) return;
  if (!ficha) { avisar('Só quem controla a ficha e o mestre veem a cola.'); return; }
  desenhar(ficha, classes);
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
