// Janela de baixar uma ficha em JSON.
import { h, abrirDialogo, avisar } from '../dom.js';
import { xpTotal } from '../regras.js';
import { exportarFicha } from '../exportar.js';
import { FOTOS } from '../importar.js';
import { baixarJson } from './importar.js';
import { lerClasses } from './classes.js';

export async function abrirExportar(ficha) {
  let classes;
  try { classes = await lerClasses(); } catch { avisar('Não consegui carregar as classes. Confira a internet e tente de novo.'); return; }
  const { dados } = ficha;
  const temFotos = Object.keys(FOTOS).some((k) => ficha[k]);
  const comFotos = h('input', { type: 'checkbox', checked: true });
  const erro = h('p', { className: 'erro', role: 'alert' });
  const d = abrirDialogo([
    h('h2', {}, 'Exportar ficha'),
    h('p', { className: 'ajuda' }, `Baixa ${ficha.nome} em um arquivo que o Importar JSON lê. Importar cria outra ficha e não muda esta. As anotações vão junto.`),
    (xpTotal(ficha.feitos, dados.xpDoMestre) > 0 || dados.despertar > 0)
      && h('p', { className: 'ajuda' }, 'XP e despertar só voltam se o mestre importar, dentro da campanha dele.'),
    classes.find((c) => c.slug === dados.classeSlug)?.desativada
      && h('p', { className: 'ajuda' }, `A classe ${dados.classe} está desativada: o arquivo sai completo, mas o site não importa ficha com ela.`),
    temFotos && h('label', { className: 'marca-opcao' }, comFotos, 'Levar as fotos e o token (o arquivo fica bem maior)'),
    erro,
    h('div', { className: 'acoes' },
      h('button', {
        type: 'button', className: 'principal',
        onclick: () => {
          try { baixarJson(`ficha-${ficha.nome}`, exportarFicha(ficha, classes, temFotos && comFotos.checked)); d.close(); } catch (e) { erro.textContent = e.message; }
        },
      }, 'Baixar arquivo'),
      h('button', { type: 'button', className: 'discreto', onclick: () => d.close() }, 'Cancelar')),
  ].filter(Boolean));
}
