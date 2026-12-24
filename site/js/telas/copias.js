// Habilidades copiadas de outros jogadores (Camaleão imperfeito, do Atacante Completo): escolher e trocar.
import { h, abrirDialogo, avisar } from '../dom.js';
import * as R from '../regras.js';
import { lerClasses } from './classes.js';

const simples = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const deOnde = ({ tipo, classe }) => (tipo === 'geral' ? 'Geral' : classe);

// copiar(nova, antiga) põe a cópia na ficha; antiga é a que sai, quando o limite já encheu.
export async function escolherCopia(f, nivel, copiar) {
  let classes;
  try { classes = await lerClasses(); } catch { avisar('Não consegui carregar as habilidades. Tente de novo.'); return; }
  const opcoes = [
    ...classes.filter((c) => !c.desativada && c.slug !== f.classeSlug).flatMap((c) => c.habilidades.map((hab) => ({ hab, tipo: 'classe', slug: c.slug, classe: c.nome }))),
    ...R.HABILIDADES_GERAIS.map((hab) => ({ hab, tipo: 'geral' })),
  ];
  const limite = R.limiteDeCopias(f, nivel);
  const d = abrirDialogo([]);
  d.classList.add('largo');
  const cancelar = () => h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar');
  const pronto = (o, antiga) => { d.close(); copiar(o, antiga); };

  // Limite cheio: a pessoa diz qual cópia do mesmo tipo sai.
  const trocar = (o) => {
    d.replaceChildren(
      h('h2', {}, `Trocar qual cópia por ${o.hab.nome}?`),
      h('p', {}, `Você já tem ${limite[o.tipo].tem} de ${limite[o.tipo].pode} ${o.tipo === 'classe' ? 'de classe' : 'gerais'}. A que sair só volta se você copiar de novo.`),
      h('div', { className: 'acoes' }, R.copiasDe(f, o.tipo).map((x) => h('button', { type: 'button', onclick: () => pronto(o, x) }, `${x.nome} (${deOnde(x.copia)})`))),
      cancelar());
    d.querySelector('button').focus();
  };

  const itens = opcoes.map((o) => {
    const tem = f.habilidades.some((x) => x.nome === o.hab.nome);
    const cheio = !limite[o.tipo].faltam;
    return {
      busca: simples(`${o.hab.nome} ${deOnde(o)}`),
      el: h('li', {}, h('div', { className: 'topo-hab' },
        h('div', {}, h('h3', {}, `${o.hab.nome} (${o.hab.custo})`), h('small', {}, deOnde(o))),
        h('button', { type: 'button', disabled: tem, 'aria-label': `${cheio ? 'Trocar por' : 'Copiar'} ${o.hab.nome}, ${deOnde(o)}`, onclick: () => (cheio ? trocar(o) : pronto(o)) },
          tem ? 'Já tem' : cheio ? 'Trocar por esta' : 'Copiar')),
      h('p', { className: 'descricao' }, o.hab.efeito)),
    };
  });
  const nada = h('p', { className: 'ajuda', hidden: true }, 'Nenhuma habilidade ou classe com esse nome.');
  const busca = h('input', {
    type: 'search', placeholder: 'Nome da habilidade ou da classe', 'aria-label': 'Buscar habilidade ou classe',
    oninput: () => {
      const t = simples(busca.value.trim());
      for (const i of itens) i.el.hidden = !i.busca.includes(t);
      nada.hidden = itens.some((i) => !i.el.hidden);
    },
  });
  d.append(
    h('h2', {}, 'Copiar habilidade'),
    h('p', { className: 'ajuda' }, 'Só depois de passar no teste, e só uma habilidade que você já viu essa pessoa usar.'),
    busca, nada, h('ul', { className: 'habilidades opcoes-hab' }, itens.map((i) => i.el)), cancelar());
  busca.focus();
}
