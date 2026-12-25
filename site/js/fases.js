// Regras das duas seleções do Blue Lock. Só contas: nada aqui fala com o banco nem com a tela.
export const PONTOS = { vitoria: 3, empate: 1, derrota: 0 };
export const CLASSIFICADOS_POR_GRUPO = 2; // dos outros times, só quem tem mais pontos segue
// Pontos de cada jogador, que só o mestre vê. Em driblesPorPonto, quantos dribles fazem 1 ponto.
export const PONTOS_DO_JOGADOR = { gol: 2, assistencia: 1, roubo: 1, driblesPorPonto: 2 };
// A pessoa pediu para deixar os pontos BL de fora por enquanto. Com true, voltam à artilharia e à arte.
export const MOSTRAR_BL = false;
export const PONTOS_BL = { gol: 300, assistencia: 150 };
export const TIMES_DO_GRUPO = ['Time V', 'Time W', 'Time X', 'Time Y', 'Time Z'];

export const GOLS_DA_PROVA = 100;
export const MINUTOS_DA_PROVA = 90;
export const TAMANHO_INICIAL = 3; // trios depois da prova
export const TAMANHO_FINAL = 5; // quem chega aqui passou da 2ª fase
export const GOLS_PARA_VENCER = 5; // só na 2ª fase; na 1ª o mestre decide quando acaba

export const placar = (dados) => ['a', 'b'].map((lado) => (dados.gols ?? []).filter((g) => g.lado === lado).length);
// 'a', 'b' ou nulo no empate
export function vencedor(dados) {
  const [a, b] = placar(dados);
  return a === b ? null : a > b ? 'a' : 'b';
}
const encerradas = (partidas, fase) => partidas.filter((p) => p.fase === fase && p.encerrada_em)
  .sort((x, y) => Date.parse(x.encerrada_em) - Date.parse(y.encerrada_em));

/* ---------- artilharia ---------- */
export function artilharia(partidas, fase) {
  const lista = new Map();
  for (const p of encerradas(partidas, fase)) {
    const quem = new Map(['a', 'b'].flatMap((lado) => p.dados[lado].jogadores.map((j) => [j.id, { ...j, time: p.dados[lado].nome, timeId: p[`time_${lado}`] }])));
    const somar = (id, campo) => {
      if (!quem.has(id)) return;
      const linha = lista.get(id) ?? { gols: 0, assistencias: 0 };
      lista.set(id, { ...linha, ...quem.get(id), [campo]: linha[campo] + 1 });
    };
    for (const g of p.dados.gols) {
      if (g.contra) continue; // gol contra vale no placar, não para o jogador
      somar(g.autor, 'gols');
      somar(g.assistencia, 'assistencias');
    }
  }
  return [...lista.values()]
    .map((j) => ({ ...j, pontos: j.gols * PONTOS_BL.gol + j.assistencias * PONTOS_BL.assistencia }))
    .sort((x, y) => y.gols - x.gols || y.assistencias - x.assistencias || x.nome.localeCompare(y.nome));
}

/* ---------- pontos por jogador ---------- */
// contagens: [{ partida_id, jogador_id, dribles, roubos }]. Vale também a partida que ainda está rolando.
// Os dribles somam na fase inteira antes de virar ponto, então o que sobra numa partida conta na outra.
export function pontuacao(partidas, contagens, fase) {
  const lista = new Map();
  const daFase = partidas.filter((p) => p.fase === fase).sort((x, y) => Date.parse(x.criada_em) - Date.parse(y.criada_em));
  for (const p of daFase) {
    for (const lado of ['a', 'b']) {
      for (const j of p.dados[lado]?.jogadores ?? []) {
        const l = lista.get(j.id) ?? { gols: 0, assistencias: 0, dribles: 0, roubos: 0 };
        const conta = contagens.find((c) => c.partida_id === p.id && c.jogador_id === j.id);
        const gols = p.dados.gols.filter((g) => !g.contra);
        lista.set(j.id, {
          id: j.id, nome: j.nome, numero: j.numero, time: p.dados[lado].nome, timeId: p[`time_${lado}`],
          gols: l.gols + gols.filter((g) => g.autor === j.id).length,
          assistencias: l.assistencias + gols.filter((g) => g.assistencia === j.id).length,
          dribles: l.dribles + (conta?.dribles ?? 0), roubos: l.roubos + (conta?.roubos ?? 0),
        });
      }
    }
  }
  const V = PONTOS_DO_JOGADOR;
  return [...lista.values()]
    .filter((j) => j.gols || j.assistencias || j.dribles || j.roubos)
    .map((j) => ({ ...j, pontos: j.gols * V.gol + j.assistencias * V.assistencia + j.roubos * V.roubo + Math.floor(j.dribles / V.driblesPorPonto) }))
    .sort((x, y) => y.pontos - x.pontos || y.gols - x.gols || x.nome.localeCompare(y.nome));
}
// Recebe o time já em ordem. Mais de um: empate em pontos e gols, e o mestre decide.
export const melhoresDoTime = (jogadores) => jogadores.filter((j) => j.pontos > 0 && j.pontos === jogadores[0].pontos && j.gols === jogadores[0].gols);

