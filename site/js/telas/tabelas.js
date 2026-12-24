// Aba Classificação: grupos e artilharia da 1ª fase, prova, times e eliminados da 2ª.
import { h, campo, avisar, confirmar, dialogoFormulario } from '../dom.js';
import * as banco from '../banco.js';
import * as F from '../fases.js';
import { arteDaClassificacao, arteDoGrupo } from './arte.js';
import { viva, mudou, criarPartidaCom } from './partidas.js';
import { lerContagem } from './contagem.js';
import { sortearNoGrupo, sortearTimes } from './sorteio.js';

const nomes = (lista) => lista.map((j) => j.nome).join(', ');
const camisaDe = (j) => (j.numero == null ? '' : `${j.numero} `);

/* ---------- escolher jogadores ---------- */
const deFicha = (f) => ({ id: f.id, nome: f.nome, numero: f.numero, ficha: true });

// Um por linha, com o número na frente se tiver: "10 Barou".
function lerNpcs(texto, conhecidos) {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean).map((linha) => {
    const [, numero, nome] = linha.match(/^(?:(\d{1,2})\s+)?(.+)$/);
    const jogador = { nome: nome.slice(0, 60), numero: numero === undefined ? null : Number(numero) };
    // Mesmo nome continua sendo a mesma pessoa, para não perder os gols dela.
    return { id: conhecidos.find((j) => !j.ficha && j.nome === jogador.nome)?.id ?? crypto.randomUUID(), ...jogador };
  });
}

const caixas = (lista, marcados, titulo) => h('fieldset', { className: 'opcoes' }, h('legend', {}, titulo),
  lista.map((j) => h('label', { className: 'escolha' },
    h('input', { type: 'checkbox', name: 'jogador', value: j.id, checked: marcados.has(j.id) }), `${camisaDe(j)}${j.nome}`)));

// Devolve os campos e a função que lê a escolha.
function escolha(disponiveis, atuais) {
  const lista = [...disponiveis];
  for (const j of atuais) if (j.ficha && !lista.some((x) => x.id === j.id)) lista.push(j); // ficha que já saiu da campanha
  const prontos = lista.filter((j) => j.ficha || !atuais.some((a) => a.id === j.id));
  const npcs = atuais.filter((j) => !j.ficha);
  return {
    campos: [
      prontos.length > 0 && caixas(prontos, new Set(atuais.map((j) => j.id)), 'Jogadores'),
      campo('Personagens sem ficha', h('textarea', { name: 'npcs', rows: 5, maxLength: 1500, value: npcs.map((j) => camisaDe(j) + j.nome).join('\n') }), 'Um por linha. O número vem antes do nome: 10 Barou.'),
    ].filter(Boolean),
    ler: (d) => {
      const marcados = new Set(d.getAll('jogador'));
      return [...prontos.filter((j) => marcados.has(j.id)), ...lerNpcs(d.get('npcs'), [...atuais, ...disponiveis])];
    },
  };
}

function dialogoTime({ c, fase, time, grupo = '', disponiveis, travado }) {
  const e = escolha(disponiveis, time?.jogadores ?? []);
  dialogoFormulario(time ? `Editar ${time.nome}` : 'Criar time', {
    botao: time ? 'Salvar time' : 'Criar time',
    enviar: async (d) => {
      const dados = { nome: d.get('nome').trim() };
      if (fase === 1) dados.grupo = d.get('grupo').trim() || 'Grupo 1';
      if (!travado) dados.jogadores = e.ler(d);
      if (fase === 2 && !travado && (dados.jogadores.length < 2 || dados.jogadores.length > F.TAMANHO_FINAL)) {
        throw new Error(`Um time da 2ª fase tem de 2 a ${F.TAMANHO_FINAL} jogadores. No anime, todos começam com ${F.TAMANHO_INICIAL}.`);
      }
      if (time) await banco.editarTime(time.id, dados);
      else await banco.criarTimes([{ campanha_id: c.id, fase, ...dados }]);
      mudou();
    },
  },
  campo('Nome do time', h('input', { name: 'nome', required: true, maxLength: 40, pattern: '.*\\S.*', value: time?.nome ?? '' })),
  fase === 1 && campo('Grupo', h('input', { name: 'grupo', maxLength: 40, value: time?.grupo ?? grupo, placeholder: 'Grupo 1' })),
  ...(travado ? [h('p', { className: 'ajuda' }, 'Este time já jogou, então o elenco só muda pelo resultado das partidas.')] : e.campos));
}

