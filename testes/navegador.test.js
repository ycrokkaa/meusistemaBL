// Percorre o site como o mestre e uma jogadora, cada um no seu navegador.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, nomeNovo } from './apoio.js';

const FOTOS = process.env.FOTOS; // pasta para guardar imagens das telas (opcional)
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
let servidor, base, navegador;
const erros = [];

before(async () => {
  const csp = (await readFile('netlify.toml', 'utf8')).match(/Content-Security-Policy = "(.+)"/)[1].replace("connect-src 'self'", `connect-src 'self' ${URL_LOCAL}`);
  servidor = createServer(async (req, res) => {
    const nome = new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/index.html');
    try {
      const corpo = nome === '/config.js'
        ? `window.CONFIG = ${JSON.stringify({ supabaseUrl: URL_LOCAL, supabaseChave: CHAVE_LOCAL })}`
        : await readFile(`site${nome}`);
      res.writeHead(200, { 'Content-Type': TIPOS[nome.split('.').pop()], 'Content-Security-Policy': csp }).end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.close(); });

async function pessoa(opcoes = {}) {
  const ctx = await navegador.newContext({ viewport: { width: 1200, height: 800 }, ...opcoes });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => erros.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && /Content Security|Uncaught/.test(m.text())) erros.push(m.text()); });
  return p;
}
const foto = (p, nome) => FOTOS && p.screenshot({ path: `${FOTOS}/${nome}.png`, fullPage: true });
const botao = (p, name) => p.getByRole('button', { name, exact: true });
const titulo = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor();
async function criarConta(p, usuario) {
  await botao(p, 'Criar uma conta').click();
  await p.getByLabel('Usuário').fill(usuario);
  await p.getByLabel('Senha').fill('senha123');
  await botao(p, 'Criar conta').click();
}
async function criarFicha(p, nome, numero) {
  await botao(p, 'Criar ficha').click();
  const d = p.getByRole('dialog');
  await d.getByLabel('Nome do personagem').fill(nome);
  await d.getByLabel('Número da camisa').fill(numero);
  await botao(d, 'Criar ficha').click();
  await titulo(p, 'Ficha');
}

