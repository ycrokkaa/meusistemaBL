// Escolha de fotos da ficha: a do personagem, e as da carta e do token, que podem ser a mesma ou outra.
import { h } from '../dom.js';

const LADO_MAXIMO = 480; // px: basta para a carta e deixa a foto leve
const LIMITE_DO_BANCO = 200000; // letras da imagem em texto, igual ao check das colunas de foto

async function reduzir(arquivo, lado) {
  let imagem;
  try { imagem = await createImageBitmap(arquivo); } catch { throw new Error('Não consegui abrir essa imagem. Use uma foto em JPG, PNG ou WebP.'); }
  const escala = Math.min(1, lado / Math.max(imagem.width, imagem.height));
  const tela = h('canvas', { width: Math.max(1, Math.round(imagem.width * escala)), height: Math.max(1, Math.round(imagem.height * escala)) });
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

// Campo de arquivo que entrega a foto já reduzida, ou o erro.
export function arquivoDeFoto({ aoEscolher, erro, lado = LADO_MAXIMO, aoCancelar }) {
  return h('input', {
    type: 'file', accept: 'image/*', className: 'arquivo',
    oncancel: () => aoCancelar?.(),
    onchange: async (e) => {
      const [escolhido] = e.target.files;
      e.target.value = '';
      if (!escolhido) return;
      erro.textContent = '';
      try { aoEscolher(await reduzir(escolhido, lado)); } catch (x) { erro.textContent = x.message; aoCancelar?.(); }
    },
  });
}

// "A mesma do personagem" ou "Outra foto". A outra fica guardada enquanto a tela está aberta, para dar para voltar atrás.
export function origemDaFoto({ legenda, nome, foto, lado, mudar }) {
  let guardada = foto;
  const erro = h('p', { className: 'erro', role: 'alert' });
  const radio = (texto, onchange) => {
    const el = h('input', { type: 'radio', name: nome, onchange });
    return { el, rotulo: h('label', { className: 'escolha' }, el, texto) };
  };
  const mesma = radio('A mesma do personagem', () => trocar(null));
  const outra = radio('Outra foto', () => { if (guardada) trocar(guardada); else arquivo.click(); });
  const arquivo = arquivoDeFoto({ erro, lado, aoCancelar: marcar, aoEscolher: (nova) => { guardada = nova; trocar(nova); } });
  const botao = h('label', { className: 'botao' }, `Trocar a foto ${legenda}`, arquivo);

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
    h('legend', {}, `Foto ${legenda}`),
    h('div', { className: 'opcoes' }, mesma.rotulo, outra.rotulo), botao, erro);
}
