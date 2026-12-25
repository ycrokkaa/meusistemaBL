// Escolha de fotos da ficha: a do personagem, e as da carta e do token, que podem ser a mesma ou outra.
import { h } from '../dom.js';

const LADO_MAXIMO = 480; // px: basta para a carta e deixa a foto leve
const LIMITE_DO_BANCO = 200000; // letras da imagem em texto, igual ao check das colunas de foto
const LADO_DO_TOKEN = 512;
const LIMITE_DO_TOKEN = 700000; // igual ao check de token_pronto

async function abrir(arquivo) {
  try { return await createImageBitmap(arquivo); } catch { throw new Error('Não consegui abrir essa imagem. Use uma foto em JPG, PNG ou WebP.'); }
}
function telaPara(imagem, lado) {
  const escala = Math.min(1, lado / Math.max(imagem.width, imagem.height));
  return h('canvas', { width: Math.max(1, Math.round(imagem.width * escala)), height: Math.max(1, Math.round(imagem.height * escala)) });
}

async function reduzir(arquivo, lado = LADO_MAXIMO) {
  const imagem = await abrir(arquivo);
  const tela = telaPara(imagem, lado);
  const ctx = tela.getContext('2d');
  ctx.fillStyle = '#f4f4f0'; // fundo da carta, para PNG transparente
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
  // Foto com muito detalhe pode passar do limite: perde qualidade até caber.
  for (const qualidade of [0.82, 0.65, 0.45, 0.25]) {
    const texto = tela.toDataURL('image/jpeg', qualidade);
    if (texto.length <= LIMITE_DO_BANCO) return texto;
  }
  throw new Error('Essa imagem ficou pesada demais. Tente outra ou recorte antes.');
}

// Token pronto: mantém o fundo transparente. PNG não perde nada; se pesar demais, vai em WebP e, onde não há WebP, em PNG menor.
export async function lerTokenPronto(arquivo) {
  const imagem = await abrir(arquivo);
  for (const lado of [LADO_DO_TOKEN, 384, 256]) {
    const tela = telaPara(imagem, lado);
    tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
    for (const texto of [tela.toDataURL('image/png'), tela.toDataURL('image/webp', 0.92)]) if (texto.length <= LIMITE_DO_TOKEN) return texto;
  }
  throw new Error('Essa imagem ficou pesada demais. Tente uma menor.');
}

// Campo de arquivo que entrega a foto já reduzida, ou o erro.
export function arquivoDeFoto({ aoEscolher, erro, preparar = reduzir, aoCancelar }) {
  return h('input', {
    type: 'file', accept: 'image/*', className: 'arquivo',
    oncancel: () => aoCancelar?.(),
    onchange: async (e) => {
      const [escolhido] = e.target.files;
      e.target.value = '';
      if (!escolhido) return;
      erro.textContent = '';
      try { aoEscolher(await preparar(escolhido)); } catch (x) { erro.textContent = x.message; aoCancelar?.(); }
    },
  });
}

export const fotoDeLado = (lado) => (arquivo) => reduzir(arquivo, lado);

// Duas opções: o que o site já tem (nulo) ou uma imagem da pessoa. A imagem fica guardada enquanto a tela está aberta, para dar para voltar atrás.
export function origemDaFoto({ legenda, nome, foto, preparar, mudar, textos: [padrao, propria, troca] = ['A mesma do personagem', 'Outra foto', `Trocar a ${legenda.toLowerCase()}`] }) {
  let guardada = foto;
  const erro = h('p', { className: 'erro', role: 'alert' });
  const radio = (texto, onchange) => {
    const el = h('input', { type: 'radio', name: nome, onchange });
    return { el, rotulo: h('label', { className: 'escolha' }, el, texto) };
  };
  const mesma = radio(padrao, () => trocar(null));
  const outra = radio(propria, () => { if (guardada) trocar(guardada); else arquivo.click(); });
  const arquivo = arquivoDeFoto({ erro, preparar, aoCancelar: marcar, aoEscolher: (nova) => { guardada = nova; trocar(nova); } });
  const botao = h('label', { className: 'botao' }, troca, arquivo);

  function marcar() {
    mesma.el.checked = !foto;
    outra.el.checked = Boolean(foto);
    botao.classList.toggle('arquivo', !foto);
  }
  function trocar(nova) {
    foto = nova;
    erro.textContent = '';
    marcar();
    mudar(nova);
  }
  marcar();
  return h('fieldset', { className: 'origem-foto' },
    h('legend', {}, legenda),
    h('div', { className: 'opcoes' }, mesma.rotulo, outra.rotulo), botao, erro);
}
