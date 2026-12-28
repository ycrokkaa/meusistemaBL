// Janela de escolher habilidades da classe ou gerais, enquanto houver escolha livre.
import { h, abrirDialogo, avisar } from '../dom.js';
import * as R from '../regras.js';
import { lerClasses } from './classes.js';

export async function escolherHabilidades(f, tipo, lerNivel, incluir) {
  let classes;
  try { classes = await lerClasses(); } catch { avisar('Não consegui carregar as habilidades. Tente de novo.'); return; }
  const opcoes = tipo === 'geral' ? R.HABILIDADES_GERAIS : classes.find((c) => c.slug === f.classeSlug)?.habilidades ?? [];
  const restam = h('p', { className: 'ajuda', role: 'status' });
  const itens = opcoes.map((hab) => {
    const bt = h('button', { type: 'button', 'aria-label': `Escolher ${hab.nome}`, onclick: () => { incluir(hab); atualizar(); } });
    return { hab, bt, el: h('li', {}, h('div', { className: 'topo-hab' }, h('h3', {}, `${hab.nome} (${hab.custo})`), bt), h('p', { className: 'descricao' }, hab.efeito)) };
  });
  function atualizar() {
    const { faltam } = R.escolhas(f, lerNivel())[tipo];
    if (!faltam) { d.close(); return; }
    restam.textContent = `Você pode escolher mais ${faltam}. O número ao lado do nome é o custo de fôlego.`;
    for (const { hab, bt } of itens) {
      const tem = f.habilidades.some((x) => x.nome === hab.nome);
      bt.disabled = tem;
      bt.textContent = tem ? 'Já escolhida' : 'Escolher';
    }
  }
  const d = abrirDialogo([
    h('h2', {}, tipo === 'classe' ? `Habilidades de ${f.classe}` : 'Habilidades gerais'), restam,
    h('ul', { className: 'habilidades opcoes-hab' }, itens.map((i) => i.el)),
    h('button', { type: 'button', className: 'principal', onclick: () => d.close() }, 'Pronto'),
  ]);
  d.classList.add('largo');
  atualizar();
}
