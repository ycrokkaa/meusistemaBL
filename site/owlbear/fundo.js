// Fica rodando enquanto a sala está aberta: atende o furtivo, cuida da cópia do dono e dos números acima do token.
import { buildImage, buildLabel } from '../vendor/obr.js';
import * as banco from '../js/banco.js';
import { OBR, naMesa, comErro, fichasEmDia, originais, seguirClasses, trocarFurtivo, mostrarSelos } from './mesa.js';
import { criarRegua, medindo } from './regua.js';
import {
  BOLA, COPIA, CONTA, EMPRESTADO, FICHA, FURTIVO, SELO, acimaDoToken, atenderFurtivo, darBola, devoVerCopia, ehToken, fichaDoToken, limiteDoSelo, lugar, posseCerta, quemMexeu, textoDoSelo,
} from './regras.js';

const naOrigem = (caminho) => new URL(caminho, location.origin).href;
const SO_TOKENS = [{ key: 'type', value: 'IMAGE' }, { key: 'layer', value: 'CHARACTER' }];

const ALTURA_DA_COLA = 490; // cabem o fôlego, o aviso com o botão da fratura, as abas e a ficha com todas as perícias de classe

const fichas = fichasEmDia(() => arrumar());
const ultimoLugar = new Map(); // por token: onde o original e a cópia bateram pela última vez

/* ---------- mestre ---------- */
async function cuidarDosTokens(tokens, eu) {
  const jogadores = await OBR.party.getPlayers();
  const mudancas = new Map();
  for (const t of tokens) {
    const furtivo = atenderFurtivo(t);
    const posse = posseCerta(t, fichas.get(fichaDoToken(t)), jogadores, eu.id);
    if (furtivo || posse) mudancas.set(t.id, { furtivo, posse });
  }
  if (!mudancas.size) return;
  await OBR.scene.items.updateItems([...mudancas.keys()], (rascunhos) => {
    for (const r of rascunhos) {
      const { furtivo, posse } = mudancas.get(r.id);
      if (posse) {
        r.createdUserId = posse.dono;
        if (posse.emprestado) r.metadata[EMPRESTADO] = posse.emprestado;
        else delete r.metadata[EMPRESTADO];
      }
      if (!furtivo) continue;
      r.visible = furtivo.visible;
      if (furtivo.furtivo) r.metadata[FURTIVO] = furtivo.furtivo;
      else delete r.metadata[FURTIVO];
    }
  });
  const nomes = tokens.filter((t) => mudancas.get(t.id)?.furtivo?.visible === false).map((t) => t.name);
  if (nomes.length) await OBR.notification.show(`Furtivo: ${nomes.join(', ')}`.slice(0, 250), 'INFO');
}

/* ---------- dono do token furtivo ---------- */
const aparencia = (t) => JSON.stringify([t.image, t.grid, t.text, t.textItemType, t.name, t.zIndex, fichaDoToken(t)]);
function copiar(t) {
  const copia = buildImage(structuredClone(t.image), structuredClone(t.grid))
    .name(t.name).layer(t.layer).zIndex(t.zIndex).createdUserId(t.createdUserId)
    .position({ ...t.position }).rotation(t.rotation).scale({ ...t.scale })
    .text(structuredClone(t.text)).textItemType(t.textItemType)
    .metadata({ [COPIA]: t.id, [FURTIVO]: 'sim', ...(fichaDoToken(t) && { [FICHA]: fichaDoToken(t) }), aparencia: aparencia(t) })
    .build();
  const texto = copia.text;
  if (texto.type === 'PLAIN') texto.plainText = `${texto.plainText || t.name} (furtivo)`;
  return copia;
}