test('mestre e jogadora usam o site do começo ao fim', async () => {
  const [ego, ana] = [nomeNovo('ego'), nomeNovo('ana')];
  const m = await pessoa();
  await m.goto(base);
  await titulo(m, 'Entrar em campo');
  await foto(m, '1-entrar');
  await m.getByLabel('Usuário').fill(ego);
  await m.getByLabel('Senha').fill('senha123');
  await botao(m, 'Entrar').click();
  await m.getByText('Usuário ou senha não conferem.').waitFor();

  await criarConta(m, ego);
  await titulo(m, 'Campanhas');
  await foto(m, '2-vazio');
  await botao(m, 'Criar campanha').click();
  await m.getByRole('dialog').getByLabel('Nome da campanha').fill('Primeira seleção');
  await botao(m.getByRole('dialog'), 'Criar campanha').click();
  await titulo(m, 'Primeira seleção');
  const codigo = await m.locator('.convite .codigo').textContent();
  assert.match(codigo, /^[0-9A-F]{8}$/);

  // O convite aberto sem login continua valendo depois de criar a conta.
  const j = await pessoa({ viewport: { width: 390, height: 844 } });
  await j.goto(`${base}#/convite/${codigo}`);
  await foto(j, '3-entrar-celular');
  await criarConta(j, ana);
  await titulo(j, 'Primeira seleção');
  assert.equal(await j.locator('.convite').count(), 0);
  await criarFicha(j, '<b>Isagi</b>', '11');
  await j.getByLabel('Texto livre').fill('Lê o campo antes de receber.');
  await j.getByText('Salvo', { exact: true }).waitFor();
  await foto(j, '4-ficha-celular');

  // Atributo muda os dados; perícia em dois atributos é uma só; habilidade gasta fôlego.
  await j.getByLabel('Agilidade', { exact: true }).fill('6');
  await j.getByLabel('Drible, em Técnica').fill('5');
  assert.equal(await j.getByLabel('Drible, em Agilidade').inputValue(), '5');
  assert.equal(await j.locator('.atributo', { hasText: 'Agilidade' }).locator('li', { hasText: 'Drible' }).locator('output').textContent(), '3d20 + 5');
  assert.equal(await j.getByLabel('Mira, em Técnica').isVisible(), false);
  await j.getByLabel('Mira', { exact: true }).check();
  assert.equal(await j.getByLabel('Mira, em Técnica').isVisible(), true);
  await j.getByLabel('Fôlego máximo').fill('14');
  await j.getByLabel('Fôlego atual').fill('10');
  await j.getByLabel('Adicionar habilidade geral').selectOption({ label: 'Mid air elástico (9)' });
  await j.getByRole('button', { name: /^Usar Mid air/ }).click();
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), '1');
  assert.equal(await j.getByRole('button', { name: /^Usar Mid air/ }).isDisabled(), true);
  await botao(j, 'Gol +6').click();
  await botao(j, 'Gol +6').click();
  await botao(j, 'Gol +6').click();
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), '14');
  await j.getByLabel('Classe', { exact: true }).fill('Predador');
  await j.getByText('Salvo', { exact: true }).waitFor();
  await foto(j, '4b-ficha-cheia-celular');

  // Sair da tela logo depois de digitar não perde o texto.
  await j.getByLabel('Texto livre').fill('Texto digitado e saiu.');
  await j.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await titulo(j, 'Campanhas');
  await foto(j, '5-inicio-celular');
  await j.getByRole('link', { name: /Isagi/ }).click();
  await titulo(j, 'Ficha');
  assert.equal(await j.getByLabel('Texto livre').inputValue(), 'Texto digitado e saiu.');

  // O mestre edita; a tela velha da jogadora avisa em vez de apagar o que o mestre escreveu.
  await m.reload();
  await foto(m, '6-campanha-mestre');
  await m.getByRole('link', { name: /Isagi/ }).click();
  await titulo(m, `Ficha de ${ana}`);
  assert.equal(await m.getByLabel('Fôlego atual').inputValue(), '14');
  assert.equal(await m.getByLabel('Classe', { exact: true }).inputValue(), 'Predador');
  assert.equal(await botao(m, 'Apagar ficha').count(), 0);
  await m.getByLabel('Texto livre').fill('Escrito pelo mestre.');
  await m.getByText('Salvo', { exact: true }).waitFor();
  await foto(m, '7-ficha-mestre');
  await j.getByLabel('Texto livre').fill('Por cima');
  await botao(j, 'Carregar a versão atual').click();
  await j.waitForFunction(() => [...document.querySelectorAll('textarea')].some((t) => t.value === 'Escrito pelo mestre.'));

  // Trocar a senha, sair e entrar com a nova.
  await j.getByRole('link', { name: ana }).click();
  await j.getByLabel('Senha atual').fill('errada1');
  await j.getByLabel('Senha nova').fill('novasenha');
  await botao(j, 'Trocar senha').click();
  await j.getByText('Usuário ou senha não conferem.').waitFor();
  await j.getByLabel('Senha atual').fill('senha123');
  await botao(j, 'Trocar senha').click();
  await titulo(j, 'Campanhas');
  await botao(j, 'Sair').click();
  await titulo(j, 'Entrar em campo');
  await j.getByLabel('Usuário').fill(ana.toUpperCase());
  await j.getByLabel('Senha').fill('novasenha');
  await botao(j, 'Entrar').click();
  await titulo(j, 'Campanhas');

  // O mestre tira a jogadora; a ficha continua com ela, sem campanha.
  await m.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await m.getByRole('link', { name: /Primeira seleção/ }).click();
  await m.getByRole('button', { name: `Tirar ${ana} da campanha` }).click();
  await foto(m, '8-confirmar');
  await botao(m, 'Tirar da campanha').click();
  await m.getByText('Ninguém entrou ainda.').waitFor();
  await j.reload();
  await j.getByText('Sem campanha').waitFor();

  await botao(m, 'Apagar campanha').click();
  await botao(m.getByRole('dialog'), 'Apagar campanha').click();
  await m.getByText('Você ainda não está em nenhuma campanha').waitFor();
  assert.deepEqual(erros, []);
});
