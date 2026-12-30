import { h, campo, confirmar, avisar, trocarTexto } from '../dom.js';
import * as banco from '../banco.js';
import { mostrar, recarregar } from '../app.js';
import { bate, trazer } from '../juntar.js';
import { clicando, comDialogo } from '../vivo.js';
import { completar, imagemDaClasse, notas, atualizarTextos, repetidos } from '../regras.js';
import { lerClasses } from './classes.js';
import { painelDoJogo } from './jogo.js';
import { cartaDoJogador } from './carta.js';
import { painelDoToken } from './token.js';
import { abas } from './abas.js';
import { abrirExportar } from './exportar.js';

const ESPERA = 700; // ms sem digitar antes de gravar

// Grava sozinho, uma gravação por vez. Se outra pessoa mexeu na mesma ficha, junta as duas mudanças;
// só para quando as duas mudaram a mesma coisa. arrumar deixa os dados lidos do banco como os da tela.
function gravador(ficha, dadosDaTela, estado, arrumar, aoSalvar, salvar) {
  let versao = ficha.atualizada_em;
  let base = { ...ficha, dados: structuredClone(dadosDaTela) }; // o que o banco tem, até onde esta tela sabe
  let atrasada = false; // o banco tem mudança de outra pessoa que ainda não está na tela
  let gravando = false;
  let pendente = {};
  let relogio;
  let fila = Promise.resolve();
  let parado = false;

  // Problema para gravar fica preso no pé da tela: a pessoa pode estar longe do topo.
  const dizer = (problema, ...texto) => { estado.classList.toggle('problema', problema); estado.replaceChildren(...texto); };

  // Camisa ou classe que já é de outro jogador fica presa, e o resto da ficha é gravado.
  // Se foi a campanha que mudou, é ela que fica presa.
  async function tentar(dados) {
    const livres = { ...dados };
    const presos = {};
    let problema = '';
    for (;;) {
      try {
        const nova = Object.keys(livres).length ? await salvar(ficha.id, versao, livres) : versao;
        return { nova, livres, presos, problema };
      } catch (e) {
        const chave = e.repetida && ['campanha_id', e.repetida].find((k) => k in livres);
        if (!chave) throw e;
        presos[chave] = livres[chave];
        delete livres[chave];
        problema ||= `${chave === 'campanha_id' ? 'A ficha não entrou na campanha.' : 'Não salvou.'} ${e.message}`;
      }
    }
  }

  // Outra pessoa gravou antes. Devolve o que gravar de novo, ou nulo se as duas mudaram a mesma coisa.
  async function juntar(meus) {
    const lida = await banco.lerFicha(ficha.id);
    if (!lida) return null;
    const deles = { ...lida, dados: arrumar(lida.dados) };
    if (Object.keys(meus).some((k) => bate(base[k] ?? null, meus[k] ?? null, deles[k] ?? null))) return null;
    trazer(base.dados, dadosDaTela, deles.dados);
    base = deles;
    versao = lida.atualizada_em;
    atrasada = true;
    return 'dados' in meus ? { ...meus, dados: structuredClone(dadosDaTela) } : meus;
  }

  async function gravar() {
    clearTimeout(relogio);
    if (parado || !Object.keys(pendente).length) return;
    // Cópia: os dados da tela continuam mudando enquanto a gravação vai e volta.
    let dados = { ...pendente, ...('dados' in pendente && { dados: structuredClone(pendente.dados) }) };
    pendente = {};
    gravando = true;
    dizer(false, 'Salvando…');
    try {
      let feito = await tentar(dados);
      for (let i = 0; !feito.nova && i < 3; i++) {
        const juntos = await juntar({ ...feito.livres, ...feito.presos });
        if (!juntos) break;
        dados = juntos;
        feito = await tentar(dados);
      }
      const { nova, livres, presos, problema } = feito;
      if (nova) {
        versao = nova;
        base = { ...base, ...livres };
        aoSalvar(livres);
        if (problema) {
          pendente = { ...presos, ...pendente };
          dizer(true, problema);
        } else if (!Object.keys(pendente).length) dizer(false, 'Salvo');
        return;
      }
      parado = true;
      pendente = { ...dados, ...pendente };
      dizer(true, 'Esta ficha mudou em outro lugar, e sua última alteração não foi salva. ',
        h('button', { type: 'button', onclick: () => { pendente = {}; mostrar(); } }, 'Carregar a versão atual'));
    } catch (e) {
      pendente = { ...dados, ...pendente };
      dizer(true, `Não salvou. ${e.message} `, h('button', { type: 'button', onclick: agora }, 'Tentar de novo'));
    } finally {
      gravando = false;
    }
  }
  const agora = () => (fila = fila.then(gravar));
  return {
    agora,
    falta: () => Object.keys(pendente).length > 0,
    ocupado: () => gravando || Object.keys(pendente).length > 0,
    versao: () => versao,
    atrasada: () => atrasada,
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
      classe.textContent = [dados.classe || 'Sem classe', f.aviso].filter(Boolean).join(', ');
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
  const emprestada = !minha && f.emprestimo?.jogador_id === eu.id;
  const campanhas = minha ? await banco.listarCampanhas() : [];
  // Cópia solta de um personagem que já joga numa campanha: é fácil abrir a errada, e nela não entra XP nem treino.
  const igual = (x) => x.nome.trim().toLowerCase() === f.nome.trim().toLowerCase();
  const emJogo = minha && !f.campanha_id && (await banco.minhasFichas()).find((x) => x.campanha && igual(x));
  const copia = emJogo && h('p', { className: 'folha', role: 'note' },
    h('b', {}, 'Esta é uma cópia sem campanha. '), 'Ela não recebe XP nem treino. ',
    h('a', { href: `#/ficha/${emJogo.id}` }, `Abrir a ficha de ${emJogo.nome} que joga em ${emJogo.campanha.nome}`));

  const estado = h('p', { className: 'estado', role: 'status' }, 'Salvo');
  // O mestre pode repetir camisa ou classe na ficha de um jogador, mas fica sabendo.
  let conferida = JSON.stringify([f.numero, f.dados.classeSlug || f.dados.classe]);
  const avisarRepetida = async () => {
    const atual = { numero: numero.value === '' ? null : Number(numero.value), dados };
    const chave = JSON.stringify([atual.numero, dados.classeSlug || dados.classe]);
    if (minha || emprestada || !f.campanha_id || chave === conferida) return;
    conferida = chave;
    const outras = (await banco.fichasDaCampanha(f.campanha_id)).filter((x) => x.id !== id && x.dono_id !== eu.id);
    const iguais = repetidos(atual, outras);
    if (iguais.length) avisar(`Salvo, mas ${iguais.join(' e ')} já ${iguais.length > 1 ? 'estão' : 'está'} com outro jogador da campanha.`);
  };
  // Sem a lista de classes, a ficha abre com os textos que já tinha.
  const classes = await lerClasses().catch((e) => { console.error(e); return []; });
  const arrumar = (d) => { const pronta = completar(d, f.feitos); atualizarTextos(pronta, classes); return pronta; };
  const dados = arrumar(f.dados);
  const g = gravador(f, dados, estado, arrumar, () => avisarRepetida().catch((e) => console.error(e)),
    emprestada ? banco.salvarEmprestada : banco.salvarFicha);
  const mudarSeValido = (chave, valor) => (e) => { if (e.target.reportValidity()) g.mudar({ [chave]: valor(e.target.value) }); };

  const nome = h('input', { value: f.nome, required: true, maxLength: 60, pattern: '.*\\S.*', oninput: mudarSeValido('nome', (v) => v.trim()) });
  const numero = h('input', { type: 'number', min: 0, max: 99, value: f.numero ?? '', oninput: mudarSeValido('numero', (v) => (v === '' ? null : Number(v))) });
  const anotacoes = h('textarea', { rows: 10, maxLength: 20000, value: f.anotacoes, oninput: (e) => g.mudar({ anotacoes: e.target.value }) });
  const campanha = minha && h('select', { onchange: (e) => { if (copia) copia.hidden = Boolean(e.target.value); g.mudar({ campanha_id: e.target.value || null }); g.agora(); } },
    h('option', { value: '' }, 'Sem campanha'),
    campanhas.map((c) => h('option', { value: c.id }, c.nome)));
  if (campanha) campanha.value = f.campanha_id ?? '';

  let foto = f.foto;
  let [fotoDaCarta, fotoDoToken, tokenPronto] = [f.foto_carta, f.foto_token, f.token_pronto]; // o que está na tela, para exportar
  const carta = cartaDoJogador({
    foto,
    fotoDaCarta: f.foto_carta,
    lerNome: () => nome.value.trim(),
    dados,
    mudarFoto: (nova) => { foto = nova; alto.atualizar(foto); token.atualizar(); g.mudar({ foto }); },
    mudarFotoDaCarta: (nova) => { fotoDaCarta = nova; g.mudar({ foto_carta: nova }); },
  });
  const token = painelDoToken({
    dados,
    foto: f.foto_token,
    pronto: f.token_pronto,
    lerFotoDoPersonagem: () => foto,
    lerNome: () => nome.value.trim(),
    lerNumero: () => numero.value,
    mudarFoto: (nova) => { fotoDoToken = nova; g.mudar({ foto_token: nova, dados }); },
    mudarPronto: (novo) => { tokenPronto = novo; g.mudar({ token_pronto: novo }); },
    mudarDados: () => g.mudar({ dados }),
  });
  const refazer = () => { carta.atualizar(); alto.atualizar(foto); token.atualizar(); };
  // As classes dos outros jogadores. Na ficha do próprio mestre (NPC), nenhuma conta.
  const lerPegas = async () => {
    const cid = minha ? campanha.value : f.campanha_id;
    const npc = minha && campanhas.find((c) => c.id === cid)?.mestre_id === eu.id;
    return { pegas: cid && !npc ? await banco.classesPegas(cid) : [], travar: minha };
  };
  const jogo = painelDoJogo(dados, f.feitos, () => { refazer(); g.mudar({ dados }); }, f.campanha?.mestre_id === eu.id, lerPegas, emprestada, !f.campanha);
  const alto = capa({ aviso: emprestada ? 'NPC emprestado a você pelo mestre' : !minha && `ficha de ${f.dono.usuario}` }, () => nome.value.trim(), () => numero.value, dados, jogo.marcas);
  alto.atualizar(foto);
  nome.addEventListener('input', refazer);
  numero.addEventListener('input', refazer);

  const { barra, paineis } = abas({
    rota: `#/ficha/${id}`, atual: aba, rotulo: 'Partes da ficha',
    itens: emprestada ? [
      { id: 'habilidades', nome: 'Habilidades', conteudo: jogo.classe },
      { id: 'atributos', nome: 'Atributos', conteudo: jogo.atributos },
    ] : [
      {
        id: 'jogador',
        nome: 'Jogador',
        conteudo: [
          carta.secao,
          jogo.nivel,
          h('section', { className: 'folha' },
            h('h2', {}, 'Dados do jogador'),
            h('div', { className: 'identidade' },
              campo('Número', numero), campo('Nome do personagem', nome),
              minha && campo('Campanha', campanha)),
            h('div', { className: 'pessoais' }, jogo.pessoais)),
          h('div', { className: 'acoes' }, h('button', {
            type: 'button',
            onclick: () => abrirExportar({
              nome: nome.value.trim() || f.nome, numero: numero.value === '' ? null : Number(numero.value), anotacoes: anotacoes.value,
              dados, feitos: f.feitos, foto, foto_carta: fotoDaCarta, foto_token: fotoDoToken, token_pronto: tokenPronto,
            }),
          }, 'Exportar JSON'),
          minha && h('button', {
            type: 'button', className: 'perigo',
            onclick: () => confirmar(`Apagar ${f.nome}?`, 'A ficha não volta depois de apagada.', 'Apagar ficha',
              async () => { await banco.apagarFicha(id); g.descartar(); location.hash = '#/'; }),
          }, 'Apagar ficha')),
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

  // Troca a tela pela versão nova só quando nada se perde: sem gravação no meio, janela aberta, campo inválido ou habilidade em edição.
  const ocupada = () => g.ocupado() || Boolean(document.querySelector('.editar-hab:not([hidden])'));
  const pode = () => !ocupada() && !clicando() && !comDialogo() && !document.activeElement?.matches(':invalid');
  const olhar = async () => {
    if (g.ocupado()) return;
    const antes = g.versao();
    const [[agora], classesDeAgora] = await Promise.all([banco.versoesDasFichas([id]), lerClasses().catch(() => classes)]);
    if (g.ocupado() || g.versao() !== antes) return;
    if (!agora) { mostrar(); return; }
    if ((g.atrasada() || agora.atualizada_em !== antes || classesDeAgora !== classes) && pode()) await recarregar(pode);
  };

  return {
    titulo: f.nome,
    olhar,
    ocupada,
    aoSair: async () => {
      removeEventListener('beforeunload', fechando);
      document.removeEventListener('visibilitychange', escondendo);
      await g.agora();
      if (g.falta()) avisar(`A última alteração em ${f.nome} não foi salva.`);
    },
    conteudo: [alto.el, ...(copia ? [copia] : []), h('div', { className: 'fixa' }, jogo.folego, barra), estado, ...paineis],
  };
}
