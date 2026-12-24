// Lê fichas de um texto JSON. Ou o arquivo inteiro está certo, ou volta a lista do que corrigir.
import * as R from './regras.js';

const MAXIMO_DE_FICHAS = 50;
const PERNAS = { direita: 'PD', pd: 'PD', esquerda: 'PE', pe: 'PE', 'as duas': 'PD/PE', 'pd/pe': 'PD/PE' };
const CAMPOS = ['nome', 'numero', 'idade', 'altura', 'perna', 'classe', 'pontos_livres', 'atributos_a_mais', 'pericias_a_mais', 'folego', 'despertar', 'passiva', 'habilidades', 'anotacoes'];
const simples = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
const ehObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const achar = (lista, nome) => lista.find((x) => simples(x.nome) === simples(nome));

export const MODELO = {
  fichas: [{
    nome: 'Nome do personagem', numero: 10, idade: '17', altura: '1,80 m', perna: 'Direita',
    classe: 'Playmaker',
    pontos_livres: { Técnica: 2, Velocidade: 1 },
    atributos_a_mais: { Potência: 1 },
    pericias_a_mais: { Passe: 2, Corrida: 1 },
    folego: 20,
    habilidades: ['Análise sistemática', 'Passe longo', 'Cavadinha'],
    anotacoes: 'Meio-campo.',
  }],
};

