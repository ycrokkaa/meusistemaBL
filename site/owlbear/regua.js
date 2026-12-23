// Régua furtiva: mede como a régua do Owlbear, mas é um item local, que só existe na tela de quem mede.
import { buildRuler } from '../vendor/obr.js';
import { OBR, comErro } from './mesa.js';
import { REGUA, medida } from './regras.js';

const MEDIR = 'rodeo.owlbear.tool/measure'; // a ferramenta de medir do próprio Owlbear

let ponta = null; // onde o mouse está; null = ninguém medindo
let vez = 0;
export const medindo = () => ponta !== null;

async function medir(de) {
  const minha = ++vez;
  const [grade, escala] = await Promise.all([OBR.scene.grid.getMeasurement(), OBR.scene.grid.getScale()]);
  const encaixar = (p) => OBR.scene.grid.snapPosition(p, grade === 'EUCLIDEAN' ? 0 : 1, false);
  const inicio = await encaixar(de);
  const regua = buildRuler().name('Régua furtiva').startPosition(inicio).endPosition(inicio)
    .measurement(medida(0, escala)).variant('DASHED').locked(true).disableHit(true).metadata({ [REGUA]: true }).build();
  await OBR.scene.local.addItems([regua]);
  try {
    // Um desenho por vez, sempre com a última posição do mouse.
    for (let feita = null; minha === vez && ponta; ) {
      if (ponta === feita) { await new Promise((ok) => { setTimeout(ok, 16); }); continue; }
      feita = ponta;
      const fim = await encaixar(feita);
      const texto = medida(await OBR.scene.grid.getDistance(inicio, fim), escala);
      await OBR.scene.local.updateItems([regua.id], ([r]) => { if (r) { r.endPosition = fim; r.measurement = texto; } });
    }
  } finally {
    await OBR.scene.local.deleteItems([regua.id]);
  }
}
const parar = () => { ponta = null; vez++; };

export const criarRegua = () => OBR.tool.createMode({
  id: `${REGUA}/medir`,
  icons: [{ icon: new URL('/owlbear/regua.svg', location.origin).href, label: 'Régua furtiva (só você vê)', filter: { activeTools: [MEDIR] } }],
  cursors: [{ cursor: 'crosshair' }],
  onToolDragStart: comErro((_, { pointerPosition, target }) => {
    ponta = pointerPosition;
    return medir(target?.layer === 'CHARACTER' ? target.position : pointerPosition);
  }),
  onToolDragMove: (_, { pointerPosition }) => { if (ponta) ponta = pointerPosition; },
  onToolDragEnd: parar,
  onToolDragCancel: parar,
  onDeactivate: parar,
});
