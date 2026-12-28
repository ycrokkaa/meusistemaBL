// Telas de editar as classes, para quem o banco reconhece como editor. O que se salva aqui vale para todas as fichas.
import { h, campo, avisar, confirmar } from '../dom.js';
import * as banco from '../banco.js';
import * as R from '../regras.js';
import { mostrar } from '../app.js';
import { arrumarClasse, iguais, oQueMudou } from '../classe.js';
import { lerClasses } from './classes.js';

export const simples = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const conferirAcesso = async () => { if (!await banco.editoClasses()) throw new Error('Só a conta que edita as classes e habilidades abre esta tela.'); };

export async function telaClasses() {
  await conferirAcesso();
  const itens = (await lerClasses()).map((c) => ({
    busca: simples(c.nome),
    el: h('a', { className: `opcao-classe${c.desativada ? ' desativada' : ''}`, href: `#/classes/${c.slug}` }, h('img', { src: R.imagemDaClasse(c.slug), alt: '', loading: 'lazy' }), c.nome, c.desativada && h('small', {}, 'Desativada')),
  }));
  const nada = h('p', { className: 'vazio', hidden: true }, 'Nenhuma classe com esse nome.');
  return {
    titulo: 'Editar classes',
    conteudo: h('section', { className: 'folha' },
      h('h1', {}, 'Editar classes'),
      h('p', {}, 'Escolha a classe que quer mudar. O que você salvar vale para todos, inclusive nas fichas que já usam a classe.'),
      h('input', {
        type: 'search', placeholder: `Buscar entre as ${itens.length} classes`, 'aria-label': 'Buscar classe',
        oninput: (e) => {
          const t = simples(e.target.value.trim());
          for (const i of itens) i.el.hidden = !i.busca.includes(t);
          nada.hidden = itens.some((i) => !i.el.hidden);
        },
      }),
      h('div', { className: 'classes todas' }, itens.map((i) => i.el)), nada),
  };
}

// Linhas de "perícia: pontos", com botão de pôr e de tirar. Devolve o elemento; pontos é mudado no lugar.
function linhas(pontos, nome, mudou) {
  let lista = Object.entries(pontos);
  const caixa = h('div', { className: 'linhas-pontos' });
  const guardar = () => {
    for (const id of Object.keys(pontos)) delete pontos[id];
    Object.assign(pontos, Object.fromEntries(lista));
    mudou();
  };
  function desenhar() {
    const usadas = lista.map(([id]) => id);
    caixa.replaceChildren(...lista.map((item) => h('div', { className: 'linha-pontos' },
      h('select', { 'aria-label': nome, onchange: (e) => { item[0] = e.target.value; guardar(); desenhar(); } },
        Object.entries(R.PERICIAS).filter(([id]) => id === item[0] || !usadas.includes(id)).map(([id, n]) => h('option', { value: id, selected: id === item[0] }, n))),
      h('input', {
        type: 'number', min: 1, max: 20, required: true, value: item[1], 'aria-label': `${nome}: ${R.PERICIAS[item[0]]}`,
        oninput: (e) => { item[1] = Number(e.target.value); guardar(); },
      }),
      h('button', { type: 'button', className: 'discreto perigo', 'aria-label': `Tirar ${R.PERICIAS[item[0]]} de ${nome}`, onclick: () => { lista = lista.filter((x) => x !== item); guardar(); desenhar(); } }, 'Tirar'))),
    h('button', {
      type: 'button', className: 'solto',
      onclick: () => {
        const livre = Object.keys(R.PERICIAS).find((id) => !usadas.includes(id));
        if (!livre) return;
        lista.push([livre, 2]);
        guardar();
        desenhar();
        caixa.querySelector('.linha-pontos:last-of-type select').focus();
      },
    }, 'Pôr uma perícia'));
  }
  desenhar();
  return h('fieldset', {}, h('legend', {}, nome), caixa);
}

