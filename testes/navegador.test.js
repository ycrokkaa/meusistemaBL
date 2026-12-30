// Percorre o site como o mestre e uma jogadora, cada um no seu navegador.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { URL_LOCAL, CHAVE_LOCAL, nomeNovo } from './apoio.js';

const FOTOS = process.env.FOTOS; // pasta para guardar imagens das telas (opcional)
const TIPOS = { html: 'text/html', txt: 'text/plain', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', json: 'application/json', webp: 'image/webp' };
let servidor, base, navegador;
const erros = [];
let FOTO;
const MEIO_DO_TOKEN = 256;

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
  // Um retrato de teste maior que o limite, desenhado na hora.
  const p = await navegador.newPage({ viewport: { width: 900, height: 1100 } });
  await p.setContent('<body style="margin:0;background:#9db"><div style="margin:150px auto 0;width:420px;height:520px;border-radius:50%;background:#e8b898;border-top:160px solid #222;box-sizing:border-box"></div><div style="margin:20px auto;width:800px;height:500px;border-radius:200px;background:#1a3bd1">');
  FOTO = await p.screenshot();
  await p.close();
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
const foto = (p, nome) => FOTOS && p.evaluate(() => scrollTo(0, 0)).then(() => p.waitForTimeout(900)).then(() => p.screenshot({ path: `${FOTOS}/${nome}.png`, fullPage: true }));
const botao = (p, name) => p.getByRole('button', { name, exact: true });
const titulo = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor();
const aba = (p, name) => p.getByRole('tab', { name, exact: true }).click();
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
  await titulo(p, nome);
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
  await aba(j, 'Anotações');
  await j.getByLabel('Texto livre').fill('Lê o campo antes de receber.');
  await j.getByText('Salvo', { exact: true }).waitFor();
  await foto(j, '4-ficha-celular');

  // Atributo muda os dados; perícia em dois atributos é uma só; habilidade gasta fôlego.
  await aba(j, 'Atributos');
  await foto(j, '4h-livres');
  await botao(j, '+1 Presença').click();
  await botao(j, '+1 Presença').click();
  await j.getByText('Já somados: Presença +2. Falta 1 ponto').waitFor();
  await botao(j, '+1 Velocidade').click();
  assert.equal(await j.getByLabel('Presença', { exact: true }).inputValue(), '2');
  assert.equal(await botao(j, '+1 Presença').isVisible(), false);
  await foto(j, '4i-livres-postos');
  await botao(j, 'Refazer').click();
  assert.equal(await j.getByLabel('Presença', { exact: true }).inputValue(), '0');
  await j.getByLabel('Agilidade', { exact: true }).fill('6');
  await j.getByLabel('Drible, em Técnica').fill('5');
  assert.equal(await j.getByLabel('Drible, em Agilidade').inputValue(), '5');
  assert.equal(await j.locator('.atributo', { hasText: 'Agilidade' }).locator('li', { hasText: 'Drible' }).locator('output').textContent(), '3d20 + 5');
  assert.equal(await j.getByLabel('Mira, em Técnica').isVisible(), false);
  await aba(j, 'Habilidades');
  await j.getByLabel('Mira', { exact: true }).check();
  await aba(j, 'Atributos');
  assert.equal(await j.getByLabel('Mira, em Técnica').isVisible(), true);
  // Rola o fôlego inicial; metade do atributo escolhido soma, também quando muda depois.
  const rolar = j.getByRole('group', { name: 'Rolar fôlego inicial com' });
  assert.equal(await rolar.getByRole('button').count(), 3);
  await foto(j, '4f-folego');
  await rolar.getByRole('button', { name: 'Técnica' }).click();
  const inicial = Number(await j.getByLabel('Fôlego máximo').inputValue());
  assert.ok(inicial >= 11 && inicial <= 16);
  assert.equal(await rolar.isVisible(), false);
  await j.getByLabel('Técnica', { exact: true }).fill('3');
  assert.equal(await j.getByLabel('Fôlego máximo').inputValue(), String(inicial + 1));
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), String(inicial + 1));
  await foto(j, '4g-folego');
  await j.getByLabel('Técnica', { exact: true }).fill('1');
  // O fôlego aparece em qualquer aba.
  await j.getByLabel('Fôlego máximo').fill('14');
  await j.getByLabel('Fôlego atual').fill('10');
  await aba(j, 'Habilidades');
  assert.equal(await botao(j, 'Escolher da classe').isDisabled(), true);
  await botao(j, 'Escolher geral').click();
  await botao(j, 'Escolher Mid air elástico').click();
  assert.equal(await botao(j, 'Escolher Mid air elástico').isDisabled(), true);
  await foto(j, '4f-gerais-celular');
  await botao(j, 'Pronto').click();
  await j.getByRole('button', { name: /^Usar Mid air/ }).click();
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), '1');
  // Dá para gastar além do que tem: fica negativo, com o desconto nas contas e a rolagem de fratura pendente.
  await j.getByRole('button', { name: /^Usar Mid air/ }).click();
  assert.ok(Number(await j.getByLabel('Fôlego atual').inputValue()) <= -5);
  await j.getByText(/^Sem fôlego: /).waitFor();
  await botao(j, 'Rolar fratura').waitFor();
  await foto(j, '4h-sem-folego-celular');
  await j.getByLabel('Fôlego atual').fill('1');
  await j.getByText(/^Sem fôlego/).waitFor({ state: 'hidden' });
  await botao(j, 'Gol +6').click();
  await botao(j, 'Gol +6').click();
  await botao(j, 'Gol +6').click();
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), '14');
  // Escolher a classe soma os pontos dela; trocar tira os da anterior.
  assert.equal(await j.locator('.retrato img').count(), 0);
  await botao(j, 'Escolher classe').click();
  await j.getByLabel('Buscar classe').fill('estrela');
  await j.getByRole('radio', { name: 'Jogador Estrela' }).check();
  await botao(j, 'Usar esta classe').click();
  assert.equal(await j.getByLabel('Agilidade', { exact: true }).inputValue(), '8');
  assert.equal(await j.getByLabel('Drible, em Técnica').inputValue(), '7');
  assert.equal(await j.getByLabel('Estrela, em Conhecimento').inputValue(), '2');
  assert.notEqual(await j.getByLabel('Passiva', { exact: true }).inputValue(), '');
  assert.match(await j.locator('.retrato img').getAttribute('src'), /34-jogador-estrela/);
  await botao(j, 'Trocar classe').click();
  await j.getByRole('radio', { name: 'Playmaker', exact: true }).waitFor();
  await j.getByRole('radio', { name: 'Playmaker', exact: true }).check();
  await foto(j, '4c-classes-celular');
  await j.getByText('Ver passiva e habilidades').click();
  await j.getByText('Análise sistemática (8):').waitFor();
  await botao(j, 'Usar esta classe').click();
  assert.equal(await j.getByLabel('Agilidade', { exact: true }).inputValue(), '8');
  assert.equal(await j.getByLabel('Corrida, em Velocidade').inputValue(), '2');
  // Vem a passiva; a habilidade da classe o jogador escolhe, e a geral de antes continua.
  assert.match(await j.getByLabel('Passiva', { exact: true }).inputValue(), /^PASSIVA PLAYMAKER/);
  assert.equal(await j.locator('.habilidades > li').count(), 1);
  await botao(j, 'Escolher da classe').click();
  await botao(j, 'Escolher Não Era para Você').click();
  await j.getByText('Escolhidas: 1 de 1 da classe, 1 de 2 gerais.').waitFor();
  assert.equal(await j.getByRole('dialog').count(), 0);
  assert.equal(await botao(j, 'Escolher da classe').isDisabled(), true);
  // O nível 2 libera mais uma escolha; o despertar, não.
  await aba(j, 'Jogador');
  assert.equal(await j.getByLabel('Despertar').isDisabled(), true);
  await foto(j, '4g-jogador-celular');
  await j.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await titulo(j, 'Campanhas');
  // Só o mestre muda o despertar e dá XP.
  await m.reload();
  await m.getByRole('link', { name: /Isagi/ }).click();
  await m.getByLabel('Despertar').fill('3');
  await m.getByLabel('XP dado pelo mestre').fill('15');
  await m.goBack();
  await titulo(m, 'Primeira seleção');
  await j.getByRole('link', { name: /Isagi/ }).click();
  await aba(j, 'Habilidades');
  await botao(j, 'Escolher da classe').click();
  await botao(j, 'Escolher Análise sistemática').click();
  await j.getByText('Escolhidas: 1 de 1 da classe, 1 de 2 gerais, 1 de 1 do nível.').waitFor();
  await foto(j, '4d-habilidades-celular');
  await j.getByRole('button', { name: /^Usar Não Era para Você, gasta 12/ }).click();
  // 14, mais 2 da Técnica que a classe somou, menos 12.
  assert.equal(await j.getByLabel('Fôlego atual').inputValue(), '4');
  await j.getByLabel('Fôlego atual').fill('14');
  assert.equal(await j.getByLabel('Estrela, em Conhecimento').isVisible(), false);
  assert.ok(await j.locator('.classe-atual img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0)));
  // A carta acompanha a ficha e guarda a foto reduzida.
  const antes = Number(await j.locator('.carta .geral b').textContent());
  await aba(j, 'Atributos');
  await j.getByLabel('Corrida, em Velocidade').fill('9');
  assert.match(await j.locator('.contas').innerText(), /10 \+ 4 \(metade de Agilidade\)/);
  await foto(j, '4e-atributos-celular');
  await aba(j, 'Jogador');
  await j.getByLabel('Perna boa').selectOption('PD');
  assert.ok(Number(await j.locator('.carta .geral b').textContent()) > antes);
  await j.getByLabel('Foto do personagem', { exact: true }).setInputFiles({ name: 'nota.txt', mimeType: 'image/png', buffer: Buffer.from('não é imagem') });
  await j.getByText('Não consegui abrir essa imagem.').waitFor();
  await j.getByLabel('Foto do personagem', { exact: true }).setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: FOTO });
  await j.locator('.heroi-arte img[src^="data:"]').waitFor();
  await j.getByText('Salvo', { exact: true }).waitFor();
  await foto(j, '4b-ficha-cheia-celular');

  // Carta e token usam a foto do personagem ou uma própria.
  const [fotoDoPersonagem, fotoDaCarta] = [await j.locator('.heroi-arte img').getAttribute('src'), () => j.locator('.retrato img').getAttribute('src')];
  assert.equal(await fotoDaCarta(), fotoDoPersonagem);
  const OUTRA = await j.locator('.tema, body').first().screenshot();
  const escolher = async (acao) => { const espera = j.waitForEvent('filechooser'); await acao(); await (await espera).setFiles({ name: 'outra.png', mimeType: 'image/png', buffer: OUTRA }); };
  const grupo = (name) => j.getByRole('group', { name, exact: true });
  await escolher(() => grupo('Foto da carta').getByLabel('Outra foto').check({ force: true, noWaitAfter: true }).catch(() => {}));
  await j.waitForFunction((src) => document.querySelector('.retrato img').getAttribute('src') !== src, fotoDoPersonagem);
  assert.equal(await j.locator('.heroi-arte img').getAttribute('src'), fotoDoPersonagem);

  await aba(j, 'Token');
  const token = j.locator('canvas.token');
  const pixel = (x, y) => token.evaluate((c, [a, b]) => [...c.getContext('2d').getImageData(a, b, 1, 1).data], [x, y]);
  const desenho = () => token.evaluate((c) => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => r(c.toDataURL()))); }));
  assert.equal((await pixel(3, 3))[3], 0, 'o canto do token é transparente');
  const comFotoDoPersonagem = await desenho();
  await foto(j, '4j-token-celular');
  await escolher(() => grupo('Foto do token').getByLabel('Outra foto').check({ force: true, noWaitAfter: true }).catch(() => {}));
  await grupo('Foto do token').getByText('Trocar a foto do token').waitFor();
  await j.waitForTimeout(300);
  assert.ok(await desenho() !== comFotoDoPersonagem, 'o token troca de foto');
  await grupo('Borda').getByLabel('Hexágono').check();
  await grupo('Cor da borda').getByLabel('Vermelho').check();
  const semZoom = await desenho();
  await j.getByLabel('Zoom').fill('2');
  const comZoom = await desenho();
  assert.ok(comZoom !== semZoom, 'o zoom muda o desenho');
  await token.scrollIntoViewIfNeeded();
  const caixa = await token.boundingBox();
  await j.mouse.move(caixa.x + 140, caixa.y + 140);
  await j.mouse.down();
  await j.mouse.move(caixa.x + 180, caixa.y + 110, { steps: 4 });
  await j.mouse.up();
  const final = await desenho();
  assert.ok(final !== comZoom, 'arrastar move a foto');
  const [r, , b] = await pixel(MEIO_DO_TOKEN, 28);
  assert.ok(r > b + 60, 'a borda fica da cor escolhida');
  const baixado = j.waitForEvent('download');
  await botao(j, 'Baixar token').click();
  assert.equal((await baixado).suggestedFilename(), 'token-bIsagib.png');
  await j.waitForTimeout(800); // "Salvo" continua na tela até a gravação começar
  await j.getByText('Salvo', { exact: true }).waitFor();
  await j.reload();
  await grupo('Borda').waitFor();
  assert.ok(await grupo('Borda').getByLabel('Hexágono').isChecked());
  assert.ok(await grupo('Foto do token').getByLabel('Outra foto').isChecked());
  await j.waitForTimeout(500);
  assert.ok(await desenho() === final, 'o token volta igual depois de recarregar');

  // Token feito em outro site: entra inteiro, com a transparência, e voltar atrás devolve o montado aqui.
  const PRONTO = Buffer.from((await j.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 800, height: 400 });
    const x = c.getContext('2d');
    x.fillStyle = '#0f0';
    x.fillRect(0, 0, 400, 400); // a metade direita fica transparente
    return c.toDataURL();
  })).split(',')[1], 'base64');
  const tipo = grupo('Como fazer o token');
  const enviar = async (arquivo, acao) => { const espera = j.waitForEvent('filechooser'); await acao(); await (await espera).setFiles(arquivo); };
  const pedirPronto = () => tipo.getByLabel('Já tenho o token pronto').check({ force: true, noWaitAfter: true }).catch(() => {});
  await enviar({ name: 'nota.png', mimeType: 'image/png', buffer: Buffer.from('não é imagem') }, pedirPronto);
  await tipo.getByText('Não consegui abrir essa imagem.').waitFor();
  assert.ok(await tipo.getByLabel('Montar aqui').isChecked());
  await enviar({ name: 'pronto.png', mimeType: 'image/png', buffer: PRONTO }, pedirPronto);
  await tipo.getByText('Trocar a imagem do token').waitFor();
  await grupo('Borda').waitFor({ state: 'hidden' });
  const conferirPronto = async () => {
    await j.waitForTimeout(300);
    assert.deepEqual(await pixel(20, 256), [0, 255, 0, 255], 'a imagem vai até a beira, sem borda');
    assert.equal((await pixel(400, 256))[3], 0, 'a transparência da imagem continua');
    assert.equal((await pixel(20, 20))[3], 0, 'imagem deitada fica no meio, sem corte');
  };
  await conferirPronto();
  await j.waitForTimeout(800);
  await j.getByText('Salvo', { exact: true }).waitFor();
  await foto(j, '4k-token-pronto-celular');
  await j.reload();
  await tipo.waitFor();
  assert.ok(await tipo.getByLabel('Já tenho o token pronto').isChecked());
  await conferirPronto();
  await tipo.getByLabel('Montar aqui').check();
  await grupo('Borda').waitFor();
  await j.waitForTimeout(300);
  assert.ok(await desenho() === final, 'o token montado aqui não se perde');
  await tipo.getByLabel('Já tenho o token pronto').check();
  await conferirPronto();

  // Sair da tela logo depois de digitar não perde o texto.
  await aba(j, 'Anotações');
  await j.getByLabel('Texto livre').fill('Texto digitado e saiu.');
  await j.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await titulo(j, 'Campanhas');
  await j.locator('.arte img[src^="data:"]').waitFor();
  await foto(j, '5-inicio-celular');
  await j.getByRole('link', { name: /Isagi/ }).click();
  await titulo(j, '<b>Isagi</b>');
  assert.equal(await j.getByLabel('Texto livre').inputValue(), 'Texto digitado e saiu.');

  // A aba fica no endereço, anda com as setas e volta depois de recarregar.
  await aba(j, 'Token');
  await j.keyboard.press('ArrowRight');
  assert.match(j.url(), /\/anotacoes$/);
  await j.reload();
  await j.getByLabel('Texto livre').waitFor();
  assert.equal(await j.getByRole('tab', { selected: true }).textContent(), 'Anotações');
  for (const t of ['Jogador', 'Atributos', 'Habilidades', 'Token', 'Anotações']) {
    await aba(j, t);
    const sobra = await j.evaluate(() => (document.documentElement.scrollWidth <= innerWidth ? [] : [...document.querySelectorAll('#tela *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 5)));
    assert.deepEqual(sobra, [], `${t} não pode rolar para o lado no celular`);
  }

  // O mestre edita; a tela velha da jogadora avisa em vez de apagar o que o mestre escreveu.
  await m.reload();
  await foto(m, '6-campanha-mestre');
  await m.getByRole('link', { name: /Isagi/ }).click();
  await m.getByText(`Playmaker, ficha de ${ana}`).waitFor();
  assert.match(await m.locator('.retrato img').getAttribute('src'), /^data:image\/jpeg;base64,/);
  assert.equal(await m.locator('.perna').textContent(), 'PD');
  assert.equal(await m.getByLabel('Fôlego atual').inputValue(), '14');
  assert.equal(await m.locator('.classe-atual b').textContent(), 'Playmaker');
  await foto(m, '7-ficha-mestre');
  await aba(m, 'Token');
  await foto(m, '7e-token');
  await aba(m, 'Atributos');
  await foto(m, '7c-atributos');
  await aba(m, 'Habilidades');
  await foto(m, '7d-habilidades');
  await botao(m, 'Trocar classe').click();
  await m.getByRole('radio', { name: 'Playmaker', exact: true }).waitFor();
  await foto(m, '7a-classes');
  await botao(m, 'Cancelar').click();
  assert.equal(await botao(m, 'Apagar ficha').count(), 0);
  await aba(m, 'Anotações');
  await m.getByLabel('Texto livre').fill('Escrito pelo mestre.');
  await m.getByText('Salvo', { exact: true }).waitFor();
  await aba(m, 'Jogador');
  // A jogadora recebe o texto sozinha, sem recarregar e sem sair da aba.
  await j.waitForFunction(() => [...document.querySelectorAll('textarea')].some((t) => t.value === 'Escrito pelo mestre.'));
  assert.ok(await j.getByLabel('Texto livre').isVisible());

  // O tema escolhido continua depois de recarregar.
  for (const id of FOTOS ? await m.evaluate(() => window.TEMAS.map(([t]) => t)) : []) {
    await m.evaluate((t) => window.usarTema(t), id);
    await foto(m, `tema-${id}`);
  }
  await m.evaluate(() => window.usarTema('bluelock')); // as fotos terminam no Ubers, e escolher o que já está marcado não muda nada
  await botao(m, 'Tema').click();
  await foto(m, '7b-temas');
  await m.getByRole('radio', { name: /Ubers/ }).check();
  await botao(m, 'Pronto').click();
  await m.reload();
  await titulo(m, '<b>Isagi</b>');
  assert.equal(await m.evaluate(() => document.documentElement.dataset.tema), 'ubers');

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

  // O mestre importa NPCs: arquivo com erro não cria nada, e o certo cria todos.
  await aba(m, 'NPCs');
  await botao(m, 'Importar JSON').click();
  const janela = m.getByRole('dialog');
  await janela.getByLabel('Ou cole o texto aqui').fill('{"fichas":[{"nome":"Bom"},{"nome":"Ruim","classe":"Nada"}]}');
  await janela.getByText('Ficha 2 (Ruim): não existe a classe "Nada".').waitFor();
  assert.equal(await botao(janela, 'Importar').isDisabled(), true);
  await foto(m, '9-importar-erro');
  const npcs = { fichas: [
    { nome: 'NPC Um', numero: 4, classe: 'playmaker', atributos_a_mais: { potencia: 2 }, folego: 20, despertar: 1, habilidades: ['análise sistemática', 'Cavadinha', 'Passe longo'] },
    { nome: 'NPC Dois' },
  ] };
  await janela.getByLabel('Arquivo JSON').setInputFiles({ name: 'npcs.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(npcs)) });
  await botao(janela, 'Importar 2 fichas').waitFor();
  await foto(m, '9b-importar');
  await botao(janela, 'Importar 2 fichas').click();
  await m.getByText('2 fichas importadas.').waitFor();
  await m.getByRole('link', { name: /NPC Dois/ }).waitFor();
  await foto(m, '9c-importadas');
  await m.getByRole('link', { name: /NPC Um/ }).click();
  await titulo(m, 'NPC Um');
  assert.equal(await m.getByLabel('Fôlego máximo').inputValue(), '20');
  await aba(m, 'Atributos');
  assert.equal(await m.getByLabel('Potência', { exact: true }).inputValue(), '2');

  // Exporta com a foto, sem esperar a gravação do que acabou de digitar, e o mestre importa de volta igual.
  await m.getByLabel('Potência', { exact: true }).fill('5');
  await aba(m, 'Jogador');
  await m.getByLabel('Foto do personagem', { exact: true }).setInputFiles({ name: 'retrato.png', mimeType: 'image/png', buffer: FOTO });
  await m.locator('.heroi-arte img[src^="data:"]').waitFor();
  await foto(m, '9d-ficha-exportar');
  await botao(m, 'Exportar JSON').click();
  await m.getByRole('dialog').getByText('XP e despertar só voltam').waitFor();
  await foto(m, '9e-exportar');
  const [arquivo] = await Promise.all([m.waitForEvent('download'), botao(m.getByRole('dialog'), 'Baixar arquivo').click()]);
  assert.equal(arquivo.suggestedFilename(), 'ficha-NPC Um.json');
  const exportada = JSON.parse(await readFile(await arquivo.path(), 'utf8')).fichas[0];
  assert.deepEqual(exportada.atributos_a_mais, { Potência: 5 });
  assert.match(exportada.foto, /^data:image/);
  await m.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await titulo(m, 'Campanhas');
  await m.locator('.campanhas').getByRole('link', { name: /Primeira seleção/ }).click();
  await titulo(m, 'Primeira seleção');
  await aba(m, 'NPCs');
  await botao(m, 'Importar JSON').click();
  await janela.getByLabel('Arquivo JSON').setInputFiles({ name: 'volta.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...exportada, nome: 'NPC Volta' })) });
  await botao(janela, 'Importar 1 ficha').click();
  await m.getByRole('link', { name: /NPC Volta/ }).click();
  await titulo(m, 'NPC Volta');
  await m.locator('.heroi-arte img[src^="data:"]').waitFor();
  assert.equal(await m.getByLabel('Despertar').inputValue(), '1');
  await aba(m, 'Atributos');
  assert.equal(await m.getByLabel('Potência', { exact: true }).inputValue(), '5');
  await aba(m, 'Habilidades');
  assert.equal(await m.locator('.habilidades').first().getByRole('heading').count(), 3);
  await m.getByRole('link', { name: 'Fichas Blue Lock' }).click();
  await titulo(m, 'Campanhas');
  await m.locator('.campanhas').getByRole('link', { name: /Primeira seleção/ }).click();
  await titulo(m, 'Primeira seleção');

  await aba(m, 'Ajustes');
  await botao(m, 'Apagar campanha').click();
  await botao(m.getByRole('dialog'), 'Apagar campanha').click();
  await m.getByText('Você ainda não está em nenhuma campanha').waitFor();
  assert.deepEqual(erros, []);
});