/* ---------- 1ª fase: todos contra todos no grupo ---------- */
const desempate = (x, y) => y.pontos - x.pontos || y.saldo - x.saldo || y.pro - x.pro;

// Conta só os jogos entre os times da lista, e já devolve em ordem.
function somarJogos(times, jogos) {
  const linhas = new Map(times.map((time) => [time.id, { time, pontos: 0, jogos: 0, vitorias: 0, empates: 0, derrotas: 0, pro: 0, contra: 0, saldo: 0 }]));
  const jogados = new Map();
  for (const p of jogos) {
    if (!linhas.has(p.time_a) || !linhas.has(p.time_b)) continue;
    const [a, b] = placar(p.dados);
    jogados.set(`${p.time_a} ${p.time_b}`, [a, b]).set(`${p.time_b} ${p.time_a}`, [b, a]); // visto de cada lado
    for (const [id, pro, contra] of [[p.time_a, a, b], [p.time_b, b, a]]) {
      const l = linhas.get(id);
      l.ultimo = pro > contra ? 'vitoria' : pro < contra ? 'derrota' : 'empate';
      l.jogos++; l[`${l.ultimo}s`]++; l.pontos += PONTOS[l.ultimo];
      l.pro += pro; l.contra += contra; l.saldo += pro - contra;
    }
  }
  const ordem = [...linhas.values()].sort((x, y) => desempate(x, y) || x.time.nome.localeCompare(y.time.nome));
  return { linhas: ordem, jogados };
}

// Sem as contagens (a tela do jogador), a lista de melhores fica vazia.
export function grupos(times, partidas, contagens = null) {
  const jogos = encerradas(partidas, 1);
  const pontos = contagens ? pontuacao(partidas, contagens, 1) : [];
  const nomes = [...new Set(times.filter((t) => t.fase === 1).map((t) => t.grupo))].sort((x, y) => x.localeCompare(y, 'pt-BR', { numeric: true }));
  return nomes.map((nome) => {
    const doGrupo = times.filter((t) => t.fase === 1 && t.grupo === nome);
    const { linhas, jogados } = somarJogos(doGrupo, jogos);
    const faltam = doGrupo.flatMap((a, i) => doGrupo.slice(i + 1).map((b) => [a, b]))
      .filter(([a, b]) => !jogados.has(`${a.id} ${b.id}`));
    const ordem = linhas;
    const corte = CLASSIFICADOS_POR_GRUPO;
    ordem.forEach((l, i) => {
      l.passa = i < corte;
      l.melhores = melhoresDoTime(pontos.filter((j) => j.timeId === l.time.id));
    });
    const empateNoCorte = ordem.length > corte && ordem[corte].jogos > 0 && desempate(ordem[corte - 1], ordem[corte]) === 0;
    return { nome, times: doGrupo, jogados, linhas: ordem, faltam, empateNoCorte };
  });
}

// Todos contra todos, um jogo por dupla, em rodadas em que cada time joga uma vez só.
// Com número ímpar, um folga por rodada. A ordem é a dos ids, que o banco cria ao acaso:
// vale como sorteio e não muda ao recarregar, sem guardar nada.
export function rodadas(times) {
  const roda = [...times].sort((x, y) => (x.id < y.id ? -1 : 1));
  if (roda.length < 2) return [];
  if (roda.length % 2) roda.push(null);
  return roda.slice(1).map(() => {
    const pares = roda.slice(0, roda.length / 2).map((t, i) => [t, roda[roda.length - 1 - i]]);
    roda.splice(1, 0, roda.pop()); // o primeiro fica parado e os outros giram
    return { jogos: pares.filter(([a, b]) => a && b), folga: pares.find(([a, b]) => !a || !b)?.find(Boolean) ?? null };
  });
}

