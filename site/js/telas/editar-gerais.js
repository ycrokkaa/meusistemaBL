// Tela de editar as habilidades gerais, para quem o banco reconhece como editor. O que se salva aqui vale para todas as fichas.
import { h, avisar } from '../dom.js';
import * as banco from '../banco.js';
import { mostrar } from '../app.js';
import { arrumarGerais, iguais, oQueMudouNasHabilidades } from '../classe.js';
import { conferirAcesso, editorDeHabilidades, mudancasAnteriores, simples } from './editar-classes.js';

let rascunho = null; // { versao, d }: mudança não salva fica aqui se a pessoa sair da tela sem querer

export async function telaGerais() {
  await conferirAcesso();
  const [atual, historico] = await Promise.all([banco.lerGerais(), banco.historicoDasGerais()]);
  const guardado = rascunho;
  rascunho = null;
  const d = guardado?.d ?? structuredClone(atual.lista);
  const versao = guardado?.versao ?? atual.atualizada_em;

  const estado = h('p', { role: 'status' });
  const erro = h('p', { className: 'erro', role: 'alert' });
  const salvarBt = h('button', { type: 'submit', className: 'principal' }, 'Salvar para todos');
  const suja = () => !iguais(arrumarGerais(d), arrumarGerais(atual.lista));
  let saindo = false; // salvou ou descartou: não guardar rascunho
  const refazer = () => { saindo = true; mostrar(); };
  const descartar = h('button', { type: 'button', className: 'discreto', onclick: refazer }, 'Descartar');
  const mudou = () => {
    const tem = suja();
    salvarBt.disabled = !tem;
    descartar.hidden = !tem;
    erro.textContent = '';
    estado.textContent = tem ? 'Mudanças ainda não salvas' : 'Tudo salvo';
  };
  const salvar = async (lista, base, aviso) => {
    if (!await banco.salvarGerais(base, lista)) throw new Error('As habilidades mudaram em outra aba ou aparelho. Descarte para ver a versão atual e refaça a mudança.');
    avisar(aviso);
    refazer();
  };

  const { lista, criar } = editorDeHabilidades(d, mudou);
  const nada = h('p', { className: 'vazio', hidden: true }, 'Nenhuma habilidade com esse nome.');
  const busca = h('input', { type: 'search', placeholder: 'Buscar pelo nome', 'aria-label': 'Buscar habilidade', oninput: () => filtrar() });
  function filtrar() {
    const t = simples(busca.value.trim());
    for (const li of lista.children) li.hidden = !simples(li.querySelector('input').value).includes(t);
    nada.hidden = [...lista.children].some((li) => !li.hidden);
  }
  const mostrarTodas = () => { if (busca.value) { busca.value = ''; filtrar(); } };
  // A nova aparece mesmo com a busca preenchida, antes de o botão dar o foco a ela.
  criar.addEventListener('click', mostrarTodas, true);

  const form = h('form', {
    className: 'editar-classe',
    onsubmit: async (e) => {
      e.preventDefault();
      if (salvarBt.disabled) return;
      salvarBt.disabled = true;
      erro.textContent = '';
      try { await salvar(arrumarGerais(d), versao, 'Habilidades salvas. As fichas se atualizam sozinhas em alguns segundos.'); } catch (x) { erro.textContent = x.message; salvarBt.disabled = false; }
    },
  },
  h('section', { className: 'folha' },
    h('h1', {}, 'Editar habilidades gerais'),
    h('p', {}, 'O que você salvar vale para todos. Mudar nome, custo ou efeito vale também para quem já escolheu, menos onde o jogador reescreveu o texto. Se você tirar uma, quem já tem continua com ela.'),
    h('div', { className: 'acoes' }, busca, criar),
    nada, lista),
  h('div', { className: 'salvar-classe' }, estado, erro, h('div', { className: 'acoes' }, descartar, salvarBt)));
  // O navegador não consegue apontar um campo errado que a busca escondeu.
  form.addEventListener('invalid', mostrarTodas, true);
  mudou();
  if (guardado) avisar('Você tinha mudanças não salvas nas habilidades gerais. Elas continuam aqui.');

  const fechando = (e) => { if (suja()) e.preventDefault(); };
  addEventListener('beforeunload', fechando);
  return {
    titulo: 'Editar habilidades gerais',
    ocupada: suja,
    aoSair: () => {
      removeEventListener('beforeunload', fechando);
      if (saindo || !suja()) return;
      rascunho = { versao, d };
      avisar('As mudanças nas habilidades gerais não foram salvas. Volte à tela para continuar.');
    },
    conteudo: [form, mudancasAnteriores('as habilidades gerais', historico.map((x, i) => ({
      em: x.mudou_em, mudou: oQueMudouNasHabilidades(x.lista, i ? historico[i - 1].lista : atual.lista), desfazer: () => salvar(x.lista, atual.atualizada_em, 'Mudança desfeita.'),
    })))],
  };
}
