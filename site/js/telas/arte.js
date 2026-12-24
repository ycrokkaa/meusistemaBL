// As artes para mandar no grupo, desenhadas no navegador a partir dos três modelos do Canva da pessoa.
// Posições, tamanhos e cores são as medidas dos modelos.
import { h, avisar } from '../dom.js';
import * as banco from '../banco.js';
import * as F from '../fases.js';

const BARLOW = 'italic 700 {}px "Barlow Condensada"';
const BARLOW_SEMI = '700 {}px "Barlow Semi"';
const ZEN = '400 {}px "Zen Dots"';
const SAIRA = '{}px Saira';

/* ---------- pincéis ---------- */
// Encolhe a letra até o texto caber na largura.
function escrever(ctx, texto, x, y, { fonte, tamanho, cor = '#fff', alinhar = 'center', largura = Infinity, espaco = 0, contorno }) {
  ctx.textAlign = alinhar;
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${espaco}px`;
  ctx.font = fonte.replace('{}', tamanho);
  const medida = ctx.measureText(texto).width;
  if (medida > largura) ctx.font = fonte.replace('{}', (tamanho * largura) / medida);
  if (contorno) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = contorno;
    ctx.lineWidth = 10.85;
    ctx.strokeText(texto, x, y);
  }
  ctx.fillStyle = cor;
  ctx.fillText(texto, x, y);
  const feita = ctx.measureText(texto).width;
  ctx.letterSpacing = '0px';
  return feita;
}

async function fundo(ctx, src, largura, altura, veu) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const escala = Math.max(largura / img.width, altura / img.height);
  ctx.drawImage(img, (largura - img.width * escala) / 2, (altura - img.height * escala) / 2, img.width * escala, img.height * escala);
  ctx.fillStyle = veu;
  ctx.fillRect(0, 0, largura, altura);
}

// O pentágono do Blue Lock: cinco gomos em volta de um miolo vazado.
function pentagono(ctx, cx, cy, raio, cor) {
  const ponto = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const meio = (i, r) => { const [[ax, ay], [bx, by]] = [ponto(i, r), ponto(i + 1, r)]; return [(ax + bx) / 2, (ay + by) / 2]; };
  ctx.save();
  ctx.fillStyle = cor;
  for (let i = 0; i < 5; i++) {
    const [px, py] = ponto(i, raio * 0.05); // afasta os gomos uns dos outros
    ctx.beginPath();
    for (const [x, y] of [ponto(i, raio), meio(i, raio), meio(i, raio * 0.36), ponto(i, raio * 0.36), meio(i + 4, raio * 0.36), meio(i + 4, raio)]) ctx.lineTo(x + px - cx, y + py - cy);
    ctx.fill();
  }
  ctx.restore();
}

function bola(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = '#111';
  ctx.lineWidth = r / 9;
  const canto = (x, y, raio, giro) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) ctx.lineTo(x + raio * Math.cos(giro + (i * 2 * Math.PI) / 5), y + raio * Math.sin(giro + (i * 2 * Math.PI) / 5));
    ctx.fill();
  };
  canto(cx, cy, r * 0.38, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); ctx.stroke();
    canto(cx + r * Math.cos(a), cy + r * Math.sin(a), r * 0.36, a + Math.PI);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = '#111'; ctx.lineWidth = r / 9; ctx.stroke();
}

const partesDaData = (quando) => {
  const d = new Date(quando);
  return [d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '').toUpperCase(), d.toLocaleDateString('pt-BR')];
};

/* ---------- modelo 1: resultado de cada partida ---------- */
// Uma linha por gol e por assistência; com muita gente, junta por jogador para caber.
export function linhasDoTime(dados, lado) {
  const nome = (id) => ['a', 'b'].flatMap((l) => dados[l].jogadores).find((j) => j.id === id)?.nome;
  const lista = dados.gols.filter((g) => g.lado === lado).flatMap((g) => [
    g.contra ? { nome: nome(g.autor), extra: 'CONTRA', gols: 1, bl: 0 } : g.autor && { nome: nome(g.autor), extra: '', gols: 1, bl: F.PONTOS_BL.gol },
    g.assistencia && { nome: nome(g.assistencia), extra: 'ASSIST.', gols: 0, bl: F.PONTOS_BL.assistencia },
  ]).filter(Boolean);
  const juntas = new Map();
  lista.forEach((l, i) => {
    const chave = lista.length > 4 ? `${l.nome} ${l.extra}` : i;
    const j = juntas.get(chave) ?? { ...l, vezes: 0, bl: 0 };
    juntas.set(chave, { ...j, vezes: j.vezes + 1, bl: j.bl + l.bl });
  });
  return [...juntas.values()].map((l) => {
    const extra = [l.extra, F.MOSTRAR_BL && l.bl && `+${l.bl} BL`].filter(Boolean).join(' ');
    return { nome: l.vezes > 1 ? `${l.nome} x${l.vezes}` : l.nome, extra: extra && ` (${extra})`, bola: l.gols > 0 };
  });
}

async function desenharResultado(ctx, p) {
  await fundo(ctx, 'artes/fase1.webp', 1080, 1080, 'rgba(0,0,0,.3)');
  escrever(ctx, 'BLUELOCK', 540, 142, { fonte: `900 ${SAIRA}`, tamanho: 128, cor: '#0000ff', largura: 545 });
  escrever(ctx, partesDaData(p.encerrada_em).join(' '), 540, 239, { fonte: BARLOW_SEMI, tamanho: 46.67, espaco: 2.33 });

  const [a, b] = F.placar(p.dados);
  ctx.save();
  Object.assign(ctx, { shadowColor: 'rgba(0,0,0,.45)', shadowBlur: 33, shadowOffsetY: 7.77 });
  escrever(ctx, `${a} - ${b}`, 540, 388, { fonte: BARLOW, tamanho: 235, largura: 620 });
  ctx.restore();

  for (const [cor, de, ate] of [['0,255,48', 0, 640], ['147,255,0', 1080, 440]]) {
    const g = ctx.createLinearGradient(de, 0, ate, 0);
    g.addColorStop(0, `rgba(${cor},.85)`);
    g.addColorStop(1, `rgba(${cor},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 513, 1080, 321);
  }
  escrever(ctx, 'VS', 540, 672, { fonte: BARLOW, tamanho: 170, cor: '#000' });
  const pontos = (pro, contra) => F.PONTOS[pro > contra ? 'vitoria' : pro < contra ? 'derrota' : 'empate'];
  // Sem os escudos do modelo, o nome ganha o espaço deles.
  escrever(ctx, `${p.dados.a.nome} (+${pontos(a, b)} PONTOS)`.toUpperCase(), 24, 672, { fonte: BARLOW, tamanho: 54, alinhar: 'left', largura: 400 });
  escrever(ctx, `${p.dados.b.nome} (+${pontos(b, a)} PONTOS)`.toUpperCase(), 1056, 672, { fonte: BARLOW, tamanho: 54, alinhar: 'right', largura: 400 });

  for (const lado of ['a', 'b']) {
    const linhas = linhasDoTime(p.dados, lado);
    const passo = Math.min(67, 215 / linhas.length);
    const tamanho = Math.min(41.33, passo * 0.8);
    linhas.forEach((l, i) => {
      const y = 880 + i * passo;
      const estilo = { fonte: BARLOW, tamanho, alinhar: 'left', contorno: '#1c0059' };
      const nome = l.nome.toUpperCase();
      ctx.font = BARLOW.replace('{}', tamanho);
      const extra = ctx.measureText(l.extra).width;
      const doNome = Math.min(ctx.measureText(nome).width, 420 - extra);
      const x = lado === 'a' ? 78 : 1002 - doNome - extra;
      escrever(ctx, nome, x, y, { ...estilo, cor: '#93ff00', largura: doNome });
      escrever(ctx, l.extra, x + doNome, y, { ...estilo, cor: '#00ff30' });
      if (l.bola) bola(ctx, lado === 'a' ? 45 : 1035, y, Math.min(20, passo * 0.38));
    });
  }
}

