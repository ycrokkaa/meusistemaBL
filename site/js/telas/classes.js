// Janela de escolher a classe pela imagem.
import { h, abrirDialogo, avisar } from '../dom.js';
import * as R from '../regras.js';

let lista;
export async function lerClasses() {
  if (!lista) {
    const r = await fetch('/classes/classes.json');
    if (!r.ok) throw new Error();
    lista = await r.json();
  }
  return lista;
}

const nomes = { ...R.PERICIAS, ...Object.fromEntries(R.ATRIBUTOS.map((a) => [a.id, a.nome])) };
export const somas = (pontos) => Object.entries(pontos).map(([id, v]) => `${nomes[id]} +${v}`);
export const resumo = (c) => [...somas(c.atributos), ...somas(c.pericias)].join(', ');
const simples = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export async function escolherClasse(f, mudou) {
  let classes;
  try { classes = await lerClasses(); } catch { avisar('Não consegui carregar as classes. Tente de novo.'); return; }

  let escolhida;
  const detalhe = h('div', { className: 'detalhe', role: 'status' });
  // Quem digitou a classe à mão antes provavelmente já digitou os pontos também.
  const preencher = h('input', { type: 'checkbox', checked: !(f.classe && !f.pontosDaClasse) });
  const usar = h('button', {
    type: 'button', className: 'principal', disabled: true,
    onclick: () => { d.close(); R.usarClasse(f, escolhida, preencher.checked); mudou(); },
  }, 'Usar esta classe');

  const escolher = (c) => {
    escolhida = c;
    usar.disabled = false;
    detalhe.replaceChildren(h('img', { src: R.imagemDaClasse(c.slug), alt: '' }), h('b', {}, c.nome),
      h('ul', { className: 'somas' }, [...somas(c.atributos), ...somas(c.pericias)].map((s) => h('li', {}, s))),
      ...(c.livres ? [h('span', {}, `Depois, some +${R.BONUS_DA_CLASSE} em ${c.livres} perícias à sua escolha.`)] : []),
      h('details', {}, h('summary', {}, 'Ver passiva e habilidades'),
        h('p', {}, h('b', {}, 'Passiva: '), c.passiva || 'não está escrita no Discord.'),
        ...c.habilidades.map((x) => h('p', {}, h('b', {}, `${x.nome} (${x.custo}): `), x.efeito))));
  };
  const itens = classes.map((c) => ({
    busca: simples(c.nome),
    el: h('label', { className: 'escolha opcao-classe' },
      h('input', { type: 'radio', name: 'classe', 'aria-label': c.nome, checked: c.slug === f.classeSlug, onchange: () => escolher(c) }),
      h('img', { src: R.imagemDaClasse(c.slug), alt: '', loading: 'lazy' }),
      h('span', {}, c.nome)),
  }));
  const nada = h('p', { className: 'ajuda', hidden: true }, 'Nenhuma classe com esse nome.');
  const busca = h('input', {
    type: 'search', placeholder: `Buscar entre as ${classes.length} classes`, 'aria-label': 'Buscar classe',
    oninput: () => {
      const t = simples(busca.value.trim());
      for (const i of itens) i.el.hidden = !i.busca.includes(t);
      nada.hidden = itens.some((i) => !i.el.hidden);
    },
  });
  const atual = classes.find((c) => c.slug === f.classeSlug);
  if (atual) escolher(atual);
  else detalhe.append('Toque numa classe para ver os pontos dela.');

  const d = abrirDialogo([
    h('h2', {}, 'Escolher classe'), busca,
    h('div', { className: 'vitrine' },
      h('div', { className: 'classes', role: 'radiogroup', 'aria-label': 'Classes' }, itens.map((i) => i.el), nada),
      detalhe),
    h('label', { className: 'marca-opcao' }, preencher, 'Preencher pontos e passiva na ficha'),
    h('div', { className: 'acoes' }, usar, h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar')),
  ]);
  d.classList.add('largo', 'janela-classes');
  itens.find((i) => i.el.querySelector(':checked'))?.el.scrollIntoView({ block: 'center' });
}
