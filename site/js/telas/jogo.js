// A parte da ficha que segue as regras: fôlego, atributos, perícias, classe e habilidades.
import { h, campo } from '../dom.js';
import * as R from '../regras.js';
import { escolherClasse, resumo } from './classes.js';

const numero = (rotulo, valor, min, max, mudar) => h('input', {
  type: 'number', min, max, value: valor, inputMode: 'numeric', 'aria-label': rotulo,
  oninput: (e) => { if (e.target.value !== '' && e.target.reportValidity()) mudar(Number(e.target.value)); },
});

export function painelDoJogo(f, salvar) {
  const contas = []; // textos calculados: refeitos a cada mudança, sem tirar o foco de quem digita
  const conta = (el, fazer) => { contas.push(() => fazer(el)); fazer(el); return el; };
  // Mostra o valor da ficha num campo, menos naquele em que a pessoa está digitando.
  const ligado = (el, ler) => conta(el, () => { if (document.activeElement !== el) el.value = ler(); });
  const mudou = () => { contas.forEach((refazer) => refazer()); salvar(); };

  /* fôlego */
  const atual = numero('Fôlego atual', f.folego.atual, 0, 999, (v) => { f.folego.atual = v; mudou(); });
  const somarFolego = (v) => {
    const teto = Math.max(f.folego.max, f.folego.atual);
    f.folego.atual = Math.min(teto, Math.max(0, f.folego.atual + v));
    atual.value = f.folego.atual;
    mudou();
  };
  const folego = h('section', { className: 'folha folego' },
    h('div', { className: 'medidor' },
      h('h2', {}, 'Fôlego'),
      h('div', { className: 'fracao' }, atual, h('span', {}, 'de'),
        numero('Fôlego máximo', f.folego.max, 0, 999, (v) => { f.folego.max = v; mudou(); })),
      conta(h('p', { className: 'exausto', role: 'status' }), (el) => {
        el.textContent = f.folego.max > 0 && f.folego.atual === 0 ? 'Exausto: 2 rodadas sem agir nem reagir. Volta com -5 em tudo e 1 dado a menos.' : '';
      })),
    h('div', { className: 'acoes' }, R.RECUPERAR_FOLEGO.map((r) =>
      h('button', { type: 'button', onclick: () => somarFolego(r.valor) }, `${r.nome} +${r.valor}`))),
    conta(h('p', { className: 'andar' }), (el) => {
      el.replaceChildren(h('b', {}, `${R.deslocamento(f)} m`), ' de deslocamento por vez. Regra em teste, pode mudar.');
    }));

  /* atributos e perícias */
  const linha = (a, id) => {
    const nome = R.PERICIAS[id];
    const entrada = ligado(numero(`${nome}, em ${a.nome}`, f.pericias[id], -20, R.MAXIMO_DA_PERICIA[id] ?? 50,
      (v) => { f.pericias[id] = v; mudou(); }), () => f.pericias[id]);
    const li = h('li', {}, h('span', {}, nome), entrada,
      conta(h('output', {}), (el) => { el.textContent = R.rolagem(f.atributos[a.id], f.pericias[id]); }));
    if (R.PERICIAS_DE_CLASSE.includes(id)) conta(li, (el) => { el.hidden = !f.periciasDeClasse.includes(id); });
    return li;
  };
  const atributos = h('section', { className: 'folha' },
    h('h2', {}, 'Atributos e perícias'),
    h('p', { className: 'ajuda' }, 'Role os d20, fique com o maior e some a perícia. 20 natural soma 10, 1 natural tira 10.'),
    h('div', { className: 'atributos' }, R.ATRIBUTOS.map((a) => h('div', { className: 'atributo' },
      h('div', { className: 'titulo' }, h('h3', {}, a.nome),
        ligado(numero(a.nome, f.atributos[a.id], 0, 50, (v) => { f.atributos[a.id] = v; mudou(); }), () => f.atributos[a.id])),
      h('ul', {}, a.pericias.map((id) => linha(a, id)))))));

  /* classe e habilidades */
  const lista = h('ul', { className: 'habilidades' });
  const habilidade = (hab) => {
    const usar = conta(h('button', { type: 'button', onclick: () => somarFolego(-hab.custo) }), (el) => {
      el.textContent = `Usar −${hab.custo}`;
      el.setAttribute('aria-label', `Usar ${hab.nome || 'habilidade'}, gasta ${hab.custo} de fôlego`);
      el.disabled = f.folego.atual < hab.custo;
    });
    const li = h('li', {},
      h('div', { className: 'topo-hab' },
        h('input', { value: hab.nome, maxLength: 80, placeholder: 'Nome', 'aria-label': 'Nome da habilidade', oninput: (e) => { hab.nome = e.target.value; mudou(); } }),
        numero('Custo de fôlego', hab.custo, 0, 99, (v) => { hab.custo = v; mudou(); }),
        usar),
      h('textarea', { rows: 2, maxLength: 2000, value: hab.efeito, placeholder: 'Efeito', 'aria-label': 'Efeito da habilidade', oninput: (e) => { hab.efeito = e.target.value; mudou(); } }),
      h('button', {
        type: 'button', className: 'discreto',
        onclick: () => { f.habilidades.splice(f.habilidades.indexOf(hab), 1); li.remove(); mudou(); },
      }, 'Tirar habilidade'));
    return li;
  };
  const incluir = (hab) => { f.habilidades.push(hab); const li = habilidade(hab); lista.append(li); mudou(); return li; };
  lista.append(...f.habilidades.map(habilidade));

  const texto = (chave, props = {}) => ({ value: f[chave], oninput: (e) => { f[chave] = e.target.value; mudou(); }, ...props });
  let mostrada; // só refaz quando a classe muda, para não tirar o foco dos botões
  const mostrarClasse = (el) => {
    if (mostrada === f.classeSlug) return;
    mostrada = f.classeSlug;
    const escolher = h('button', { type: 'button', onclick: () => escolherClasse(f, mudou) }, f.classeSlug ? 'Trocar classe' : 'Escolher classe');
    if (!f.classeSlug) {
      el.replaceChildren(campo('Classe', h('input', texto('classe', { maxLength: 80 }))), escolher);
      return;
    }
    const pontos = f.pontosDaClasse;
    el.replaceChildren(
      h('img', { src: R.imagemDaClasse(f.classeSlug), alt: '' }),
      h('div', {}, h('small', {}, 'Classe'), h('b', {}, f.classe),
        h('p', { className: 'ajuda' }, pontos ? `Já somado na ficha: ${resumo(pontos)}.` : 'Pontos da classe não somados pelo site.'),
        h('div', { className: 'acoes' }, escolher,
          h('button', { type: 'button', className: 'discreto', onclick: () => { R.tirarClasse(f); mudou(); } }, 'Tirar classe'))));
  };
  const classe = h('section', { className: 'folha' },
    h('h2', {}, 'Classe e habilidades'),
    h('div', { className: 'dupla' },
      conta(h('div', { className: 'classe-atual' }), mostrarClasse),
      h('fieldset', {}, h('legend', {}, 'Perícias que a classe dá'), R.PERICIAS_DE_CLASSE.map((id) => h('label', { className: 'marca-opcao' },
        conta(h('input', {
          type: 'checkbox', checked: f.periciasDeClasse.includes(id),
          onchange: (e) => { f.periciasDeClasse = e.target.checked ? [...f.periciasDeClasse, id] : f.periciasDeClasse.filter((x) => x !== id); mudou(); },
        }), (el) => { el.checked = f.periciasDeClasse.includes(id); }), R.PERICIAS[id])))),
    campo('Passiva', h('textarea', texto('passiva', { rows: 3, maxLength: 3000 }))),
    lista,
    h('div', { className: 'acoes' },
      h('select', {
        'aria-label': 'Adicionar habilidade geral', className: 'escolher',
        onchange: (e) => {
          const geral = R.HABILIDADES_GERAIS[e.target.value];
          e.target.value = '';
          if (geral) incluir({ ...geral });
        },
      }, h('option', { value: '' }, 'Adicionar habilidade geral'),
      R.HABILIDADES_GERAIS.map((g, i) => h('option', { value: i }, `${g.nome} (${g.custo})`))),
      h('button', { type: 'button', onclick: () => incluir({ nome: '', custo: 0, efeito: '' }).querySelector('input').focus() }, 'Escrever habilidade da classe')));

  const pessoais = [
    campo('Idade', h('input', texto('idade', { maxLength: 20 }))),
    campo('Altura', h('input', texto('altura', { maxLength: 20 }))),
    campo('Perna boa', h('select', { onchange: (e) => { f.perna = e.target.value; mudou(); } },
      [['', 'Não definida'], ['PD', 'Direita'], ['PE', 'Esquerda'], ['PD/PE', 'As duas']].map(([valor, nome]) =>
        h('option', { value: valor, selected: f.perna === valor }, nome)))),
    campo('Despertar', numero('Despertar', f.despertar, 0, 99, (v) => { f.despertar = v; mudou(); })),
  ];
  return { pessoais, secoes: [folego, atributos, classe] };
}