/* ---------- modelo 2: classificação da 2ª fase ---------- */
const MAXIMO_DE_LINHAS = 10;
async function desenharClassificacao(ctx, { linhas, rodada, nome }) {
  await fundo(ctx, 'artes/fase2.webp', 1080, 1080, 'rgba(60,62,80,.38)');
  const luz = ctx.createRadialGradient(540, 0, 10, 540, 0, 130);
  luz.addColorStop(0, '#fff');
  luz.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = luz;
  ctx.fillRect(400, 0, 280, 130);
  pentagono(ctx, 540, 172, 98, '#000');
  ctx.fillStyle = 'rgba(90,92,105,.45)';
  ctx.beginPath(); ctx.roundRect(108, 440, 864, 500, 40); ctx.fill();
  escrever(ctx, 'BLUE LOCK', 540, 351, { fonte: `700 ${SAIRA}`, tamanho: 106.67, espaco: -3.2 });

  const colunas = [158, 234, 620, 691, 758, 827, 922]; // divisas entre as colunas
  const meio = (i) => (colunas[i] + colunas[i + 1]) / 2;
  const topo = 557;
  ctx.fillStyle = '#fff';
  ctx.fillRect(158, 495, 764, topo - 495);
  ['POS', 'CLUB', 'W', 'D', 'L', 'PTS'].forEach((t, i) => escrever(ctx, t, meio(i), 527, { fonte: `600 ${SAIRA}`, tamanho: 26.67, cor: '#34382f' }));

  const visiveis = linhas.slice(0, MAXIMO_DE_LINHAS);
  const passo = Math.min(66.4, 332 / visiveis.length);
  const tamanho = Math.min(28, passo * 0.6);
  visiveis.forEach((l, i) => {
    const y = topo + (i + 0.5) * passo;
    const estilo = { fonte: `600 ${SAIRA}`, tamanho };
    if (l.ultimo === 'empate' || !l.ultimo) { ctx.fillStyle = '#fff'; ctx.fillRect(meio(0) - 9, y - 2, 18, 4); } else {
      const s = l.ultimo === 'vitoria' ? -1 : 1;
      ctx.fillStyle = s < 0 ? '#c5e04a' : '#e23b2e';
      ctx.beginPath(); ctx.moveTo(meio(0), y + 9 * s); ctx.lineTo(meio(0) - 10, y - 8 * s); ctx.lineTo(meio(0) + 10, y - 8 * s); ctx.fill();
    }
    escrever(ctx, l.time.nome.toUpperCase(), 244, y, { ...estilo, alinhar: 'left', largura: 364 });
    [l.vitorias, l.empates, l.derrotas, l.pontos].forEach((n, k) => escrever(ctx, String(n), meio(k + 2), y, estilo));
  });
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const base = topo + visiveis.length * passo;
  for (let i = 0; i <= visiveis.length; i++) { ctx.moveTo(158, topo + i * passo); ctx.lineTo(922, topo + i * passo); }
  for (const x of colunas) { ctx.moveTo(x, topo); ctx.lineTo(x, base); }
  ctx.stroke();
  escrever(ctx, `${nome} | RODADA ${rodada}`.toUpperCase(), 540, 988, { fonte: `500 ${SAIRA}`, tamanho: 28, espaco: 3.64, largura: 900 });
}

