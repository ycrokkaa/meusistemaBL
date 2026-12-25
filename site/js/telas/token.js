// Token do personagem para o mapa: foto recortada dentro de uma borda da cor que a pessoa escolher, ou uma imagem que ela já trouxe pronta.
import { h, avisar } from '../dom.js';
import { imagemDaClasse } from '../regras.js';
import { origemDaFoto, fotoDeLado, lerTokenPronto } from './fotos.js';

const LADO = 512; // px da imagem baixada
const LADO_DA_MINIATURA = 160;
const MEIO = LADO / 2;
const LADO_DA_FOTO = 720; // maior que o token, para sobrar nitidez no zoom
const ZOOM_MAXIMO = 4;
const PADRAO = { borda: 'aro', cor: '#1f5bff', zoom: 1, x: 0, y: 0.7 }; // x e y vão de -1 a 1; y 0,7 deixa o rosto aparecer
const CORES = [
  ['#1f5bff', 'Azul'], ['#19b8e6', 'Ciano'], ['#12a150', 'Verde'], ['#f2c200', 'Amarelo'], ['#f07a13', 'Laranja'],
  ['#d3202e', 'Vermelho'], ['#e0559b', 'Rosa'], ['#7a3fd1', 'Roxo'], ['#f2f2f2', 'Branco'], ['#23262b', 'Preto'],
];

/* ---------- bordas ---------- */
const roda = (pontos, raio, giro = 0) => {
  const p = new Path2D();
  for (let i = 0; i < pontos; i++) {
    const a = giro + (i * 2 * Math.PI) / pontos;
    p.lineTo(MEIO + raio(i) * Math.cos(a), MEIO + raio(i) * Math.sin(a));
  }
  p.closePath();
  return p;
};
const poligono = (lados, raio, giro) => roda(lados, () => raio, giro);
const circulo = (raio, x = MEIO, y = MEIO) => { const p = new Path2D(); p.arc(x, y, raio, 0, 2 * Math.PI); return p; };
const juntar = (...partes) => { const p = new Path2D(); partes.forEach((x) => p.addPath(x)); return p; };
const escudo = (f) => {
  const t = (x, y) => [MEIO + (x - MEIO) * f, MEIO + (y - MEIO) * f];
  const p = new Path2D();
  p.moveTo(...t(256, 8)); p.lineTo(...t(462, 62)); p.lineTo(...t(462, 268));
  p.quadraticCurveTo(...t(450, 420), ...t(256, 504));
  p.quadraticCurveTo(...t(62, 420), ...t(50, 268)); p.lineTo(...t(50, 62)); p.closePath();
  return p;
};
// Pinos de quebra-cabeça nos quatro cantos da roda.
const pinos = [0, 1, 2, 3].map((i) => {
  const a = Math.PI / 4 + (i * Math.PI) / 2;
  return circulo(30, MEIO + 218 * Math.cos(a), MEIO + 218 * Math.sin(a));
});
const costura = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12;
  const ponta = (r, d) => [MEIO + r * Math.cos(a + d), MEIO + r * Math.sin(a + d)];
  const p = new Path2D();
  p.moveTo(...ponta(238, -0.035)); p.lineTo(...ponta(238, 0.035)); p.lineTo(...ponta(214, 0.035)); p.lineTo(...ponta(214, -0.035)); p.closePath();
  return p;
});

// fora: contorno da borda. dentro: onde a foto aparece. sulcos: detalhes escuros por cima.
const BORDAS = {
  aro: { nome: 'Aro', fora: circulo(250), dentro: circulo(216) },
  duplo: { nome: 'Aro duplo', fora: circulo(250), dentro: circulo(204), sulcos: (() => { const p = circulo(232); p.addPath(circulo(222)); return p; })() },
  octogono: { nome: 'Octógono', fora: poligono(8, 252, Math.PI / 8), dentro: poligono(8, 214, Math.PI / 8) },
  hexagono: { nome: 'Hexágono', fora: poligono(6, 252, Math.PI / 6), dentro: poligono(6, 212, Math.PI / 6) },
  pecas: { nome: 'Peças', fora: circulo(212), extras: pinos, dentro: circulo(178) },
  aura: { nome: 'Aura', fora: roda(48, (i) => (i % 2 ? 214 : [252, 236, 246, 232][(i / 2) % 4])), dentro: circulo(198) },
  costura: { nome: 'Costura', fora: circulo(250), dentro: circulo(202), sulcos: juntar(...costura) },
  escudo: { nome: 'Escudo', fora: escudo(1), dentro: escudo(0.86) },
};

