// Cria elementos sem usar innerHTML: texto digitado por alguém nunca vira código na página.
export function h(tag, props = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...filhos.flat().filter((f) => f != null && f !== false));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...filhos);
  return el;
}

export function camisa(numero) {
  return svg('svg', { viewBox: '0 0 48 48', class: 'camisa', 'aria-hidden': 'true' },
    svg('path', { d: 'M15 5 3 12l4 10 5-2v23h24V20l5 2 4-10-12-7c-2 4-16 4-18 0Z' }),
    svg('text', { x: 24, y: 34, 'text-anchor': 'middle' }, String(numero ?? '')));
}

export function campo(rotulo, entrada, ajuda) {
  if (ajuda) {
    entrada.id ||= `c${Math.random().toString(36).slice(2)}`;
    entrada.setAttribute('aria-describedby', `${entrada.id}-ajuda`);
  }
  return h('div', { className: 'campo' },
    h('label', {}, rotulo, entrada),
    ajuda && h('p', { className: 'ajuda', id: `${entrada.id}-ajuda` }, ajuda));
}

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Troca o texto e dá um toque no elemento, para a pessoa ver o que a mudança dela mexeu.
export function trocarTexto(el, texto) {
  texto = String(texto);
  if (el.textContent === texto) return;
  const primeira = !el.textContent;
  el.textContent = texto;
  if (!primeira && !semMovimento()) el.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
}

let sumir;
export function avisar(texto) {
  const el = document.getElementById('aviso');
  el.textContent = texto;
  el.classList.add('visivel');
  clearTimeout(sumir);
  sumir = setTimeout(() => el.classList.remove('visivel'), 5000);
}

// Formulário que trava o botão enquanto envia e mostra o erro ao lado dele.
export function formulario({ botao, enviar, className = '' }, ...filhos) {
  const erro = h('p', { className: 'erro', role: 'alert' });
  const enviarBt = h('button', { type: 'submit', className: 'principal' }, botao);
  return h('form', {
    className,
    onsubmit: async (e) => {
      e.preventDefault();
      if (enviarBt.disabled) return;
      erro.textContent = '';
      enviarBt.disabled = true;
      try { await enviar(new FormData(e.target)); } catch (x) { erro.textContent = x.message; } finally { enviarBt.disabled = false; }
    },
  }, ...filhos, erro, enviarBt);
}

export function abrirDialogo(conteudo) {
  const d = h('dialog', { onclose: () => d.remove() }, ...conteudo);
  document.body.append(d);
  d.showModal();
  return d;
}

export function dialogoFormulario(titulo, opcoes, ...campos) {
  const d = abrirDialogo([
    h('h2', {}, titulo),
    formulario({ ...opcoes, enviar: async (dados) => { await opcoes.enviar(dados); d.close(); } }, ...campos),
    h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar'),
  ]);
}

export function confirmar(titulo, texto, botao, acao) {
  const erro = h('p', { className: 'erro', role: 'alert' });
  const d = abrirDialogo([
    h('h2', {}, titulo), h('p', {}, texto), erro,
    h('div', { className: 'acoes' },
      h('button', { type: 'button', autofocus: true, onclick: () => d.close() }, 'Cancelar'),
      h('button', {
        type: 'button', className: 'perigo',
        onclick: async (e) => {
          const bt = e.currentTarget;
          bt.disabled = true;
          try { await acao(); d.close(); } catch (x) { erro.textContent = x.message; bt.disabled = false; }
        },
      }, botao)),
  ]);
}