/* ---------- 1ª fase ---------- */
const criarGrupo = (c, quantos, npcs) => dialogoFormulario('Criar grupo', {
  botao: 'Criar grupo',
  enviar: async (d) => {
    const times = [...new Set(d.get('times').split('\n').map((t) => t.trim()).filter(Boolean))];
    if (times.length < 2) throw new Error('Um grupo precisa de pelo menos 2 times.');
    if (times.some((t) => t.length > 40)) throw new Error('O nome de um time tem até 40 letras.');
    const grupo = d.get('grupo').trim();
    await banco.criarTimes(times.map((nome) => ({ campanha_id: c.id, fase: 1, grupo, nome })));
    mudou();
    if (d.get('sortear')) sortearNoGrupo(c, grupo, npcs, await banco.listarTimes(c.id));
  },
},
campo('Nome do grupo', h('input', { name: 'grupo', required: true, maxLength: 40, pattern: '.*\\S.*', value: `Grupo ${quantos + 1}` })),
campo('Times', h('textarea', { name: 'times', rows: 6, required: true, value: F.TIMES_DO_GRUPO.join('\n') }), 'Um por linha. Os jogadores entram depois, em cada time.'),
npcs.length > 0 && h('div', { className: 'opcoes' }, h('label', { className: 'escolha' }, h('input', { type: 'checkbox', name: 'sortear', checked: true }), 'Sortear os NPCs nos times')));

function tabelaDoGrupo(g, { mestre, editar, partidas, c, sortearNpcs }) {
  const pendentes = g.faltam.length;
  return h('section', { className: 'folha' },
    h('div', { className: 'cabeca' }, h('h2', {}, g.nome),
      h('span', { className: 'ajuda' }, pendentes ? `Faltam ${pendentes} ${pendentes === 1 ? 'jogo' : 'jogos'}` : 'Todos os jogos feitos'),
      sortearNpcs && h('button', { type: 'button', 'aria-label': `Sortear NPCs no ${g.nome}`, onclick: () => sortearNpcs(g.nome) }, 'Sortear NPCs')),
    arteDoGrupo(g),
    h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': `Tabela do ${g.nome}` },
      h('table', { className: 'tabela' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Time'),
          [['Pts', 'Pontos'], ['J', 'Jogos'], ['V', 'Vitórias'], ['E', 'Empates'], ['D', 'Derrotas'], ['GP', 'Gols feitos'], ['GC', 'Gols sofridos'], ['SG', 'Saldo de gols']]
            .map(([sigla, titulo]) => h('th', { scope: 'col' }, h('abbr', { title: titulo }, sigla))))),
        h('tbody', {}, g.linhas.map((l, i) => h('tr', { className: l.jogos ? (l.passa ? 'passa' : 'fora') : '' },
          h('th', { scope: 'row' }, h('span', { className: 'posicao' }, `${i + 1}º `),
            mestre ? h('button', { type: 'button', className: 'discreto', 'aria-label': `Editar ${l.time.nome}`, onclick: () => editar(l.time) }, l.time.nome) : l.time.nome,
            h('small', {}, l.time.jogadores.length ? nomes(l.time.jogadores) : 'Sem jogadores')),
          [l.pontos, l.jogos, l.vitorias, l.empates, l.derrotas, l.pro, l.contra, l.saldo].map((n) => h('td', {}, String(n)))))))),
    g.empateNoCorte && h('p', { className: 'alerta' }, `O ${F.CLASSIFICADOS_POR_GRUPO}º e o ${F.CLASSIFICADOS_POR_GRUPO + 1}º estão empatados em pontos, saldo e gols. O mestre decide quem passa.`),
    mestre && h('p', { className: 'ajuda' }, `${pendentes ? 'Se acabasse agora, além dos dois primeiros passaria' : 'Além dos dois primeiros, passa'} quem tem mais pontos nos outros times. Só você vê esta lista:`),
    mestre && h('ul', { className: 'salvos' }, g.linhas.filter((l) => !l.passa).map((l) => h('li', {}, h('b', {}, l.time.nome), ': ',
      l.melhores.length === 0 ? 'ninguém pontuou ainda'
        : l.melhores.length === 1 ? `${l.melhores[0].nome}, ${l.melhores[0].pontos} ${l.melhores[0].pontos === 1 ? 'ponto' : 'pontos'}`
          : `${nomes(l.melhores)} empatados em pontos e gols. Você decide.`))),
    mestre && pendentes > 0 && h('details', {}, h('summary', {}, 'Jogos que faltam'),
      h('ul', { className: 'linhas' }, g.faltam.map(([a, b]) => {
        const aberta = partidas.find((p) => !p.encerrada_em && [p.time_a, p.time_b].includes(a.id) && [p.time_a, p.time_b].includes(b.id));
        return h('li', {}, h('div', {}, h('b', {}, `${a.nome} x ${b.nome}`),
          aberta ? h('a', { href: `#/partida/${aberta.id}` }, 'Abrir partida')
            : h('button', { type: 'button', 'aria-label': `Criar partida ${a.nome} x ${b.nome}`, onclick: () => criarPartidaCom(c, 1, [a, b], partidas) }, 'Criar partida')));
      }))));
}

