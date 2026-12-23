import { h, camisa, campo, dialogoFormulario } from '../dom.js';
import { criarFicha } from '../banco.js';

// Faixa do alto de uma tela: título grande sobre a estampa do tema. imagem é opcional e some atrás do texto.
export function heroi({ titulo, className = '' }, ...conteudo) {
  return h('section', { className: `heroi ${className}` },
    h('div', { className: 'heroi-texto' }, h('h1', {}, titulo), conteudo));
}

export function cartaoFicha(f, detalhe) {
  return h('li', {}, h('a', { href: `#/ficha/${f.id}`, className: 'jogador' },
    camisa(f.numero), h('span', {}, h('b', {}, f.nome), h('small', {}, detalhe))));
}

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
