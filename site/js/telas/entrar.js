import { h, svg, campo, formulario } from '../dom.js';
import { entrar, criarConta } from '../banco.js';

// Meio-campo visto de cima, com o gol à direita.
const gramado = () => svg('svg', { viewBox: '0 0 600 680', class: 'gramado', preserveAspectRatio: 'xMaxYMid slice', 'aria-hidden': 'true' },
  svg('path', { pathLength: 1, d: 'M0 20H580V660H0M0 20V660M0 248a92 92 0 0 1 0 184M580 138H415V542H580M580 248H525V432H580M415 267a92 92 0 0 0 0 146M580 300h16v80h-16M570 20a10 10 0 0 0 10 10M570 660a10 10 0 0 1 10-10' }),
  svg('circle', { cx: 470, cy: 340, r: 4 }));

export function telaEntrar() {
  let criando = false;
  const painel = h('section', { className: 'entrada-form' });

  function desenhar(foco) {
    const usuario = h('input', { name: 'usuario', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, maxLength: 20 });
    const senha = h('input', { name: 'senha', type: 'password', autocomplete: criando ? 'new-password' : 'current-password', required: true, minLength: 6 });
    painel.replaceChildren(
      h('h1', {}, criando ? 'Criar conta' : 'Entrar em campo'),
      formulario({
        botao: criando ? 'Criar conta' : 'Entrar',
        enviar: (d) => (criando ? criarConta : entrar)(d.get('usuario'), d.get('senha')),
      },
      campo('Usuário', usuario, criando && 'Letras sem acento, números e _. É o nome que o grupo vai ver.'),
      campo('Senha', senha, criando && 'Pelo menos 6 caracteres. Anote: não dá para recuperar por e-mail.')),
      h('button', { type: 'button', className: 'discreto', onclick: () => { criando = !criando; desenhar(true); } },
        criando ? 'Já tenho conta' : 'Criar uma conta'));
    if (foco) usuario.focus();
  }
  desenhar(false);
  return { titulo: 'Entrar', conteudo: h('div', { className: 'entrada' }, gramado(), painel) };
}
