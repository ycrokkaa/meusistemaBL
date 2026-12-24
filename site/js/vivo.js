// O que faz a tela mostrar sozinha o que os outros mudaram, sem tirar a pessoa do lugar.
import { h, avisar } from './dom.js';

let apertando = false; // trocar um botão no meio do clique faria o clique se perder
let ultimaTecla = 0;
addEventListener('pointerdown', () => { apertando = true; }, true);
for (const fim of ['pointerup', 'pointercancel']) addEventListener(fim, () => { apertando = false; }, true);
addEventListener('blur', () => { apertando = false; }); // só quando a janela perde o foco
addEventListener('input', () => { ultimaTecla = Date.now(); }, true);

const DE_ESCREVER = 'textarea, select, input:not([type=checkbox], [type=radio])';
const escrevendo = (raiz = document) => raiz.contains(document.activeElement) && document.activeElement.matches(DE_ESCREVER);
export const comDialogo = () => Boolean(document.querySelector('dialog[open]'));
export const clicando = () => apertando;
// Para recarregar a página inteira, só com a pessoa parada.
export const parada = () => !apertando && !comDialogo() && !escrevendo() && Date.now() - ultimaTecla > 4000;

/* ---------- trocar o conteúdo sem a pessoa perder o lugar ---------- */
const nomeDe = (el) => `${el.tagName} ${el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? el.textContent}`;
const iguaisA = (raiz, nome) => [...raiz.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')].filter((el) => nomeDe(el) === nome);

// Guarda foco, cursor, blocos abertos e rolagem lateral; a função devolvida põe tudo de volta no conteúdo novo.
export function guardarLugar(raiz) {
  const foco = raiz.contains(document.activeElement) && document.activeElement !== raiz ? document.activeElement : null;
  const nome = foco && nomeDe(foco);
  const vez = foco && iguaisA(raiz, nome).indexOf(foco);
  const cursor = foco && [foco.selectionStart, foco.selectionEnd];
  const abertos = [...raiz.querySelectorAll('details[open] > summary')].map((s) => s.textContent);
  const rolados = [...raiz.querySelectorAll('.rolar, .abas')].map((el) => el.scrollLeft);
  return () => {
    for (const s of raiz.querySelectorAll('details > summary')) if (abertos.includes(s.textContent)) s.parentElement.open = true;
    raiz.querySelectorAll('.rolar, .abas').forEach((el, i) => { if (rolados[i]) el.scrollLeft = rolados[i]; });
    const novo = foco && iguaisA(raiz, nome)[vez];
    if (!novo) return;
    novo.focus({ preventScroll: true });
    if (cursor[0] != null) novo.setSelectionRange(...cursor);
  };
}

// Troca sempre, mesmo com a aparência igual: os botões novos carregam os dados novos.
// Imagem e arte que não mudaram continuam as mesmas, para não piscar nem desenhar de novo.
export function trocarNos(caixa, nos) {
  const novo = h('div', {}, nos);
  const voltar = guardarLugar(caixa);
  const chave = (x) => x.dataset.arte ?? x.outerHTML;
  const ficam = new Map([...caixa.querySelectorAll('[data-arte], img')].map((x) => [chave(x), x]));
  for (const x of novo.querySelectorAll('[data-arte], img')) {
    const velho = ficam.get(chave(x));
    if (!velho) continue;
    ficam.delete(chave(x));
    x.replaceWith(velho);
  }
  caixa.replaceChildren(...novo.childNodes);
  voltar();
}

/* ---------- partes que se refazem sozinhas ---------- */
const MUDOU = 'algo-mudou';
export const mudou = () => document.dispatchEvent(new Event(MUDOU));

const esperar = (ms) => new Promise((certo) => { setTimeout(certo, ms); });

// Caixa que carrega de novo quando algo muda, sem trocar de aba nem voltar ao topo.
export async function viva(carregar) {
  const caixa = h('div', { className: 'viva' });
  let vez = 0;
  let naTela = false;
  const refazer = async () => {
    const minha = ++vez;
    const nos = (await carregar()).flat().filter(Boolean);
    if (caixa.hasChildNodes()) {
      await Promise.all(nos.flatMap((n) => [n, ...n.querySelectorAll('*')]).map((n) => n.pronto));
      while (apertando || escrevendo(caixa)) await esperar(150);
    }
    if (minha === vez) trocarNos(caixa, nos);
  };
  const ouvir = () => {
    naTela ||= caixa.isConnected;
    if (naTela && !caixa.isConnected) { document.removeEventListener(MUDOU, ouvir); return; }
    refazer().catch((e) => { console.error(e); if (navigator.onLine) avisar(e.message); });
  };
  await refazer();
  document.addEventListener(MUDOU, ouvir);
  return caixa;
}

// Pergunta a marca ao banco e só mexe na tela quando ela muda. Se aplicar devolver false, tenta de novo na próxima.
export const seMudou = (marca, ler, aplicar) => async () => {
  const agora = await ler();
  if (agora !== marca && await aplicar() !== false) marca = agora;
};

/* ---------- versão nova do site ---------- */
// O Netlify escreve versao.txt a cada publicação. Sem o arquivo, como no computador de quem programa, nada acontece.
const AVISO = 'site-atualizado';
const lerVersao = async () => {
  const r = await fetch('versao.txt', { cache: 'no-store' });
  return r.ok ? (await r.text()).trim() : '';
};
export async function seguirVersao(livre, ritmo = 60000) {
  if (sessionStorage.getItem(AVISO)) { sessionStorage.removeItem(AVISO); avisar('O site foi atualizado.'); }
  const minha = await lerVersao().catch(() => '');
  if (!minha) return;
  let nova = false;
  const olhar = async () => {
    if (document.hidden) return;
    nova ||= ![minha, ''].includes(await lerVersao());
  };
  const semParar = () => olhar().catch(() => {}); // sem internet: tenta na próxima
  setInterval(semParar, ritmo);
  document.addEventListener('visibilitychange', semParar);
  setInterval(() => {
    if (!nova || !parada() || !livre()) return;
    sessionStorage.setItem(AVISO, 'sim');
    location.reload();
  }, 1000);
}