/* ---------- modelo 3: tabela de times ---------- */
const MAXIMO_DE_JOGOS = 8;
async function desenharTimes(ctx, partidas) {
  await fundo(ctx, 'artes/fase1.webp', 1123, 794, 'rgba(70,70,70,.55)');
  ctx.fillStyle = 'rgba(39,55,58,.72)';
  ctx.fillRect(45, 50, 1033, 695);
  escrever(ctx, 'TABELA DE TIMES', 561, 163, { fonte: ZEN, tamanho: 45, largura: 600 });
  // A data é a da última partida criada: é quando ela terminou de escolher.
  escrever(ctx, partesDaData(partidas.at(-1).criada_em).reverse().join(' - '), 561, 220, { fonte: ZEN, tamanho: 25, largura: 600 });
  ctx.beginPath(); ctx.arc(980, 163, 50, 0, 7); ctx.fillStyle = '#27373a'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
  pentagono(ctx, 980, 165, 40, '#004aad');

  const lista = partidas.slice(0, MAXIMO_DE_JOGOS);
  const passo = Math.min(74.5, 440 / lista.length);
  const altura = passo * 0.75;
  lista.forEach((p, i) => {
    const y = 293 + i * passo;
    ctx.fillStyle = '#fff';
    // Sem os escudos, cada caixa ocupa também o lugar deles.
    ctx.fillRect(126, y, 400, altura);
    ctx.fillRect(580, y, 401, altura);
    const estilo = { fonte: ZEN, tamanho: Math.min(24, altura * 0.45), cor: '#000', largura: 370 };
    escrever(ctx, p.dados.a.nome.toUpperCase(), 326, y + altura / 2, estilo);
    escrever(ctx, p.dados.b.nome.toUpperCase(), 780.5, y + altura / 2, estilo);
    escrever(ctx, 'X', 553, y + altura / 2, { fonte: `700 ${SAIRA}`, tamanho: 33.3 });
  });
}