function abrir(texto) {
  let raiz;
  try { raiz = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch (e) {
    const posicao = e.message.match(/position (\d+)/)?.[1];
    const linha = e.message.match(/line (\d+)/)?.[1] ?? (posicao && texto.slice(0, Number(posicao)).split('\n').length);
    throw new Error(`O texto não é um JSON válido${linha ? `. O problema está perto da linha ${linha}` : ''}. Confira vírgulas, aspas e chaves.`);
  }
  const lista = Array.isArray(raiz) ? raiz : Array.isArray(raiz?.fichas) ? raiz.fichas : ehObjeto(raiz) && 'nome' in raiz ? [raiz] : null;
  if (!lista?.length) throw new Error('Não achei nenhuma ficha. O arquivo precisa ter "fichas": [ ... ].');
  if (lista.length > MAXIMO_DE_FICHAS) throw new Error(`O arquivo tem ${lista.length} fichas. O máximo por vez é ${MAXIMO_DE_FICHAS}.`);
  return lista;
}

function lerFicha(o, classes, mestre, erro) {
  if (!ehObjeto(o)) { erro('precisa ser um objeto entre chaves.'); return null; }
  for (const chave of Object.keys(o)) if (!CAMPOS.includes(chave)) erro(`não conheço o campo "${chave}". Os que existem: ${CAMPOS.join(', ')}.`);

  const texto = (chave, maximo) => {
    const v = o[chave] ?? '';
    if (typeof v !== 'string' && typeof v !== 'number') { erro(`"${chave}" precisa ser um texto.`); return ''; }
    if (String(v).length > maximo) erro(`"${chave}" passa de ${maximo} caracteres.`);
    return String(v).trim();
  };
  const inteiro = (v, rotulo, min, max) => {
    if (Number.isInteger(v) && v >= min && v <= max) return v;
    erro(`${rotulo} precisa ser um número inteiro de ${min} a ${max}, sem aspas.`);
    return 0;
  };

  const nome = texto('nome', 60);
  if (!nome) erro('falta o "nome".');
  const numero = o.numero == null ? null : inteiro(o.numero, '"numero"', 0, 99);
  const f = R.completar({ idade: texto('idade', 20), altura: texto('altura', 20), passiva: texto('passiva', 3000) });

  const perna = texto('perna', 20);
  if (perna) {
    f.perna = PERNAS[simples(perna)] ?? '';
    if (!f.perna) erro('"perna" precisa ser Direita, Esquerda ou As duas.');
  }

  let classe;
  const nomeDaClasse = texto('classe', 80);
  if (nomeDaClasse) {
    classe = achar(classes, nomeDaClasse);
    if (classe?.desativada) erro(`a classe "${classe.nome}" está desativada.`);
    else if (classe) R.usarClasse(f, classe);
    else erro(`não existe a classe "${nomeDaClasse}".`);
  }

  const livres = o.pontos_livres ?? {};
  if (!ehObjeto(livres)) erro('"pontos_livres" precisa ser um objeto, como {"Potência": 2, "Velocidade": 1}.');
  else {
    let soma = 0;
    for (const [nomeDado, v] of Object.entries(livres)) {
      const alvo = achar(R.ATRIBUTOS, nomeDado);
      if (!alvo) { erro(`"pontos_livres" tem "${nomeDado}", que não existe. Opções: ${R.ATRIBUTOS.map((x) => x.nome).join(', ')}.`); continue; }
      const pontos = inteiro(v, `"${nomeDado}" em "pontos_livres"`, 0, R.PONTOS_LIVRES);
      soma += pontos;
      if (pontos) R.porPontoLivre(f, alvo.id, pontos);
    }
    if (soma > R.PONTOS_LIVRES) erro(`"pontos_livres" soma ${soma}. O máximo é ${R.PONTOS_LIVRES}.`);
  }

  // Somam em cima do que a classe já deu.
  const somar = (chave, grupo, opcoes, min) => {
    const pontos = o[chave] ?? {};
    if (!ehObjeto(pontos)) { erro(`"${chave}" precisa ser um objeto, como {"${opcoes[0].nome}": 1}.`); return; }
    for (const [nomeDado, v] of Object.entries(pontos)) {
      const alvo = achar(opcoes, nomeDado);
      if (!alvo) { erro(`"${chave}" tem "${nomeDado}", que não existe. Opções: ${opcoes.map((x) => x.nome).join(', ')}.`); continue; }
      f[grupo][alvo.id] += inteiro(v, `"${nomeDado}" em "${chave}"`, -50, 50);
      if (grupo === 'pericias' && R.PERICIAS_DE_CLASSE.includes(alvo.id) && !f.periciasDeClasse.includes(alvo.id)) f.periciasDeClasse.push(alvo.id);
      const maximo = R.MAXIMO_DA_PERICIA[alvo.id] ?? 50;
      if (f[grupo][alvo.id] < min || f[grupo][alvo.id] > maximo) erro(`${alvo.nome} ficaria com ${f[grupo][alvo.id]}. O limite vai de ${min} a ${maximo}.`);
    }
  };
  somar('atributos_a_mais', 'atributos', R.ATRIBUTOS, 0);
  somar('pericias_a_mais', 'pericias', Object.entries(R.PERICIAS).map(([id, n]) => ({ id, nome: n })), -20);

  if (o.folego != null) { const v = inteiro(o.folego, '"folego"', 0, 999); f.folego = { atual: v, max: v }; }
  if (o.despertar != null) {
    f.despertar = inteiro(o.despertar, '"despertar"', 0, 99);
    if (f.despertar && !mestre) erro('só o mestre importa ficha com despertar, e dentro da campanha dele. Tire o "despertar" ou deixe 0.');
  }

  const habilidades = o.habilidades ?? [];
  if (!Array.isArray(habilidades)) erro('"habilidades" precisa ser uma lista entre colchetes.');
  else {
    for (const item of habilidades) {
      let hab;
      if (typeof item === 'string') {
        const daClasse = classe && achar(classe.habilidades, item);
        const geral = achar(R.HABILIDADES_GERAIS, item);
        if (daClasse) hab = { ...R.copiaDaHabilidade(daClasse), tipo: 'classe', daClasse: true };
        else if (geral) hab = { ...geral, tipo: 'geral' };
        else { erro(`não achei a habilidade "${item}" ${classe ? `em ${classe.nome} nem ` : ''}nas gerais.`); continue; }
      } else {
        const { nome: n, custo = 0, efeito = '' } = ehObjeto(item) ? item : {};
        const certo = typeof n === 'string' && n.trim() && n.length <= 80 && /^\d{1,2}(\/\d{1,2})*$/.test(custo) && String(custo).length <= 20
          && typeof efeito === 'string' && efeito.length <= 2000;
        if (!certo) { erro('habilidade escrita à mão precisa ser {"nome": "...", "custo": "8", "efeito": "..."}, com o custo em número ou como "9/11".'); continue; }
        hab = { nome: n.trim(), custo, efeito };
      }
      if (achar(f.habilidades, hab.nome)) erro(`a habilidade "${hab.nome}" está repetida.`);
      else f.habilidades.push(hab);
    }
    const { classe: c, geral: g, sobrando } = R.escolhas(f);
    if (sobrando) erro(`tem ${sobrando} habilidade(s) a mais: são ${c.pode} da classe e ${g.pode} gerais. As outras vêm com o nível, depois das partidas.`);
  }
  return { nome, numero, anotacoes: texto('anotacoes', 20000), dados: f };
}

export function lerFichas(texto, classes, mestre = false) {
  let lista;
  try { lista = abrir(texto); } catch (e) { return { fichas: [], erros: [e.message] }; }
  const erros = [];
  const fichas = lista.map((o, i) => {
    const quem = `Ficha ${i + 1}${typeof o?.nome === 'string' && o.nome.trim() ? ` (${o.nome.trim().slice(0, 60)})` : ''}`;
    return lerFicha(o, classes, mestre, (e) => erros.push(`${quem}: ${e}`));
  });
  return erros.length ? { fichas: [], erros } : { fichas, erros };
}
