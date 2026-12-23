import { configurado, iniciarSessao, quemSou, sair } from './banco.js';
import { h } from './dom.js';
import { telaEntrar } from './telas/entrar.js';
import { telaInicio } from './telas/inicio.js';
import { telaCampanha } from './telas/campanha.js';
import { telaFicha } from './telas/ficha.js';
import { telaPartida } from './telas/partidas.js';
import { escolherTema } from './telas/temas.js';
import { telaConta, telaConvite } from './telas/conta.js';

// O segundo grupo do endereço, quando existe, é a aba.
const ROTAS = [
  [/^#\/campanha\/([\w-]+)(?:\/([\w-]+))?$/, telaCampanha],
  [/^#\/ficha\/([\w-]+)(?:\/([\w-]+))?$/, telaFicha],
  [/^#\/partida\/([\w-]+)$/, telaPartida],
  [/^#\/convite\/(\w+)$/, telaConvite],
  [/^#\/conta$/, telaConta],
];
const tela = document.getElementById('tela');
const topo = document.getElementById('topo');

let vez = 0;
let aoSair = null; // a ficha usa para gravar o que falta antes de trocar de tela

function mostrarTopo(eu) {
  topo.hidden = !eu;
  if (!eu) return;
  topo.replaceChildren(
    h('a', { href: '#/', className: 'marca' }, 'Fichas Blue Lock'),
    h('nav', {},
      h('button', { type: 'button', className: 'discreto', onclick: escolherTema }, 'Tema'),
      h('a', { href: '#/conta' }, eu.usuario),
      h('button', { type: 'button', className: 'discreto', onclick: async () => { await aoSair?.(); aoSair = null; await sair(); } }, 'Sair')));
}

export async function mostrar() {
  const minha = ++vez;
  const saida = aoSair;
  aoSair = null;
  await saida?.();
  if (minha !== vez) return;

  const eu = quemSou();
  mostrarTopo(eu);
  const [re, alvo] = ROTAS.find(([r]) => r.test(location.hash)) ?? [];
  const [, ...partes] = re ? location.hash.match(re) : [];
  try {
    const { titulo, conteudo, aoSair: fim } = await (eu ? (alvo ?? telaInicio)(...partes) : telaEntrar());
    if (minha !== vez) return;
    aoSair = fim ?? null;
    document.title = titulo ? `${titulo} | Fichas Blue Lock` : 'Fichas Blue Lock';
    tela.replaceChildren(...[conteudo].flat());
    scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    if (minha !== vez) return;
    tela.replaceChildren(h('section', { className: 'folha' },
      h('h1', {}, 'Não deu para abrir esta tela'), h('p', {}, e.message),
      h('button', { type: 'button', className: 'principal', onclick: mostrar }, 'Tentar de novo')));
  }
}

if (configurado) {
  addEventListener('hashchange', mostrar);
  await iniciarSessao(mostrar);
  mostrar();
} else {
  tela.append(h('section', { className: 'folha' },
    h('h1', {}, 'Falta ligar o banco'),
    h('p', {}, 'Preencha o arquivo site/config.js com o endereço e a chave publicável do Supabase. O passo a passo está no LEIA-ME.')));
}
