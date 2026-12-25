// Carta do jogador e gráfico das seis áreas, calculados pela ficha.
import { h, svg, semMovimento, trocarTexto } from '../dom.js';
import { arquivoDeFoto, origemDaFoto } from './fotos.js';
import { AREAS, NOTA_POR_PONTO, PERICIAS, TESTES_POR_JOGO, habilidadesNaNota, notas, letra, imagemDaClasse } from '../regras.js';

const CENTRO = 200;
const RAIO = 115;
const ponto = (i, r) => {
  const angulo = -Math.PI / 2 + (i * Math.PI) / 3;
  return [CENTRO + r * Math.cos(angulo), CENTRO + r * Math.sin(angulo)];
};
const hexagono = (raio) => AREAS.map((_, i) => ponto(i, raio(i)).map((n) => n.toFixed(1)).join()).join(' ');
const texto = (classe, [x, y], conteudo) => svg('text', { class: classe, x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle' }, String(conteudo));

// O gráfico é montado uma vez. Quando as notas mudam, a área anda da forma antiga para a nova.
function grafico() {
  const raio = (nota) => (RAIO * Math.max(0, nota - 20)) / 79; // o centro vale 20 e a borda, 99
  const area = svg('polygon', { class: 'area' });
  const letras = AREAS.map((_, i) => { const [x, y] = ponto(i, RAIO + 45); return texto('letra', [x, y + 22], ''); });
  const valores = AREAS.map(() => texto('valor', [0, 0], ''));
  const el = svg('svg', { viewBox: '0 0 400 400', class: 'radar', role: 'img' },
    ...[0.25, 0.5, 0.75, 1].map((f) => svg('polygon', { class: 'grade', points: hexagono(() => RAIO * f) })),
    ...AREAS.map((_, i) => { const [x, y] = ponto(i, RAIO); return svg('line', { class: 'grade', x1: CENTRO, y1: CENTRO, x2: x, y2: y }); }),
    area,
    ...AREAS.map((a, i) => { const [x, y] = ponto(i, RAIO + 45); return texto('nome', [x, y - 6], a.nome); }),
    ...letras, ...valores);

  let mostradas;
  let quadro;
  function desenhar(notasAgora) {
    mostradas = notasAgora;
    area.setAttribute('points', hexagono((i) => raio(notasAgora[i])));
    valores.forEach((v, i) => {
      const [x, y] = ponto(i, raio(notasAgora[i]) + 14);
      v.setAttribute('x', x.toFixed(1));
      v.setAttribute('y', (y + 5).toFixed(1));
    });
  }
  return {
    el,
    mudar(areas) {
      const fim = areas.map((a) => a.nota);
      el.setAttribute('aria-label', areas.map((a) => `${a.nome} ${a.nota}, letra ${letra(a.nota)}`).join('; '));
      fim.forEach((nota, i) => { letras[i].textContent = letra(nota); valores[i].textContent = nota; });
      cancelAnimationFrame(quadro);
      const inicio = mostradas;
      if (!inicio || semMovimento()) { desenhar(fim); return; }
      const t0 = performance.now();
      const passo = (agora) => {
        const t = Math.min(1, Math.max(0, agora - t0) / 350);
        const k = 1 - (1 - t) ** 3;
        desenhar(fim.map((nota, i) => inicio[i] + (nota - inicio[i]) * k));
        if (t < 1) quadro = requestAnimationFrame(passo);
      };
      quadro = requestAnimationFrame(passo);
    },
  };
}

export function cartaDoJogador({ foto, fotoDaCarta, lerNome, dados, mudarFoto, mudarFotoDaCarta }) {
  const geral = h('b', {});
  const perna = h('span', { className: 'perna' });
  const nome = h('figcaption', {});
  const lista = h('ul', {});
  const retrato = h('div', { className: 'retrato' });
  const radar = grafico();
  const contadas = h('ul', {});
  const lerBonus = ({ id, bonus, dados: extras }) => [PERICIAS[id], bonus && `+${bonus}`, extras && `+${extras}d`].filter(Boolean).join(' ');
  const erro = h('p', { className: 'erro', role: 'alert' });
  const tirar = h('button', { type: 'button', className: 'discreto', onclick: () => trocarFoto(null) }, 'Remover foto');

  function mostrarFoto() {
    const src = fotoDaCarta || foto || imagemDaClasse(dados.classeSlug); // sem foto nenhuma, vale a imagem da classe
    if (retrato.firstChild?.getAttribute('src') !== src) retrato.replaceChildren(...(src ? [h('img', { src, alt: '' })] : []));
    tirar.hidden = !foto;
  }
  function trocarFoto(nova) {
    foto = nova;
    mostrarFoto();
    mudarFoto(nova);
  }
  const arquivo = arquivoDeFoto({ erro, aoEscolher: trocarFoto });

  function atualizar() {
    const { areas, geral: total } = notas(dados);
    trocarTexto(geral, total);
    perna.textContent = dados.perna;
    perna.hidden = !dados.perna;
    nome.textContent = lerNome();
    lista.replaceChildren(...areas.map((a) => h('li', {}, h('small', {}, a.sigla), h('b', {}, String(a.nota)))));
    radar.mudar(areas);
    contadas.replaceChildren(...habilidadesNaNota(dados).map(({ nome: hab, usos, bonus }) => h('li', {}, h('b', {}, `${hab || 'Habilidade'}: `),
      bonus.length ? `${bonus.map(lerBonus).join(bonus.every((b) => b.parte < 1) ? ' ou ' : ', ')} (${usos}x por jogo)` : 'não muda a nota')));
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
          h('div', { className: 'acoes' }, h('label', { className: 'botao' }, 'Foto do personagem', arquivo), tirar), erro,
          origemDaFoto({
            legenda: 'Foto da carta', nome: 'foto-carta', foto: fotoDaCarta,
            mudar: (nova) => { fotoDaCarta = nova; mostrarFoto(); mudarFotoDaCarta(nova); },
          })),
        radar.el),
      h('details', {}, h('summary', {}, 'Como cada número é calculado'),
        h('p', {}, 'Cada área usa o resultado médio dos testes destas perícias, com os dados do atributo, o bônus da perícia (com a passiva que soma sempre) o crítico e o -3 de quando cai 1. Atributo 1 com perícia 0 dá nota 40, e cada ponto a mais no resultado médio vale ' + NOTA_POR_PONTO + '.'),
        h('ul', {}, AREAS.map((a) => h('li', {}, h('b', {}, `${a.nome}: `),
          Object.entries(a.pesos).map(([id, peso]) => `${PERICIAS[id]} ${Math.round(peso * 100)}%`).join(', ')))),
        h('p', {}, 'O OVR é a média entre as seis áreas e as três melhores.'),
        h('p', {}, `As habilidades da ficha também contam: cada geral 2 vezes por jogo e cada uma da classe 1 vez, contando ${TESTES_POR_JOGO} testes de cada perícia por jogo. Só entra o bônus fixo que está no texto. Ficam fora a passiva que depende de condição, a punição no rival e o bônus que depende de condição ou de fôlego extra.`),
        contadas)),
  };
}
