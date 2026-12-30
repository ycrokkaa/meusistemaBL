// Peças que mais de uma tela usa.
import { h, camisa, campo, dialogoFormulario } from '../dom.js';
import { criarFicha, lerFotos } from '../banco.js';
import { comSinal, completar, imagemDaClasse, treinosQueFaltam } from '../regras.js';

// Faixa do alto de uma tela: título grande sobre a estampa do tema.
export function heroi({ titulo, className = '' }, ...conteudo) {
  return h('section', { className: `heroi ${className}` },
    h('div', { className: 'heroi-texto' }, h('h1', {}, titulo), conteudo));
}

// podeTreinar: falso no NPC emprestado, que só o mestre treina.
function cartaoFicha(f, detalhe, podeTreinar) {
  const src = imagemDaClasse(f.dados.classeSlug);
  const pronta = completar(f.dados, f.feitos);
  const { folego: { atual, max }, nivel } = pronta;
  const treinos = podeTreinar ? treinosQueFaltam(pronta, f.feitos) : 0;
  const arte = h('span', { className: 'arte' }, src ? h('img', { src, alt: '', loading: 'lazy' }) : camisa(f.numero));
  const li = h('li', {}, h('a', { href: `#/ficha/${f.id}${treinos ? '/atributos' : ''}`, className: 'jogador' },
    arte,
    f.numero != null && h('span', { className: 'numero', 'aria-hidden': 'true' }, String(f.numero)),
    h('span', { className: 'legenda' },
      treinos > 0 && h('strong', { className: 'falta-treinar' }, treinos > 1 ? `Faltam ${treinos} treinos` : 'Falta 1 treino'),
      h('b', {}, f.nome),
      h('small', {}, [f.dados.classe, nivel > 1 && `nível ${nivel}`, detalhe].filter(Boolean).join(', ')),
      max > 0 && h('small', { className: 'gasto' }, `Fôlego ${comSinal(atual)} de ${max}`, h('meter', { min: 0, max, value: atual, 'aria-hidden': 'true' })))));
  return { li, porFoto: (foto) => arte.replaceChildren(h('img', { src: foto, alt: '' })) };
}

// Fotos já buscadas, por versão da ficha: a lista se refaz a cada mudança e não pode baixar tudo de novo.
const fotos = new Map(); // id -> { versao, foto }
async function fotosDe(fichas) {
  const faltam = fichas.filter((f) => fotos.get(f.id)?.versao !== f.atualizada_em);
  const lidas = new Map((await lerFotos(faltam.map((f) => f.id))).map((x) => [x.id, x.foto]));
  for (const f of faltam) fotos.set(f.id, { versao: f.atualizada_em, foto: lidas.get(f.id) });
  return fichas.map((f) => ({ id: f.id, foto: fotos.get(f.id).foto })).filter((x) => x.foto);
}

// As fotos pesam mais que o resto: a lista aparece antes e elas entram depois. pronto avisa quando entraram.
export function elenco(fichas, detalhe, podeTreinar = true) {
  const cartoes = new Map(fichas.map((f) => [f.id, cartaoFicha(f, detalhe(f), podeTreinar)]));
  const pronto = fotosDe(fichas)
    .then((lista) => lista.forEach(({ id, foto }) => cartoes.get(id).porFoto(foto)))
    .catch((e) => console.error(e)); // sem a foto, fica a arte da classe
  return Object.assign(h('ul', { className: 'elenco' }, [...cartoes.values()].map((c) => c.li)), { pronto });
}

// NPCs que o mestre passou para esta conta controlar. Sem nenhum, não aparece nada.
export const folhaDeEmprestadas = (fichas, detalhe = () => '') => fichas.length > 0 && h('section', { className: 'folha' },
  h('h2', {}, 'NPCs emprestados a você'),
  elenco(fichas, detalhe, false),
  h('p', { className: 'ajuda' }, 'Você controla o fôlego e as habilidades. Eles saem daqui quando o mestre tirar ou encerrar a partida em que jogaram.'));

export function botaoCriarFicha(campanhaId = null) {
  return h('button', {
    type: 'button',
    onclick: () => dialogoFormulario('Criar ficha', {
      botao: 'Criar ficha',
      enviar: async (d) => {
        const numero = d.get('numero');
        const id = await criarFicha({ nome: d.get('nome').trim(), numero: numero === '' ? null : Number(numero), campanha_id: campanhaId });
        location.hash = `#/ficha/${id}`;
      },
    },
    campo('Nome do personagem', h('input', { name: 'nome', required: true, maxLength: 60, pattern: '.*\\S.*' })),
    campo('Número da camisa', h('input', { name: 'numero', type: 'number', min: 0, max: 99 }), 'Opcional, de 0 a 99.')),
  }, 'Criar ficha');
}
