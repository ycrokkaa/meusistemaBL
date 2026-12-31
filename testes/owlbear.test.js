// Extensão do Owlbear: as decisões, e uma mesa de mentira com o mestre, a dona do token e um rival, cada um no seu navegador.
// A mesa imita só as mensagens do SDK que a extensão usa. O Owlbear de verdade precisa ser conferido à mão.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, contaNova } from './apoio.js';
import * as r from '../site/owlbear/regras.js';

const token = (mais = {}) => ({
  id: 't1', type: 'IMAGE', layer: 'CHARACTER', name: 'Isagi', visible: true, locked: false, createdUserId: 'obr-mestre', zIndex: 1,
  lastModified: new Date(0).toISOString(), lastModifiedUserId: 'obr-mestre', position: { x: 300, y: 300 }, rotation: 0, scale: { x: 1, y: 1 }, metadata: {},
  image: { width: 512, height: 512, mime: 'image/png', url: 'https://meusistemabl.netlify.app/icone.svg' }, grid: { dpi: 512, offset: { x: 256, y: 256 } },
  text: { type: 'PLAIN', plainText: '', richText: [], width: 'AUTO', height: 'AUTO', style: {} }, textItemType: 'LABEL', ...mais,
});

/* ---------- decisões ---------- */
test('números da ficha saem das mesmas contas do site', () => {
  const ficha = { dados: { atributosDeZero: true, atributos: { velocidade: 4, agilidade: 3, conhecimento: 2 }, pericias: { corrida: 2, reflexo: 1, visao: 2 }, folego: { atual: 9, max: 14 } } };
  assert.deepEqual(r.numeros(ficha), { folego: '9/14', aviso: '', defesa: 12, atencao: 15, deslocamento: 16 });
});

test('a cola tem os dados do atributo, o bônus da perícia e só as perícias de classe de quem tem', () => {
  const dados = { atributosDeZero: true, atributos: { potencia: 6, tecnica: 4 }, pericias: { chute: 4, passe: -2 }, periciasDeClasse: ['mira'] };
  const [potencia, tecnica, , , presenca] = r.cola({ dados });
  assert.equal(potencia.dados, '3d20');
  assert.deepEqual(potencia.pericias.at(-1), { nome: 'Chute', bonus: '+4' });
  assert.equal(tecnica.dados, '2d20');
  assert.deepEqual(tecnica.pericias.filter((p) => ['Passe', 'Mira'].includes(p.nome)), [{ nome: 'Passe', bonus: '−2' }, { nome: 'Mira', bonus: '+0' }]);
  assert.ok(!presenca.pericias.some((p) => p.nome === 'Predar'));
});

test('a passiva da classe entra na cola e nos números, mesmo em ficha que ainda não foi aberta no site', () => {
  const classes = [{ slug: 'x', nome: 'X', atributos: {}, pericias: { reflexo: 2 }, passiva: '', habilidades: [], bonusDaPassiva: { pericias: { reflexo: 2 } } }];
  const ficha = { dados: { classeSlug: 'x', pericias: { reflexo: 5 }, pontosDaClasse: { atributos: {}, pericias: { reflexo: 2 }, passiva: '' } } };
  assert.equal(r.numeros(ficha, classes).defesa, 10 + 0 + 4);
  assert.equal(r.cola(ficha, classes)[3].pericias.find((p) => p.nome === 'Reflexo').bonus, '+4');
});

test('a cola avisa em quais perícias dá para rolar outra no lugar', () => {
  const classes = [{ slug: 'x', nome: 'X', atributos: {}, pericias: {}, passiva: '', habilidades: [], trocaDePericia: { quantas: 2, por: 'enganacao' } }];
  const ficha = { dados: { classeSlug: 'x', pontosDaClasse: { atributos: {}, pericias: {}, passiva: '' }, trocas: { x: ['chute'] } } };
  assert.deepEqual(r.cola(ficha, classes)[0].pericias.map((p) => p.nome), ['Corpo a Corpo', 'Cabeceio', 'Chute (ou Enganação)']);
});

test('a cola mostra o crítico menor da passiva e o bônus do nível', () => {
  const classes = [{ slug: 'x', nome: 'X', atributos: {}, pericias: {}, passiva: '', habilidades: [], bonusDaPassiva: { escolher: { quantas: 1, bonus: 1, porNivel: 1, bonusPorNivel: 1, critico: 19, somaDoCritico: 5 } } }];
  const ficha = { dados: { xpDoMestre: 15, classeSlug: 'x', pontosDaClasse: { atributos: {}, pericias: {}, passiva: '', escolhidas: ['chute'] } } };
  const [potencia] = r.cola(ficha, classes);
  assert.deepEqual(potencia.pericias.map((p) => [p.nome, p.bonus]), [['Corpo a Corpo', '+0'], ['Cabeceio', '+0'], ['Chute (crítico 18+)', '+2']]);
});

test('a cola das habilidades traz o texto atual da classe, respeita o editado à mão e termina na passiva', () => {
  const classes = [{ slug: 'x', nome: 'X', atributos: {}, pericias: {}, passiva: 'nova', habilidades: [{ nome: 'Finta', custo: '9/11', efeito: 'atual' }] }];
  const habilidades = [{ nome: 'Finta', custo: '5', efeito: 'velho', daClasse: true, tipo: 'classe' }, { nome: 'Minha', custo: '3', efeito: 'à mão' }];
  const ficha = { dados: { classeSlug: 'x', habilidades, passiva: 'velha', pontosDaClasse: { atributos: {}, pericias: {}, passiva: 'velha' } } };
  assert.deepEqual(r.colaDasHabilidades(ficha, classes), [
    { nome: 'Finta', custo: '9/11', efeito: 'atual' }, { nome: 'Minha', custo: '3', efeito: 'à mão' }, { nome: 'Passiva', custo: '', efeito: 'nova' },
  ]);
  assert.deepEqual(r.colaDasHabilidades({ dados: {} }, classes), []);
  // Cópia: custo menor só até a partida acabar.
  const copia = { dados: { habilidades: [{ nome: 'C', custo: '10', efeito: '+5 em passe', tipo: 'copia', copia: { tipo: 'geral', em: 0 } }] } };
  assert.deepEqual(r.colaDasHabilidades(copia, classes)[0].custo, '7');
  assert.match(r.colaDasHabilidades(copia, classes)[0].efeito, /2 a menos/);
  assert.deepEqual(r.colaDasHabilidades({ ...copia, feitos: { partidas: 1 } }, classes), [{ nome: 'C', custo: '10', efeito: '+5 em passe' }]);
});

