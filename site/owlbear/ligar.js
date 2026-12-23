// Janela que abre no menu do token: escolher a ficha dele.
import * as banco from '../js/banco.js';
import { h } from '../js/dom.js';
import { OBR, naMesa, formularioDeEntrada } from './mesa.js';
import { FICHA, fichaDoToken } from './regras.js';

const tela = document.getElementById('tela');
const token = new URLSearchParams(location.search).get('token');

async function mostrar() {
  if (!banco.quemSou()) { tela.replaceChildren(formularioDeEntrada()); return; }
  const [[item], fichas] = await Promise.all([OBR.scene.items.getItems([token]), banco.fichasQueVejo()]);
  if (!item) throw new Error('Esse token não está mais na cena.');
  const atual = fichaDoToken(item);
  const erro = h('p', { className: 'erro', role: 'alert' });
  const ligar = (id) => async () => {
    try {
      await OBR.scene.items.updateItems([token], ([t]) => { if (id) t.metadata[FICHA] = id; else delete t.metadata[FICHA]; });
      await OBR.popover.close(`${FICHA}/ligar`);
    } catch (e) { console.error(e); erro.textContent = 'O Owlbear não deixou mudar este token. Peça ao mestre.'; }
  };
  const eu = banco.quemSou().id;
  tela.replaceChildren(
    h('h1', {}, `Ficha de ${item.name}`), erro,
    fichas.length
      ? h('div', { className: 'lista' }, fichas.map((f) => h('button', { type: 'button', 'aria-pressed': String(f.id === atual), onclick: ligar(f.id) },
        f.nome, h('small', {}, [f.dono_id !== eu && f.dono.usuario, f.campanha?.nome ?? 'Sem campanha'].filter(Boolean).join(', ')))))
      : h('p', {}, 'Sua conta ainda não tem fichas. Crie uma no site e abra esta janela de novo.'),
    ...(atual ? [h('button', { type: 'button', className: 'perigo solto', onclick: ligar(null) }, 'Desligar a ficha')] : []));
}
const tentar = () => mostrar().catch((e) => { console.error(e); tela.replaceChildren(h('p', { className: 'erro' }, e.message)); });

await naMesa();
await banco.iniciarSessao(tentar);
tentar();