function tabelaArtilharia(partidas, fase) {
  const lista = F.artilharia(partidas, fase);
  if (!lista.length) return null;
  return h('section', { className: 'folha' }, h('h2', {}, `Artilharia da ${fase}ª fase`),
    h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'Artilharia' }, h('table', { className: 'tabela' },
      h('thead', {}, h('tr', {}, ['Jogador', 'Gols', 'Assist.', ...(F.MOSTRAR_BL ? ['Pontos BL'] : [])].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, lista.map((j) => h('tr', {}, h('th', { scope: 'row' }, j.nome, h('small', {}, j.time)),
        [j.gols, j.assistencias, ...(F.MOSTRAR_BL ? [j.pontos] : [])].map((n) => h('td', {}, String(n)))))))),
    F.MOSTRAR_BL && h('p', { className: 'ajuda' }, `Pontos BL: ${F.PONTOS_BL.gol} por gol e ${F.PONTOS_BL.assistencia} por assistência. Os 100 da queimada não entram aqui.`));
}

function primeira({ c, mestre, times, partidas, fichas, npcs, contagem }) {
  const grupos = F.grupos(times, partidas, contagem);
  const daFase = times.filter((t) => t.fase === 1);
  const editar = (time, grupo) => {
    const ocupados = new Set(daFase.filter((t) => t.id !== time?.id).flatMap((t) => t.jogadores.map((j) => j.id)));
    dialogoTime({ c, fase: 1, time, grupo, disponiveis: fichas.map(deFicha).filter((j) => !ocupados.has(j.id)) });
  };
  return [
    h('section', { className: 'folha' },
      h('div', { className: 'cabeca' }, h('h2', {}, '1ª fase: grupos'),
        mestre && h('div', { className: 'acoes' },
          grupos.length > 0 && h('button', { type: 'button', onclick: () => editar(null, grupos.at(-1).nome) }, 'Criar time'),
          h('button', { type: 'button', className: 'principal', onclick: () => criarGrupo(c, grupos.length, npcs) }, 'Criar grupo'))),
      h('p', {}, `Todos jogam contra todos no grupo. Vitória vale ${F.PONTOS.vitoria}, empate ${F.PONTOS.empate} e derrota ${F.PONTOS.derrota}. Passam os ${F.CLASSIFICADOS_POR_GRUPO} primeiros e quem tem mais pontos em cada time que caiu.`),
      !grupos.length && h('p', { className: 'vazio' }, mestre ? 'Crie um grupo para a tabela aparecer. Ele já vem com os times V, W, X, Y e Z do anime.' : 'O mestre ainda não montou os grupos.')),
    ...grupos.map((g) => tabelaDoGrupo(g, { mestre, editar, partidas, c, sortearNpcs: npcs.length > 0 && ((grupo) => sortearNoGrupo(c, grupo, npcs, times)) })),
    mestre && daFase.length > 0 && apagarTimes(daFase, partidas),
    tabelaArtilharia(partidas, 1),
  ];
}