// Lista de habilidades em edição e o botão de criar outra. habilidades é mudada no lugar.
export function editorDeHabilidades(habilidades, mudou) {
  const texto = (hab, chave, props) => h(props.rows ? 'textarea' : 'input', { value: hab[chave], oninput: (e) => { hab[chave] = e.target.value; mudou(); }, ...props });
  const inteiro = (hab, chave, props) => h('input', { type: 'number', min: 1, max: 20, required: true, value: hab.sorteio[chave], oninput: (e) => { hab.sorteio[chave] = Number(e.target.value); mudou(); }, ...props });
  const linha = (hab) => {
    const li = h('li', {},
      h('div', { className: 'editar-hab' },
        campo('Nome', texto(hab, 'nome', { required: true, maxLength: 80, pattern: '.*\\S.*' })),
        campo('Custo', texto(hab, 'custo', { required: true, maxLength: 20, pattern: '\\d{1,2}(/\\d{1,2})*', title: 'Um número, ou vários separados por barra: 9/11' })),
        h('div', { className: 'inteira' }, campo('Efeito', texto(hab, 'efeito', { rows: 5, maxLength: 2000 })))),
      hab.sorteio && h('fieldset', {}, h('legend', {}, 'Sorteio de atributo ao usar'),
        h('div', { className: 'seis' }, campo('Bônus nas perícias', inteiro(hab, 'bonus')), campo('Mínimo de turnos', inteiro(hab, 'minimo', { max: 6 }))),
        h('p', { className: 'ajuda' }, 'A ficha usa estes números, não os do texto. Se mudar um, mude o outro.')),
      h('button', { type: 'button', className: 'discreto perigo', 'aria-label': `Tirar a habilidade ${hab.nome}`, onclick: () => { habilidades.splice(habilidades.indexOf(hab), 1); li.remove(); mudou(); } }, 'Tirar habilidade'));
    return li;
  };
  const lista = h('ol', { className: 'habilidades' }, habilidades.map(linha));
  const criar = h('button', {
    type: 'button', className: 'solto',
    onclick: () => {
      const hab = { id: crypto.randomUUID(), nome: '', custo: '9', efeito: '' };
      habilidades.push(hab);
      lista.append(linha(hab));
      mudou();
      lista.lastChild.querySelector('input').focus();
    },
  }, 'Criar habilidade');
  return { lista, criar };
}

// itens: [{ em, mudou: [frases], desfazer }], da mudança mais nova para a mais velha.
export function mudancasAnteriores(oQue, itens) {
  const quando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return h('section', { className: 'folha' }, h('h2', {}, 'Mudanças anteriores'),
    itens.length ? h('ul', { className: 'mudancas' }, itens.map((x, i) => h('li', {},
      h('div', {}, h('b', {}, quando.format(new Date(x.em))), h('p', {}, `Mudou ${x.mudou.join('; ')}.`)),
      h('button', {
        type: 'button',
        onclick: () => confirmar(`Voltar ${oQue} para antes desta mudança?`,
          i ? 'Esta mudança e as mais novas são desfeitas, para todos. Dá para voltar atrás depois, pelo mesmo histórico.' : 'Ela é desfeita para todos. Dá para voltar atrás depois, pelo mesmo histórico.',
          'Desfazer', x.desfazer),
      }, 'Desfazer'))))
      : h('p', { className: 'vazio' }, 'Nenhuma ainda. Cada vez que você salvar, a versão de antes fica guardada aqui.'));
}

// Mudança não salva fica aqui se a pessoa sair da tela sem querer.
const rascunhos = new Map(); // slug -> { versao, d }

