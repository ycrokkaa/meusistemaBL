import { h, campo, avisar, confirmar, dialogoFormulario } from '../dom.js';
import * as banco from '../banco.js';
import { mostrar, recarregar } from '../app.js';
import { clicando, mudou, seMudou, viva } from '../vivo.js';
import { abas } from './abas.js';
import { abaPartidas } from './partidas.js';
import { abaTabelas } from './tabelas.js';
import { abaEscudo } from './escudo.js';
import { abaImportantes } from './importantes.js';
import { botaoImportar } from './importar.js';
import { abaNpcs } from './npcs.js';
import { abaClasses } from './pegas.js';
import { elenco as listaDeFichas, heroi, botaoCriarFicha, folhaDeEmprestadas } from './pecas.js';

const linkDe = (codigo) => `${location.origin}${location.pathname}#/convite/${codigo}`;

function convite(id, codigo) {
  const texto = h('strong', { className: 'codigo' }, codigo);
  return h('section', { className: 'folha convite' },
    h('div', {}, h('h2', {}, 'Código de convite'), texto),
    h('div', { className: 'acoes' },
      h('button', {
        type: 'button', className: 'principal',
        onclick: async () => {
          try { await navigator.clipboard.writeText(linkDe(texto.textContent)); avisar('Link copiado. Mande para o grupo.'); } catch { avisar('O navegador não deixou copiar. Passe o código para o grupo.'); }
        },
      }, 'Copiar link'),
      h('button', {
        type: 'button',
        onclick: () => confirmar('Trocar o código?', 'O código e o link atuais param de funcionar. Quem já entrou continua na campanha.', 'Trocar código',
          async () => { texto.textContent = await banco.trocarCodigo(id); avisar('Código trocado.'); }),
      }, 'Trocar código')));
}

function editar(c) {
  dialogoFormulario('Editar campanha', {
    botao: 'Salvar',
    enviar: async (d) => { await banco.editarCampanha(c.id, { nome: d.get('nome').trim(), descricao: d.get('descricao') }); mostrar(); },
  },
  campo('Nome da campanha', h('input', { name: 'nome', required: true, maxLength: 60, pattern: '.*\\S.*', value: c.nome })),
  campo('Descrição', h('textarea', { name: 'descricao', rows: 5, maxLength: 2000, value: c.descricao }), 'Todos na campanha leem.'));
}