const misturar = (cor, com, quanto) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(cor.slice(i, i + 2), 16) * (1 - quanto) + com * quanto)).join()})`;

function desenhar(ctx, { imagem, numero, ajuste }) {
  const { cor, zoom, x, y } = ajuste;
  const borda = BORDAS[ajuste.borda];
  const escalaDaTela = ctx.canvas.width / LADO;
  ctx.setTransform(escalaDaTela, 0, 0, escalaDaTela, 0, 0);
  ctx.clearRect(0, 0, LADO, LADO);

  // A borda inteira primeiro; a foto entra por cima, só na parte de dentro.
  const luz = ctx.createLinearGradient(60, 40, LADO - 60, LADO - 40);
  luz.addColorStop(0, misturar(cor, 255, 0.5));
  luz.addColorStop(0.45, cor);
  luz.addColorStop(1, misturar(cor, 0, 0.45));
  const contorno = misturar(cor, 0, 0.75);
  ctx.lineJoin = 'round';
  const pecas = [...(borda.extras ?? []), borda.fora];
  ctx.strokeStyle = contorno;
  ctx.lineWidth = 8;
  pecas.forEach((p) => ctx.stroke(p));
  ctx.fillStyle = luz;
  pecas.forEach((p) => ctx.fill(p));
  if (borda.sulcos) { ctx.fillStyle = contorno; ctx.fill(borda.sulcos, 'evenodd'); }

  ctx.save();
  ctx.clip(borda.dentro);
  if (imagem) {
    const escala = Math.max(LADO / imagem.naturalWidth, LADO / imagem.naturalHeight) * zoom;
    const [l, a] = [imagem.naturalWidth * escala, imagem.naturalHeight * escala];
    ctx.drawImage(imagem, ((LADO - l) * (1 - x)) / 2, ((LADO - a) * (1 - y)) / 2, l, a);
  } else {
    ctx.fillStyle = misturar(cor, 0, 0.7);
    ctx.fillRect(0, 0, LADO, LADO);
    ctx.fillStyle = '#fff';
    ctx.font = '900 220px Saira, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numero || '?', MEIO, MEIO + 12);
  }
  ctx.restore();
  ctx.strokeStyle = contorno;
  ctx.lineWidth = 7;
  ctx.stroke(borda.dentro);
}

// A imagem pronta entra inteira, sem borda nem recorte. A que não é quadrada fica no meio, com sobra transparente.
function desenharPronto(ctx, imagem) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, LADO, LADO);
  if (!imagem) return;
  const escala = LADO / Math.max(imagem.naturalWidth, imagem.naturalHeight);
  const [l, a] = [imagem.naturalWidth * escala, imagem.naturalHeight * escala];
  ctx.drawImage(imagem, (LADO - l) / 2, (LADO - a) / 2, l, a);
}

const novaTela = (lado, props) => h('canvas', { width: lado, height: lado, ...props });

/* ---------- aba da ficha ---------- */
export function painelDoToken({ dados, foto, pronto, lerFotoDoPersonagem, lerNome, lerNumero, mudarFoto, mudarPronto, mudarDados }) {
  const ajuste = { ...PADRAO, ...dados.token };
  if (!BORDAS[ajuste.borda]) ajuste.borda = PADRAO.borda;
  if (!/^#[0-9a-f]{6}$/i.test(ajuste.cor)) ajuste.cor = PADRAO.cor;
  let imagem = null;
  let endereco = null;
  let quadro;

  const tela = novaTela(LADO, { className: 'token', role: 'img' });
  const miniaturas = Object.keys(BORDAS).map((id) => [id, novaTela(LADO_DA_MINIATURA, { 'aria-hidden': 'true' })]);

  function pintar() {
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(pintarJa);
  }
  function pintarJa() {
    if (pronto) {
      desenharPronto(tela.getContext('2d'), imagem);
      tela.setAttribute('aria-label', `Token de ${lerNome()}, imagem pronta`);
      return;
    }
    const numero = lerNumero();
    desenhar(tela.getContext('2d'), { imagem, numero, ajuste });
    miniaturas.forEach(([borda, mini]) => desenhar(mini.getContext('2d'), { imagem, numero, ajuste: { ...ajuste, borda } }));
    tela.setAttribute('aria-label', `Token de ${lerNome()}, borda ${BORDAS[ajuste.borda].nome}`);
  }

  // O token pronto vale por cima de tudo. Sem foto própria nem do personagem vale a arte da classe; sem nada, o número da camisa.
  async function atualizar() {
    const src = pronto || foto || lerFotoDoPersonagem() || imagemDaClasse(dados.classeSlug) || null;
    if (src !== endereco) {
      endereco = src;
      let nova = null;
      if (src) {
        nova = new Image();
        nova.src = src;
        try { await nova.decode(); } catch (e) { console.error(e); nova = null; }
      }
      if (src !== endereco) return; // trocaram de novo enquanto esta carregava
      imagem = nova;
    }
    const temImagem = Boolean(imagem);
    enquadrar.hidden = !temImagem;
    montagem.hidden = Boolean(pronto);
    ajudaDoPronto.hidden = !pronto;
    tela.classList.toggle('arrasta', temImagem && !pronto);
    pintar();
  }

  function mudar(novo) {
    Object.assign(ajuste, novo);
    dados.token = { ...ajuste };
    mudarDados();
    pintar();
  }

  const faixa = (rotulo, chave, min, max) => {
    const el = h('input', { type: 'range', min, max, step: 0.01, oninput: (e) => mudar({ [chave]: Number(e.target.value) }) });
    el.value = ajuste[chave];
    return { chave, el, rotulo: h('label', {}, rotulo, el) };
  };
  const faixas = [faixa('Zoom', 'zoom', 1, ZOOM_MAXIMO), faixa('Para os lados', 'x', -1, 1), faixa('Para cima e para baixo', 'y', -1, 1)];
  const mostrarFaixas = () => faixas.forEach((f) => { f.el.value = ajuste[f.chave]; });
  const enquadrar = h('div', { className: 'enquadrar' }, faixas.map((f) => f.rotulo));

  // Arrastar a foto dentro do token.
  let ponto = null;
  const limitar = (n) => Math.max(-1, Math.min(1, n));
  tela.addEventListener('pointerdown', (e) => { if (imagem && !pronto) { ponto = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); } });
  tela.addEventListener('pointermove', (e) => {
    if (!ponto || !imagem) return;
    const px = LADO / tela.getBoundingClientRect().width;
    const escala = Math.max(LADO / imagem.naturalWidth, LADO / imagem.naturalHeight) * ajuste.zoom;
    const andar = (delta, tamanho) => { const sobra = tamanho * escala - LADO; return sobra > 1 ? (2 * delta * px) / sobra : 0; };
    mudar({
      x: limitar(ajuste.x + andar(e.clientX - ponto[0], imagem.naturalWidth)),
      y: limitar(ajuste.y + andar(e.clientY - ponto[1], imagem.naturalHeight)),
    });
    ponto = [e.clientX, e.clientY];
    mostrarFaixas();
  });
  for (const fim of ['pointerup', 'pointercancel']) tela.addEventListener(fim, () => { ponto = null; });

  const bordas = h('fieldset', {}, h('legend', {}, 'Borda'),
    h('div', { className: 'bordas' }, miniaturas.map(([id, mini]) => h('label', { className: 'escolha' },
      h('input', { type: 'radio', name: 'borda-token', checked: ajuste.borda === id, onchange: () => mudar({ borda: id }) }),
      mini, BORDAS[id].nome))));

  const livre = h('input', { type: 'color', value: ajuste.cor, oninput: (e) => { marcarCor(e.target.value); mudar({ cor: e.target.value }); } });
  const amostras = CORES.map(([cor, nome]) => h('input', {
    type: 'radio', name: 'cor-token', value: cor, 'aria-label': nome, title: nome, style: `--cor: ${cor}`,
    onchange: () => { livre.value = cor; mudar({ cor }); },
  }));
  function marcarCor(cor) { amostras.forEach((a) => { a.checked = a.value === cor.toLowerCase(); }); }
  marcarCor(ajuste.cor);

  async function baixar() {
    pintarJa();
    const png = await new Promise((certo, errado) => { tela.toBlob((b) => (b ? certo(b) : errado(new Error('O navegador não gerou a imagem.'))), 'image/png'); });
    const url = URL.createObjectURL(png);
    h('a', { href: url, download: `token-${lerNome().replace(/[\\/:*?"<>|]+/g, '').trim() || 'personagem'}.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const ajudaDoPronto = h('p', { className: 'ajuda' }, 'A imagem entra como está, sem borda nem recorte. Prefira PNG com fundo transparente: se ela tiver fundo branco, ele aparece no mapa.');
  const montagem = h('div', { className: 'ajustes-token' },
    origemDaFoto({
      legenda: 'Foto do token', nome: 'foto-token', foto, preparar: fotoDeLado(LADO_DA_FOTO),
      mudar: (nova) => {
        foto = nova;
        Object.assign(ajuste, { zoom: PADRAO.zoom, x: PADRAO.x, y: PADRAO.y }); // o enquadramento era da foto anterior
        mostrarFaixas();
        dados.token = { ...ajuste };
        mudarFoto(nova);
        atualizar();
      },
    }),
    enquadrar, bordas,
    h('fieldset', {}, h('legend', {}, 'Cor da borda'),
      h('div', { className: 'cores' }, amostras, h('label', {}, 'Outra cor', livre))));

  document.fonts.load('900 220px Saira', '0').then(pintar).catch(() => {});
  atualizar();

  return {
    atualizar,
    secao: h('section', { className: 'folha' },
      h('h2', {}, 'Token'),
      h('div', { className: 'editor-token' },
        h('div', { className: 'com-foto' }, tela,
          h('button', { type: 'button', className: 'principal', onclick: () => baixar().catch((e) => avisar(e.message)) }, 'Baixar token'),
          h('p', { className: 'ajuda' }, 'Baixa em PNG. No Owlbear Rodeo, adicione a imagem como personagem.')),
        h('div', { className: 'ajustes-token' },
          origemDaFoto({
            legenda: 'Como fazer o token', nome: 'tipo-token', foto: pronto, preparar: lerTokenPronto,
            textos: ['Montar aqui', 'Já tenho o token pronto', 'Trocar a imagem do token'],
            mudar: (novo) => { pronto = novo; mudarPronto(novo); atualizar(); },
          }),
          ajudaDoPronto, montagem))),
  };
}
