// Aba Partidas e a tela de uma partida: criar, marcar gols, encerrar e gerar a arte.
import { h, campo, avisar, confirmar, abrirDialogo, dialogoFormulario, trocarTexto } from '../dom.js';
import * as banco from '../banco.js';
import { clicando, mudou, seMudou, trocarNos, viva } from '../vivo.js';
import * as F from '../fases.js';
import { mostrar } from '../app.js';
import { contadores, lerContagem } from './contagem.js';
import { arteDoResultado, arteDaRodada, arteDosTimes } from './arte.js';

const nomeCom = (j) => (j.numero == null ? j.nome : `${j.numero} ${j.nome}`);
const LADOS = ['a', 'b'];
const outro = (lado) => (lado === 'a' ? 'b' : 'a');

/* ---------- marcar gol ---------- */
// Abre a janela da assistência, ou a do gol contra e sem autor. gravarGol recebe só o gol novo: outro pode ter entrado com a janela aberta.
export function marcarGol(p, lado, autor, gravarGol) {
  const colegas = p.dados[lado].jogadores.filter((j) => j.id !== autor?.id);
  const erro = h('p', { className: 'erro', role: 'alert' });
  const salvar = async (gol) => {
    const botoes = [...d.querySelectorAll('button')];
    botoes.forEach((bt) => { bt.disabled = true; });
    try {
      await gravarGol({ lado, autor: null, assistencia: null, ...gol });
      d.close();
    } catch (x) { erro.textContent = x.message; botoes.forEach((bt) => { bt.disabled = false; }); }
  };
  const opcao = (texto, gol, className = '') => h('button', { type: 'button', className, onclick: () => salvar(gol) }, texto);
  const d = abrirDialogo(autor
    ? [h('h2', {}, `Gol de ${autor.nome}`), h('p', {}, 'Quem deu a assistência?'), erro,
      h('div', { className: 'acoes' }, opcao('Ninguém', { autor: autor.id }, 'principal'), colegas.map((j) => opcao(nomeCom(j), { autor: autor.id, assistencia: j.id }))),
      h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar')]
    : [h('h2', {}, `Outro gol do ${p.dados[lado].nome}`), erro,
      h('div', { className: 'acoes' }, opcao('Gol sem autor', {}),
        p.dados[outro(lado)].jogadores.map((j) => opcao(`Contra, de ${j.nome}`, { autor: j.id, contra: true }))),
      h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar')]);
}

/* ---------- criar ---------- */
// Os times já vêm com o elenco do momento; aqui se marca quem entra em campo.
export function criarPartidaCom(c, fase, [a, b], partidas) {
  const aberta = partidas.find((p) => !p.encerrada_em && [p.time_a, p.time_b].some((id) => id === a.id || id === b.id));
  if (fase === 2 && aberta) { avisar('Um desses times já está numa partida aberta. Encerre ela antes.'); return; }
  const lista = (t, lado) => h('fieldset', { className: 'opcoes' }, h('legend', {}, t.nome),
    t.jogadores.length
      ? t.jogadores.map((j) => h('label', { className: 'escolha' }, h('input', { type: 'checkbox', name: lado, value: j.id, checked: true, disabled: fase === 2 }), nomeCom(j)))
      : h('p', { className: 'ajuda' }, 'Sem jogadores. Os gols entram sem autor, ou coloque o elenco antes, na aba Classificação.'));
  dialogoFormulario('Quem joga?', {
    botao: 'Começar partida',
    enviar: async (d) => {
      const emCampo = (t, lado) => ({ nome: t.nome, jogadores: fase === 2 ? t.jogadores : t.jogadores.filter((j) => d.getAll(lado).includes(j.id)) });
      const id = await banco.criarPartida({
        campanha_id: c.id, fase, time_a: a.id, time_b: b.id,
        dados: { a: emCampo(a, 'a'), b: emCampo(b, 'b'), gols: [], roubado: null },
      });
      location.hash = `#/partida/${id}`;
    },
  }, lista(a, 'a'), lista(b, 'b'));
}

function escolherTimes(c, times, partidas) {
  const segunda = F.segundaFase(times, partidas).times.filter((t) => !t.passou);
  const opcoes = (fase) => (fase === 1 ? times.filter((t) => t.fase === 1) : segunda);
  const seletor = (rotulo) => h('select', { required: true, 'aria-label': rotulo });
  const [a, b] = [seletor('Time'), seletor('Rival')];
  const encher = (sel, lista) => sel.replaceChildren(h('option', { value: '' }, 'Escolha'), ...lista.map((t) => h('option', { value: t.id }, t.fase === 1 ? `${t.nome} (${t.grupo})` : `${t.nome} (${t.jogadores.length} jogadores)`)));
  // O rival é do mesmo grupo, ou tem o mesmo tamanho na 2ª fase.
  const rivais = () => {
    const lista = opcoes(Number(fase.value));
    const t = lista.find((x) => x.id === a.value);
    encher(b, t ? lista.filter((x) => x !== t && (t.fase === 1 ? x.grupo === t.grupo : x.jogadores.length === t.jogadores.length)) : []);
  };
  const fase = h('select', { onchange: () => { encher(a, opcoes(Number(fase.value))); rivais(); } },
    [1, 2].map((n) => h('option', { value: n, selected: n === (segunda.length ? 2 : 1) }, `${n}ª fase`)));
  a.addEventListener('change', rivais);
  encher(a, opcoes(Number(fase.value)));
  rivais();
  dialogoFormulario('Criar partida', {
    botao: 'Escolher jogadores',
    enviar: async () => {
      const lista = opcoes(Number(fase.value));
      criarPartidaCom(c, Number(fase.value), [a, b].map((s) => lista.find((t) => t.id === s.value)), partidas);
    },
  }, campo('Fase', fase), campo('Time', a), campo('Rival', b, 'Na 1ª fase, um time do mesmo grupo. Na 2ª, um time com o mesmo número de jogadores.'));
}

/* ---------- lista ---------- */
function cartaoPartida(p, situacao) {
  const [a, b] = F.placar(p.dados);
  return h('li', {}, h('a', { href: `#/partida/${p.id}`, className: 'jogo' },
    h('span', {}, p.dados.a.nome), h('b', { className: 'gols' }, `${a} x ${b}`), h('span', {}, p.dados.b.nome),
    h('small', {}, situacao ?? `${p.fase}ª fase${p.fase === 2 ? `, ${F.nomeDaEtapa(p.dados.a.jogadores.length)}` : ''}`)));
}

const criarRodada = (c, i, { jogos }) => {
  const faltam = jogos.filter((j) => !j.partida);
  const vazios = [...new Set(faltam.flatMap((j) => [j.a, j.b]).filter((t) => !t.jogadores.length).map((t) => t.nome))];
  dialogoFormulario(`Criar os jogos da rodada ${i + 1}?`, {
    botao: 'Criar jogos',
    enviar: async () => {
      const time = (t) => ({ nome: t.nome, jogadores: t.jogadores });
      await banco.criarPartidas(faltam.map(({ a, b }) => ({
        campanha_id: c.id, fase: 1, time_a: a.id, time_b: b.id, dados: { a: time(a), b: time(b), gols: [], roubado: null },
      })));
      mudou();
    },
  },
  h('p', {}, `${faltam.map((j) => `${j.a.nome} x ${j.b.nome}`).join(', ')}.`),
  h('p', { className: 'ajuda' }, 'Cada time entra com o elenco inteiro que tem agora. Para escolher quem joga, crie a partida sozinha.'),
  vazios.length > 0 && h('p', { className: 'alerta' }, `Sem jogadores: ${vazios.join(', ')}. Coloque o elenco antes, na aba Classificação.`));
};

// Todos os jogos de um grupo da 1ª fase, rodada por rodada.
function jogosDoGrupo(c, mestre, g, partidas) {
  const lista = F.calendario(g.times, partidas);
  if (!lista.length) return null;
  const todos = lista.flatMap((r) => r.jogos);
  const feitos = todos.filter((j) => j.partida?.encerrada_em).length;
  const atual = lista.findIndex((r) => !r.feita);
  const jogo = ({ a, b, partida }) => (partida ? cartaoPartida(partida, partida.encerrada_em ? 'Encerrada' : 'Em andamento')
    : h('li', {}, h('div', { className: 'jogo' }, h('span', {}, a.nome), h('b', { className: 'gols' }, 'x'), h('span', {}, b.nome),
      mestre ? h('button', { type: 'button', 'aria-label': `Criar partida ${a.nome} x ${b.nome}`, onclick: () => criarPartidaCom(c, 1, [a, b], partidas) }, 'Criar partida')
        : h('small', {}, 'A jogar'))));
  return h('section', { className: 'folha' },
    h('div', { className: 'cabeca' }, h('h2', {}, `Jogos do ${g.nome}`), h('span', { className: 'ajuda' }, `${feitos} de ${todos.length} feitos`)),
    h('p', { className: 'ajuda' }, `Todos se enfrentam uma vez, em ${lista.length} ${lista.length === 1 ? 'rodada' : 'rodadas'}. A ordem foi sorteada.`),
    h('div', { className: 'rodadas' }, lista.map((r, i) => h('section', { className: i === atual ? 'atual' : '' },
      h('h3', {}, `Rodada ${i + 1}`, r.feita ? ', feita' : ''),
      h('ul', { className: 'jogos' }, r.jogos.map(jogo)),
      r.folga && h('p', { className: 'ajuda' }, `Folga: ${r.folga.nome}`),
      mestre && i === atual && r.jogos.some((j) => !j.partida) && h('button', { type: 'button', className: 'principal', onclick: () => criarRodada(c, i, r) }, `Criar jogos da rodada ${i + 1}`)))));
}

export const abaPartidas = (c, mestre) => viva(async () => {
  const [times, partidas] = await Promise.all([banco.listarTimes(c.id), banco.listarPartidas(c.id)]);
  const abertas = partidas.filter((p) => !p.encerrada_em);
  const feitas = partidas.filter((p) => p.encerrada_em).sort((x, y) => Date.parse(y.encerrada_em) - Date.parse(x.encerrada_em));
  const bloco = (titulo, lista, vazio, botao) => h('section', { className: 'folha' },
    h('div', { className: 'cabeca' }, h('h2', {}, titulo), botao),
    lista.length ? h('ul', { className: 'jogos' }, lista.map((p) => cartaoPartida(p))) : h('p', { className: 'vazio' }, vazio));
  const semTimes = times.length < 2;
  return [
    bloco('Em andamento', abertas,
      mestre && semTimes ? 'Primeiro monte os times na aba Classificação. Depois a partida é criada aqui.' : 'Nenhuma partida rolando agora.',
      mestre && !semTimes && h('button', { type: 'button', className: 'principal', onclick: () => escolherTimes(c, times, partidas) }, 'Criar partida')),
    abertas.length > 0 && arteDosTimes(abertas),
    ...F.grupos(times, partidas).map((g) => jogosDoGrupo(c, mestre, g, partidas)),
    feitas.length > 0 && bloco('Encerradas', feitas, ''),
  ];
});

/* ---------- uma partida ---------- */
export async function telaPartida(id) {
  let p = await banco.lerPartida(id);
  if (!p) throw new Error('Esta partida não existe mais ou você não participa da campanha dela.');
  const c = await banco.lerCampanha(p.campanha_id);
  const marca = await banco.novidades(c.id);
  p = await banco.lerPartida(id) ?? p;
  const mestre = c.mestre_id === banco.quemSou().id;
  // Chutes, dribles e roubos: o jogador nem recebe esses números.
  let contagem = mestre && await lerContagem(c.id);
  const voltar = `#/campanha/${c.id}/partidas`;
  const caixa = h('div', { className: 'viva' });
  const situacao = h('p', {});
  const levou = h('p', { role: 'status' });
  const [golsA, golsB] = [h('b', {}), h('b', {})];
  const numeros = h('h1', { className: 'numeros' }, h('span', {}, p.dados.a.nome), golsA, h('i', {}, 'x'), golsB, h('span', {}, p.dados.b.nome));
  const encerrarBt = h('button', { type: 'button', className: 'principal', onclick: () => encerrar() }, 'Encerrar partida');

  const gravar = async (dados, resto = {}) => {
    p = await banco.salvarPartida(p, { dados: { ...p.dados, ...dados }, ...resto });
    desenhar();
  };
  const jogador = (jid) => LADOS.flatMap((l) => p.dados[l].jogadores).find((j) => j.id === jid);

  /* gols */
  const novoGol = (lado, autor) => marcarGol(p, lado, autor, (gol) => gravar({ gols: [...p.dados.gols, gol] }));

  const textoDoGol = (g) => {
    if (g.contra) return `${jogador(g.autor)?.nome} (contra)`;
    return [jogador(g.autor)?.nome ?? 'Gol sem autor', g.assistencia && `assistência de ${jogador(g.assistencia)?.nome}`].filter(Boolean).join(', ');
  };

  function time(lado) {
    const t = p.dados[lado];
    const marca = (j, campo) => p.dados.gols.filter((g) => g[campo] === j.id && !g.contra).length;
    return h('section', { className: 'folha' }, h('h2', {}, t.nome),
      h('ul', { className: 'escalacao' }, t.jogadores.map((j) => {
        const [gols, passes] = [marca(j, 'autor'), marca(j, 'assistencia')];
        return h('li', {}, h('span', {}, h('b', {}, nomeCom(j)),
          (gols > 0 || passes > 0) && h('small', {}, [gols && `${gols} ${gols === 1 ? 'gol' : 'gols'}`, passes && `${passes} ${passes === 1 ? 'assistência' : 'assistências'}`].filter(Boolean).join(', '))),
        mestre && h('span', { className: 'contar' },
          !p.encerrada_em && h('button', { type: 'button', 'aria-label': `Gol de ${j.nome}`, onclick: () => novoGol(lado, j) }, 'Gol'),
          contadores(p, j, contagem, () => {})));
      })),
      !t.jogadores.length && h('p', { className: 'vazio' }, 'Sem jogadores marcados.'),
      mestre && t.jogadores.length > 0 && h('p', { className: 'ajuda' }, 'Interceptar passe e bloquear chute contam como roubo. Chute sem gol só dá XP. Só você vê estes números; a soma está no Escudo do mestre.'),
      mestre && !p.encerrada_em && h('button', { type: 'button', className: 'discreto solto', 'aria-label': `Outro gol do ${t.nome}`, onclick: () => novoGol(lado, null) }, 'Gol contra ou sem autor'));
  }

  /* encerrar */
  function encerrar() {
    const ganhou = F.vencedor(p.dados);
    if (p.fase === 2 && !ganhou) { avisar('Na 2ª fase não há empate. Marque o gol que decidiu antes de encerrar.'); return; }
    const [a, b] = F.placar(p.dados);
    const lider = Math.max(a, b);
    dialogoFormulario('Encerrar partida', {
      botao: 'Encerrar e criar a arte',
      enviar: async (d) => {
        if (F.placar(p.dados).join() !== `${a},${b}`) throw new Error('O placar mudou com esta janela aberta. Cancele e confira antes de encerrar.');
        await gravar({ roubado: d.get('roubado') || null }, { encerrada_em: new Date().toISOString() });
      },
    },
    h('p', {}, `${p.dados.a.nome} ${a} x ${b} ${p.dados.b.nome}`),
    p.fase === 2 && lider < F.GOLS_PARA_VENCER && h('p', { className: 'alerta' }, `Ninguém chegou a ${F.GOLS_PARA_VENCER} gols, que é a regra da 2ª fase. Dá para encerrar mesmo assim.`),
    p.fase === 2 && h('fieldset', { className: 'opcoes' }, h('legend', {}, `Quem o ${p.dados[ganhou].nome} leva?`),
      p.dados[outro(ganhou)].jogadores.map((j) => h('label', { className: 'escolha' }, h('input', { type: 'radio', name: 'roubado', value: j.id, required: true }), nomeCom(j)))));
  }

  const reabrir = async () => {
    const depois = F.temPartidaDepois(p, await banco.listarPartidas(c.id));
    if (depois) { avisar('Um desses times já jogou depois. Apague a partida mais nova antes de reabrir esta.'); return; }
    confirmar('Reabrir a partida?', 'O resultado sai da tabela até você encerrar de novo.', 'Reabrir', () => gravar({ roubado: null }, { encerrada_em: null }));
  };
  const apagar = async () => {
    if (F.temPartidaDepois(p, await banco.listarPartidas(c.id))) { avisar('Um desses times já jogou depois. Apague a partida mais nova antes desta.'); return; }
    confirmar('Apagar a partida?', 'O placar e os gols somem da tabela e não voltam.', 'Apagar partida', async () => { await banco.apagarPartida(id); location.hash = voltar; });
  };

  function desenhar() {
    const [a, b] = F.placar(p.dados);
    const roubado = p.dados.roubado && jogador(p.dados.roubado);
    const ganhou = F.vencedor(p.dados);
    // O alto da tela continua o mesmo elemento: assim o número que mudou se mexe.
    situacao.textContent = `${p.fase}ª fase${p.fase === 2 ? `, ${F.nomeDaEtapa(p.dados.a.jogadores.length)}` : ''}. ${p.encerrada_em ? 'Encerrada' : 'Em andamento'}.`;
    numeros.setAttribute('aria-label', `${p.dados.a.nome} ${a}, ${p.dados.b.nome} ${b}`);
    trocarTexto(golsA, a);
    trocarTexto(golsB, b);
    levou.textContent = roubado ? `${p.dados[ganhou].nome} levou ${roubado.nome}.` : '';
    encerrarBt.hidden = !mestre || Boolean(p.encerrada_em);
    trocarNos(caixa, [
      p.encerrada_em && arteDoResultado(p),
      p.encerrada_em && p.fase === 2 && arteDaRodada(p, c),
      h('div', { className: 'dois-times' }, LADOS.map(time)),
      p.dados.gols.length > 0 && h('section', { className: 'folha' }, h('h2', {}, 'Gols'),
        h('ol', { className: 'linhas' }, p.dados.gols.map((g, i) => {
          const [ga, gb] = F.placar({ gols: p.dados.gols.slice(0, i + 1) });
          return h('li', {}, h('div', {}, h('span', {}, h('b', {}, `${ga} x ${gb} `), `${textoDoGol(g)}, ${p.dados[g.lado].nome}`),
            mestre && !p.encerrada_em && h('button', {
              type: 'button', className: 'discreto', 'aria-label': `Tirar o gol ${i + 1}`,
              onclick: () => gravar({ gols: p.dados.gols.filter((_, k) => k !== i) }).catch((x) => avisar(x.message)),
            }, 'Tirar')));
        }))),
      h('div', { className: 'acoes' }, h('a', { className: 'botao', href: voltar }, 'Voltar às partidas'),
        mestre && p.encerrada_em && h('button', { type: 'button', onclick: () => reabrir().catch((x) => avisar(x.message)) }, 'Reabrir partida'),
        mestre && h('button', { type: 'button', className: 'perigo', onclick: () => apagar().catch((x) => avisar(x.message)) }, 'Apagar partida')),
    ].filter(Boolean));
  }
  desenhar();
  const olhar = seMudou(marca, () => banco.novidades(c.id), async () => {
    const antes = p;
    const [nova, contados] = await Promise.all([banco.lerPartida(id), mestre && lerContagem(c.id)]);
    if (!nova) { mostrar(); return true; }
    if (clicando() || p !== antes) return false;
    [p, contagem] = [nova, contados];
    desenhar();
    return true;
  });
  return { titulo: `${p.dados.a.nome} x ${p.dados.b.nome}`, olhar, conteudo: [h('section', { className: 'heroi marcador' }, situacao, numeros, levou, encerrarBt), caixa] };
}
