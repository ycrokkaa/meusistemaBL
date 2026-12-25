// O que as três páginas da extensão têm em comum: conta do site, fichas em dia e pedidos de furtivo.
import OBR from '../vendor/obr.js';
import * as banco from '../js/banco.js';
import { h, campo, formulario } from '../js/dom.js';
import { lerClasses } from '../js/telas/classes.js';
import { COPIA, FURTIVO, estaFurtivo, fichaDoToken } from './regras.js';

export { OBR };
const ESPERA = 5000; // ms entre uma olhada e outra nas fichas ligadas

export const naMesa = () => new Promise((pronto) => { OBR.onReady(pronto); });
export const comErro = (acao) => async (...a) => {
  try { await acao(...a); } catch (e) {
    console.error(e);
    OBR.notification.show(String(e?.message ?? 'Algo deu errado no Owlbear.').slice(0, 250), 'ERROR').catch(() => {});
  }
};

// As janelas da extensão avisam umas às outras quando gravam, para os números não esperarem a próxima olhada.
const canal = new BroadcastChannel('owlbear-ficha');
export const avisarQueGravei = () => canal.postMessage('gravei');

// Um clique de cada vez, na ordem: cada conta parte do que a anterior gravou.
let fila = Promise.resolve();
export const naFila = (acao) => {
  const vez = fila.then(acao);
  fila = vez.catch(() => {}); // um erro não trava os próximos cliques
  return vez;
};

// Mantém em memória as fichas ligadas aos tokens da cena. O banco só entrega as que a conta pode ver.
export function fichasEmDia(aoMudar) {
  let ids = [];
  let fichas = new Map();
  let vez = 0;
  async function olhar() {
    const minha = ++vez;
    const novas = new Map();
    if (ids.length && banco.quemSou()) {
      const versoes = await banco.versoesDasFichas(ids);
      const mudaram = versoes.filter((v) => fichas.get(v.id)?.atualizada_em !== v.atualizada_em).map((v) => v.id);
      const lidas = new Map((mudaram.length ? await banco.fichasPorId(mudaram) : []).map((f) => [f.id, f]));
      for (const { id } of versoes) if (lidas.has(id) || fichas.has(id)) novas.set(id, lidas.get(id) ?? fichas.get(id));
    }
    if (minha !== vez) return;
    const mudou = novas.size !== fichas.size || [...novas].some(([id, f]) => fichas.get(id) !== f);
    fichas = novas;
    if (mudou) aoMudar();
  }
  const semParar = () => olhar().catch((e) => console.error(e)); // sem internet: fica o último número e tenta de novo
  setInterval(semParar, ESPERA);
  canal.addEventListener('message', semParar);
  return {
    get: (id) => fichas.get(id),
    olhar: semParar,
    seguir(tokens) {
      const agora = [...new Set(tokens.map(fichaDoToken).filter(Boolean))].sort();
      if (agora.join() === ids.join()) return;
      ids = agora;
      semParar();
    },
  };
}

// Avisa com a lista nova sempre que uma classe muda no site.
export function seguirClasses(aoMudar) {
  let antes;
  const olhar = async () => {
    const agora = await lerClasses();
    if (agora === antes) return;
    antes = agora;
    aoMudar(agora);
  };
  const semParar = () => olhar().catch((e) => console.error(e));
  semParar();
  setInterval(semParar, 3 * ESPERA);
}

// O clique pode ter sido na cópia local do token furtivo: vale o original.
export const originais = (itens) => itens.map((i) => i.metadata[COPIA] ?? i.id);

export async function trocarFurtivo(ids) {
  const [papel, eu, itens] = await Promise.all([OBR.player.getRole(), OBR.player.getId(), OBR.scene.items.getItems(ids)]);
  const meus = itens.filter((i) => papel === 'GM' || i.createdUserId === eu);
  if (!meus.length) throw new Error('Só o dono do token e o mestre mudam o furtivo.');
  const pedido = meus.every(estaFurtivo) ? 'sair' : 'entrar';
  await OBR.scene.items.updateItems(meus.map((i) => i.id), (tokens) => {
    for (const t of tokens) if (estaFurtivo(t) !== (pedido === 'entrar')) t.metadata[FURTIVO] = pedido;
  });
  if (papel === 'GM' || (await OBR.party.getPlayers()).some((j) => j.role === 'GM')) return;
  await OBR.notification.show('O mestre não está na sala. O token só muda quando ele entrar.', 'WARNING');
}

export const formularioDeEntrada = () => h('section', { className: 'folha' },
  h('h1', {}, 'Entrar'),
  h('p', {}, 'Use o mesmo usuário e a mesma senha do site das fichas.'),
  formulario({ botao: 'Entrar', enviar: (d) => banco.entrar(d.get('usuario'), d.get('senha')) },
    campo('Usuário', h('input', { name: 'usuario', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, maxLength: 20 })),
    campo('Senha', h('input', { name: 'senha', type: 'password', autocomplete: 'current-password', required: true, minLength: 6 }))));

// Os números acima do token podem ser desligados em cada navegador.
const CHAVE = 'owlbear-selos';
export const mostrarSelos = () => { try { return localStorage.getItem(CHAVE) !== 'nao'; } catch { return true; } };
export const guardarSelos = (sim) => localStorage.setItem(CHAVE, sim ? 'sim' : 'nao');
