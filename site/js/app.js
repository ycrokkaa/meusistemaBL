import { configurado, editoClasses, iniciarSessao, quemSou, sair } from './banco.js';
import { h } from './dom.js';
import { guardarLugar, seguirVersao } from './vivo.js';
import { telaEntrar } from './telas/entrar.js';
import { telaInicio } from './telas/inicio.js';
import { telaCampanha } from './telas/campanha.js';
import { telaFicha } from './telas/ficha.js';
import { telaPartida } from './telas/partidas.js';
import { escolherTema } from './telas/temas.js';
import { telaClasses, telaClasse } from './telas/editar-classes.js';
import { telaGerais } from './telas/editar-gerais.js';
import { telaConta, telaConvite } from './telas/conta.js';

// O segundo grupo do endereço, quando existe, é a aba.
const ROTAS = [
  [/^#\/campanha\/([\w-]+)(?:\/([\w-]+))?$/, telaCampanha],
  [/^#\/ficha\/([\w-]+)(?:\/([\w-]+))?$/, telaFicha],
  [/^#\/partida\/([\w-]+)$/, telaPartida],
  [/^#\/convite\/(\w+)$/, telaConvite],
  [/^#\/classes$/, telaClasses],
  [/^#\/classes\/([\w-]+)$/, telaClasse],
  [/^#\/gerais$/, telaGerais],
  [/^#\/conta$/, telaConta],
];
const tela = document.getElementById('tela');
const topo = document.getElementById('topo');

let vez = 0;
let aoSair = null; // a ficha usa para gravar o que falta antes de trocar de tela
let olhar = null; // procura no banco o que os outros mudaram
let ocupada = null; // a tela tem algo por gravar ou em edição

const RITMO = 3000; // ms entre uma olhada e outra
let olhando = false;
async function olharAgora() {
  if (olhando || !olhar || document.hidden) return;
  olhando = true;
  try { await olhar(); } catch (e) { console.warn('Não consegui procurar novidades. Tento de novo.', e.message); } finally { olhando = false; }
}

function mostrarTopo(eu) {
  topo.hidden = !eu;
  if (!eu) return;
  const editar = [['#/classes', 'Editar classes'], ['#/gerais', 'Editar gerais']].map(([href, nome]) => h('a', { href, hidden: true }, nome));
  editoClasses().then((sim) => { for (const a of editar) a.hidden = !sim; }, console.error);
  topo.replaceChildren(
    h('a', { href: '#/', className: 'marca' }, 'Fichas Blue Lock'),
    h('nav', {}, editar,
      h('button', { type: 'button', className: 'discreto', onclick: escolherTema }, 'Tema'),
      h('a', { href: '#/conta' }, eu.usuario),
      h('button', { type: 'button', className: 'discreto', onclick: async () => { await aoSair?.(); aoSair = null; await sair(); } }, 'Sair')));
}

function montar() {
  const [re, alvo] = ROTAS.find(([r]) => r.test(location.hash)) ?? [];
  const [, ...partes] = re ? location.hash.match(re) : [];
  return (alvo ?? telaInicio)(...partes);
}

function por(nova) {
  aoSair = nova.aoSair ?? null;
  olhar = nova.olhar ?? null;
  ocupada = nova.ocupada ?? null;
  document.title = nova.titulo ? `${nova.titulo} | Fichas Blue Lock` : 'Fichas Blue Lock';
  tela.replaceChildren(...[nova.conteudo].flat());
}

// Monta a mesma tela com o que mudou e troca sem a pessoa sair do lugar. pode é perguntado de novo na hora da troca.
export async function recarregar(pode) {
  if (!olhar) return false; // já está indo para outra tela
  const minha = ++vez;
  const nova = await montar();
  if (minha !== vez || !pode()) { await nova.aoSair?.(); return false; }
  const saida = aoSair;
  const altura = scrollY;
  const voltar = guardarLugar(tela);
  tela.classList.add('quieta');
  por(nova);
  scrollTo(0, altura);
  voltar();
  await saida?.();
  return true;
}

export async function mostrar() {
  const minha = ++vez;
  const saida = aoSair;
  aoSair = olhar = ocupada = null;
  await saida?.();
  if (minha !== vez) return;

  const eu = quemSou();
  mostrarTopo(eu);
  try {
    const nova = await (eu ? montar() : telaEntrar());
    if (minha !== vez) return;
    tela.classList.remove('quieta');
    por(nova);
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
  setInterval(olharAgora, RITMO);
  document.addEventListener('visibilitychange', olharAgora);
  seguirVersao(() => !ocupada?.());
} else {
  tela.append(h('section', { className: 'folha' },
    h('h1', {}, 'Falta ligar o banco'),
    h('p', {}, 'Preencha o arquivo site/config.js com o endereço e a chave publicável do Supabase. O passo a passo está no LEIA-ME.')));
}
