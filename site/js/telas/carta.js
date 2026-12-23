// Carta do jogador e gráfico das seis áreas, calculados pela ficha.
import { h, svg } from '../dom.js';
import { AREAS, PERICIAS, notas, letra, imagemDaClasse } from '../regras.js';

const LADO_MAXIMO = 480; // px: basta para a carta e deixa a foto leve

async function reduzir(arquivo) {
  let imagem;
  try { imagem = await createImageBitmap(arquivo); } catch { throw new Error('Não consegui abrir essa imagem. Use uma foto em JPG, PNG ou WebP.'); }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
  const tela = h('canvas', { width: Math.max(1, Math.round(imagem.width * escala)), height: Math.max(1, Math.round(imagem.height * escala)) });
  const ctx = tela.getContext('2d');
  ctx.fillStyle = '#f4f4f0'; // fundo da carta, para PNG transparente
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  return tela.toDataURL('image/jpeg', 0.82);
}

const CENTRO = 200;
const RAIO = 115;
const ponto = (i, r) => {
  const angulo = -Math.PI / 2 + (i * Math.PI) / 3;
  return [CENTRO + r * Math.cos(angulo), CENTRO + r * Math.sin(angulo)];
};
const hexagono = (raio) => AREAS.map((_, i) => ponto(i, raio(i)).map((n) => n.toFixed(1)).join()).join(' ');
const texto = (classe, [x, y], conteudo) => svg('text', { class: classe, x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle' }, String(conteudo));

function grafico(areas) {
  const raio = (nota) => (RAIO * Math.max(0, nota - 20)) / 79; // o centro vale 20 e a borda, 99
  return svg('svg', { viewBox: '0 0 400 400', class: 'radar', role: 'img', 'aria-label': areas.map((a) => `${a.nome} ${a.nota}, letra ${letra(a.nota)}`).join('; ') },
    ...[0.25, 0.5, 0.75, 1].map((f) => svg('polygon', { class: 'grade', points: hexagono(() => RAIO * f) })),
    ...AREAS.map((_, i) => { const [x, y] = ponto(i, RAIO); return svg('line', { class: 'grade', x1: CENTRO, y1: CENTRO, x2: x, y2: y }); }),
    svg('polygon', { class: 'area', points: hexagono((i) => raio(areas[i].nota)) }),
    ...areas.flatMap((a, i) => {
      const [x, y] = ponto(i, RAIO + 45);
      const [nx, ny] = ponto(i, raio(a.nota) + 14);
      return [texto('nome', [x, y - 6], a.nome), texto('letra', [x, y + 22], letra(a.nota)), texto('valor', [nx, ny + 5], a.nota)];
    }));
}

export function cartaDoJogador({ foto, lerNome, dados, mudarFoto }) {
  const geral = h('b', {});
  const perna = h('span', { className: 'perna' });
  const nome = h('figcaption', {});
  const lista = h('ul', {});
  const retrato = h('div', { className: 'retrato' });
  const radar = h('div', {});
  const erro = h('p', { className: 'erro', role: 'alert' });
  const tirar = h('button', { type: 'button', className: 'discreto', onclick: () => trocarFoto(null) }, 'Remover foto');

  function mostrarFoto() {
    const src = foto || imagemDaClasse(dados.classeSlug); // sem foto própria, vale a imagem da classe
    if (retrato.firstChild?.getAttribute('src') !== src) retrato.replaceChildren(...(src ? [h('img', { src, alt: '' })] : []));
    tirar.hidden = !foto;
  }
  function trocarFoto(nova) {
    foto = nova;
    mostrarFoto();
    mudarFoto(nova);
  }
  const arquivo = h('input', {
    type: 'file', accept: 'image/*', className: 'arquivo',
    onchange: async (e) => {
      const [escolhido] = e.target.files;
      e.target.value = '';
      if (!escolhido) return;
      erro.textContent = '';
      try { trocarFoto(await reduzir(escolhido)); } catch (x) { erro.textContent = x.message; }
    },
  });

  function atualizar() {
    const { areas, geral: total } = notas(dados);
    geral.textContent = total;
    perna.textContent = dados.perna;
    perna.hidden = !dados.perna;
    nome.textContent = lerNome();
    lista.replaceChildren(...areas.map((a) => h('li', {}, h('small', {}, a.sigla), h('b', {}, String(a.nota)))));
    radar.replaceChildren(grafico(areas));
    mostrarFoto();
  }
  atualizar();

  return {
    atualizar,
    secao: h('section', { className: 'folha estatisticas' },
      h('h2', {}, 'Estatísticas'),
      h('div', { className: 'lado-a-lado' },
        h('div', { className: 'com-foto' },
          h('figure', { className: 'carta' }, h('div', { className: 'miolo' },
            retrato, h('div', { className: 'geral' }, geral, h('small', {}, 'OVR'), perna), nome, lista)),
          h('div', { className: 'acoes' }, h('label', { className: 'botao' }, 'Escolher foto', arquivo), tirar), erro),
        radar),
      h('details', {}, h('summary', {}, 'Como cada número é calculado'),
        h('p', {}, 'Cada área usa o resultado médio dos testes destas perícias, com os dados do atributo, o bônus da perícia e o crítico. Atributo 1 com perícia 0 dá nota 40, e cada ponto a mais no resultado médio vale 3. Habilidades e passiva não entram.'),
        h('ul', {}, AREAS.map((a) => h('li', {}, h('b', {}, `${a.nome}: `),
          Object.entries(a.pesos).map(([id, peso]) => `${PERICIAS[id]} ${Math.round(peso * 100)}%`).join(', ')))),
        h('p', {}, 'O OVR é a média entre as seis áreas e as três melhores.'))),
  };
}