test('calculadora: junta a ficha, a situação, a habilidade e os dados que caíram', () => {
  const habilidades = [{ nome: 'Canhão', custo: '8', efeito: '+8 em chute' }, { nome: 'Giro', custo: '4', efeito: '+1 dado em drible' }];
  const ficha = (folego) => ({ dados: { atributosDeZero: true, atributos: { potencia: 6, tecnica: 0 }, pericias: { chute: 4, drible: 2 }, habilidades, folego: { atual: folego, max: 14 } } });
  const bem = ficha(9);
  assert.deepEqual(r.testesDaFicha(bem, []).slice(0, 4).map((t) => t.nome), ['Chute (Potência)', 'Pontaria (Técnica)', 'Drible (Técnica)', 'Drible (Agilidade)']);
  const doChute = r.ajustesDoTeste(bem, [], 'potencia:chute');
  assert.deepEqual(doChute.map((a) => [a.nome, a.texto]), [['Dentro da sua área de gol', '+3'], ['Marcado', '−5'], ['Canhão', '+8']]);
  const conta = (f, teste, extras, caiu) => { const { formula, total } = r.calcular(f, [], teste, extras, caiu); return [formula, total]; };
  assert.deepEqual(conta(bem, 'potencia:chute', [], [7, 15, null]), ['3d20 +4', null]);
  assert.deepEqual(conta(bem, 'potencia:chute', doChute, [7, 15, 3]), ['3d20 +10', 25]);
  assert.deepEqual(conta(bem, 'potencia:chute', [], [1, 20, 3]), ['3d20 +4', 31]); // +10 do 20 e -3 do 1
  // Sem fôlego: -1 dado e -3. Com 1 dado só, rola 2 e fica o menor; o dado da habilidade tapa esse buraco.
  const mal = ficha(0);
  assert.deepEqual(conta(mal, 'potencia:chute', [], [7, 15]), ['2d20 +1', 16]);
  assert.deepEqual(conta(mal, 'tecnica:drible', [], [20, 6]), ['2d20 −1, fica o menor', 5]);
  assert.deepEqual(conta(mal, 'tecnica:drible', r.ajustesDoTeste(mal, [], 'tecnica:drible').slice(1), [12]), ['1d20 −1', 11]);
});

test('o mestre atende os pedidos de furtivo e respeita o menu do Owlbear', () => {
  const com = (furtivo, visible) => r.atenderFurtivo(token({ visible, metadata: { [r.FURTIVO]: furtivo } }));
  assert.deepEqual(com('entrar', true), { visible: false, furtivo: 'sim' });
  assert.equal(com('sim', false), null);
  assert.deepEqual(com('sair', false), { visible: true, furtivo: undefined });
  assert.deepEqual(com('sim', true), { visible: true, furtivo: undefined });
  assert.equal(r.atenderFurtivo(token({ visible: false })), null); // escondido pelo mestre, sem furtivo
});

test('o token vai para o jogador que entrou com a conta dona da ficha', () => {
  const jogador = (id, conta, role = 'PLAYER') => ({ id, role, metadata: { [r.CONTA]: conta } });
  const ficha = { dono_id: 'ana' };
  assert.equal(r.donoCerto(token(), ficha, [jogador('p1', 'bia'), jogador('p2', 'ana')]), 'p2');
  assert.equal(r.donoCerto(token({ createdUserId: 'p2' }), ficha, [jogador('p2', 'ana')]), null);
  assert.equal(r.donoCerto(token(), ficha, [jogador('p1', 'bia'), jogador('m', 'ana', 'GM')]), null);
});

test('NPC emprestado: o token vai para quem recebeu e volta para o mestre no fim', () => {
  const jogador = (id, conta) => ({ id, role: 'PLAYER', metadata: { [r.CONTA]: conta } });
  const sala = [jogador('p1', 'ana'), jogador('p2', 'bia')];
  const npc = { dono_id: 'mestre' };
  const com = (conta) => ({ ...npc, emprestimo: { jogador_id: conta } });
  const doMestre = token({ metadata: { [r.FICHA]: 'f' } });
  const daAna = token({ createdUserId: 'p1', metadata: { [r.FICHA]: 'f', [r.EMPRESTADO]: 'ana' } });
  const posse = (t, f) => r.posseCerta(t, f, sala, 'm');
  assert.equal(posse(doMestre, npc), null);
  assert.deepEqual(posse(doMestre, com('ana')), { dono: 'p1', emprestado: 'ana' });
  assert.equal(posse(daAna, com('ana')), null);
  assert.deepEqual(posse(daAna, com('bia')), { dono: 'p2', emprestado: 'bia' });
  assert.deepEqual(posse(daAna, com('fora-da-sala')), { dono: 'm' });
  assert.deepEqual(posse(daAna, npc), { dono: 'm' });
  assert.equal(posse(daAna, undefined), null); // ficha ainda não lida
  assert.deepEqual(posse(token({ createdUserId: 'p1', metadata: { [r.EMPRESTADO]: 'ana' } }), undefined), { dono: 'm' });
});

test('de longe, os números encolhem com o token; de perto, ficam no tamanho normal', () => {
  const max = r.limiteDoSelo(token(), 150); // token de uma casa: 150 px no mapa
  const largura = (zoom) => 200 * Math.min(1 / zoom, max) * zoom; // a conta do Owlbear, em px na tela
  assert.ok(largura(0.25) <= 1.25 * 150 * 0.25 + 0.01);
  assert.equal(largura(2), 200);
  assert.equal(largura(4), 200);
  assert.equal(r.limiteDoSelo(token({ scale: { x: 2, y: 2 } }), 150), 2 * max);
});

test('entre a cópia e o original, vale quem mexeu', () => {
  const em = (x) => token({ position: { x, y: 0 } });
  assert.equal(r.quemMexeu(em(1), em(1), em(1)), null);
  assert.equal(r.quemMexeu(em(1), em(2), em(1)), 'copia');
  assert.equal(r.quemMexeu(em(2), em(1), em(1)), 'original');
  assert.equal(r.quemMexeu(em(1), em(2), undefined), 'original');
});

/* ---------- mesa de mentira ---------- */
const SITE = 'https://meusistemabl.netlify.app';
const MESA = 'https://www.owlbear.rodeo';
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json' };
const FOTOS = process.env.FOTOS;
const cena = new Map();
const daCena = {}; // metadados da cena
const jogadores = new Map(); // id -> { page, id, role, name, metadata }
const erros = [];
let navegador, csp, mestre, ana, bia, ficha;

