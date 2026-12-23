import { h, campo, confirmar, avisar, trocarTexto } from '../dom.js';
import * as banco from '../banco.js';
import { mostrar } from '../app.js';
import { completar, imagemDaClasse, notas, atualizarTextos } from '../regras.js';
import { lerClasses } from './classes.js';
import { painelDoJogo } from './jogo.js';
import { cartaDoJogador } from './carta.js';
import { painelDoToken } from './token.js';
import { abas } from './abas.js';

const ESPERA = 700; // ms sem digitar antes de gravar

// Grava sozinho, uma gravação por vez, e para se outra pessoa mexeu na mesma ficha.
function gravador(ficha, estado) {
  let versao = ficha.atualizada_em;
  let pendente = {};
  let relogio;
  let fila = Promise.resolve();
  let parado = false;

  // Problema para gravar fica preso no pé da tela: a pessoa pode estar longe do topo.
  const dizer = (problema, ...texto) => { estado.classList.toggle('problema', problema); estado.replaceChildren(...texto); };

  async function gravar() {
    clearTimeout(relogio);
    if (parado || !Object.keys(pendente).length) return;
    const dados = pendente;
    pendente = {};
    dizer(false, 'Salvando…');
    try {
      const nova = await banco.salvarFicha(ficha.id, versao, dados);
      if (nova) {
        versao = nova;
        if (!Object.keys(pendente).length) dizer(false, 'Salvo');
        return;
      }
      parado = true;
      pendente = { ...dados, ...pendente };
      dizer(true, 'Esta ficha mudou em outro lugar, e sua última alteração não foi salva. ',
        h('button', { type: 'button', onclick: () => { pendente = {}; mostrar(); } }, 'Carregar a versão atual'));
    } catch (e) {
      pendente = { ...dados, ...pendente };
      dizer(true, `Não salvou. ${e.message} `, h('button', { type: 'button', onclick: agora }, 'Tentar de novo'));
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

// A capa mostra quem é o personagem e os números que valem em qualquer aba.
function capa(f, lerNome, lerNumero, dados, marcas) {
  const arte = h('div', { className: 'heroi-arte', 'aria-hidden': 'true' });
  const numero = h('span', { className: 'heroi-numero', 'aria-hidden': 'true' });
  const nome = h('h1', {});
  const classe = h('p', { className: 'heroi-classe' });
  const ovr = h('dd', {});
  return {
    el: h('section', { className: 'heroi heroi-ficha' }, numero, arte,
      h('div', { className: 'heroi-texto' }, nome, classe,
        h('dl', { className: 'marcas' },
          h('div', {}, h('dt', {}, 'OVR'), ovr),
          marcas))),
    atualizar(foto) {
      nome.textContent = lerNome();
      numero.textContent = lerNumero();
      classe.textContent = [dados.classe || 'Sem classe', f.donoNome && `ficha de ${f.donoNome}`].filter(Boolean).join(', ');
      trocarTexto(ovr, notas(dados).geral);
      const src = foto || imagemDaClasse(dados.classeSlug);
      if ((arte.firstChild?.getAttribute('src') ?? null) !== src) arte.replaceChildren(...(src ? [h('img', { src, alt: '' })] : []));
    },
  };
}

export async function telaFicha(id, aba) {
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
  // Sem a lista de classes, a ficha abre com os textos que já tinha.
  if (dados.classeSlug) await lerClasses().then((classes) => atualizarTextos(dados, classes)).catch((e) => console.error(e));
  let foto = f.foto;
  const carta = cartaDoJogador({
    foto,
    fotoDaCarta: f.foto_carta,
    lerNome: () => nome.value.trim(),
    dados,
    mudarFoto: (nova) => { foto = nova; alto.atualizar(foto); token.atualizar(); g.mudar({ foto }); },
    mudarFotoDaCarta: (nova) => g.mudar({ foto_carta: nova }),
  });
  const token = painelDoToken({
    dados,
    foto: f.foto_token,
    lerFotoDoPersonagem: () => foto,
    lerNome: () => nome.value.trim(),
    lerNumero: () => numero.value,
    mudarFoto: (nova) => g.mudar({ foto_token: nova, dados }),
    mudarDados: () => g.mudar({ dados }),
  });
  const refazer = () => { carta.atualizar(); alto.atualizar(foto); token.atualizar(); };
  const jogo = painelDoJogo(dados, () => { refazer(); g.mudar({ dados }); }, f.campanha?.mestre_id === eu.id);
  const alto = capa({ donoNome: !minha && f.dono.usuario }, () => nome.value.trim(), () => numero.value, dados, jogo.marcas);
  alto.atualizar(foto);
  nome.addEventListener('input', refazer);
  numero.addEventListener('input', refazer);

  const { barra, paineis } = abas({
    rota: `#/ficha/${id}`, atual: aba, rotulo: 'Partes da ficha',
    itens: [
      {
        id: 'jogador',
        nome: 'Jogador',
        conteudo: [
          carta.secao,
          h('section', { className: 'folha' },
            h('h2', {}, 'Dados do jogador'),
            h('div', { className: 'identidade' },
              campo('Número', numero), campo('Nome do personagem', nome),
              minha && campo('Campanha', campanha)),
            h('div', { className: 'pessoais' }, jogo.pessoais)),
          minha && h('button', {
            type: 'button', className: 'perigo solto',
            onclick: () => confirmar(`Apagar ${f.nome}?`, 'A ficha não volta depois de apagada.', 'Apagar ficha',
              async () => { await banco.apagarFicha(id); g.descartar(); location.hash = '#/'; }),
          }, 'Apagar ficha'),
        ],
      },
      { id: 'atributos', nome: 'Atributos', conteudo: jogo.atributos },
      { id: 'habilidades', nome: 'Habilidades', conteudo: jogo.classe },
      { id: 'token', nome: 'Token', conteudo: token.secao },
      {
        id: 'anotacoes',
        nome: 'Anotações',
        conteudo: h('section', { className: 'folha' },
          h('h2', {}, 'Anotações'),
          campo('Texto livre', anotacoes, f.campanha && !minha
            ? 'O jogador também vê e edita este texto.'
            : 'O mestre da campanha também vê e edita este texto. Os outros jogadores não.')),
      },
    ],
  });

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
    conteudo: [alto.el, h('div', { className: 'fixa' }, jogo.folego, barra), estado, ...paineis],
  };
}