function apagarTimes(times, partidas) {
  const livres = times.filter((t) => !partidas.some((p) => p.time_a === t.id || p.time_b === t.id));
  if (!livres.length) return null;
  return h('details', { className: 'folha' }, h('summary', {}, 'Apagar um time que ainda não jogou'),
    h('div', { className: 'acoes' }, livres.map((t) => h('button', {
      type: 'button', className: 'perigo',
      onclick: () => confirmar(`Apagar ${t.nome}?`, 'As fichas dos jogadores continuam. Só o time some.', 'Apagar time', async () => { await banco.apagarTime(t.id); mudou(); }),
    }, t.nome))));
}

/* ---------- 2ª fase ---------- */
function prova({ c, mestre, resultados, elegiveis }) {
  const ordem = F.classificarProva(resultados);
  const editar = (r) => dialogoFormulario(r.nome, {
    botao: 'Salvar resultado',
    enviar: async (d) => {
      // Lê de novo antes de gravar, para não apagar o que outra aba salvou.
      const agora = await banco.lerProva(c.id);
      await banco.salvarProva(c.id, agora.map((x) => (x.id === r.id ? { ...x, gols: Number(d.get('gols')), minuto: Number(d.get('minuto')) } : x)));
      mudou();
    },
  },
  campo('Gols', h('input', { name: 'gols', type: 'number', min: 0, max: F.GOLS_DA_PROVA, required: true, value: r.gols })),
  campo('Minuto em que parou', h('input', { name: 'minuto', type: 'number', min: 0, max: F.MINUTOS_DA_PROVA, required: true, value: r.minuto }), 'Quem chega antes fica na frente.'));
  const incluir = () => {
    const e = escolha(elegiveis.filter((j) => !resultados.some((r) => r.id === j.id)), []);
    dialogoFormulario('Colocar na prova', {
      botao: 'Colocar na prova',
      enviar: async (d) => {
        const novos = e.ler(d);
        if (!novos.length) throw new Error('Escolha pelo menos um jogador.');
        const agora = await banco.lerProva(c.id);
        await banco.salvarProva(c.id, [...agora, ...novos.filter((j) => !agora.some((r) => r.id === j.id)).map((j) => ({ ...j, gols: 0, minuto: F.MINUTOS_DA_PROVA }))]);
        mudou();
      },
    }, ...e.campos);
  };
  return h('section', { className: 'folha' },
    h('div', { className: 'cabeca' }, h('h2', {}, 'Etapa 1: contra o goleiro'),
      mestre && h('button', { type: 'button', onclick: incluir }, 'Colocar jogadores')),
    h('p', {}, `Cada um sozinho contra o Blue Lock Man: ${F.GOLS_DA_PROVA} gols em ${F.MINUTOS_DA_PROVA} minutos. A ordem de chegada vira o ranking.`),
    ordem.length
      ? h('div', { className: 'rolar', tabIndex: 0, role: 'region', 'aria-label': 'Ranking da prova' }, h('table', { className: 'tabela' },
        h('thead', {}, h('tr', {}, ['Jogador', 'Gols', 'Minuto'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ordem.map((r, i) => h('tr', { className: r.passou ? 'passa' : 'fora' },
          h('th', { scope: 'row' }, h('span', { className: 'posicao' }, r.passou ? `${i + 1}º ` : ''),
            mestre ? h('button', { type: 'button', className: 'discreto', 'aria-label': `Resultado de ${r.nome}`, onclick: () => editar(r) }, r.nome) : r.nome,
            mestre && h('button', {
              type: 'button', className: 'discreto tirar', 'aria-label': `Tirar ${r.nome} da prova`,
              onclick: () => confirmar(`Tirar ${r.nome} da prova?`, 'O resultado dele some do ranking.', 'Tirar', async () => {
                await banco.salvarProva(c.id, (await banco.lerProva(c.id)).filter((x) => x.id !== r.id)); mudou();
              }),
            }, 'Tirar')),
          h('td', {}, String(r.gols)), h('td', {}, String(r.minuto)))))))
      : h('p', { className: 'vazio' }, 'Ninguém na prova ainda.'));
}

function segunda({ c, mestre, times, partidas, fichas, npcs, resultados }) {
  const { times: atuais, eliminados } = F.segundaFase(times, partidas);
  const ocupados = new Set(atuais.flatMap((t) => t.jogadores.map((j) => j.id)));
  // Fichas da campanha, personagens da 1ª fase e quem fez a prova.
  const elegiveis = [...new Map([...times.filter((t) => t.fase === 1).flatMap((t) => t.jogadores), ...resultados.map(({ gols, minuto, ...j }) => j), ...fichas.map(deFicha)].map((j) => [j.id, j])).values()];
  const editar = (time) => {
    const travado = Boolean(time) && partidas.some((p) => p.time_a === time.id || p.time_b === time.id);
    const original = time && times.find((t) => t.id === time.id);
    const deles = new Set(original?.jogadores.map((j) => j.id));
    dialogoTime({ c, fase: 2, time: original, travado, disponiveis: elegiveis.filter((j) => !ocupados.has(j.id) || deles.has(j.id)) });
  };
  const etapas = [2, 3, 4, F.TAMANHO_FINAL];
  return [
    prova({ c, mestre, resultados, elegiveis }),
    h('section', { className: 'folha' },
      h('div', { className: 'cabeca' }, h('h2', {}, 'Batalha de rivais'),
        mestre && h('div', { className: 'acoes' },
          npcs.length > 0 && h('button', {
            type: 'button',
            onclick: () => {
              const livres = npcs.filter((f) => !ocupados.has(f.id));
              if (livres.length < 4) { avisar('Faltam NPCs livres. São precisos pelo menos 4 para formar 2 times.'); return; }
              sortearTimes(c, livres, new Set(eliminados.map((j) => j.id)), times.filter((t) => t.fase === 2));
            },
          }, 'Sortear times de NPCs'),
          h('button', { type: 'button', className: 'principal', onclick: () => editar(null) }, 'Criar time'))),
      h('p', {}, `Quem fizer ${F.GOLS_PARA_VENCER} gols primeiro vence e leva um jogador do rival. O time cresce até ${F.TAMANHO_FINAL} e passa. Quem perde encolhe, e o que sobrar sozinho depois do 2 contra 2 está fora.`),
      h('ol', { className: 'etapas' }, etapas.map((n) => {
        const aqui = atuais.filter((t) => (n === F.TAMANHO_FINAL ? t.passou : t.jogadores.length === n));
        return h('li', { className: n === F.TAMANHO_FINAL ? 'final' : '' }, h('h3', {}, F.nomeDaEtapa(n)),
          aqui.length ? aqui.map((t) => h('div', { className: 'time' },
            mestre ? h('button', { type: 'button', className: 'discreto', 'aria-label': `Editar ${t.nome}`, onclick: () => editar(t) }, t.nome) : h('b', {}, t.nome),
            h('ul', {}, t.jogadores.map((j) => h('li', {}, `${camisaDe(j)}${j.nome}`)))))
            : h('p', { className: 'vazio' }, 'Nenhum time'));
      })),
      eliminados.length > 0 && h('p', {}, h('b', {}, 'Eliminados: '), `${nomes(eliminados)}.`),
      mestre && eliminados.length > 0 && h('p', { className: 'ajuda' }, 'Para dar uma segunda chance, como o Wild Card do anime, ponha a pessoa num time novo.')),
    partidas.some((p) => p.fase === 2 && p.encerrada_em) && arteDaClassificacao(c, times, partidas),
    mestre && apagarTimes(times.filter((t) => t.fase === 2), partidas),
    tabelaArtilharia(partidas, 2),
  ];
}

export async function abaTabelas(c, mestre) {
  let fase;
  const tabelas = await viva(async () => {
    const [times, partidas, resultados, fichas, contagem] = await Promise.all([
      banco.listarTimes(c.id), banco.listarPartidas(c.id), banco.lerProva(c.id), mestre ? banco.fichasDaCampanha(c.id) : [],
      mestre ? lerContagem(c.id).then((m) => [...m.values()]) : null,
    ]);
    fase ??= times.some((t) => t.fase === 2) || resultados.length ? 2 : 1;
    const npcs = fichas.filter((f) => f.dono_id === c.mestre_id);
    return (fase === 1 ? primeira : segunda)({ c, mestre, times, partidas, resultados, fichas, npcs, contagem });
  });
  return [
    h('fieldset', { className: 'opcoes' }, h('legend', {}, 'Fase'), [1, 2].map((n) => h('label', { className: 'escolha' },
      h('input', { type: 'radio', name: 'fase', value: n, checked: fase === n, onchange: () => { fase = n; mudou(); } }), `${n}ª fase`))),
    tabelas,
  ];
}