// Roda dentro da página: uma sala com o fundo da extensão, uma janela para o painel e o desenho dos itens.
function sala(eu) {
  const locais = new Map();
  const quadros = [];
  let cenaAtual = [];
  const menus = new Map();
  const modos = [];
  let selecao;
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const avisos = [];
  const filhos = (id) => [...locais.values()].filter((l) => l.attachedTo === id);
  const enviar = (q, id, data) => q.el.contentWindow?.postMessage({ id, data: { ref: q.ref, userId: eu.id, ...data } }, q.origem);
  const todos = (id, data) => quadros.forEach((q) => enviar(q, id, data));
  const desenhar = () => {
    document.querySelectorAll('.item').forEach((e) => e.remove());
    for (const i of [...cenaAtual, ...locais.values()]) {
      if (!i.visible && eu.role !== 'GM') continue;
      const el = document.body.appendChild(document.createElement('div'));
      el.className = `item ${i.type}`;
      el.dataset.id = i.id;
      if (i.style?.maxViewScale) el.dataset.limite = i.style.maxViewScale;
      el.style.cssText = `position:absolute;left:${i.position.x}px;top:${i.position.y}px;opacity:${i.visible ? 1 : 0.5};white-space:pre;text-align:center;`
        + (i.type === 'IMAGE' ? 'width:100px;height:100px;margin:-50px;border-radius:50%;background:#1f5bff;color:#fff;line-height:100px' : 'transform:translate(-50%,-100%);background:#0b1650;color:#fff;padding:6px;font:14px/1.25 sans-serif');
      el.textContent = i.measurement ?? (i.text?.plainText || i.name);
    }
  };
  const mudouLocal = () => { desenhar(); todos('OBR_SCENE_LOCAL_EVENT_CHANGE', { items: copia([...locais.values()]) }); };
  const mudarLocal = (updates) => {
    for (const { id, type, ...u } of updates) {
      const i = locais.get(id);
      const antes = i.position;
      Object.assign(i, copia(u));
      for (const f of filhos(id)) f.position = { x: f.position.x + i.position.x - antes.x, y: f.position.y + i.position.y - antes.y };
    }
    mudouLocal();
  };
  const tirarLocal = (ids) => { for (const id of ids) { filhos(id).forEach((f) => locais.delete(f.id)); locais.delete(id); } mudouLocal(); };
  const RESPOSTAS = {
    OBR_PLAYER_GET_ID: () => ({ id: eu.id }),
    OBR_PLAYER_GET_SELECTION: () => ({ selection: selecao }),
    OBR_PLAYER_GET_ROLE: () => ({ role: eu.role }),
    OBR_PLAYER_SET_METADATA: async ({ update }) => { await window.nodeConta(update); return {}; },
    OBR_PARTY_GET_PLAYERS: async () => ({ players: await window.nodeJogadores() }),
    OBR_SCENE_GET_METADATA: async () => ({ metadata: await window.nodeDaCena() }),
    OBR_SCENE_SET_METADATA: async ({ update }) => { await window.nodeDaCena(update); return {}; },
    OBR_SCENE_IS_READY: () => ({ ready: true }),
    OBR_SCENE_GRID_GET_DPI: () => ({ dpi: 100 }),
    OBR_SCENE_GRID_GET_MEASUREMENT: () => ({ measurement: 'CHEBYSHEV' }),
    OBR_SCENE_GRID_GET_SCALE: () => ({ raw: '1.5m', parsed: { multiplier: 1.5, unit: 'm', digits: 1 } }),
    OBR_SCENE_GRID_SNAP_POSITION: ({ position: p }) => ({ position: { x: Math.floor(p.x / 100) * 100 + 50, y: Math.floor(p.y / 100) * 100 + 50 } }),
    OBR_SCENE_GRID_GET_DISTANCE: ({ from, to }) => ({ distance: Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y)) / 100 }),
    OBR_TOOL_MODE_CREATE: (m) => { modos.push(m); return {}; },
    OBR_SCENE_ITEMS_GET_ALL_ITEMS: () => ({ items: copia(cenaAtual) }),
    OBR_SCENE_ITEMS_GET_ITEMS: ({ ids }) => ({ items: copia(cenaAtual.filter((i) => ids.includes(i.id))) }),
    OBR_SCENE_ITEMS_UPDATE_ITEMS: async ({ updates }) => { await window.nodeMudar(updates); return {}; },
    OBR_SCENE_LOCAL_GET_ALL_ITEMS: () => ({ items: copia([...locais.values()]) }),
    OBR_SCENE_LOCAL_GET_ITEMS: ({ ids }) => ({ items: copia([...locais.values()].filter((i) => ids.includes(i.id))) }),
    OBR_SCENE_LOCAL_ADD_ITEMS: ({ items }) => { items.forEach((i) => locais.set(i.id, copia(i))); mudouLocal(); return {}; },
    OBR_SCENE_LOCAL_UPDATE_ITEMS: ({ updates }) => { mudarLocal(updates); return {}; },
    OBR_SCENE_LOCAL_DELETE_ITEMS: ({ ids }) => { tirarLocal(ids); return {}; },
    OBR_CONTEXT_MENU_CREATE: (m) => { menus.set(m.id, m); return {}; },
    OBR_NOTIFICATION_SHOW: ({ message }) => { avisos.push(message); return { id: 'x' }; },
    OBR_POPOVER_OPEN: ({ id, url, width, height }) => { abrir(url, width, height, id.endsWith('/bola') ? 'bola' : 'janela'); return {}; },
    OBR_POPOVER_CLOSE: ({ id }) => { document.querySelector(`iframe.${id.endsWith('/bola') ? 'bola' : 'janela'}`)?.remove(); return {}; },
  };
  addEventListener('message', async ({ data: m, source }) => {
    const q = quadros.find((x) => x.el.contentWindow === source);
    if (!q || m.ref !== q.ref || m.id.endsWith('SUBSCRIBE')) return;
    try {
      if (!RESPOSTAS[m.id]) throw new Error(`a mesa de mentira não conhece ${m.id}`);
      enviar(q, `${m.id}_RESPONSE${m.nonce}`, await RESPOSTAS[m.id](m.data));
    } catch (e) { console.error(`Uncaught ${e.message}`); enviar(q, `${m.id}_ERROR${m.nonce}`, { message: e.message }); }
  });
  function abrir(url, largura, altura, classe = 'janela') {
    const u = new URL(url);
    u.searchParams.append('obrref', btoa(`${location.origin} sala`));
    const q = { el: document.createElement('iframe'), ref: crypto.randomUUID(), origem: u.origin };
    if (largura) { document.querySelector(`iframe.${classe}`)?.remove(); q.el.className = classe; q.el.style.cssText = `position:absolute;${{ cola: 'left:0;top:0', janela: 'right:0;top:0', bola: 'left:270px;bottom:16px' }[classe]};width:${largura}px;height:${altura}px;border:0`; } else q.el.hidden = true;
    q.el.onload = () => enviar(q, 'OBR_READY', {});
    q.el.src = u.href;
    quadros.push(q);
    document.body.append(q.el);
  }
  const vale = (item, f) => f.every((k) => {
    const valor = Array.isArray(k.key) ? k.key.reduce((o, c) => o?.[c], item) : item[k.key];
    return k.operator === '!=' ? valor !== k.value : valor === k.value;
  });
  window.mesa = {
    abrir, avisos,
    receber(itens) {
      const vivos = new Set(itens.map((i) => i.id));
      for (const novo of itens) {
        const velho = cenaAtual.find((i) => i.id === novo.id);
        for (const f of filhos(novo.id)) {
          f.visible = novo.visible;
          if (velho) f.position = { x: f.position.x + novo.position.x - velho.position.x, y: f.position.y + novo.position.y - velho.position.y };
        }
      }
      cenaAtual = itens;
      for (const l of [...locais.values()]) if (l.attachedTo && !vivos.has(l.attachedTo) && !locais.has(l.attachedTo)) locais.delete(l.id);
      desenhar();
      todos('OBR_SCENE_ITEMS_EVENT_CHANGE', { items: copia(itens) });
    },
    daCena: (metadata) => todos('OBR_SCENE_METADATA_EVENT_CHANGE', { metadata }),
    grupo: (players) => todos('OBR_PARTY_EVENT_CHANGE', { players }),
    // Como a ferramenta de mover: só pega item que aparece, não travado, e que é meu.
    arrastar(id, x, y) {
      const i = locais.get(id) ?? cenaAtual.find((c) => c.id === id);
      if (i.locked || i.disableHit || (eu.role !== 'GM' && (!i.visible || i.createdUserId !== eu.id))) throw new Error('não dá para pegar');
      return locais.has(id) ? mudarLocal([{ id, position: { x, y } }]) : window.nodeMudar([{ id, position: { x, y } }]);
    },
    // Como o Owlbear: manda para a extensão o arrasto feito com a régua dela.
    medir(fase, x, y, alvo) {
      const target = alvo && copia(locais.get(alvo) ?? cenaAtual.find((c) => c.id === alvo));
      enviar(quadros[0], `OBR_TOOL_MODE_EVENT_TOOL_DRAG_${fase}`, { id: modos[0].id, context: { activeTool: 'rodeo.owlbear.tool/measure', metadata: {} }, event: { pointerPosition: { x, y }, target } });
    },
    // Clicar no token abre o menu do Owlbear, com a página da extensão embutida e já aberta.
    clicar(id) {
      const item = locais.get(id) ?? cenaAtual.find((c) => c.id === id);
      selecao = [id];
      document.querySelector('iframe.cola')?.remove();
      const m = [...menus.values()].find((x) => x.embed);
      const pode = !m.icons[0].filter.permissions.includes('UPDATE') || eu.role === 'GM' || item.createdUserId === eu.id;
      if (!pode || !vale(item, m.icons[0].filter.every)) return false;
      abrir(m.embed.url, 256, m.embed.height, 'cola');
      return true;
    },
    menu(rotulo, id) {
      const item = locais.get(id) ?? cenaAtual.find((c) => c.id === id);
      for (const m of menus.values()) {
        const icone = m.icons.find((i) => vale(item, i.filter.every) && (i.filter.roles ?? [eu.role]).includes(eu.role));
        if (icone?.label === rotulo) return enviar(quadros[0], 'OBR_CONTEXT_MENU_EVENT_CLICK', { id: m.id, elementId: 'e', context: { items: copia([item]) } });
      }
      throw new Error(`sem ${rotulo} no menu`);
    },
  };
}

