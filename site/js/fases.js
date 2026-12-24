// Regras das duas seleções do Blue Lock. Só contas: nada aqui fala com o banco nem com a tela.
export const PONTOS = { vitoria: 3, empate: 1, derrota: 0 };
export const CLASSIFICADOS_POR_GRUPO = 2; // dos outros times, só o artilheiro segue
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

export function grupos(times, partidas) {
  const jogos = encerradas(partidas, 1);
  const artilheiros = artilharia(partidas, 1);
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
      const daqui = artilheiros.filter((j) => j.timeId === l.time.id && j.gols > 0);
      // Pode dar mais de um: empate em gols quem resolve é o mestre.
      l.artilheiros = daqui.filter((j) => j.gols === daqui[0].gols);
    });
    const empateNoCorte = ordem.length > corte && ordem[corte].jogos > 0 && desempate(ordem[corte - 1], ordem[corte]) === 0;
    return { nome, times: doGrupo, jogados, linhas: ordem, faltam, empateNoCorte };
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
