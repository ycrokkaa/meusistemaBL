// A parte da ficha que segue as regras: fôlego, atributos, perícias, classe e habilidades.
import { h, campo, confirmar, trocarTexto, semMovimento } from '../dom.js';
import * as R from '../regras.js';
import { escolherClasse, resumo, somas } from './classes.js';
import { escolherHabilidades } from './habilidades.js';
import { deOnde, escolherCopia } from './copias.js';

const numero = (rotulo, valor, min, max, mudar) => h('input', {
  type: 'number', min, max, value: valor, inputMode: 'numeric', 'aria-label': rotulo,
  oninput: (e) => { if (e.target.value !== '' && e.target.reportValidity()) mudar(Number(e.target.value)); },
});

// emprestada: NPC na mão de um jogador. Ele usa o fôlego e as habilidades; o resto só lê, porque o banco também não grava.
export function painelDoJogo(f, feitos, salvar, souMestre, lerPegas, emprestada = false, semCampanha = false) {
  const contas = []; // textos calculados: refeitos a cada mudança, sem tirar o foco de quem digita
  const conta = (el, fazer) => { contas.push(() => fazer(el)); fazer(el); return el; };
  // Mostra o valor da ficha num campo, menos naquele em que a pessoa está digitando.
  const ligado = (el, ler) => conta(el, () => { if (document.activeElement !== el) el.value = ler(); });
  const mudou = () => { R.acompanharFolego(f); contas.forEach((refazer) => refazer()); salvar(); };

  /* fôlego */
  const atual = ligado(numero('Fôlego atual', f.folego.atual, R.FOLEGO_MINIMO, 999, (v) => { R.mudarFolego(f, v); mudou(); }), () => f.folego.atual);
  const maximo = ligado(numero('Fôlego máximo', f.folego.max, 0, 999, (v) => { f.folego.max = v; mudou(); }), () => f.folego.max);
  const doFolego = R.ATRIBUTOS.filter((a) => R.ATRIBUTOS_DO_FOLEGO.includes(a.id));
  const rolar = h('div', { className: 'rolar', role: 'group', 'aria-label': 'Rolar fôlego inicial com' }, doFolego.map((a) =>
    conta(h('button', { type: 'button', onclick: () => { R.rolarFolego(f, a.id); mudou(); atual.focus(); } }),
      (el) => trocarTexto(el, `${a.nome} +${R.folegoDoAtributo(f, a.id)}`))));
  const somarFolego = (v) => {
    const teto = Math.max(f.folego.max, f.folego.atual);
    R.mudarFolego(f, Math.min(teto, f.folego.atual + v));
    atual.value = f.folego.atual;
    mudou();
  };
  const folego = h('section', { className: 'folego', 'aria-label': 'Fôlego' },
    h('div', { className: 'fracao' }, h('span', {}, 'Fôlego'), atual, h('span', {}, 'de'), maximo),
    h('div', { className: 'recuperar' }, R.RECUPERAR_FOLEGO.map((r) =>
      h('button', { type: 'button', 'aria-label': `${r.nome} +${r.valor}`, title: `${r.nome}: +${r.valor} de fôlego`, onclick: () => somarFolego(r.valor) },
        h('b', {}, `+${r.valor}`), r.curto))),
    conta(h('div', { className: 'folego-inicial' }, h('p', { role: 'status' }), rolar), (el) => {
      const { dado, max, atributo, soma } = f.folego;
      rolar.hidden = max > 0;
      el.firstChild.textContent = !max ? 'Rolar fôlego inicial, 1d6 + 10 + metade de um atributo:'
        : dado == null ? '' : `Dado inicial: ${dado}. Metade da ${doFolego.find((a) => a.id === atributo).nome} já somada: ${soma}.`;
    }),
    conta(h('div', { className: 'tanque', 'aria-hidden': 'true' }, h('span', {})), (el) => {
      const { atual: tem, max } = f.folego;
      el.firstChild.style.scale = `${max > 0 ? Math.min(1, Math.max(0, tem / max)) : 0} 1`;
      el.classList.toggle('baixo', max > 0 && tem / max <= 0.25);
    }),
    conta(h('p', { className: 'exausto', role: 'status' }), (el) => {
      el.textContent = R.semFolego(f) ? `Sem fôlego: ${R.textoSemFolego}. As contas da ficha já mostram isso.${f.fratura ? ' Não soma com a fratura: vale o pior.' : ''}` : '';
    }));
  // Fratura: à vista em qualquer aba enquanto falta rolar ou enquanto dura.
  const rolarFratura = h('button', { type: 'button', onclick: () => { R.rolarFratura(f, feitos.partidas); mudou(); } }, 'Rolar fratura');
  const curar = h('button', { type: 'button', onclick: () => confirmar('Tirar a fratura?', 'O desconto sai na hora, sem esperar as partidas.', 'Tirar fratura', () => { R.curarFratura(f); mudou(); }) }, 'Tirar fratura');
  folego.append(conta(h('div', { className: 'fratura' }, h('p', { role: 'status' }), rolarFratura, curar), (el) => {
    const falta = R.faltaRolarFratura(f);
    const { rolou } = f.folego;
    const texto = [
      falta && `Risco de fratura: role 1d20, fratura com ${R.riscoDeFratura(f).ate} ou menos.`,
      rolou && `${R.textoDaRolagem(rolou)}${rolou.dado > rolou.ate ? ': não fraturou' : ''}.`,
      f.fratura && `${R.textoDaFratura(f.fratura)}.`,
    ].filter(Boolean).join(' ');
    el.classList.toggle('valendo', Boolean(texto));
    if (el.firstChild.textContent !== texto) el.firstChild.textContent = texto;
    rolarFratura.hidden = !falta;
    curar.hidden = !f.fratura || !(souMestre || semCampanha);
  }));
  // Bônus sorteado por habilidade: à vista em qualquer aba até acabar.
  folego.append(conta(h('div', { className: 'sorteado' }, h('p', { role: 'status' }),
    h('button', { type: 'button', onclick: () => { R.passarTurno(f); mudou(); } }, 'Passou 1 turno'),
    h('button', { type: 'button', onclick: () => { f.sorteio = null; mudou(); } }, 'Encerrar')), (el) => {
    const a = R.atributoSorteado(f);
    el.classList.toggle('valendo', Boolean(a));
    const { nome, bonus, turnos } = f.sorteio ?? {};
    const texto = a ? `${nome}: +${bonus} em ${a.nome}, ${turnos > 1 ? `faltam ${turnos} turnos` : 'último turno'}` : '';
    if (el.firstChild.textContent !== texto) el.firstChild.textContent = texto;
  }));
  /* nível: o XP das partidas vem do banco, e o mestre só soma ou tira à mão */
  const lerNivel = () => R.nivelDoXp(R.xpTotal(feitos, f.xpDoMestre));
  const { gols = 0, assistencias = 0, roubos = 0, dribles = 0, chutes = 0, partidas = 0 } = feitos;
  const xpDoMestre = souMestre && ligado(numero('XP dado pelo mestre', f.xpDoMestre, -999, 9999, (v) => { f.xpDoMestre = v; mudou(); }), () => f.xpDoMestre);
  const nivel = h('section', { className: 'folha nivel' },
    conta(h('h2', {}), (el) => { el.textContent = `Nível ${lerNivel().nivel}`; }),
    conta(h('p', { role: 'status' }), (el) => {
      const { nivel: n, tem, precisa } = lerNivel();
      el.replaceChildren(h('b', {}, `${tem} de ${precisa} XP`), `, ${precisa - tem === 1 ? 'falta' : 'faltam'} ${precisa - tem} para o nível ${n + 1}.`);
    }),
    conta(h('div', { className: 'tanque', 'aria-hidden': 'true' }, h('span', {})), (el) => {
      const { tem, precisa } = lerNivel();
      el.firstChild.style.scale = `${tem / precisa} 1`;
    }),
    h('p', { className: 'ajuda' }, `Como ganha XP: ${R.GANHOS_DE_XP.map((g) => `${g.nome.toLowerCase()}, ${g.xp}`).join('; ')}. Entra sozinho quando o mestre encerra a partida. Cada nível dá mais uma habilidade, da classe ou geral.`),
    souMestre && h('p', { className: 'ajuda' }, `Nas partidas encerradas: gols ${gols}, chutes sem gol ${chutes}, assistências ${assistencias}, roubos ${roubos}, dribles ${dribles}. Só você vê esta linha.`),
    souMestre && campo('XP dado pelo mestre', xpDoMestre, 'Soma ao das partidas. Use número negativo para tirar.'));
  if (!emprestada) nivel.append(conta(h('p', { className: 'a-mais' }), (el) => {
    const faltam = R.treinosQueFaltam(f, feitos);
    el.hidden = !faltam;
    el.textContent = `${faltam > 1 ? `${faltam} treinos` : '1 treino'} para escolher na aba Atributos.`;
  }));
  const marcas = R.valoresFixos.map((v) => h('div', {}, h('dt', {}, v.nome),
    conta(h('dd', {}), (el) => trocarTexto(el, `${R.valorFixo(f, v.id).total}${v.unidade ?? ''}`))));
  marcas.unshift(h('div', {}, h('dt', {}, 'Nível'), conta(h('dd', {}), (el) => trocarTexto(el, lerNivel().nivel))));

  /* atributos e perícias */
  const linha = (a, id) => {
    const nome = R.PERICIAS[id];
    const entrada = ligado(numero(`${nome}, em ${a.nome}`, f.pericias[id], -20, R.MAXIMO_DA_PERICIA[id] ?? 50,
      (v) => { f.pericias[id] = v; mudou(); }), () => f.pericias[id]);
    const li = h('li', {}, h('span', {}, nome, conta(h('small', {}), (el) => {
      const v = R.bonusDaPassiva(f)[id];
      const troca = R.trocaDaPericia(f, id);
      const sorteado = R.bonusDoSorteio(f, id);
      const critico = R.criticoDaPassiva(f, id);
      el.textContent = [v && `+${v} da passiva`, critico && `crítico com ${critico.de} ou mais soma ${critico.soma}, dado 1 não tira ${-R.PUNICAO_DO_UM}`, sorteado && `+${sorteado} de ${f.sorteio.nome}`, troca && `ou ${R.PERICIAS[troca]}: ${R.rolagem(f, R.ATRIBUTOS.find((x) => x.pericias.includes(troca)).id, troca)}`].filter(Boolean).join(', ');
    })), entrada,
      conta(h('output', {}), (el) => trocarTexto(el, R.rolagem(f, a.id, id))));
    if (R.PERICIAS_DE_CLASSE.includes(id)) conta(li, (el) => { el.hidden = !R.temPericia(f, id); });
    return li;
  };
  const ondeForam = h('p', { role: 'status' });
  const opcoesLivres = R.ATRIBUTOS.map((a) => h('button', { type: 'button', onclick: () => { R.porPontoLivre(f, a.id); mudou(); } }, `+1 ${a.nome}`));
  const refazer = h('button', { type: 'button', className: 'discreto', onclick: () => { R.refazerLivres(f); mudou(); } }, 'Refazer');
  const livres = conta(h('div', { className: 'livres' }, h('h3', {}, 'Pontos livres'), ondeForam, h('div', { className: 'acoes' }, opcoesLivres, refazer)), () => {
    const faltam = R.livresQueFaltam(f);
    const postos = R.ATRIBUTOS.filter((a) => f.pontosLivres[a.id]).map((a) => `${a.nome} +${f.pontosLivres[a.id]}`);
    ondeForam.textContent = [postos.length && `Já somados: ${postos.join(', ')}.`,
      faltam > 0 && `${faltam > 1 ? `Faltam ${faltam} pontos` : 'Falta 1 ponto'} para pôr nos atributos que quiser, além dos da classe.`].filter(Boolean).join(' ');
    for (const bt of opcoesLivres) bt.hidden = faltam <= 0;
    refazer.hidden = !postos.length;
  });
  /* treino: um por partida encerrada da 1ª fase */
  const alvos = [
    ['Atributo', R.ATRIBUTOS.map(({ id }) => ({ tipo: 'atributo', id }))],
    ['Perícia', Object.keys(R.PERICIAS).map((id) => ({ tipo: 'pericia', id }))],
    ['Fôlego', [{ tipo: 'folego' }]],
  ];
  const todosOsAlvos = alvos.flatMap(([, ts]) => ts);
  // O que a opção mostra: numa perícia quase no limite, só parte do treino cabe.
  const ganho = (t) => {
    const sobra = R.sobraDoTreino(f, t);
    if (!sobra) return R.lerSoma(t.tipo, { [t.id ?? 'max']: R.TREINO[t.tipo] });
    const cabe = R.TREINO.pericia - sobra;
    return cabe ? `${R.lerSoma(t.tipo, { [t.id]: cabe })}, e +${sobra} em outra` : `${R.PERICIAS[t.id]}, já em +${R.PERICIA_COM_TREINO} ou mais`;
  };
  const opcoesDoTreino = todosOsAlvos.map((t, i) => conta(h('option', { value: i }), (el) => {
    el.textContent = ganho(t);
    el.disabled = t.tipo === 'folego' ? !f.folego.max : R.sobraDoTreino(f, t) >= R.TREINO[t.tipo];
    el.hidden = t.tipo === 'pericia' && !R.temPericia(f, t.id);
  }));
  const escolhido = () => (oQueTreinar.value ? { ...todosOsAlvos[oQueTreinar.value], resto: outra.value } : null);
  const oQueTreinar = h('select', { 'aria-label': 'O que treinar', onchange: () => { outra.value = ''; verTreino(); } }, h('option', { value: '' }, 'Escolher'),
    alvos.map(([label, ts]) => h('optgroup', { label }, ts.map((t) => opcoesDoTreino[todosOsAlvos.indexOf(t)]))));
  const outra = h('select', { 'aria-label': 'Onde pôr o que sobra', onchange: () => verTreino() }, h('option', { value: '' }, 'Escolher'),
    Object.entries(R.PERICIAS).map(([value, nome]) => h('option', { value }, nome)));
  const campoDaOutra = campo('Onde pôr o que sobra', outra);
  const botaoTreinar = h('button', {
    type: 'button',
    onclick: () => {
      const t = escolhido();
      confirmar(`Treinar ${R.lerSoma(t.tipo, R.somaDoTreino(f, t))}?`, 'O valor entra na ficha na hora. Depois, só o mestre da campanha desfaz.', 'Treinar', () => {
        R.treinar(f, feitos, t);
        oQueTreinar.value = '';
        outra.value = '';
        mudou();
      });
    },
  }, 'Treinar');
  function verTreino() {
    const t = escolhido();
    const sobra = t ? R.sobraDoTreino(f, t) : 0;
    campoDaOutra.hidden = !sobra;
    if (sobra) {
      const pode = R.opcoesDoResto(f, t);
      for (const o of outra.options) o.hidden = o.disabled = Boolean(o.value) && !pode.includes(o.value);
    }
    botaoTreinar.disabled = !t || !R.somaDoTreino(f, t);
  }
  const treinados = h('p', { role: 'status' });
  const escolherTreino = h('div', { className: 'escolher-treino' }, campo('O que treinar', oQueTreinar), campoDaOutra, botaoTreinar);
  const desfazer = souMestre && h('button', { type: 'button', className: 'discreto', onclick: () => { R.desfazerTreino(f); mudou(); } });
  const treino = conta(h('div', { className: 'livres' }, h('h3', {}, 'Treino'), treinados, escolherTreino,
    h('p', { className: 'ajuda' }, `Cada partida encerrada da 1ª fase que o personagem jogou dá 1 treino: +${R.TREINO.atributo} num atributo, +${R.TREINO.pericia} numa perícia ou +${R.TREINO.folego} de fôlego máximo. O treino leva a perícia até +${R.PERICIA_COM_TREINO}, sem contar a passiva, e o que sobrar vai para outra. O valor entra sozinho: não some no campo.`), desfazer), () => {
    const faltam = R.treinosQueFaltam(f, feitos);
    const feito = R.somaDosTreinos(f).map(([nome, v]) => `${nome} +${v}`);
    treinados.textContent = [feito.length && `Já somados: ${feito.join(', ')}.`,
      faltam ? `${faltam > 1 ? `${faltam} treinos` : '1 treino'} para escolher.` : 'Nenhum treino para escolher agora.'].filter(Boolean).join(' ');
    escolherTreino.hidden = !faltam;
    verTreino();
    if (!desfazer) return;
    desfazer.hidden = !f.treinos.length;
    if (f.treinos.length) desfazer.textContent = `Desfazer o último: ${R.lerSoma(f.treinos.at(-1).tipo, f.treinos.at(-1).soma)}`;
  });
  const atributos = h('section', { className: 'folha' },
    h('h2', {}, 'Atributos e perícias'),
    h('p', { className: 'ajuda' }, 'Role os d20, fique com o maior e some a perícia. 20 natural soma 10. Se qualquer dado cair 1, tira 3. O bônus da passiva entra sozinho na conta: não some no campo.'),
    h('h3', {}, 'Contas sem rolar dado'),
    h('dl', { className: 'contas' }, R.valoresFixos.map((v) => h('div', {}, h('dt', {}, v.nome), conta(h('dd', {}), (el) => {
      const { total, conta: soma } = R.valorFixo(f, v.id);
      el.replaceChildren(`${soma} = `, h('b', {}, `${total}${v.unidade ?? ''}`));
      if (v.id !== 'deslocamento') return;
      const { normal, reta } = R.deslocamentoComBola(f);
      el.append(h('br'), 'Com a bola: ', h('b', {}, `${normal} m`), ...(normal === reta ? [' para qualquer lado'] : [', ou ', h('b', {}, `${reta} m`), ' em linha reta']));
    })))),
    h('p', { className: 'ajuda' }, 'A metade do atributo é arredondada para baixo.'),
    !emprestada && [livres, treino],
    h('fieldset', { className: 'atributos', disabled: emprestada, 'aria-label': 'Atributos e perícias' }, R.ATRIBUTOS.map((a) => h('div', { className: 'atributo' },
      h('div', { className: 'titulo' }, h('h3', {}, a.nome),
        ligado(numero(a.nome, f.atributos[a.id], 0, 50, (v) => { f.atributos[a.id] = v; mudou(); }), () => f.atributos[a.id])),
      h('ul', {}, a.pericias.map((id) => linha(a, id)))))));

  /* classe e habilidades */
  const lista = h('ul', { className: 'habilidades' });
  const listaDeCopias = h('ul', { className: 'habilidades' });
  const habilidade = (hab, editando = false) => {
    let feitos; // só refaz os botões quando o custo muda, para não tirar o foco deles
    const usar = conta(h('div', { className: 'usar' }), (el) => {
      const custos = R.custos(hab, partidas);
      if (feitos !== custos.join()) {
        feitos = custos.join();
        el.replaceChildren(...custos.map((c, i) => h('button', { type: 'button', value: c, onclick: () => { if (hab.sorteio) R.sortear(f, hab, partidas); somarFolego(-c); } }, i ? `−${c}` : `Usar −${c}`)));
      }
      for (const bt of el.children) {
        bt.setAttribute('aria-label', `Usar ${hab.nome || 'habilidade'}, gasta ${bt.value} de fôlego`);
        bt.disabled = !R.podeGastar(f, Number(bt.value));
      }
    });
    // Texto mudado à mão passa a ser da pessoa: trocar de classe não apaga.
    const editar = (chave) => (e) => { if (e.target.reportValidity()) { hab[chave] = e.target.value; delete hab.daClasse; if (hab.copia) hab.copia.slug = null; mudou(); } };
    const nome = conta(h('h3', {}), (el) => { el.textContent = hab.nome || 'Habilidade sem nome'; });
    const efeito = conta(h('p', { className: 'descricao' }), (el) => { el.textContent = hab.efeito; });
    const campos = h('div', { className: 'editar-hab', hidden: !editando },
      h('input', { value: hab.nome, maxLength: 80, placeholder: 'Nome', 'aria-label': 'Nome da habilidade', oninput: editar('nome') }),
      h('input', { value: hab.custo, required: true, maxLength: 20, pattern: '\\d{1,2}(/\\d{1,2})*', title: 'Um número, ou vários separados por barra: 9/11', 'aria-label': 'Custo de fôlego', oninput: editar('custo') }),
      h('textarea', { rows: 3, maxLength: 2000, value: hab.efeito, placeholder: 'Efeito', 'aria-label': 'Efeito da habilidade', oninput: editar('efeito') }),
      h('button', {
        type: 'button', className: 'discreto perigo',
        onclick: () => { f.habilidades.splice(f.habilidades.indexOf(hab), 1); li.remove(); mudou(); },
      }, 'Tirar habilidade'));
    const abrirEdicao = h('button', {
      type: 'button', className: 'discreto', 'aria-expanded': String(editando),
      onclick: () => {
        campos.hidden = !campos.hidden;
        efeito.hidden = !campos.hidden;
        abrirEdicao.setAttribute('aria-expanded', String(!campos.hidden));
        abrirEdicao.textContent = campos.hidden ? 'Editar' : 'Fechar edição';
        if (!campos.hidden) campos.querySelector('input').focus();
      },
    }, editando ? 'Fechar edição' : 'Editar');
    efeito.hidden = editando;
    const daCopia = hab.copia && [
      h('small', {}, hab.copia.tipo === 'geral' ? 'Cópia de habilidade geral' : `Cópia de ${deOnde(hab.copia)}`),
      conta(h('div', { className: 'copia-nova' }), (el) => {
        el.hidden = !R.copiaNova(hab, partidas);
        if (el.hidden) return;
        const lidos = R.bonusDaCopiaNova(hab).map((b) => `${R.PERICIAS[b.id]} +${b.bonus}`);
        el.replaceChildren(h('p', {}, `Só nesta partida: custa 2/3 do fôlego, já descontado nos botões, e cada bônus vale ${R.MENOS_NA_COPIA_NOVA} a menos que no texto${lidos.length ? ` (${lidos.join(', ')})` : ''}.`),
          !emprestada && h('button', { type: 'button', className: 'discreto', 'aria-label': `A partida em que copiei ${hab.nome} acabou`, onclick: () => { hab.copia.em = null; mudou(); } }, 'A partida acabou'));
      })];
    const li = h('li', {}, h('div', { className: 'topo-hab' }, nome, usar), daCopia, efeito, ...(emprestada ? [] : [campos, abrirEdicao]));
    return li;
  };
  const incluir = (hab, editando) => {
    f.habilidades.push(hab);
    const li = habilidade(hab, editando);
    (hab.copia ? listaDeCopias : lista).append(li);
    mudou();
    li.scrollIntoView({ block: 'nearest', behavior: semMovimento() ? 'auto' : 'smooth' });
    return li;
  };

  const texto = (chave, props = {}) => ({ value: f[chave], oninput: (e) => { f[chave] = e.target.value; mudou(); }, ...props });
  const contagem = h('p', { role: 'status' });
  const aMais = h('p', { className: 'a-mais' });
  const dica = h('p', { className: 'ajuda' });
  const abrirEscolha = (tipo) => () => escolherHabilidades(f, tipo, () => lerNivel().nivel, (hab) => incluir({ ...R.copiaDaHabilidade(hab), tipo, ...(tipo === 'classe' && { daClasse: true }) }));
  const daClasse = h('button', { type: 'button', onclick: abrirEscolha('classe') }, 'Escolher da classe');
  const gerais = h('button', { type: 'button', onclick: abrirEscolha('geral') }, 'Escolher geral');
  let mostradas; // trocar de classe cria outra lista de habilidades: só aí a tela é refeita
  const mostrarClasse = (el) => {
    if (mostradas === f.habilidades) return;
    mostradas = f.habilidades;
    lista.replaceChildren(...f.habilidades.filter((hab) => !hab.copia).map((hab) => habilidade(hab)));
    listaDeCopias.replaceChildren(...f.habilidades.filter((hab) => hab.copia).map((hab) => habilidade(hab)));
    const escolher = h('button', { type: 'button', onclick: () => escolherClasse(f, mudou, lerPegas) }, f.classeSlug ? 'Trocar classe' : 'Escolher classe');
    if (!f.classeSlug) {
      el.replaceChildren(campo('Classe', h('input', texto('classe', { maxLength: 80 }))), escolher);
      return;
    }
    const pontos = f.pontosDaClasse;
    el.replaceChildren(
      h('img', { src: R.imagemDaClasse(f.classeSlug), alt: '' }),
      h('div', {}, h('small', {}, 'Classe'), h('b', {}, f.classe),
        h('p', { className: 'ajuda' }, pontos ? `Já somado na ficha: ${resumo(pontos)}.` : 'Pontos e passiva não foram preenchidos pelo site.'),
        h('div', { className: 'acoes' }, escolher,
          h('button', { type: 'button', className: 'discreto', onclick: () => { R.tirarClasse(f); mudou(); } }, 'Tirar classe'))));
  };
  // Passiva em que o jogador escolhe a perícia: um campo por escolha, refeito só quando a classe, o bônus ou as escolhas mudam.
  let feitas;
  const daPassiva = conta(h('div', { className: 'dupla' }), (el) => {
    const quantas = R.escolhasDaPassiva(f);
    const escolhidas = Array.from({ length: quantas }, (_, i) => f.pontosDaClasse.escolhidas?.[i] ?? '');
    const bonus = quantas && R.bonusDaEscolha(f);
    const chave = `${f.classeSlug} ${bonus} ${escolhidas}`;
    if (feitas === chave) return;
    const foco = [...el.querySelectorAll('select')].indexOf(document.activeElement);
    feitas = chave;
    el.hidden = !quantas;
    el.replaceChildren(...escolhidas.map((atual, i) => campo(`Perícia da passiva ${i + 1} (+${bonus})`,
      h('select', {
        onchange: (e) => { f.pontosDaClasse = { ...f.pontosDaClasse, escolhidas: escolhidas.with(i, e.target.value) }; mudou(); },
      }, ['', ...R.opcoesDaPassiva(f)].map((id) => h('option', { value: id, selected: id === atual, disabled: Boolean(id) && id !== atual && escolhidas.includes(id) }, R.PERICIAS[id] ?? 'Nenhuma'))))));
    if (foco >= 0) el.querySelectorAll('select')[foco]?.focus();
  });
  // Passiva que deixa rolar uma perícia no lugar de outras, escolhidas na criação.
  let trocaFeita;
  const daTroca = conta(h('div', {}), (el) => {
    const { quantas = 0, por } = f.pontosDaClasse?.trocaDePericia ?? {};
    const fechadas = quantas ? R.trocasConfirmadas(f) : null;
    const trocadas = Array.from({ length: quantas }, (_, i) => f.pontosDaClasse.trocadas?.[i] ?? '');
    const chave = `${f.classeSlug} ${por} ${trocadas} ${fechadas}`;
    if (trocaFeita === chave) return;
    const foco = [...el.querySelectorAll('select')].indexOf(document.activeElement);
    trocaFeita = chave;
    el.hidden = !quantas;
    if (!quantas) { el.replaceChildren(); return; }
    const nomes = (ids) => ids.map((id) => R.PERICIAS[id]).join(' e ');
    if (fechadas) {
      el.replaceChildren(h('p', {}, h('b', {}, `${R.PERICIAS[por]} no lugar de: `), `${nomes(fechadas)}.`),
        h('p', { className: 'ajuda' }, souMestre ? 'O jogador já confirmou. Só você pode liberar outra escolha.' : 'Escolha confirmada. Só o mestre da campanha pode liberar outra.'),
        ...(souMestre ? [h('button', { type: 'button', className: 'solto', onclick: () => { R.liberarTrocas(f); mudou(); } }, 'Liberar nova escolha')] : []));
      return;
    }
    const faltam = trocadas.filter((id) => !id).length;
    el.replaceChildren(
      h('div', { className: 'dupla' }, trocadas.map((atual, i) => campo(`${R.PERICIAS[por]} no lugar de (${i + 1} de ${quantas})`,
        h('select', { onchange: (e) => { f.pontosDaClasse = { ...f.pontosDaClasse, trocadas: trocadas.with(i, e.target.value) }; mudou(); } },
          ['', ...R.opcoesDaTroca(f)].map((id) => h('option', { value: id, selected: id === atual, disabled: Boolean(id) && id !== atual && trocadas.includes(id) }, R.PERICIAS[id] ?? 'Escolher perícia')))))),
      h('p', { className: 'ajuda' }, `${faltam ? `${faltam > 1 ? `Faltam ${faltam} perícias` : 'Falta 1 perícia'} para escolher. ` : ''}Só nestas perícias você pode rolar ${R.PERICIAS[por]} no lugar. Começa a valer quando você confirmar, e depois só o mestre muda.`),
      h('button', {
        type: 'button', className: 'solto', disabled: faltam > 0,
        onclick: () => confirmar(`Ficar com ${nomes(trocadas)}?`, 'Depois de confirmar, só o mestre da campanha pode liberar outra escolha.', 'Confirmar perícias', () => { R.confirmarTrocas(f); mudou(); }),
      }, 'Confirmar escolha'));
    if (foco >= 0) el.querySelectorAll('select')[foco]?.focus();
  });
  const somaDaPassiva = conta(h('p', { className: 'ajuda' }), (el) => {
    const v = somas(R.bonusDaPassiva(f));
    el.textContent = v.length ? `A passiva já soma sozinha: ${v.join(', ')}.` : '';
    el.hidden = !v.length;
  });
  const contar = conta(h('div', { className: 'escolhas' }, contagem, aMais, dica), () => {
    const e = R.escolhas(f, lerNivel().nivel);
    const partes = [['classe', 'da classe'], ['geral', 'gerais']].map(([t, nome]) => `${Math.min(e[t].tem, e[t].pode)} de ${e[t].pode} ${nome}`);
    if (e.livres) partes.push(`${e.livresUsadas} de ${e.livres} do nível`);
    contagem.textContent = `Escolhidas: ${partes.join(', ')}.`;
    aMais.textContent = e.sobrando ? `Esta ficha tem ${e.sobrando} ${e.sobrando > 1 ? 'habilidades' : 'habilidade'} a mais do que as escolhas permitem. Nada foi tirado: combine com o mestre quais ficam e tire as outras em Editar.` : '';
    aMais.hidden = !e.sobrando;
    daClasse.disabled = !f.classeSlug || !e.classe.faltam;
    gerais.disabled = !e.geral.faltam;
    dica.textContent = f.classeSlug ? 'Cada nível dá mais uma, da classe ou geral. O nível sobe com o XP das partidas.' : 'Escolha a classe para ver as habilidades dela.';
  });
  const copiar = (origem, antiga) => {
    if (antiga) {
      listaDeCopias.children[f.habilidades.filter((x) => x.copia).indexOf(antiga)].remove();
      f.habilidades.splice(f.habilidades.indexOf(antiga), 1);
    }
    incluir(R.novaCopia(origem, partidas));
  };
  const quantasCopias = h('p', { role: 'status' });
  const copiasAMais = h('p', { className: 'a-mais' });
  const copias = conta(h('div', { className: 'copias' }, h('h3', {}, 'Habilidades copiadas'),
    h('div', { className: 'escolhas' }, quantasCopias, copiasAMais,
      h('p', { className: 'ajuda' }, 'Não gastam as escolhas de cima. Cada nível dá mais uma de cada tipo. Trocar ou tirar a classe apaga as cópias.')),
    listaDeCopias,
    h('div', { className: 'acoes' }, h('button', { type: 'button', onclick: () => escolherCopia(f, lerNivel().nivel, copiar) }, 'Copiar habilidade'))), (el) => {
    const limite = R.limiteDeCopias(f, lerNivel().nivel);
    el.hidden = !limite;
    if (!limite) return;
    quantasCopias.textContent = `Copiadas: ${limite.classe.tem} de ${limite.classe.pode} de classe, ${limite.geral.tem} de ${limite.geral.pode} gerais.`;
    copiasAMais.hidden = ['classe', 'geral'].every((t) => limite[t].tem <= limite[t].pode);
    copiasAMais.textContent = 'Há cópias a mais do que o nível permite. Nada foi tirado: combine com o mestre quais ficam e tire as outras em Editar.';
  });
  const soLeitura = () => h('section', { className: 'folha' },
    h('h2', {}, 'Classe e habilidades'),
    h('p', { className: 'ajuda' }, 'Você gasta e recupera o fôlego e usa as habilidades. O resto da ficha só o mestre muda.'),
    f.classe && h('p', {}, h('b', {}, 'Classe: '), f.classe),
    f.passiva.trim() && [h('h3', {}, 'Passiva'), h('p', { className: 'descricao' }, f.passiva)], somaDaPassiva,
    h('h3', {}, 'Habilidades'),
    f.habilidades.length ? [lista, listaDeCopias] : h('p', { className: 'vazio' }, 'Este NPC não tem habilidades.'));
  if (emprestada) mostrarClasse(h('div', {})); // enche as listas
  const classe = emprestada ? soLeitura() : h('section', { className: 'folha' },
    h('h2', {}, 'Classe e habilidades'),
    h('div', { className: 'dupla' },
      conta(h('div', { className: 'classe-atual' }), mostrarClasse),
      h('fieldset', {}, h('legend', {}, 'Perícias que a classe dá'), R.PERICIAS_DE_CLASSE.map((id) => h('label', { className: 'marca-opcao' },
        conta(h('input', {
          type: 'checkbox',
          onchange: (e) => { f.periciasDeClasse = e.target.checked ? [...f.periciasDeClasse, id] : f.periciasDeClasse.filter((x) => x !== id); mudou(); },
        }), (el) => { el.checked = R.temPericia(f, id); el.disabled = Boolean(R.bonusDaPassiva(f)[id]); }), R.PERICIAS[id])))),
    campo('Passiva', ligado(h('textarea', texto('passiva', { rows: 4, maxLength: 3000 })), () => f.passiva)), somaDaPassiva, daPassiva, daTroca,
    h('h3', {}, 'Habilidades'), contar, lista,
    h('div', { className: 'acoes' },
      daClasse, gerais,
      h('button', { type: 'button', onclick: () => incluir({ nome: '', custo: 0, efeito: '' }, true).querySelector('input').focus() }, 'Escrever outra habilidade')),
    copias);

  const despertar = numero('Despertar', f.despertar, 0, 99, (v) => { f.despertar = v; mudou(); });
  despertar.disabled = !souMestre;
  const pessoais = [
    campo('Idade', h('input', texto('idade', { maxLength: 20 }))),
    campo('Altura', h('input', texto('altura', { maxLength: 20 }))),
    campo('Perna boa', h('select', { onchange: (e) => { f.perna = e.target.value; mudou(); } },
      [['', 'Não definida'], ['PD', 'Direita'], ['PE', 'Esquerda'], ['PD/PE', 'As duas']].map(([valor, nome]) =>
        h('option', { value: valor, selected: f.perna === valor }, nome)))),
    campo('Despertar', despertar, souMestre ? null : 'Só o mestre da campanha muda.'),
  ];
  return { pessoais, nivel, folego, marcas, atributos, classe };
}