export async function telaClasse(slug) {
  await conferirAcesso();
  const [c, historico] = await Promise.all([banco.lerClasse(slug), banco.historicoDaClasse(slug)]);
  if (!c) throw new Error('Esta classe não existe.');
  const guardado = rascunhos.get(slug);
  rascunhos.delete(slug);
  const d = guardado?.d ?? structuredClone(c.dados);
  const versao = guardado?.versao ?? c.atualizada_em;
  d.bonusDaPassiva ??= {};
  const bonus = d.bonusDaPassiva;
  bonus.pericias ??= {};
  d.comBola ??= { ...R.COM_BOLA };
  d.deslocamento ??= { atributo: 'velocidade' };

  const estado = h('p', { role: 'status' });
  const erro = h('p', { className: 'erro', role: 'alert' });
  const salvarBt = h('button', { type: 'submit', className: 'principal' }, 'Salvar para todos');
  const suja = () => !iguais(arrumarClasse(d), c.dados);
  const mudou = () => {
    const tem = suja();
    salvarBt.disabled = !tem;
    descartar.hidden = !tem;
    erro.textContent = '';
    estado.textContent = tem ? 'Mudanças ainda não salvas' : 'Tudo salvo';
  };
  let saindo = false; // salvou ou descartou: não guardar rascunho
  const refazer = () => { saindo = true; mostrar(); };
  const descartar = h('button', { type: 'button', className: 'discreto', onclick: refazer }, 'Descartar');

  const salvar = async (dados, base, aviso) => {
    if (!await banco.salvarClasse(slug, base, dados)) throw new Error('Esta classe mudou em outra aba ou aparelho. Descarte para ver a versão atual e refaça a mudança.');
    avisar(aviso);
    refazer();
  };

  const texto = (alvo, chave, props) => h(props.rows ? 'textarea' : 'input', { value: alvo[chave], oninput: (e) => { alvo[chave] = e.target.value; mudou(); }, ...props });
  const inteiro = (ler, gravar, props = {}) => h('input', { type: 'number', min: 0, max: 20, value: ler() ?? 0, oninput: (e) => { gravar(Number(e.target.value)); mudou(); }, ...props });

  const { lista: habilidades, criar } = editorDeHabilidades(d.habilidades, mudou);

  const { escolher, comMinimo } = bonus;
  const deEscolher = (chave) => [() => escolher?.[chave], (v) => { bonus.escolher = { ...bonus.escolher, [chave]: v }; }];
  const nomes = (ids) => ids.map((id) => R.PERICIAS[id]).join(', ');

  const form = h('form', {
    className: 'editar-classe',
    onsubmit: async (e) => {
      e.preventDefault();
      if (salvarBt.disabled) return;
      salvarBt.disabled = true;
      erro.textContent = '';
      try { await salvar(arrumarClasse(d), versao, 'Classe salva. As fichas se atualizam sozinhas em alguns segundos.'); } catch (x) { erro.textContent = x.message; salvarBt.disabled = false; }
    },
  },
  h('section', { className: 'folha' },
    h('a', { href: '#/classes' }, 'Voltar para todas as classes'),
    h('div', { className: 'classe-atual' }, h('img', { src: R.imagemDaClasse(slug), alt: '' }),
      h('div', {}, h('h1', {}, c.dados.nome), campo('Nome', texto(d, 'nome', { required: true, maxLength: 60, pattern: '.*\\S.*' }), 'As fichas que usam a classe passam a mostrar o nome novo.'))),
    h('label', { className: 'marca-opcao' }, h('input', { type: 'checkbox', checked: Boolean(d.desativada), onchange: (e) => { d.desativada = e.target.checked; mudou(); } }), 'Desativar esta classe'),
    h('p', { className: 'ajuda' }, 'Desativada, ela some da escolha de classe, mas nada é apagado. Quem já usa continua com ela.')),
  h('section', { className: 'folha' },
    h('h2', {}, 'Pontos'),
    h('p', { className: 'ajuda' }, 'Quem já usa a classe ganha ou perde só a diferença. O que o jogador somou por conta própria fica.'),
    h('fieldset', {}, h('legend', {}, 'Atributos'), h('div', { className: 'seis' }, R.ATRIBUTOS.map((a) =>
      campo(a.nome, inteiro(() => d.atributos[a.id], (v) => { d.atributos[a.id] = v; }))))),
    linhas(d.pericias, 'Perícias da classe', mudou),
    campo('Perícias livres', inteiro(() => d.livres, (v) => { d.livres = v; }), `Quantas o jogador escolhe para somar +${R.BONUS_DA_CLASSE}. Deixe 0 se a classe não dá.`)),
  h('section', { className: 'folha' },
    h('h2', {}, 'Passiva'),
    campo('Texto', texto(d, 'passiva', { rows: 6, maxLength: 3000 }), 'O texto só aparece na ficha. Para somar sozinho, ponha o bônus aqui embaixo também.'),
    linhas(bonus.pericias, 'Bônus que soma sempre', mudou),
    h('fieldset', {}, h('legend', {}, 'Bônus em perícia que o jogador escolhe'),
      h('div', { className: 'seis' },
        campo('Quantas perícias', inteiro(...deEscolher('quantas'))),
        campo('Bônus em cada', inteiro(...deEscolher('bonus'))),
        campo('A mais por despertar', inteiro(...deEscolher('porDespertar'))),
        campo('Perícias a mais por nível', inteiro(...deEscolher('porNivel'))),
        campo('Bônus a mais por nível', inteiro(...deEscolher('bonusPorNivel'))),
        campo('Crítico no nível 1', inteiro(...deEscolher('critico'))),
        campo('Quanto o crítico soma', inteiro(...deEscolher('somaDoCritico')))),
      h('p', { className: 'ajuda' }, 'Deixe o crítico em 0 para valer a regra geral. Com um número, como 19, ele cai 1 por nível e dado 1 não tira 3 nas perícias escolhidas.'),
      escolher?.de && h('p', { className: 'ajuda' }, `Só entre: ${nomes(escolher.de)}.`)),
    comMinimo && h('fieldset', {}, h('legend', {}, 'Bônus em perícia treinada'),
      h('div', { className: 'seis' },
        campo('Mínimo de treino', inteiro(() => comMinimo.minimo, (v) => { bonus.comMinimo = { ...bonus.comMinimo, minimo: v }; })),
        campo('Bônus', inteiro(() => comMinimo.bonus, (v) => { bonus.comMinimo = { ...bonus.comMinimo, bonus: v }; }))),
      h('p', { className: 'ajuda' }, `O treino não conta os pontos que a classe dá. Vale para: ${nomes(comMinimo.de)}.`)),
    d.trocaDePericia && h('fieldset', {}, h('legend', {}, `Perícias trocadas por ${R.PERICIAS[d.trocaDePericia.por]}`),
      h('div', { className: 'seis' },
        campo('Quantas o jogador escolhe', inteiro(() => d.trocaDePericia.quantas, (v) => { d.trocaDePericia.quantas = v; }, { min: 1, required: true }))),
      h('p', { className: 'ajuda' }, `Nas perícias escolhidas, a ficha mostra também o teste de ${R.PERICIAS[d.trocaDePericia.por]}.`)),
    campo('Atributo do deslocamento', h('select', { onchange: (e) => { d.deslocamento.atributo = e.target.value; mudou(); } },
      R.ATRIBUTOS.map((a) => h('option', { value: a.id, selected: a.id === d.deslocamento.atributo }, a.nome))),
      'O deslocamento é 10 + este atributo + Corrida. A regra geral é Velocidade.'),
    h('fieldset', {}, h('legend', {}, 'Deslocamento com a bola'),
      h('div', { className: 'seis' }, [['normal', 'Metros a mais ou a menos'], ['reta', 'Em linha reta']].map(([chave, nome]) =>
        campo(nome, inteiro(() => d.comBola[chave], (v) => { d.comBola[chave] = v; }, { min: -20, required: true })))),
      h('p', { className: 'ajuda' }, `A regra geral é ${R.COM_BOLA.normal}, ou ${R.COM_BOLA.reta} em linha reta. Com 0 nos dois, a classe anda o deslocamento inteiro com a bola.`))),
  h('section', { className: 'folha' },
    h('h2', {}, 'Habilidades'),
    h('p', { className: 'ajuda' }, 'Mudar nome, custo ou efeito vale também para quem já escolheu, menos onde o jogador reescreveu o texto. Se você tirar uma, quem já tem continua com ela.'),
    habilidades,
    criar),
  h('div', { className: 'salvar-classe' }, estado, erro, h('div', { className: 'acoes' }, descartar, salvarBt)));
  mudou();
  if (guardado) avisar('Você tinha mudanças não salvas nesta classe. Elas continuam aqui.');

  const fechando = (e) => { if (suja()) e.preventDefault(); };
  addEventListener('beforeunload', fechando);
  return {
    titulo: `Editar ${c.dados.nome}`,
    ocupada: suja,
    aoSair: () => {
      removeEventListener('beforeunload', fechando);
      if (saindo || !suja()) return;
      rascunhos.set(slug, { versao, d });
      avisar(`As mudanças em ${c.dados.nome} não foram salvas. Volte à classe para continuar.`);
    },
    conteudo: [form, mudancasAnteriores('a classe', historico.map((x, i) => ({
      em: x.mudou_em, mudou: oQueMudou(x.dados, i ? historico[i - 1].dados : c.dados), desfazer: () => salvar(x.dados, c.atualizada_em, 'Mudança desfeita.'),
    })))],
  };
}
