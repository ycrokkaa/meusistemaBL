// Aba Classes da campanha: as que já têm jogador, bem grandes. O mestre vê também de quem são e as que só NPC usa.
import { h } from '../dom.js';
import * as banco from '../banco.js';
import { imagemDaClasse, juntarClasses } from '../regras.js';
import { lerClasses } from './classes.js';

// Ordem sorteada: pela ordem dava para deduzir de quem é cada classe. Fica a mesma até recarregar a página, para nada pular de lugar.
const sorte = new Map();
const lugar = (x) => {
  const chave = x.slug || x.nome.toLowerCase();
  if (!sorte.has(chave)) sorte.set(chave, Math.random());
  return sorte.get(chave);
};

const grade = (lista, className = '') => h('ul', { className: `pegas ${className}` }, lista.map((x) => {
  const src = imagemDaClasse(x.slug);
  return h('li', {}, src && h('img', { src, alt: '', loading: 'lazy' }),
    h('div', {}, h('h3', {}, x.nome), x.donos.map((d) => h('p', { className: d.npc ? 'npc' : '' }, d.texto))));
}));

export async function abaClasses(c, mestre) {
  const eu = banco.quemSou().id;
  const [fichas, pegas, todas] = await Promise.all([
    banco.fichasDaCampanha(c.id), mestre ? [] : banco.classesPegas(c.id), lerClasses().catch((e) => { console.error(e); return []; }),
  ]);
  const donoDe = (f) => {
    if (!mestre) return { texto: `Sua: ${f.nome}` };
    return f.dono_id === eu ? { npc: true, texto: `NPC: ${f.nome}` } : { texto: `${f.dono.usuario}: ${f.nome}` };
  };
  const lista = juntarClasses([...fichas.map((f) => ({ slug: f.dados.classeSlug, nome: f.dados.classe, dono: donoDe(f) })), ...pegas]).sort((a, b) => lugar(a) - lugar(b));
  const soDeNpc = (x) => x.donos.length > 0 && x.donos.every((d) => d.npc);
  const deJogador = lista.filter((x) => !soDeNpc(x));
  const deNpc = lista.filter(soDeNpc);
  const pega = (t) => deJogador.some((x) => x.slug === t.slug);
  const contam = todas.filter((t) => !t.desativada || pega(t));
  return [
    h('section', { className: 'folha' },
      h('div', { className: 'cabeca' }, h('h2', {}, 'Classes já pegas'), todas.length > 0 && h('p', {}, `${contam.filter(pega).length} de ${contam.length} pegas`)),
      deJogador.length ? grade(deJogador) : h('p', { className: 'vazio' }, 'Nenhum jogador escolheu classe ainda. Elas aparecem aqui assim que uma ficha da campanha tiver classe.'),
      h('p', { className: 'ajuda' }, 'Cada classe e cada número de camisa só pode estar com um jogador da campanha.')),
    deNpc.length > 0 && h('section', { className: 'folha' },
      h('h2', {}, 'Só com NPCs'),
      h('p', {}, 'Os jogadores ainda podem escolher estas. Só você vê esta parte.'),
      grade(deNpc, 'de-npc')),
  ];
}