async function cuidarDasCopias(tokens, locais, eu) {
  const furtivos = new Map(tokens.filter((t) => devoVerCopia(t, eu)).map((t) => [t.id, t]));
  const copias = new Map();
  const sobrando = [];
  for (const c of locais.filter((l) => l.metadata[COPIA])) {
    const t = furtivos.get(c.metadata[COPIA]);
    if (t && !copias.has(t.id) && c.metadata.aparencia === aparencia(t)) copias.set(t.id, c);
    else sobrando.push(c.id);
  }

  const daCopia = [];
  const doOriginal = [];
  for (const [id, c] of copias) {
    const mexeu = quemMexeu(furtivos.get(id), c, ultimoLugar.get(id));
    if (mexeu === 'copia') daCopia.push(id);
    if (mexeu === 'original') doOriginal.push(id);
  }
  if (daCopia.length) {
    await OBR.scene.items.updateItems(daCopia, (rascunhos) => { for (const r of rascunhos) Object.assign(r, lugar(copias.get(r.id))); });
  }
  if (doOriginal.length) {
    await OBR.scene.local.updateItems(doOriginal.map((id) => copias.get(id).id), (rascunhos) => {
      for (const r of rascunhos) Object.assign(r, lugar(furtivos.get(r.metadata[COPIA])));
    });
  }

  const novas = [...furtivos.values()].filter((t) => !copias.has(t.id)).map(copiar);
  if (sobrando.length) await OBR.scene.local.deleteItems(sobrando);
  if (novas.length) await OBR.scene.local.addItems(novas);
  for (const c of novas) copias.set(c.metadata[COPIA], c);

  ultimoLugar.clear();
  for (const [id, c] of copias) ultimoLugar.set(id, lugar(doOriginal.includes(id) ? furtivos.get(id) : c));
  return copias;
}

/* ---------- números acima do token ---------- */
let classes; // sem a lista, vale o que a ficha tem guardado
async function cuidarDosSelos(tokens, copias, eu) {
  const dpi = await OBR.scene.grid.getDpi();
  const certos = new Map();
  for (const t of mostrarSelos() ? tokens : []) {
    const ficha = fichas.get(fichaDoToken(t));
    const base = copias.get(t.id) ?? (t.visible || eu.role === 'GM' ? t : null);
    if (!ficha || !base) continue;
    const texto = textoDoSelo(ficha, classes);
    certos.set(JSON.stringify([base.id, texto, base.scale, base.image, base.grid, dpi]), { base, texto });
  }
  const locais = await OBR.scene.local.getItems((l) => Boolean(l.metadata[SELO]));
  const sobrando = [];
  for (const l of locais) if (!certos.delete(l.metadata[SELO])) sobrando.push(l.id);
  if (sobrando.length) await OBR.scene.local.deleteItems(sobrando);
  const novos = [...certos].map(([chave, { base, texto }]) => buildLabel()
    .plainText(texto).fontSize(14).lineHeight(1.25).padding(6)
    .backgroundColor('#0b1650').backgroundOpacity(0.9).cornerRadius(6).maxViewScale(limiteDoSelo(base, dpi))
    .position(acimaDoToken(base, dpi)).attachedTo(base.id).visible(base.visible)
    .disableAttachmentBehavior(['ROTATION', 'SCALE', 'COPY'])
    .disableHit(true).locked(true)
    .name('Números da ficha').metadata({ [SELO]: chave })
    .build());
  if (novos.length) await OBR.scene.local.addItems(novos);
}

/* ---------- uma arrumação por vez ---------- */
let arrumando = false;
let deNovo = false;
async function arrumar() {
  if (arrumando) { deNovo = true; return; }
  arrumando = true;
  try {
    do {
      deNovo = false;
      if (!(await OBR.scene.isReady())) { ultimoLugar.clear(); continue; }
      const eu = { id: await OBR.player.getId(), role: await OBR.player.getRole() };
      if (eu.role === 'GM') await cuidarDosTokens(await OBR.scene.items.getItems(ehToken), eu);
      const tokens = await OBR.scene.items.getItems(ehToken);
      fichas.seguir(tokens);
      const copias = await cuidarDasCopias(tokens, await OBR.scene.local.getItems(), eu);
      await cuidarDosSelos(tokens, copias, eu);
    } while (deNovo);
  } catch (e) {
    console.error(e); // a cena pode ter fechado no meio; a próxima mudança tenta de novo
  } finally {
    arrumando = false;
  }
}

