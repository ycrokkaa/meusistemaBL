// Aba Calcular da cola: a pessoa escolhe o teste, marca a situação e digita o que caiu nos dados. O resto sai da ficha.
import { h } from '../js/dom.js';
import { ajustesDoTeste, calcular, testesDaFicha } from './regras.js';

const CHAVE = 'owlbear-teste';
const lembrado = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const lembrar = (valor) => { try { localStorage.setItem(CHAVE, valor); } catch { /* só não lembra do teste */ } };

// Devolve { el, atualizar }: atualizar refaz a conta com a ficha nova sem apagar o que foi digitado.
export function calculadora(ler, classes) {
  let ajustes = [];
  const marcados = new Set();
  const campos = []; // um por dado; os que sobram ficam escondidos e não contam
  const testes = testesDaFicha(ler(), classes);
  const opcao = ({ valor, nome }) => h('option', { value: valor }, nome);
  const teste = h('select', { 'aria-label': 'Teste', onchange: () => { lembrar(teste.value); trocar(); } },
    h('optgroup', { label: 'Mais usados' }, testes.filter((t) => t.usado).map(opcao)),
    h('optgroup', { label: 'Outros' }, testes.filter((t) => !t.usado).map(opcao)));
  if (testes.some((t) => t.valor === lembrado())) teste.value = lembrado();

  const numero = (rotulo, min, max, mais) => h('input', { type: 'number', inputMode: 'numeric', min, max, 'aria-label': rotulo, oninput: () => atualizar(), ...mais });
  const outroBonus = numero('Outro bônus', -99, 99, { placeholder: '0' });
  const outrosDados = numero('Dados a mais', -9, 9, { placeholder: '0' });
  const lista = h('div', { className: 'ajustes' });
  const formula = h('b', {});
  const dados = h('div', { className: 'dados' });
  const total = h('output', {});
  const conta = h('p', {});
  const limpar = h('button', { type: 'button', onclick: () => { for (const c of campos) c.value = ''; atualizar(); campos[0].focus(); } }, 'Limpar dados');

  const valido = (campo) => (campo.value !== '' && campo.checkValidity() ? Number(campo.value) : null);
  function atualizar() {
    const extras = [...ajustes.filter((a) => marcados.has(a.nome)), { nome: 'outro', bonus: valido(outroBonus) ?? 0, dados: valido(outrosDados) ?? 0 }];
    const { n } = calcular(ler(), classes, teste.value, extras);
    while (campos.length < n) campos.push(numero(`Dado ${campos.length + 1}`, 1, 20));
    if (dados.children.length !== n) {
      const foco = document.activeElement;
      dados.replaceChildren(...campos.slice(0, n));
      if (campos.slice(0, n).includes(foco)) foco.focus();
    }
    const r = calcular(ler(), classes, teste.value, extras, campos.slice(0, n).map(valido));
    formula.textContent = r.formula;
    total.textContent = r.total ?? '–';
    conta.textContent = r.conta;
  }
  function trocar() {
    ajustes = ajustesDoTeste(ler(), classes, teste.value);
    marcados.clear();
    lista.replaceChildren(...ajustes.map((a) => h('label', {},
      h('input', { type: 'checkbox', onchange: (e) => { marcados[e.target.checked ? 'add' : 'delete'](a.nome); atualizar(); } }),
      h('span', {}, a.nome), h('b', {}, a.texto))));
    atualizar();
  }
  const el = h('div', { className: 'calcular' }, teste, lista,
    h('div', { className: 'outros' }, h('label', {}, 'Outro bônus', outroBonus), h('label', {}, 'Dados a mais', outrosDados)),
    h('p', {}, 'Role ', formula, ' e digite o que caiu:'), dados,
    h('div', { className: 'total', role: 'status' }, h('span', {}, 'Total'), total, conta), limpar);
  trocar();
  return { el, atualizar };
}
