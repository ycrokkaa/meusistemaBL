// Janela de importar fichas de um arquivo JSON.
import { h, campo, abrirDialogo, avisar } from '../dom.js';
import { criarFichas } from '../banco.js';
import { mostrar } from '../app.js';
import { livresQueFaltam } from '../regras.js';
import { lerFichas, MODELO } from '../importar.js';
import { lerClasses } from './classes.js';

export function baixarJson(nome, conteudo) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(conteudo, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `${nome.replace(/[\\/:*?"<>|]+/g, '').trim() || 'ficha'}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// existentes: nomes das fichas que já estão na tela, para avisar de repetição.
function importar(campanhaId, mestre, existentes) {
  let fichas = [];
  let vez = 0;
  const resultado = h('div', { className: 'resultado-importar', role: 'status' });
  const enviar = h('button', {
    type: 'button', className: 'principal', disabled: true,
    onclick: async () => {
      enviar.disabled = true;
      try {
        await criarFichas(fichas.map((f) => ({ ...f, campanha_id: campanhaId })));
        d.close();
        avisar(fichas.length > 1 ? `${fichas.length} fichas importadas.` : 'Ficha importada.');
        mostrar();
      } catch (e) {
        resultado.replaceChildren(h('p', { className: 'erro' }, `Nenhuma ficha foi criada. ${e.message}`));
        enviar.disabled = false;
      }
    },
  }, 'Importar');

  async function conferir(texto) {
    const minha = ++vez;
    fichas = [];
    enviar.disabled = true;
    enviar.textContent = 'Importar';
    if (!texto.trim()) { resultado.replaceChildren(); return; }
    let lido;
    try { lido = lerFichas(texto, await lerClasses(), mestre); } catch { lido = { fichas: [], avisos: [], erros: ['Não consegui carregar as classes. Confira a internet e tente de novo.'] }; }
    if (minha !== vez) return; // a pessoa já trocou o texto
    if (lido.erros.length) {
      resultado.replaceChildren(h('p', { className: 'erro' }, 'Nada foi importado. Corrija e tente de novo:'), h('ul', {}, lido.erros.map((e) => h('li', {}, e))));
      return;
    }
    fichas = lido.fichas;
    enviar.disabled = false;
    enviar.textContent = fichas.length > 1 ? `Importar ${fichas.length} fichas` : 'Importar 1 ficha';
    resultado.replaceChildren(h('p', {}, 'Pronto para importar:'), h('ul', {}, fichas.map((f) => h('li', {}, h('b', {}, f.nome),
      f.dados.classe && `, ${f.dados.classe}`, livresQueFaltam(f.dados) > 0 && `. Pontos livres por distribuir na ficha: ${livresQueFaltam(f.dados)}`, existentes.includes(f.nome) && '. Já existe uma ficha com esse nome; esta entra como outra.'))),
      ...(lido.avisos.length ? [h('ul', {}, lido.avisos.map((a) => h('li', {}, a)))] : []));
  }

  const texto = h('textarea', { className: 'texto-importar', rows: 6, spellcheck: false, oninput: () => conferir(texto.value) });
  const arquivo = h('input', {
    type: 'file', accept: '.json,application/json',
    onchange: async () => { if (arquivo.files[0]) { texto.value = await arquivo.files[0].text(); conferir(texto.value); } },
  });
  const d = abrirDialogo([
    h('h2', {}, 'Importar fichas'),
    h('p', { className: 'ajuda' }, campanhaId ? 'As fichas entram nesta campanha e ficam na sua conta.' : 'As fichas ficam na sua conta, sem campanha.'),
    campo('Arquivo JSON', arquivo),
    campo('Ou cole o texto aqui', texto),
    resultado,
    h('div', { className: 'acoes' }, enviar,
      h('button', { type: 'button', onclick: () => baixarJson('modelo-de-ficha', MODELO) }, 'Baixar modelo'),
      h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar')),
  ]);
  d.classList.add('largo');
}

export const botaoImportar = (fichas, campanhaId = null, mestre = false) =>
  h('button', { type: 'button', onclick: () => importar(campanhaId, mestre, fichas.map((f) => f.nome)) }, 'Importar JSON');