/* ---------- marcador das ações da bola ---------- */
let marcador = false; // aberto nesta tela?
async function cuidarDaBola() {
  const bola = (await OBR.scene.isReady()) ? (await OBR.scene.getMetadata())[BOLA] : null;
  if (Boolean(bola) === marcador) return; // a página do marcador acompanha as mudanças sozinha
  if (!bola) { await OBR.popover.close(BOLA); marcador = false; return; }
  await OBR.popover.open({
    id: BOLA, url: naOrigem('/owlbear/bola.html'), width: 260, height: (await OBR.player.getRole()) === 'GM' ? 108 : 64,
    // Sem elemento, a referência é a tela toda. A margem deixa o quadro acima da barra que o Owlbear tem no pé da tela.
    anchorOrigin: { horizontal: 'CENTER', vertical: 'BOTTOM' }, transformOrigin: { horizontal: 'CENTER', vertical: 'BOTTOM' }, marginThreshold: 80,
    disableClickAway: true, // não tapa o mapa: só o quadro recebe clique
  });
  marcador = true; // só depois de abrir: se falhar, a próxima mudança tenta de novo
}
const verBola = () => { filaDaBola = filaDaBola.then(cuidarDaBola).catch(console.error); };
let filaDaBola = Promise.resolve();

/* ---------- menu do token ---------- */
async function criarMenus() {
  await OBR.contextMenu.create({
    id: `${FICHA}/cola`,
    icons: [{ icon: naOrigem('/owlbear/cola.svg'), label: 'Cola da ficha', filter: { max: 1, permissions: ['UPDATE'], every: [...SO_TOKENS, { key: ['metadata', FICHA], value: undefined, operator: '!=' }] } }],
    embed: { url: naOrigem('/owlbear/cola.html'), height: ALTURA_DA_COLA },
  });
  await OBR.contextMenu.create({
    id: `${FICHA}/ligar`,
    icons: [{ icon: naOrigem('/owlbear/ficha.svg'), label: 'Ligar ficha', filter: { max: 1, permissions: ['UPDATE'], every: SO_TOKENS } }],
    onClick: comErro(({ items }, elemento) => OBR.popover.open({
      id: `${FICHA}/ligar`,
      url: naOrigem(`/owlbear/ligar.html?token=${encodeURIComponent(originais(items)[0])}`),
      width: 320, height: 420, anchorElementId: elemento,
    })),
  });
  await OBR.contextMenu.create({
    id: `${BOLA}/dar`,
    icons: [{ icon: naOrigem('/owlbear/bola.svg'), label: 'Está com a bola', filter: { max: 1, roles: ['GM'], every: SO_TOKENS } }],
    onClick: comErro(async ({ items: [item] }) => OBR.scene.setMetadata({ [BOLA]: darBola((await OBR.scene.getMetadata())[BOLA], item) })),
  });
  const furtivo = (icone, label, extra) => ({
    icon: naOrigem(`/owlbear/${icone}.svg`), label, filter: { permissions: ['UPDATE'], every: [...SO_TOKENS, ...extra] },
  });
  await OBR.contextMenu.create({
    id: `${FURTIVO}/trocar`,
    icons: [
      furtivo('visivel', 'Sair do furtivo', [{ key: ['metadata', FURTIVO], value: 'sim' }]),
      furtivo('furtivo', 'Ficar furtivo', []),
    ],
    onClick: comErro(({ items }) => trocarFurtivo(originais(items))),
  });
}

const dizerConta = () => OBR.player.setMetadata({ [CONTA]: banco.quemSou()?.id ?? null });

await naMesa();
await banco.iniciarSessao(() => { dizerConta().catch(console.error); fichas.olhar(); });
await dizerConta();
await criarMenus();
seguirClasses((lista) => { classes = lista; arrumar(); });
await criarRegua();
OBR.scene.onReadyChange(arrumar);
OBR.scene.onReadyChange(verBola);
OBR.scene.onMetadataChange(verBola);
verBola();
OBR.scene.items.onChange(arrumar);
OBR.scene.local.onChange(() => { if (!medindo()) arrumar(); });
OBR.scene.grid.onChange(arrumar);
OBR.party.onChange(arrumar);
OBR.player.onChange(arrumar);
addEventListener('storage', arrumar); // o painel ligou ou desligou os números
arrumar();
