import { h, campo, confirmar, avisar } from '../dom.js';
import * as banco from '../banco.js';
import { mostrar } from '../app.js';
import { completar } from '../regras.js';
import { painelDoJogo } from './jogo.js';
import { cartaDoJogador } from './carta.js';

const ESPERA = 700; // ms sem digitar antes de gravar

// Grava sozinho, uma gravação por vez, e para se outra pessoa mexeu na mesma ficha.
function gravador(ficha, estado) {
  let versao = ficha.atualizada_em;
  let pendente = {};
  let relogio;
  let fila = Promise.resolve();
  let parado = false;

  async function gravar() {
    clearTimeout(relogio);
    if (parado || !Object.keys(pendente).length) return;
    const dados = pendente;
    pendente = {};
    estado.replaceChildren('Salvando…');
    try {
      const nova = await banco.salvarFicha(ficha.id, versao, dados);
      if (nova) {
        versao = nova;
        if (!Object.keys(pendente).length) estado.replaceChildren('Salvo');
        return;
      }
      parado = true;
      pendente = { ...dados, ...pendente };
      estado.replaceChildren('Esta ficha mudou em outro lugar, e sua última alteração não foi salva. ',
        h('button', { type: 'button', onclick: () => { pendente = {}; mostrar(); } }, 'Carregar a versão atual'));
    } catch (e) {
      pendente = { ...dados, ...pendente };
      estado.replaceChildren(`Não salvou. ${e.message} `, h('button', { type: 'button', onclick: agora }, 'Tentar de novo'));
    }
  }
  const agora = () => (fila = fila.then(gravar));
  return {
    agora,
    falta: () => Object.keys(pendente).length > 0,
    descartar() { parado = true; pendente = {}; clearTimeout(relogio); },
    mudar(dados) {
      Object.assign(pendente, dados);
      clearTimeout(relogio);
      relogio = setTimeout(agora, ESPERA);
    },
  };
}

export async function telaFicha(id) {
  const eu = banco.quemSou();
  const f = await banco.lerFicha(id);
  if (!f) throw new Error('Esta ficha não existe mais ou você não tem acesso a ela.');
  const minha = f.dono_id === eu.id;
  const campanhas = minha ? await banco.listarCampanhas() : [];

  const estado = h('p', { className: 'estado', role: 'status' }, 'Salvo');
  const g = gravador(f, estado);
  const mudarSeValido = (chave, valor) => (e) => { if (e.target.reportValidity()) g.mudar({ [chave]: valor(e.target.value) }); };

  const nome = h('input', { value: f.nome, required: true, maxLength: 60, pattern: '.*\\S.*', oninput: mudarSeValido('nome', (v) => v.trim()) });
  const numero = h('input', { type: 'number', min: 0, max: 99, value: f.numero ?? '', oninput: mudarSeValido('numero', (v) => (v === '' ? null : Number(v))) });
  const anotacoes = h('textarea', { rows: 10, maxLength: 20000, value: f.anotacoes, oninput: (e) => g.mudar({ anotacoes: e.target.value }) });
  const campanha = minha && h('select', { onchange: (e) => { g.mudar({ campanha_id: e.target.value || null }); g.agora(); } },
    h('option', { value: '' }, 'Sem campanha'),
    campanhas.map((c) => h('option', { value: c.id }, c.nome)));
  if (campanha) campanha.value = f.campanha_id ?? '';

  const dados = completar(f.dados);
  const carta = cartaDoJogador({
    foto: f.foto,
    lerNome: () => nome.value.trim(),
    dados,
    mudarFoto: (foto) => g.mudar({ foto }),
  });
  nome.addEventListener('input', carta.atualizar);
  const jogo = painelDoJogo(dados, () => { carta.atualizar(); g.mudar({ dados }); });

  const fechando = (e) => { if (g.falta()) e.preventDefault(); };
  const escondendo = () => { if (document.hidden) g.agora(); };
  addEventListener('beforeunload', fechando);
  document.addEventListener('visibilitychange', escondendo);

  return {
    titulo: f.nome,
    aoSair: async () => {
      removeEventListener('beforeunload', fechando);
      document.removeEventListener('visibilitychange', escondendo);
      await g.agora();
      if (g.falta()) avisar(`A última alteração em ${f.nome} não foi salva.`);
    },
    conteudo: [
      h('section', { className: 'folha ficha' },
        h('div', { className: 'cabeca' },
          h('h1', {}, minha ? 'Ficha' : `Ficha de ${f.dono.usuario}`), estado),
        h('div', { className: 'identidade' },
          campo('Número', numero), campo('Nome do personagem', nome),
          minha && campo('Campanha', campanha)),
        h('div', { className: 'pessoais' }, jogo.pessoais)),
      carta.secao,
      ...jogo.secoes,
      h('section', { className: 'folha' },
        h('h2', {}, 'Anotações'),
        campo('Texto livre', anotacoes, f.campanha && !minha
          ? 'O jogador também vê e edita este texto.'
          : 'O mestre da campanha também vê e edita este texto. Os outros jogadores não.')),
      minha && h('button', {
        type: 'button', className: 'perigo solto',
        onclick: () => confirmar(`Apagar ${f.nome}?`, 'A ficha não volta depois de apagada.', 'Apagar ficha',
          async () => { await banco.apagarFicha(id); g.descartar(); location.hash = '#/'; }),
      }, 'Apagar ficha'),
    ].filter(Boolean),
  };
}