// As mesmas rodadas com a partida que já existe de cada dupla, seja qual for a ordem em que jogaram.
export function calendario(times, partidas) {
  return rodadas(times).map(({ jogos, folga }) => {
    const comPartida = jogos.map(([a, b]) => {
      const delas = partidas.filter((p) => p.fase === 1 && [p.time_a, p.time_b].includes(a.id) && [p.time_a, p.time_b].includes(b.id));
      return { a, b, partida: delas.find((p) => !p.encerrada_em) ?? delas.at(-1) ?? null };
    });
    return { jogos: comPartida, folga, feita: comPartida.every((j) => j.partida?.encerrada_em) };
  });
}

/* ---------- 2ª fase ---------- */
// Etapa 1: quem fez os gols passa, e a ordem é o tempo que levou.
export function classificarProva(resultados) {
  const passou = (r) => r.gols >= GOLS_DA_PROVA && r.minuto <= MINUTOS_DA_PROVA;
  return resultados.map((r) => ({ ...r, passou: passou(r) }))
    .sort((x, y) => y.passou - x.passou || (x.passou ? x.minuto - y.minuto : y.gols - x.gols) || x.nome.localeCompare(y.nome));
}

// Refaz os elencos partida por partida: quem vence leva um jogador do outro time.
export function segundaFase(times, partidas) {
  const atual = new Map(times.filter((t) => t.fase === 2).map((t) => [t.id, { ...t, jogadores: [...t.jogadores] }]));
  const eliminados = [];
  for (const p of encerradas(partidas, 2)) {
    const lado = vencedor(p.dados);
    const [ganhou, perdeu] = (lado === 'a' ? [p.time_a, p.time_b] : [p.time_b, p.time_a]).map((id) => atual.get(id));
    const i = lado && perdeu ? perdeu.jogadores.findIndex((j) => j.id === p.dados.roubado) : -1;
    if (i < 0) continue;
    ganhou.jogadores.push(...perdeu.jogadores.splice(i, 1));
    // Perder o 2x2 deixa uma pessoa sozinha: ela está fora do Blue Lock.
    if (perdeu.jogadores.length === 1) eliminados.push({ ...perdeu.jogadores.pop(), time: perdeu.nome });
  }
  const lista = [...atual.values()];
  const emTime = new Set(lista.flatMap((t) => t.jogadores.map((j) => j.id)));
  return {
    times: lista.filter((t) => t.jogadores.length).map((t) => ({ ...t, passou: t.jogadores.length >= TAMANHO_FINAL })),
    // Quem voltou para outro time pela repescagem (Wild Card) não conta mais como eliminado.
    eliminados: eliminados.filter((j) => !emTime.has(j.id)),
  };
}

// A classificação da arte: todos os times da fase, até a partida pedida (ou até agora).
export function classificacao(times, partidas, ate = null) {
  const jogos = encerradas(partidas, 2).filter((p) => !ate || Date.parse(p.encerrada_em) <= Date.parse(ate));
  return { linhas: somarJogos(times.filter((t) => t.fase === 2), jogos).linhas, rodada: jogos.length };
}

export const nomeDaEtapa = (tamanho) => (tamanho >= TAMANHO_FINAL ? 'Classificado' : `${tamanho} contra ${tamanho}`);

// Reabrir ou apagar um resultado antigo da 2ª fase bagunçaria os elencos das partidas seguintes.
export const temPartidaDepois = (partida, partidas) => partida.fase === 2 && partidas.some((p) => p.id !== partida.id
  && Date.parse(p.criada_em) > Date.parse(partida.encerrada_em ?? partida.criada_em)
  && [p.time_a, p.time_b].some((id) => id === partida.time_a || id === partida.time_b));

/* ---------- sorteio dos NPCs ---------- */
export const POSICOES = ['Defensor', 'Meio-campista', 'Atacante'];

// Espalha as pessoas pelos times. Cada uma vai para o time com menos gente e, no empate, para o que
// tem menos da posição dela. Assim ninguém fica com todos os defensores nem com jogadores a mais.
// pessoas: [{ id, posicao }]; times: um [{ posicao }] por time, com quem já está nele. Devolve id -> número do time.
export function sortear(pessoas, times, acaso = Math.random) {
  const embaralhar = (lista) => {
    const l = [...lista];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(acaso() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    return l;
  };
  const elencos = times.map((t) => [...t]);
  const destino = new Map();
  for (const posicao of POSICOES) {
    for (const pessoa of embaralhar(pessoas.filter((p) => p.posicao === posicao))) {
      const daPosicao = (t) => elencos[t].filter((x) => x.posicao === posicao).length;
      const [vai] = embaralhar(elencos.keys()).sort((a, b) => elencos[a].length - elencos[b].length || daPosicao(a) - daPosicao(b));
      elencos[vai].push(pessoa);
      destino.set(pessoa.id, vai);
    }
  }
  return destino;
}