export async function telaCampanha(id, aba) {
  const eu = banco.quemSou();
  const marca = await banco.novidades(id);
  const c = await banco.lerCampanha(id);
  if (!c) throw new Error('Esta campanha não existe mais ou você não participa dela.');
  const mestre = c.mestre_id === eu.id;
  const tirar = (p) => confirmar(`Tirar ${p.jogador.usuario} da campanha?`,
    'As fichas dessa pessoa saem junto, mas continuam na conta dela. Para ela não voltar com o mesmo código, troque o código depois.', 'Tirar da campanha',
    async () => { await banco.tirarParticipante(id, p.jogador_id); mudou(); });

  // O mestre não é jogador da própria campanha: as fichas dele aqui são os NPCs.
  const npcs = () => viva(async () => {
    const [fichas, participantes] = await Promise.all([banco.fichasDaCampanha(id), banco.listarParticipantes(id)]);
    return [abaNpcs(c, fichas.filter((f) => f.dono_id === eu.id), participantes)].flat();
  });

  const elenco = () => viva(async () => {
    const [participantes, fichas, codigo, emprestadas] = await Promise.all([
      banco.listarParticipantes(id), banco.fichasDaCampanha(id), mestre ? banco.lerCodigo(id) : null, mestre ? [] : banco.fichasEmprestadas(id),
    ]);
    const doElenco = mestre ? fichas.filter((f) => f.dono_id !== eu.id) : fichas;
    return [h('section', { className: 'folha' },
        h('div', { className: 'cabeca' }, h('h2', {}, mestre ? 'Fichas dos jogadores' : 'Minhas fichas nesta campanha'),
          !mestre && h('div', { className: 'acoes' }, botaoImportar(fichas, id), botaoCriarFicha(id))),
        doElenco.length
          ? listaDeFichas(doElenco, (f) => (f.dono_id === eu.id ? 'Sua ficha' : f.dono.usuario))
          : h('p', { className: 'vazio' }, mestre ? 'As fichas aparecem aqui quando os jogadores colocarem uma na campanha. As suas ficam na aba NPCs.' : 'Crie uma ficha aqui, ou abra uma que você já tem e escolha esta campanha.')),
      folhaDeEmprestadas(emprestadas),
      mestre && convite(id, codigo),
      h('section', { className: 'folha' },
        h('h2', {}, 'Jogadores'),
        participantes.length
          ? h('ul', { className: 'linhas' }, participantes.map((p) => h('li', {}, h('div', {},
            h('b', {}, p.jogador.usuario),
            mestre && h('button', { type: 'button', className: 'discreto', 'aria-label': `Tirar ${p.jogador.usuario} da campanha`, onclick: () => tirar(p) }, 'Tirar')))))
          : h('p', { className: 'vazio' }, 'Ninguém entrou ainda. Mande o link de convite para o grupo.'))];
  });

  const ajustes = () => h('section', { className: 'folha' },
    h('h2', {}, 'Ajustes'),
    mestre
      ? h('div', { className: 'acoes' },
        h('button', { type: 'button', onclick: () => editar(c) }, 'Editar campanha'),
        h('button', {
          type: 'button', className: 'perigo',
          onclick: () => confirmar(`Apagar ${c.nome}?`, 'A campanha some para todos e não volta. As fichas continuam na conta de cada jogador.', 'Apagar campanha',
            async () => { await banco.apagarCampanha(id); location.hash = '#/'; }),
        }, 'Apagar campanha'))
      : h('button', {
        type: 'button', className: 'perigo solto',
        onclick: () => confirmar('Sair da campanha?', 'Suas fichas continuam na sua conta. Para voltar, você precisa do código.', 'Sair da campanha',
          async () => { await banco.tirarParticipante(id, eu.id); location.hash = '#/'; }),
      }, 'Sair da campanha'));

  const { barra, paineis } = abas({
    rota: `#/campanha/${id}`, atual: aba, rotulo: 'Partes da campanha',
    itens: [
      { id: 'elenco', nome: 'Elenco', conteudo: elenco },
      mestre && { id: 'npcs', nome: 'NPCs', conteudo: npcs },
      { id: 'classes', nome: 'Classes', conteudo: () => viva(() => abaClasses(c, mestre)) },
      { id: 'partidas', nome: 'Partidas', conteudo: () => abaPartidas(c, mestre) },
      { id: 'tabelas', nome: 'Classificação', conteudo: () => abaTabelas(c, mestre) },
      { id: 'importantes', nome: 'Tabelas importantes', conteudo: abaImportantes },
      mestre && { id: 'escudo', nome: 'Escudo do mestre', conteudo: () => abaEscudo(c) },
      { id: 'ajustes', nome: 'Ajustes', conteudo: ajustes },
    ],
  });

  // O nome e a descrição estão no alto da tela; o resto se refaz dentro de cada aba.
  const olhar = seMudou(marca, () => banco.novidades(id), async () => {
    const agora = await banco.lerCampanha(id);
    if (!agora) { mostrar(); return true; }
    if (agora.nome !== c.nome || agora.descricao !== c.descricao) return recarregar(() => !clicando());
    mudou();
    return true;
  });

  return {
    titulo: c.nome,
    olhar,
    conteudo: [
      heroi({ titulo: c.nome },
        h('p', { className: mestre ? 'papel mestre' : 'papel' }, mestre ? 'Você é o mestre' : `Mestre: ${c.mestre.usuario}`),
        c.descricao && h('p', { className: 'descricao' }, c.descricao)),
      h('div', { className: 'fixa' }, barra),
      ...paineis,
    ],
  };
}
