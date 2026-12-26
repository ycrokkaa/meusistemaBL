import { h, campo, dialogoFormulario } from '../dom.js';
import { recarregar } from '../app.js';
import { clicando, seMudou } from '../vivo.js';
import { quemSou, novidades, listarCampanhas, criarCampanha, entrarNaCampanha, minhasFichas, fichasEmprestadas } from '../banco.js';
import { botaoImportar } from './importar.js';
import { elenco, heroi, botaoCriarFicha, folhaDeEmprestadas } from './pecas.js';

const criar = () => dialogoFormulario('Criar campanha', {
  botao: 'Criar campanha',
  enviar: async (d) => { location.hash = `#/campanha/${await criarCampanha(d.get('nome').trim())}`; },
}, campo('Nome da campanha', h('input', { name: 'nome', required: true, maxLength: 60, pattern: '.*\\S.*' }), 'Você vira o mestre dela.'));

const entrar = () => dialogoFormulario('Entrar numa campanha', {
  botao: 'Entrar na campanha',
  enviar: async (d) => { location.hash = `#/campanha/${await entrarNaCampanha(d.get('codigo'))}`; },
}, campo('Código', h('input', { name: 'codigo', required: true, className: 'codigo', autocomplete: 'off', spellcheck: false }), 'São 8 letras e números. Quem passa é o mestre.'));

export async function telaInicio() {
  const marca = await novidades();
  const [campanhas, fichas, emprestadas] = await Promise.all([listarCampanhas(), minhasFichas(), fichasEmprestadas()]);
  const eu = quemSou();
  fichas.sort((a, b) => !a.campanha_id - !b.campanha_id); // as que jogam numa campanha vêm antes das soltas
  return {
    olhar: seMudou(marca, () => novidades(), () => recarregar(() => !clicando())),
    conteudo: [
      heroi({ titulo: 'Campanhas' },
        h('div', { className: 'acoes' },
          h('button', { type: 'button', className: 'principal', onclick: criar }, 'Criar campanha'),
          h('button', { type: 'button', onclick: entrar }, 'Entrar com código'))),
      campanhas.length
        ? h('ul', { className: 'campanhas' }, campanhas.map((c) => {
          const mestro = c.mestre_id === eu.id;
          return h('li', {}, h('a', { href: `#/campanha/${c.id}` },
            h('b', {}, c.nome),
            h('span', { className: mestro ? 'papel mestre' : 'papel' }, mestro ? 'Você é o mestre' : `Mestre: ${c.mestre.usuario}`)));
        }))
        : h('p', { className: 'folha vazio' }, 'Você ainda não está em nenhuma campanha. Crie a sua ou entre com o código que o mestre passou.'),
      folhaDeEmprestadas(emprestadas, (f) => f.campanha?.nome),
      h('section', { className: 'folha' },
        h('div', { className: 'cabeca' }, h('h2', {}, 'Minhas fichas'),
          h('div', { className: 'acoes' }, botaoImportar(fichas), botaoCriarFicha())),
        fichas.length
          ? elenco(fichas, (f) => f.campanha?.nome ?? 'Sem campanha')
          : h('p', { className: 'vazio' }, 'Nenhuma ficha ainda. Crie a primeira e escolha a campanha depois, se quiser.')),
    ],
  };
}