const publico = () => [...jogadores.values()].map(({ id, role, name, metadata }) => ({ id, role, name, metadata, connectionId: id }));
const paraTodos = (fn, arg) => Promise.all([...jogadores.values()].map((j) => j.page.evaluate(fn, arg)));
const mandarCena = () => paraTodos((itens) => window.mesa.receber(itens), [...cena.values()]);

async function sentar(id, role, name) {
  const ctx = await navegador.newContext({ viewport: { width: 1000, height: 600 } });
  await ctx.route(`${MESA}/**`, (rota) => rota.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#2f7d43">' }));
  await ctx.route(`${SITE}/**`, async (rota) => {
    const nome = new URL(rota.request().url()).pathname;
    const body = nome === '/config.js' ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}` : await readFile(`site${nome}`);
    await rota.fulfill({ body, contentType: TIPOS[nome.split('.').pop()], headers: { 'Content-Security-Policy': csp } });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  const j = { page, id, role, name, metadata: {} };
  await page.exposeFunction('nodeJogadores', () => publico().filter((p) => p.id !== id));
  await page.exposeFunction('nodeConta', async (update) => {
    Object.assign(j.metadata, update);
    for (const o of jogadores.values()) if (o !== j) await o.page.evaluate((p) => window.mesa.grupo(p), publico().filter((p) => p.id !== o.id));
  });
  await page.exposeFunction('nodeDaCena', async (update) => {
    if (!update) return daCena;
    for (const k of Object.keys(update)) daCena[k] = update[k];
    await paraTodos((m) => window.mesa.daCena(m), daCena);
    return daCena;
  });
  await page.exposeFunction('nodeMudar', async (updates) => {
    for (const { id: alvo, type, ...u } of updates) {
      const item = cena.get(alvo);
      if (role !== 'GM' && (item.createdUserId !== id || 'visible' in u)) throw new Error('sem permissão');
      Object.assign(item, u);
    }
    await mandarCena();
  });
  await page.goto(`${MESA}/room/x`);
  await page.evaluate(sala, { id, role });
  jogadores.set(id, j);
  await page.evaluate((itens) => window.mesa.receber(itens), [...cena.values()]);
  await page.evaluate((u) => window.mesa.abrir(u), `${SITE}/owlbear/fundo.html`);
  await page.evaluate((u) => window.mesa.abrir(u, 360, 520), `${SITE}/owlbear/painel.html`);
  j.janela = page.frameLocator('iframe.janela');
  return j;
}
async function entrar(j, conta) {
  await j.janela.getByLabel('Usuário').fill(conta.usuario);
  await j.janela.getByLabel('Senha').fill('senha123');
  await j.janela.getByRole('button', { name: 'Entrar' }).click();
  await j.janela.getByText(`Conta: ${conta.usuario}.`).waitFor();
}
const ate = async (o_que, fn) => {
  for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((ok) => { setTimeout(ok, 100); }); }
  assert.fail(`não aconteceu: ${o_que}`);
};
const naTela = (j, tipo) => j.page.locator(`.item.${tipo}`);
const foto = (j, nome) => FOTOS && j.page.screenshot({ path: `${FOTOS}/${nome}.png` });
const ok = ({ data, error }) => { assert.equal(error, null, error?.message); return data; };

before(async () => {
  csp = (await readFile('netlify.toml', 'utf8')).match(/Content-Security-Policy = "(.+)"/)[1].replace("connect-src 'self'", `connect-src 'self' ${URL_LOCAL}`);
  const contas = await Promise.all(['mestre', 'ana', 'bia'].map(contaNova));
  const camp = ok(await contas[0].sb.from('campanhas').insert({ nome: 'Mesa' }).select('id').single());
  const cod = ok(await contas[0].sb.rpc('codigo_da_campanha', { cid: camp.id }));
  for (const c of contas.slice(1)) ok(await c.sb.rpc('entrar_na_campanha', { cod }));
  ficha = ok(await contas[1].sb.from('fichas').insert({ nome: 'Isagi', campanha_id: camp.id, dados: { folego: { atual: 14, max: 14 } } }).select().single());
  cena.set('t1', token({ name: 'token-7.png', text: { ...token().text, type: 'RICH' } }));
  navegador = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks'] });
  [mestre, ana, bia] = [await sentar('obr-mestre', 'GM', 'Ego'), await sentar('obr-ana', 'PLAYER', 'Ana'), await sentar('obr-bia', 'PLAYER', 'Bia')];
  for (const [i, j] of [mestre, ana, bia].entries()) { j.conta = contas[i]; await entrar(j, contas[i]); }
});
after(() => navegador?.close());

test('o mestre liga a ficha, o token passa para a dona e só os dois veem os números', async () => {
  await mestre.page.evaluate(() => window.mesa.menu('Ligar ficha', 't1'));
  await mestre.janela.getByRole('heading', { name: 'Ficha de token-7.png' }).waitFor();
  await foto(mestre, 'owlbear-ligar');
  assert.equal(await mestre.janela.getByText(/undefined|Desligar/).count(), 0);
  await mestre.janela.getByRole('button', { name: /Isagi/ }).click();
  await ate('token passar para a Ana', () => cena.get('t1').createdUserId === 'obr-ana');
  assert.deepEqual([cena.get('t1').name, cena.get('t1').text.plainText, cena.get('t1').text.type], ['Isagi', 'Isagi', 'PLAIN']); // o nome da ficha
  for (const j of [mestre, ana]) await naTela(j, 'LABEL').filter({ hasText: 'Fôlego 14/14' }).waitFor();
  await ana.janela.getByRole('heading', { name: 'Isagi' }).waitFor();
  await foto(ana, 'owlbear-dona');
  assert.equal(await naTela(bia, 'LABEL').count(), 0);
  assert.equal(await naTela(ana, 'LABEL').getAttribute('data-limite'), String(r.limiteDoSelo(token(), 100)));
  await bia.janela.getByText('Nenhum token desta cena está ligado').waitFor();
  assert.deepEqual(Object.values(cena.get('t1').metadata), [ficha.id]); // no token, só o vínculo
});

test('mudou o fôlego na ficha, muda no token', async () => {
  ok(await ana.conta.sb.from('fichas').update({ dados: { folego: { atual: 6, max: 14 } } }).eq('id', ficha.id));
  await naTela(ana, 'LABEL').filter({ hasText: 'Fôlego 6/14' }).waitFor();
  await naTela(mestre, 'LABEL').filter({ hasText: 'Fôlego 6/14' }).waitFor();
  assert.equal(await naTela(ana, 'LABEL').count(), 1);
});

// Clica no token e espera a cola com as perícias.
async function abrirCola(j, id) {
  assert.equal(await j.page.evaluate((t) => window.mesa.clicar(t), id), true);
  const cola = j.page.frameLocator('iframe.cola');
  await cola.getByRole('button', { name: 'Perícias' }).waitFor();
  return cola;
}

test('clicar no token mostra a cola das perícias, só para a dona e o mestre', async () => {
  const dados = { atributosDeZero: true, atributos: { potencia: 6 }, pericias: { chute: 4, corpo: 12 }, periciasDeClasse: ['mira', 'estrela', 'predar'], folego: { atual: 6, max: 14 } };
  ok(await ana.conta.sb.from('fichas').update({ dados }).eq('id', ficha.id));
  for (const j of [mestre, ana]) {
    const cola = await abrirCola(j, 't1');
    assert.match(await cola.locator('section').first().innerText(), /Potência\s*3d20[\s\S]*Corpo a Corpo\s*\+12[\s\S]*Chute\s*\+4/);
    // Cabe inteira, sem rolar, mesmo com as três perícias de classe.
    assert.deepEqual(await cola.locator('html').evaluate((el) => [el.scrollHeight <= innerHeight, el.scrollWidth <= innerWidth]), [true, true]);
  }
  await foto(ana, 'owlbear-cola');
  // Aba Habilidades: nome e custo na lista, efeito ao clicar.
  const habilidades = [{ nome: 'Análise sistemática', custo: '8', efeito: 'Lê o rival.\n+4 em Visão de Jogo', tipo: 'classe' }, { nome: 'Não Era para Você', custo: '9/11/13/15', efeito: 'Outro efeito', tipo: 'classe' }];
  ok(await ana.conta.sb.from('fichas').update({ dados: { ...dados, habilidades, passiva: 'Reage com Visão de Jogo.' } }).eq('id', ficha.id));
  let cola = await abrirCola(ana, 't1');
  await cola.getByRole('button', { name: 'Habilidades' }).click();
  assert.deepEqual(await cola.locator('summary').allInnerTexts().then((t) => t.map((x) => x.replace(/\s+/g, ' '))), ['Análise sistemática −8', 'Não Era para Você −9/11/13/15', 'Passiva']);
  assert.equal(await cola.getByText('Lê o rival').isVisible(), false);
  await cola.getByText('Análise sistemática').click();
  await cola.getByText('Lê o rival').waitFor();
  assert.equal(await cola.locator('html').evaluate((el) => el.scrollWidth <= innerWidth), true);
  await foto(ana, 'owlbear-cola-habilidades');
  // O próximo clique lembra a aba.
  await ana.page.evaluate(() => window.mesa.clicar('t1'));
  cola = ana.page.frameLocator('iframe.cola');
  await cola.getByText('Passiva').waitFor();
  await cola.getByRole('button', { name: 'Perícias' }).click();
  await cola.getByText('Visão de Jogo', { exact: true }).waitFor();
  assert.equal(await bia.page.evaluate(() => window.mesa.clicar('t1')), false); // Owner Only ligado: nem aparece
});

test('aba Calcular: escolhe o teste, marca, digita os dados, e o fôlego muda a conta sem apagar nada', async () => {
  const antes = ok(await ana.conta.sb.from('fichas').select('dados').eq('id', ficha.id).single()).dados;
  const habilidades = [{ nome: 'Canhão de perna esquerda', custo: '4', efeito: '+8 em chute' }];
  ok(await ana.conta.sb.from('fichas').update({ dados: { ...antes, habilidades, folego: { atual: 4, max: 14 } } }).eq('id', ficha.id));
  let cola = await abrirCola(ana, 't1');
  await cola.getByRole('button', { name: 'Calcular' }).click();
  await cola.getByLabel('Teste').selectOption({ label: 'Chute (Potência)' });
  await cola.getByText('3d20 +4').waitFor();
  await cola.getByLabel(/Dentro da sua área/).check();
  await cola.getByLabel(/Canhão/).check();
  await cola.getByLabel('Outro bônus').fill('2');
  for (const [i, v] of [20, 8, 1].entries()) await cola.getByLabel(`Dado ${i + 1}`).fill(String(v));
  const total = cola.locator('output');
  assert.equal(await total.textContent(), String(20 + 4 + 3 + 8 + 2 + 10 - 3));
  await cola.getByText('Dado 20, bônus +17, crítico +10, caiu 1: −3').waitFor();
  assert.deepEqual(await cola.locator('html').evaluate((el) => [Math.max(0, el.scrollHeight - innerHeight), Math.max(0, el.scrollWidth - innerWidth)]), [0, 0]);
  await ana.page.waitForTimeout(400);
  await foto(ana, 'owlbear-cola-calcular');
  // Gastou o último fôlego: um dado a menos e -3, com o que já estava marcado e digitado.
  await cola.getByRole('button', { name: 'Gastar 4 de fôlego' }).click();
  await cola.getByText('2d20 +14').waitFor();
  assert.equal(await total.textContent(), String(20 + 14 + 10));
  await cola.getByRole('button', { name: 'Limpar dados' }).click();
  assert.equal(await total.textContent(), '–');
  // Lembra do teste no próximo clique.
  await cola.getByLabel('Teste').selectOption({ label: 'Drible (Agilidade)' });
  cola = await abrirCola(ana, 't1');
  await cola.getByLabel('Teste').waitFor();
  assert.equal(await cola.getByLabel('Teste').inputValue(), 'agilidade:drible');
  await cola.getByRole('button', { name: 'Perícias' }).click();
  ok(await ana.conta.sb.from('fichas').update({ dados: antes }).eq('id', ficha.id));
});

test('fôlego: a dona e o mestre gastam pelo token, e a ficha, o painel e o número acima do token acompanham', async () => {
  const ler = async () => ok(await ana.conta.sb.from('fichas').select('dados').eq('id', ficha.id).single()).dados;
  const antes = await ler();
  const mudar = async (dados) => ok(await ana.conta.sb.from('fichas').update({ dados }).eq('id', ficha.id).select('id'));
  await mudar({ ...antes, folego: { ...antes.folego, atual: 14, max: 14 } });
  let cola = await abrirCola(ana, 't1');
  await cola.getByText('14/14').waitFor();
  assert.equal(await cola.getByRole('button', { name: 'Devolver 1 de fôlego' }).isDisabled(), true);
  // Cliques seguidos entram todos, e o que mudou na ficha no meio não se perde.
  await cola.getByRole('button', { name: 'Gastar 4 de fôlego' }).click();
  await cola.getByRole('button', { name: 'Gastar 1 de fôlego' }).click();
  await cola.getByRole('button', { name: 'Gastar 1 de fôlego' }).click();
  await cola.getByText('8/14').waitFor();
  await ana.page.getByText('Fôlego 8/14').waitFor({ timeout: 3000 }); // antes da olhada de 5 em 5 segundos
  // Habilidade gasta o custo dela e continua aberta.
  await cola.getByRole('button', { name: 'Habilidades' }).click();
  await cola.getByText('Análise sistemática').click();
  await ana.page.waitForTimeout(400); // a cor da aba acabar de trocar
  await foto(ana, 'owlbear-cola-folego');
  await cola.getByRole('button', { name: 'Usar Análise sistemática, gasta 8 de fôlego' }).click();
  await cola.getByText('0/14').waitFor();
  await cola.getByText('Lê o rival').waitFor();
  await ate('o aviso de sem fôlego', () => ana.page.evaluate(() => window.mesa.avisos.some((a) => a.startsWith('Isagi ficou sem fôlego'))));
  // Continua descendo, e em -5 pede a rolagem de fratura. Os dados e os bônus da cola já saem com o desconto.
  await cola.getByRole('button', { name: 'Perícias' }).click();
  await cola.getByRole('button', { name: 'Gastar 4 de fôlego' }).click();
  await cola.getByText('−4/14').waitFor();
  await cola.getByText(/^Sem fôlego:/).waitFor();
  await cola.getByRole('button', { name: 'Gastar 1 de fôlego' }).click();
  await cola.getByText('−5/14').waitFor();
  const rolar = cola.getByRole('button', { name: /^Rolar fratura/ });
  assert.equal(await rolar.textContent(), 'Rolar fratura (1 a 4 no 1d20)');
  await ate('o aviso de fratura', () => ana.page.evaluate(() => window.mesa.avisos.includes('Isagi está com −5 de fôlego: role a fratura!')));
  assert.equal(await cola.getByRole('button', { name: 'Gastar 1 de fôlego' }).isDisabled(), false);
  const potencia = () => cola.locator('section').first().innerText();
  assert.match(await potencia(), /Potência\s*2d20[\s\S]*Corpo a Corpo\s*\+9[\s\S]*Chute\s*\+1/);
  assert.match(await cola.locator('section').nth(1).innerText(), /Técnica\s*2d20↓[\s\S]*Pontaria\s*−3/);
  await ana.page.getByText('Fôlego −5/14 (rolar fratura)').waitFor({ timeout: 3000 });
  await ana.page.waitForTimeout(400);
  await foto(ana, 'owlbear-cola-sem-folego');
  assert.deepEqual(await cola.locator('html').evaluate((el) => [Math.max(0, el.scrollHeight - innerHeight), Math.max(0, el.scrollWidth - innerWidth)]), [0, 0]);
  // Rola uma vez só por gasto. Aqui, com o dado preso: 1 no 1d20 e 10 na gravidade, fratura grave.
  const prender = (...valores) => cola.locator('html').evaluate((_, v) => { crypto.getRandomValues = (a) => { a[0] = v.shift() - 1; return a; }; }, valores);
  await prender(1, 10);
  await rolar.click();
  await cola.getByText('Fratura grave: −1 dado e −5 em tudo, no resto desta partida e em mais 3 partidas.').waitFor();
  assert.equal(await rolar.isVisible(), false);
  assert.match(await potencia(), /Potência\s*2d20[\s\S]*Corpo a Corpo\s*\+7[\s\S]*Chute\s*−1/);
  await ana.page.getByText('Fôlego −5/14 (fratura grave)').waitFor({ timeout: 3000 });
  await ana.page.waitForTimeout(400);
  await foto(ana, 'owlbear-cola-fratura');
  assert.deepEqual(await cola.locator('html').evaluate((el) => [Math.max(0, el.scrollHeight - innerHeight), Math.max(0, el.scrollWidth - innerWidth)]), [0, 0]);
  // Fraturou com a grave: fora da partida.
  await cola.getByRole('button', { name: 'Gastar 1 de fôlego' }).click();
  await prender(1, 1);
  await rolar.click();
  await cola.getByText(/^Fratura grave de novo: fora desta partida\./).waitFor();
  await ana.page.getByText('Fôlego −6/14 (fora da partida)').waitFor({ timeout: 3000 });
  await ate('o aviso de fora', () => ana.page.evaluate(() => window.mesa.avisos.some((a) => a.endsWith('fratura grave de novo, fora da partida!'))));
  await ana.page.waitForTimeout(400);
  await foto(ana, 'owlbear-cola-fora');
  // O fôlego volta e a fratura fica. Sem ela, com 1 de fôlego volta tudo, e o mestre também mexe.
  const quebrada = await ler();
  assert.deepEqual(quebrada.folego.rolou, { dado: 1, ate: 4 });
  await mudar({ ...quebrada, folego: { atual: -5, max: 14 } });
  cola = await abrirCola(mestre, 't1');
  await cola.getByRole('button', { name: 'Devolver 4 de fôlego' }).click();
  await cola.getByRole('button', { name: 'Devolver 1 de fôlego' }).click();
  await cola.getByText('0/14').waitFor();
  assert.match(await potencia(), /Potência\s*2d20/);
  await cola.getByRole('button', { name: 'Devolver 4 de fôlego' }).click();
  await cola.getByText('4/14').waitFor();
  assert.match(await potencia(), /Potência\s*3d20[\s\S]*Chute\s*\+4/);
  const { folego, ...resto } = await ler();
  assert.deepEqual([folego.atual, folego.max], [4, 14]);
  const { folego: _, ...restoDeAntes } = antes;
  assert.deepEqual({ sorteio: null, ...resto }, { sorteio: null, ...restoDeAntes });
  await mudar(antes);
});

test('aba XP: a partida encerrada entra sozinha, o mestre soma por fora, e a dona acompanha sem botões', async () => {
  const ler = async () => ok(await ana.conta.sb.from('fichas').select('dados').eq('id', ficha.id).single()).dados;
  const antes = await ler();
  // Na mesa simulada, a escolha da ficha abriu no lugar do painel do mestre e fechou.
  await mestre.page.evaluate((u) => window.mesa.abrir(u, 360, 520), `${SITE}/owlbear/painel.html`);
  for (const j of [mestre, ana]) {
    await j.janela.getByRole('button', { name: 'XP', exact: true }).click();
    await j.janela.getByText('0 de 15 XP, faltam 15 para o nível 2.').waitFor();
    await j.janela.getByRole('heading', { name: 'Como ganha XP' }).waitFor();
  }
  assert.equal(await ana.janela.getByRole('button', { name: /de XP/ }).count(), 0);
  assert.equal(await mestre.janela.getByRole('button', { name: /^Tirar 1/ }).isDisabled(), true);

  // Encerrar a partida no site põe o XP sozinho: 3 gols, 5 dribles e a partida jogada.
  const sb = mestre.conta.sb;
  const campanha_id = ok(await sb.from('fichas').select('campanha_id').eq('id', ficha.id).single()).campanha_id;
  const times = ok(await sb.from('times').insert(['Z', 'X'].map((n) => ({ campanha_id, fase: 1, grupo: 'G', nome: `Time ${n}` }))).select('id'));
  const partida = ok(await sb.from('partidas').insert({ campanha_id, fase: 1, time_a: times[0].id, time_b: times[1].id,
    dados: { a: { nome: 'Z', jogadores: [{ id: ficha.id, nome: 'Isagi' }] }, b: { nome: 'X', jogadores: [] }, gols: Array(3).fill({ lado: 'a', autor: ficha.id }) } }).select('id').single()).id;
  ok(await sb.rpc('contar', { pid: partida, jid: ficha.id, mais_dribles: 5, mais_roubos: 0 }));
  ok(await sb.from('partidas').update({ encerrada_em: new Date().toISOString() }).eq('id', partida));
  for (const j of [mestre, ana]) await j.janela.getByText('12 de 15 XP, faltam 3 para o nível 2.').waitFor();

  // Cliques seguidos entram todos, por cima do que veio da partida.
  const dar = (n) => mestre.janela.getByRole('button', { name: `Dar ${n} de XP para Isagi` });
  const tirar = mestre.janela.getByRole('button', { name: 'Tirar 1 de XP de Isagi' });
  await dar(1).click();
  // Enquanto isso, a dona gasta fôlego na ficha dela.
  ok(await ana.conta.sb.from('fichas').update({ dados: { ...await ler(), folego: { atual: 5, max: 14 } } }).eq('id', ficha.id).select('id'));
  await dar(1).click();
  await mestre.janela.getByText('14 de 15 XP, falta 1 para o nível 2.').waitFor();
  await foto(mestre, 'owlbear-xp-mestre');
  await dar(1).click();
  await mestre.janela.getByText('Nível 2', { exact: true }).waitFor();
  await ana.janela.getByText('0 de 20 XP, faltam 20 para o nível 3.').waitFor();
  await ate('o aviso de nível', () => mestre.page.evaluate(() => window.mesa.avisos.includes('Isagi subiu para o nível 2!')));
  for (const xp of [14, 13, 12, 11]) { await tirar.click(); await mestre.janela.getByText(`${xp} de 15 XP`).waitFor(); }
  // Tirou 1 do que veio da partida: o do mestre fica negativo.
  assert.deepEqual(await ler(), { ...antes, folego: { atual: 5, max: 14 }, xpDoMestre: -1 });
  assert.equal(await mestre.janela.locator('html').evaluate((el) => el.scrollWidth <= innerWidth), true);
  await foto(ana, 'owlbear-xp-dona');
  for (const j of [mestre, ana]) await j.janela.getByRole('button', { name: 'Fichas', exact: true }).click();
});

test('furtivo: some para o rival, e a dona continua vendo e movendo', async () => {
  await ana.janela.getByRole('button', { name: 'Ficar furtivo' }).click();
  await ate('o mestre esconder', () => cena.get('t1').visible === false);
  await naTela(ana, 'IMAGE').filter({ hasText: 'furtivo' }).waitFor();
  assert.equal(await naTela(ana, 'IMAGE').count(), 1);
  assert.equal(await naTela(ana, 'LABEL').count(), 1);
  await naTela(bia, 'IMAGE').waitFor({ state: 'detached' });
  assert.equal(await bia.page.locator('.item').count(), 0);
  assert.equal(await naTela(mestre, 'IMAGE').count(), 1);
  assert.ok((await mestre.page.evaluate(() => window.mesa.avisos)).includes('Furtivo: Isagi'));

  // A dona arrasta a cópia: o original acompanha, escondido.
  const copia = await naTela(ana, 'IMAGE').getAttribute('data-id');
  assert.notEqual(copia, 't1');
  await abrirCola(ana, copia); // a cola também abre pela cópia
  await ana.page.evaluate((id) => window.mesa.arrastar(id, 480, 200), copia);
  await ate('o original acompanhar', () => cena.get('t1').position.x === 480 && cena.get('t1').position.y === 200);
  await foto(ana, 'owlbear-furtivo-dona');
  await foto(mestre, 'owlbear-furtivo-mestre');
  await foto(bia, 'owlbear-furtivo-rival');

  // O mestre arrasta o original: a cópia acompanha.
  await mestre.page.evaluate(() => window.mesa.arrastar('t1', 250, 420));
  await ate('a cópia acompanhar', () => ana.page.evaluate((id) => document.querySelector(`[data-id="${id}"]`)?.style.left === '250px', copia));
  assert.deepEqual(cena.get('t1').position, { x: 250, y: 420 });
  assert.equal(await bia.page.locator('.item').count(), 0);
});

test('régua furtiva: só quem mede vê, e ela some ao soltar', async () => {
  const copia = await naTela(ana, 'IMAGE').getAttribute('data-id');
  await ana.page.evaluate((id) => window.mesa.medir('START', 280, 440, id), copia);
  for (let x = 300; x <= 650; x += 10) await ana.page.evaluate((v) => window.mesa.medir('MOVE', v, 430), x);
  await naTela(ana, 'RULER').filter({ hasText: '6.0m' }).waitFor(); // 4 casas, do centro da casa do token até o mouse
  await foto(ana, 'owlbear-regua-dona');
  for (const j of [mestre, bia]) assert.equal(await naTela(j, 'RULER').count(), 0);
  assert.deepEqual([...cena.keys()], ['t1']); // nada foi para a cena de todos
  await ana.page.evaluate(() => window.mesa.medir('END', 650, 430));
  await naTela(ana, 'RULER').waitFor({ state: 'detached' });

  // Soltar no mesmo instante em que começou não deixa régua esquecida.
  await ana.page.evaluate(() => { window.mesa.medir('START', 100, 100); window.mesa.medir('END', 100, 100); });
  await ana.page.waitForTimeout(500);
  assert.equal(await naTela(ana, 'RULER').count(), 0);
  assert.equal(await naTela(ana, 'IMAGE').count(), 1); // a cópia do token continua lá
});

test('sair do furtivo mostra o token onde ele está, sem cópia sobrando', async () => {
  const copia = await naTela(ana, 'IMAGE').getAttribute('data-id');
  await ana.page.evaluate((id) => window.mesa.menu('Sair do furtivo', id), copia);
  await ate('o mestre mostrar', () => cena.get('t1').visible === true);
  await naTela(bia, 'IMAGE').waitFor();
  await ate('a cópia sumir', () => ana.page.evaluate(() => document.querySelectorAll('.item.IMAGE').length === 1 && document.querySelector('.item.IMAGE').dataset.id === 't1'));
  assert.equal(r.FURTIVO in cena.get('t1').metadata, false);
});

test('o mestre esconde e revela sozinho, e o rival não pode', async () => {
  await mestre.page.evaluate(() => window.mesa.menu('Ficar furtivo', 't1'));
  await ate('esconder', () => cena.get('t1').visible === false && cena.get('t1').metadata[r.FURTIVO] === 'sim');
  await naTela(ana, 'IMAGE').filter({ hasText: 'furtivo' }).waitFor();
  await mestre.page.evaluate(() => window.nodeMudar([{ id: 't1', visible: true }])); // "Show", do próprio Owlbear
  await ate('o furtivo acabar', () => !(r.FURTIVO in cena.get('t1').metadata));
  assert.equal(cena.get('t1').visible, true);
  await bia.page.evaluate(() => window.mesa.menu('Ficar furtivo', 't1'));
  await ate('o aviso', () => bia.page.evaluate(() => window.mesa.avisos.some((a) => a.includes('Só o dono do token e o mestre'))));
  assert.equal(cena.get('t1').visible, true);
});

test('NPC emprestado no Owlbear: a rival passa a ver e mover o token, e perde quando o mestre tira', async () => {
  const c = ok(await mestre.conta.sb.from('fichas').select('campanha_id').eq('id', ficha.id).single()).campanha_id;
  const npc = ok(await mestre.conta.sb.from('fichas').insert({ nome: 'Goro', campanha_id: c, dados: { folego: { atual: 7, max: 12 } } }).select('id').single());
  const mudarCena = (itens) => mestre.page.evaluate((x) => window.nodeMudar(x), itens);
  const antes = cena.get('t1');
  const [fichaDeAntes, donoDeAntes] = [antes.metadata[r.FICHA], antes.createdUserId];
  await mudarCena([{ id: 't1', createdUserId: 'obr-mestre', metadata: { [r.FICHA]: npc.id } }]);
  await naTela(mestre, 'LABEL').filter({ hasText: 'Fôlego 7/12' }).waitFor();
  assert.equal(await naTela(bia, 'LABEL').count(), 0);

  ok(await mestre.conta.sb.rpc('emprestar_fichas', { fids: [npc.id], jid: bia.conta.id }));
  await naTela(bia, 'LABEL').filter({ hasText: 'Fôlego 7/12' }).waitFor();
  await ate('o token ir para a Bia', () => cena.get('t1').createdUserId === bia.id && cena.get('t1').metadata[r.EMPRESTADO] === bia.conta.id);
  await abrirCola(bia, 't1');

  const daBia = await abrirCola(bia, 't1');
  const { atual } = r.folegoDaFicha(ok(await mestre.conta.sb.from('fichas').select('dados').eq('id', npc.id).single()));
  await daBia.getByRole('button', { name: 'Gastar 1 de fôlego' }).click();
  await daBia.getByText(new RegExp(`^${atual - 1}/`)).waitFor();
  ok(await mestre.conta.sb.rpc('emprestar_fichas', { fids: [npc.id] }));
  await ate('o token voltar', () => cena.get('t1').createdUserId === mestre.id && !(r.EMPRESTADO in cena.get('t1').metadata));
  await naTela(bia, 'LABEL').waitFor({ state: 'detached' });
  await mudarCena([{ id: 't1', createdUserId: donoDeAntes, metadata: { [r.FICHA]: fichaDeAntes } }]);
  await naTela(ana, 'LABEL').waitFor();
});

test('ações da bola: a mesa toda vê, e só o mestre marca e avança', async () => {
  const doMarcador = (j) => j.page.frameLocator('iframe.bola');
  const ve = async (texto) => { for (const j of [mestre, ana, bia]) await doMarcador(j).getByText(texto).waitFor(); };
  assert.equal(await mestre.page.locator('iframe.bola').count(), 0);
  await assert.rejects(ana.page.evaluate(() => window.mesa.menu('Está com a bola', 't1')), /sem Está com a bola/);
  await mestre.page.evaluate(() => window.mesa.menu('Está com a bola', 't1'));
  await ve('1ª ação');
  await ve('Depois dela, todos andam metade.');
  await ve(cena.get('t1').text.plainText);
  for (const j of [ana, bia]) assert.equal(await doMarcador(j).getByRole('button').count(), 0);
  await mestre.page.waitForTimeout(400);
  for (const j of [mestre, bia]) assert.deepEqual(await doMarcador(j).locator('html').evaluate((el) => [Math.max(0, el.scrollHeight - innerHeight), Math.max(0, el.scrollWidth - innerWidth)]), [0, 0]);
  await foto(mestre, 'owlbear-bola-1');
  await doMarcador(mestre).getByRole('button', { name: 'Ir para a 2ª ação' }).click();
  await ve('2ª ação');
  await ve('Nesta, todos podem reagir.');
  await bia.page.waitForTimeout(400);
  await foto(bia, 'owlbear-bola-2');
  // A bola mudou de dono no meio: o novo dono joga a ação que sobrou.
  cena.set('t9', token({ id: 't9', name: 'Bachira', text: { ...token().text, plainText: '' } }));
  await mandarCena();
  await mestre.page.evaluate(() => window.mesa.menu('Está com a bola', 't9'));
  await ve('Bachira');
  await ve('2ª ação');
  cena.delete('t9');
  await mandarCena();
  await doMarcador(mestre).getByRole('button', { name: 'Novo turno' }).click();
  await ve('1ª ação');
  await doMarcador(mestre).getByRole('button', { name: 'Tirar o marcador' }).click();
  for (const j of [mestre, ana, bia]) await ate('o marcador sair', async () => (await j.page.locator('iframe.bola').count()) === 0);
});

test('os números acima do token podem ser desligados', async () => {
  await ana.janela.getByLabel('Mostrar os números acima do token').uncheck();
  await naTela(ana, 'LABEL').waitFor({ state: 'detached' });
  assert.equal(await naTela(mestre, 'LABEL').count(), 1);
});

test('nenhum erro de código no caminho', () => {
  assert.deepEqual(erros.filter((e) => !e.includes('Só o dono do token e o mestre')), []);
});
