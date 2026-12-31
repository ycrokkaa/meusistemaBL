// Fôlego, perícias e habilidades, dentro do menu que o Owlbear abre ao clicar no token. O fôlego dá para gastar daqui.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { OBR, avisarQueGravei, comErro, naFila, naMesa } from './mesa.js';
import { lerClasses } from '../js/telas/classes.js';
import { atributoSorteado, d, textoDaRolagem, textoSemFolego } from '../js/regras.js';
import { calculadora } from './calculadora.js';
import { cola, colaDasHabilidades, fichaDoToken, folegoDaFicha, fraturar, gastar } from './regras.js';

const tela = document.getElementById('tela');
const avisar = (texto) => tela.replaceChildren(h('p', {}, texto));
let vez = 0;

const ABAS = { pericias: ['Perícias', verPericias], habilidades: ['Habilidades', verHabilidades], calcular: ['Calcular'] };
// A última aba aberta vale para o próximo token.
const CHAVE = 'owlbear-cola';
let aba = 'pericias';
try { if (localStorage.getItem(CHAVE) in ABAS) aba = localStorage.getItem(CHAVE); } catch { /* sem armazenamento: começa nas perícias */ }

function verPericias(ficha, classes) {
  return h('div', { className: 'pericias' }, cola(ficha, classes).map((a) => h('section', {},
    h('h2', {}, a.nome, h('b', {}, a.dados)),
    h('dl', {}, a.pericias.map((p) => h('div', {}, h('dt', {}, p.nome), h('dd', {}, p.bonus)))))));
}
function verHabilidades(ficha, classes, botaoDeGasto) {
  const lista = colaDasHabilidades(ficha, classes);
  if (!lista.length) return h('p', {}, 'Esta ficha ainda não tem habilidades nem passiva.');
  return h('div', { className: 'habs' }, lista.map((hab) => h('details', { name: 'hab' },
    h('summary', {}, h('span', {}, hab.nome), hab.custo && h('b', { title: 'Custo de fôlego' }, `−${hab.custo}`)),
    hab.custo && h('div', { className: 'usar' }, hab.custo.split('/').map((c, i) =>
      botaoDeGasto(Number(c), i ? `−${c}` : `Usar −${c}`, `Usar ${hab.nome}, gasta ${c} de fôlego`, hab.nome))),
    h('p', {}, hab.efeito || 'Sem efeito escrito na ficha.'))));
}

function desenhar(ficha, classes) {
  const corpo = h('div', {});
  const calc = calculadora(() => ficha, classes); // uma só por token: trocar de aba não apaga o que foi digitado
  const quanto = h('b', { role: 'status' });
  const motivo = h('p', { role: 'status' });
  const rolar = h('button', { type: 'button', onclick: comErro(() => naFila(async () => {
    const dados = [d(20), d(10)]; // fora do mexer, que pode rodar de novo: a rolagem é uma só
    let saiu;
    ficha = await banco.mexerNaFicha(ficha.id, (atual) => { const r = fraturar(atual, classes, ...dados); saiu = r.saiu; return r.novo; });
    refazer();
    avisarQueGravei();
    const fim = saiu.fora ? 'fratura grave de novo, fora da partida!' : saiu.fraturou ? `fratura ${saiu.nome}!` : 'não fraturou.';
    await OBR.notification.show(`${ficha.nome}: ${textoDaRolagem(saiu)}: ${fim}`.slice(0, 250), saiu.fraturou ? 'ERROR' : 'SUCCESS');
  })) });
  const aviso = h('div', { className: 'sem-folego' }, motivo, rolar);
  // Só os números e os botões mudam ao gastar: a habilidade aberta continua aberta.
  const acertar = () => {
    const folego = folegoDaFicha(ficha, classes);
    quanto.textContent = folego.texto;
    aviso.hidden = !folego.sem && !folego.fratura;
    const { dados, tudo } = folego.desconto;
    motivo.textContent = `${folego.fratura || `Sem fôlego: −${dados} dado e −${tudo} em tudo`}. Já descontado; ↓ fica com o menor dado.`;
    rolar.hidden = !folego.rolar;
    rolar.textContent = `Rolar fratura (1 a ${folego.rolar} no 1d20)`;
    for (const bt of tela.querySelectorAll('button[value]')) bt.disabled = !folego.cabe(Number(bt.value));
  };
  const refazer = () => {
    if (aba === 'pericias') corpo.replaceChildren(verPericias(ficha, classes)); // o desconto muda os dados e os bônus
    calc.atualizar();
    acertar();
  };
  const botaoDeGasto = (custo, rotulo, nome, habilidade) => h('button', {
    type: 'button', value: custo, 'aria-label': nome,
    onclick: comErro(() => naFila(async () => {
      const antes = folegoDaFicha(ficha, classes);
      ficha = await banco.mexerNaFicha(ficha.id, (atual) => gastar(atual, classes, custo, habilidade));
      const { sem, rolar: ate, texto } = folegoDaFicha(ficha, classes);
      refazer();
      avisarQueGravei();
      const sorteado = habilidade === ficha.dados.sorteio?.nome && atributoSorteado(ficha.dados);
      if (sorteado) await OBR.notification.show(`${habilidade}: +${ficha.dados.sorteio.bonus} em ${sorteado.nome}`.slice(0, 250), 'INFO');
      if (ate && custo > 0) await OBR.notification.show(`${ficha.nome} está com ${texto.split('/')[0]} de fôlego: role a fratura!`.slice(0, 250), 'WARNING');
      else if (sem && !antes.sem) await OBR.notification.show(`${ficha.nome} ficou sem fôlego: ${textoSemFolego}.`.slice(0, 250), 'WARNING');
    })),
  }, rotulo);
  const botoes = Object.entries(ABAS).map(([id, [nome]]) => h('button', { type: 'button', onclick: () => abrir(id) }, nome));
  function abrir(id) {
    aba = id;
    try { localStorage.setItem(CHAVE, id); } catch { /* só não lembra da aba */ }
    Object.keys(ABAS).forEach((k, i) => botoes[i].setAttribute('aria-pressed', String(k === id)));
    corpo.replaceChildren(id === 'calcular' ? calc.el : ABAS[id][1](ficha, classes, botaoDeGasto));
    acertar();
  }
  tela.replaceChildren(
    h('div', { className: 'gastar', role: 'group', 'aria-label': 'Fôlego' }, h('span', {}, 'Fôlego'), quanto,
      [4, 1, -1, -4].map((n) => botaoDeGasto(n, n > 0 ? `−${n}` : `+${-n}`, n > 0 ? `Gastar ${n} de fôlego` : `Devolver ${-n} de fôlego`))),
    aviso,
    h('div', { className: 'trocar' }, botoes), corpo);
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
