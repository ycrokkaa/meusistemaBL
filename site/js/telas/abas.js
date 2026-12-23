// Abas de uma tela. A aba aberta fica no endereço, então recarregar ou mandar o link volta para ela.
import { h } from '../dom.js';

// itens: [{ id, nome, conteudo }]. conteudo é um nó, uma lista ou uma função (pode ser async), chamada só quando a aba abre pela primeira vez.
// Devolve { barra, paineis, abrir(id) }. Quem usa coloca os dois na tela, na ordem que quiser.
export function abas({ rota, atual, rotulo, itens }) {
  itens = itens.filter(Boolean);
  let aberta = -1;
  const peca = h('span', { className: 'peca', 'aria-hidden': 'true' });
  const botoes = itens.map((item, i) => h('button', {
    type: 'button', role: 'tab', id: `aba-${item.id}`, 'aria-controls': `painel-${item.id}`,
    onclick: () => abrir(item.id), onkeydown: (e) => teclar(e, i),
  }, item.nome));
  const barra = h('div', { className: 'abas', role: 'tablist', 'aria-label': rotulo }, peca, botoes);
  const paineis = itens.map((item) => h('div', { className: 'painel', role: 'tabpanel', id: `painel-${item.id}`, 'aria-labelledby': `aba-${item.id}`, hidden: true }));

  function encaixar() {
    const bt = botoes[aberta];
    if (!bt?.offsetWidth) return;
    peca.style.width = `${bt.offsetWidth}px`;
    peca.style.translate = `${bt.offsetLeft}px`;
    // Só depois da primeira medida, para a peça não atravessar a barra ao abrir a tela.
    requestAnimationFrame(() => barra.classList.add('pronta'));
  }
  new ResizeObserver(encaixar).observe(barra);

  async function encher(i) {
    const { conteudo } = itens[i];
    if (typeof conteudo !== 'function') { paineis[i].replaceChildren(...[conteudo].flat().filter(Boolean)); return; }
    paineis[i].replaceChildren(h('p', { className: 'carregando', role: 'status' }, 'Carregando…'));
    try {
      paineis[i].replaceChildren(...[await conteudo()].flat().filter(Boolean));
    } catch (e) {
      console.error(e);
      paineis[i].replaceChildren(h('section', { className: 'folha' },
        h('p', { className: 'erro', role: 'alert' }, e.message),
        h('button', { type: 'button', className: 'solto', onclick: () => encher(i) }, 'Tentar de novo')));
    }
  }

  function abrir(id) {
    const i = Math.max(0, itens.findIndex((item) => item.id === id));
    if (i === aberta) return;
    const antes = aberta;
    aberta = i;
    botoes.forEach((bt, n) => { bt.setAttribute('aria-selected', String(n === i)); bt.tabIndex = n === i ? 0 : -1; });
    paineis.forEach((p, n) => { p.hidden = n !== i; });
    paineis[i].style.setProperty('--sentido', antes < 0 ? 0 : Math.sign(i - antes));
    encaixar();
    if (!paineis[i].hasChildNodes()) encher(i);
    if (antes < 0) return;
    // Troca o endereço sem criar passo no "voltar": ele sai da tela, não percorre as abas.
    history.replaceState(null, '', `${rota}/${itens[i].id}`);
    const { left, width } = botoes[i].getBoundingClientRect();
    const caixa = barra.getBoundingClientRect();
    if (left < caixa.left || left + width > caixa.right) barra.scrollTo({ left: botoes[i].offsetLeft - 24 });
    // Barra grudada no topo: a aba nova começa do começo.
    const inicio = barra.closest('.fixa') ?? barra;
    const alvo = paineis[i].getBoundingClientRect().top - inicio.getBoundingClientRect().height;
    if (alvo < 0) scrollBy(0, alvo - 16);
  }

  function teclar(e, i) {
    const para = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: itens.length - 1 }[e.key];
    if (para === undefined) return;
    e.preventDefault();
    const n = (para + itens.length) % itens.length;
    abrir(itens[n].id);
    botoes[n].focus();
  }

  itens.forEach((item, i) => { if (typeof item.conteudo !== 'function') encher(i); });
  abrir(atual);
  return { barra, paineis, abrir };
}
