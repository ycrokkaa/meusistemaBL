// Aba lateral: os números das fichas que esta conta pode ver, entre os tokens da cena.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { OBR, naMesa, comErro, fichasEmDia, formularioDeEntrada, trocarFurtivo, mostrarSelos, guardarSelos } from './mesa.js';
import { lerClasses } from '../js/telas/classes.js';
import { ehToken, estaFurtivo, fichaDoToken, numeros } from './regras.js';

const tela = document.getElementById('tela');
const fichas = fichasEmDia(() => mostrar());
let desenhado = '';
let classes; // sem a lista, vale o que a ficha tem guardado

function cartao({ item, ficha, podeEsconder }) {
  const n = numeros(ficha, classes);
  const furtivo = estaFurtivo(item);
  const linha = (nome, valor) => h('div', {}, h('dt', {}, nome), h('dd', {}, String(valor)));
  return h('section', { className: `folha${furtivo ? ' furtivo' : ''}` },
    h('h2', {}, ficha.nome),
    h('dl', { className: 'numeros' },
      linha('Fôlego', n.folego), linha('Atenção', n.atencao), linha('Movimento', `${n.deslocamento} m`), linha('Defesa', n.defesa)),
    h('div', { className: 'acoes' },
      podeEsconder && h('button', { type: 'button', onclick: comErro(() => trocarFurtivo([item.id])) }, furtivo ? 'Sair do furtivo' : 'Ficar furtivo'),
      h('a', { className: 'botao', href: `/#/ficha/${ficha.id}`, target: '_blank', rel: 'noopener' }, 'Abrir ficha')));
}

async function mostrar() {
  const conta = banco.quemSou();
  if (!conta) {
    if (desenhado !== 'entrar') tela.replaceChildren(formularioDeEntrada());
    desenhado = 'entrar';
    return;
  }
  const [aberta, papel, eu] = await Promise.all([OBR.scene.isReady(), OBR.player.getRole(), OBR.player.getId()]);
  const tokens = aberta ? await OBR.scene.items.getItems(ehToken) : [];
  fichas.seguir(tokens);
  const lista = tokens.map((item) => ({ item, ficha: fichas.get(fichaDoToken(item)), podeEsconder: papel === 'GM' || item.createdUserId === eu }))
    .filter((x) => x.ficha).sort((a, b) => a.ficha.nome.localeCompare(b.ficha.nome, 'pt-BR'));
  // Mover um token também avisa: só redesenha se algo da tela mudou, para não tirar o foco do botão.
  const novo = JSON.stringify([conta.id, aberta, Boolean(classes), lista.map((x) => [x.item.id, estaFurtivo(x.item), x.podeEsconder, x.ficha.id, x.ficha.atualizada_em])]);
  if (novo === desenhado) return;
  desenhado = novo;
  tela.replaceChildren(
    ...lista.map(cartao),
    ...(lista.length ? [] : [h('p', {}, aberta
      ? 'Nenhum token desta cena está ligado a uma ficha sua. Clique num token e escolha Ligar ficha.'
      : 'Abra uma cena para ver os tokens.')]),
    h('label', { className: 'marcar' },
      h('input', { type: 'checkbox', checked: mostrarSelos(), onchange: (e) => guardarSelos(e.target.checked) }), 'Mostrar os números acima do token'),
    h('p', { className: 'ajuda' }, `Conta: ${conta.usuario}. `, h('button', { type: 'button', className: 'discreto', onclick: () => banco.sair() }, 'Sair')));
}
const tentar = () => mostrar().catch((e) => console.error(e));

await naMesa();
await banco.iniciarSessao(() => { fichas.olhar(); tentar(); });
OBR.scene.onReadyChange(tentar);
OBR.scene.items.onChange(tentar);
OBR.player.onChange(tentar);
lerClasses().then((lista) => { classes = lista; tentar(); }, console.error);
tentar();