/* ---------- tabela da 1ª fase, como a do anime ---------- */
function desenharGrupo(ctx, g) {
  ctx.fillStyle = '#02040a';
  ctx.fillRect(0, 0, 1720, 968);
  const luz = ctx.createRadialGradient(1040, 420, 40, 1040, 420, 900);
  luz.addColorStop(0, 'rgba(24,52,110,.55)');
  luz.addColorStop(1, 'rgba(2,4,10,0)');
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, 1720, 968);
  Object.assign(ctx, { strokeStyle: '#f4f7ff', shadowColor: 'rgba(80,140,255,.9)', shadowBlur: 10 });

  const letra = '800 condensed {}px Saira';
  const curto = (t) => t.nome.replace(/^time\s+/i, '').toUpperCase(); // "Time Z" vira "Z", como no anime
  const linha = (x1, y1, x2, y2, grossura = 2) => { ctx.lineWidth = grossura; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  const n = g.times.length;

  // Esquerda: todos contra todos. Círculo vazio é vitória de quem está na linha, cheio é derrota, triângulo é empate.
  const [x0, y0, x1, y1] = [176, 94, 990, 894];
  const [cx, cy] = [x0 + 136, y0 + 134];
  const [lw, lh] = [(x1 - cx) / n, (y1 - cy) / n];
  ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  linha(cx, y0, cx, y1, 5);
  linha(x0, cy, x1, cy, 5);
  linha(x0, y0, cx, cy, 5);
  linha(cx, cy, x1, y1, 5);
  for (let i = 1; i < n; i++) { linha(cx + i * lw, y0, cx + i * lw, y1); linha(x0, cy + i * lh, x1, cy + i * lh); }
  g.times.forEach((t, i) => {
    escrever(ctx, curto(t), cx + (i + 0.5) * lw, y0 + 70, { fonte: letra, tamanho: 96, largura: lw - 20 });
    escrever(ctx, curto(t), x0 + 68, cy + (i + 0.5) * lh + 4, { fonte: letra, tamanho: Math.min(96, lh * 0.8), largura: 112 });
    g.times.forEach((rival, k) => {
      const placar = g.jogados.get(`${t.id} ${rival.id}`);
      if (!placar) return;
      const [x, y] = [cx + (k + 0.5) * lw, cy + (i + 0.5) * lh];
      const r = Math.min(lw, lh) * 0.27;
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (placar[0] === placar[1]) { ctx.moveTo(x, y - lh * 0.14 - r); ctx.lineTo(x + r, y - lh * 0.14 + r * 0.75); ctx.lineTo(x - r, y - lh * 0.14 + r * 0.75); ctx.closePath(); } else ctx.arc(x, y - lh * 0.14, r, 0, 7);
      if (placar[0] < placar[1]) { ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.stroke();
      escrever(ctx, placar.join('-'), x, y + lh * 0.31, { fonte: letra, tamanho: Math.min(40, lh * 0.3), largura: lw - 16, espaco: 2 });
    });
  });

  // Direita: a classificação, com linha dupla embaixo de quem passa.
  const colunas = [1074, 1150, 1274, 1408, 1542];
  const topo = 154;
  const alto = (y1 - topo) / n;
  ctx.lineWidth = 6;
  ctx.strokeRect(1074, y0, 468, y1 - y0);
  linha(1074, topo, 1542, topo, 5);
  for (const x of colunas.slice(1, 4)) linha(x, y0, x, y1, x === 1150 ? 5 : 2);
  ['TIME', 'PONTOS', 'SALDO'].forEach((t, i) => escrever(ctx, t, (colunas[i + 1] + colunas[i + 2]) / 2, 126, { fonte: letra, tamanho: 32, largura: 116 }));
  g.linhas.forEach((l, i) => {
    const y = topo + (i + 0.5) * alto + 4;
    const tamanho = Math.min(92, alto * 0.7);
    [`${i + 1}`, curto(l.time), `${l.pontos}`, l.saldo > 0 ? `+${l.saldo}` : `${l.saldo}`.replace('-', '−')].forEach((texto, k) => {
      escrever(ctx, texto, (colunas[k] + colunas[k + 1]) / 2, y, { fonte: letra, tamanho: k ? tamanho : tamanho * 0.7, largura: colunas[k + 1] - colunas[k] - 16 });
    });
    if (i === n - 1) return;
    const base = topo + (i + 1) * alto;
    if (i + 1 === F.CLASSIFICADOS_POR_GRUPO) { linha(1074, base - 6, 1542, base - 6, 3); linha(1074, base + 6, 1542, base + 6, 3); } else linha(1074, base, 1542, base);
  });
}

/* ---------- na tela ---------- */
// dados: tudo o que o desenho usa. Com os mesmos dados, a arte que já está na tela fica.
function quadro({ titulo, dados, solto = false, arquivo, descricao, largura, altura, ajuda, desenhar }) {
  const marca = [...JSON.stringify([arquivo, dados])].reduce((n, x) => (n * 31 + x.codePointAt(0)) | 0, 7);
  const tela = h('canvas', { width: largura, height: altura, className: 'quadro-arte', role: 'img', 'aria-label': descricao });
  const imagem = () => new Promise((certo, errado) => { tela.toBlob((b) => (b ? certo(b) : errado(new Error('O navegador não gerou a imagem.'))), 'image/png'); });
  const baixar = async () => {
    const url = URL.createObjectURL(await imagem());
    h('a', { href: url, download: `${arquivo}.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const copiar = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': imagem() })]); avisar('Imagem copiada. É só colar no Discord.'); } catch { avisar('O navegador não deixou copiar. Use Baixar imagem.'); }
  };
  const acoes = h('div', { className: 'acoes', hidden: true },
    h('button', { type: 'button', className: 'principal', onclick: () => baixar().catch((e) => avisar(e.message)) }, 'Baixar imagem'),
    h('button', { type: 'button', onclick: copiar }, 'Copiar imagem'));
  const estado = h('p', { role: 'status' }, 'Desenhando…');
  (async () => {
    // O canvas não espera a fonte: sem isto o primeiro desenho sai com a letra errada.
    await Promise.all([BARLOW, BARLOW_SEMI, ZEN, `500 ${SAIRA}`, `600 ${SAIRA}`, `700 ${SAIRA}`, `900 ${SAIRA}`, `800 condensed ${SAIRA}`].map((f) => document.fonts.load(f.replace('{}', 40), 'AÇ')));
    await desenhar(tela.getContext('2d'));
    estado.remove();
    acoes.hidden = false;
  })().catch((e) => { console.error(e); estado.textContent = 'Não consegui desenhar a arte. Recarregue a página.'; });
  return h(solto ? 'div' : 'section', { className: solto ? 'viva' : 'folha', 'data-arte': marca }, !solto && h('h2', {}, titulo), estado, tela, ajuda && h('p', { className: 'ajuda' }, ajuda), acoes);
}

const quadroDaClassificacao = (c, dados) => quadro({
  titulo: 'Arte da classificação', dados: [c.nome, dados], arquivo: `classificacao-rodada-${dados.rodada}`, largura: 1080, altura: 1080,
  descricao: `Classificação na rodada ${dados.rodada}: ${dados.linhas.map((l) => `${l.time.nome} ${l.pontos}`).join(', ')}`,
  ajuda: dados.linhas.length > MAXIMO_DE_LINHAS && `A arte mostra os ${MAXIMO_DE_LINHAS} primeiros.`,
  desenhar: (ctx) => desenharClassificacao(ctx, { ...dados, nome: c.nome }),
});
export const arteDaClassificacao = (c, times, partidas) => quadroDaClassificacao(c, F.classificacao(times, partidas));

// A classificação como ficou logo depois desta partida. Depende das outras, então busca antes de desenhar.
export function arteDaRodada(p, c) {
  const vaga = h('div', { className: 'viva', 'data-arte': `rodada-${p.id}-${p.encerrada_em}` });
  Promise.all([banco.listarTimes(c.id), banco.listarPartidas(c.id)])
    .then(([times, partidas]) => vaga.append(quadroDaClassificacao(c, F.classificacao(times, partidas, p.encerrada_em))))
    .catch((e) => avisar(e.message));
  return vaga;
}

export function arteDoResultado(p) {
  const [a, b] = F.placar(p.dados);
  return quadro({
    titulo: 'Arte do resultado', dados: p.dados, arquivo: 'resultado', largura: 1080, altura: 1080,
    descricao: `${p.dados.a.nome} ${a}, ${p.dados.b.nome} ${b}`,
    desenhar: (ctx) => desenharResultado(ctx, p),
  });
}

export const arteDoGrupo = (g) => quadro({
  solto: true, dados: g, arquivo: `tabela-${g.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, largura: 1720, altura: 968,
  descricao: `Tabela do ${g.nome}. ${g.linhas.map((l, i) => `${i + 1}º ${l.time.nome}, ${l.pontos} pontos, saldo ${l.saldo}`).join('; ')}`,
  ajuda: 'Círculo vazio: o time da linha venceu. Cheio: perdeu. Triângulo: empate.',
  desenhar: (ctx) => desenharGrupo(ctx, g),
});

export const arteDosTimes = (partidas) => quadro({
  titulo: 'Tabela de times', arquivo: 'tabela-de-times', largura: 1123, altura: 794,
  descricao: partidas.map((p) => `${p.dados.a.nome} contra ${p.dados.b.nome}`).join(', '),
  ajuda: partidas.length > MAXIMO_DE_JOGOS ? `A arte mostra as ${MAXIMO_DE_JOGOS} primeiras partidas abertas.` : 'Mostra as partidas em andamento. Crie todas as da rodada e a imagem fica pronta.',
  desenhar: (ctx) => desenharTimes(ctx, partidas),
});
