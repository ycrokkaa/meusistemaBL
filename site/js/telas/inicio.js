import { h, campo, dialogoFormulario } from '../dom.js';
import { quemSou, listarCampanhas, criarCampanha, entrarNaCampanha, minhasFichas } from '../banco.js';
import { cartaoFicha, botaoCriarFicha } from './pecas.js';

const criar = () => dialogoFormulario('Criar campanha', {
  botao: 'Criar campanha',
  enviar: async (d) => { location.hash = `#/campanha/${await criarCampanha(d.get('nome').trim())}`; },
}, campo('Nome da campanha', h('input', { name: 'nome', required: true, maxLength: 60, pattern: '.*\\S.*' }), 'Você vira o mestre dela.'));

const entrar = () => dialogoFormulario('Entrar numa campanha', {
  botao: 'Entrar na campanha',
  enviar: async (d) => { location.hash = `#/campanha/${await entrarNaCampanha(d.get('codigo'))}`; },
}, campo('Código', h('input', { name: 'codigo', required: true, className: 'codigo', autocomplete: 'off', spellcheck: false }), 'São 8 letras e números. Quem passa é o mestre.'));

export async function telaInicio() {
  const [campanhas, fichas] = await Promise.all([listarCampanhas(), minhasFichas()]);
  const eu = quemSou();
  return {
    conteudo: [
      h('section', { className: 'folha' },
        h('div', { className: 'cabeca' }, h('h1', {}, 'Campanhas'),
          h('div', { className: 'acoes' },
            h('button', { type: 'button', onclick: entrar }, 'Entrar com código'),
            h('button', { type: 'button', className: 'principal', onclick: criar }, 'Criar campanha'))),
        campanhas.length
          ? h('ul', { className: 'linhas' }, campanhas.map((c) => {
            const mestro = c.mestre_id === eu.id;
            return h('li', {}, h('a', { href: `#/campanha/${c.id}` },
              h('b', {}, c.nome),
              h('span', { className: mestro ? 'papel mestre' : 'papel' }, mestro ? 'Você é o mestre' : `Mestre: ${c.mestre.usuario}`)));
          }))
          : h('p', { className: 'vazio' }, 'Você ainda não está em nenhuma campanha. Crie a sua ou entre com o código que o mestre passou.')),
      h('section', { className: 'folha' },
        h('div', { className: 'cabeca' }, h('h2', {}, 'Minhas fichas'), botaoCriarFicha()),
        fichas.length
          ? h('ul', { className: 'elenco' }, fichas.map((f) => cartaoFicha(f, f.campanha?.nome ?? 'Sem campanha')))
          : h('p', { className: 'vazio' }, 'Nenhuma ficha ainda. Crie a primeira e escolha a campanha depois, se quiser.')),
    ],
  };
}
