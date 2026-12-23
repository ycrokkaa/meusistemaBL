import { h, abrirDialogo } from '../dom.js';

export function escolherTema() {
  const atual = document.documentElement.dataset.tema;
  const grupos = [...new Set(window.TEMAS.map((t) => t[3]))];
  const d = abrirDialogo([
    h('h2', {}, 'Tema do site'),
    h('p', { className: 'ajuda' }, 'Muda só para você, neste navegador.'),
    h('div', { className: 'grupos-tema', role: 'radiogroup', 'aria-label': 'Tema do site' }, grupos.flatMap((g) => [h('h3', {}, g), h('div', { className: 'temas' }, window.TEMAS.filter((t) => t[3] === g).map(([id, nome, descricao]) =>
      h('label', { className: 'escolha tema', 'data-tema': id },
        h('input', {
          type: 'radio', name: 'tema', value: id, checked: id === atual,
          onchange: () => {
            window.usarTema(id);
            try { localStorage.setItem('tema', id); } catch { /* sem armazenamento: vale até fechar */ }
          },
        }),
        h('span', { className: 'amostra' }),
        h('span', { className: 'rotulo' }, h('b', {}, nome), h('small', {}, descricao)))))])),
    h('button', { type: 'button', className: 'principal', onclick: () => d.close() }, 'Pronto'),
  ]);
  d.classList.add('largo');
  d.querySelector(':checked')?.closest('label').scrollIntoView({ block: 'center' });
}
