// Lê fichas de um texto JSON. Ou o arquivo inteiro está certo, ou volta a lista do que corrigir.
import * as R from './regras.js';

const MAXIMO_DE_FICHAS = 50;
export const PERNAS = { direita: 'PD', pd: 'PD', esquerda: 'PE', pe: 'PE', 'as duas': 'PD/PE', 'pd/pe': 'PD/PE' };
const CAMPOS = ['nome', 'numero', 'idade', 'altura', 'perna', 'classe', 'pontos_livres', 'atributos_a_mais', 'pericias_a_mais', 'folego', 'xp', 'despertar', 'passiva', 'habilidades', 'anotacoes',
  // Estes o site escreve ao exportar uma ficha.
  'classe_propria', 'passiva_inteira', 'pericias_da_passiva', 'pericias_trocadas', 'token', 'foto', 'foto_carta', 'foto_token', 'token_pronto'];
// Os mesmos limites do banco.
export const FOTOS = { foto: 200000, foto_carta: 200000, foto_token: 200000, token_pronto: 700000 };
const EH_FOTO = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const EH_TOKEN_PRONTO = /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/;
const simples = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
const ehObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
export const achar = (lista, nome) => lista.find((x) => simples(x.nome) === simples(nome));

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

function lerFicha(o, classes, mestre, erro, avisar) {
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
  } else f.classe = texto('classe_propria', 80);
  // O texto da passiva como estava na ficha, no lugar de juntar o da classe.
  if (o.passiva_inteira != null) f.passiva = texto('passiva_inteira', 3000);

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

  if (ehObjeto(o.folego)) {
    const { atual, max, dado, atributo } = o.folego;
    f.folego = { atual: inteiro(atual, '"atual" em "folego"', R.FOLEGO_MINIMO, 999), max: inteiro(max, '"max" em "folego"', 0, 999) };
    if (dado != null) {
      const alvo = achar(R.ATRIBUTOS.filter((a) => R.ATRIBUTOS_DO_FOLEGO.includes(a.id)), atributo);
      if (!alvo) erro('"folego" com "dado" precisa de "atributo": Potência, Técnica ou Agilidade.');
      // O máximo do arquivo já conta a metade do atributo.
      else Object.assign(f.folego, { dado: inteiro(dado, '"dado" em "folego"', 1, 6), atributo: alvo.id, soma: R.folegoDoAtributo(f, alvo.id) });
    }
  } else if (o.folego != null) { const v = inteiro(o.folego, '"folego"', 0, 999); f.folego = { atual: v, max: v }; }
  if (o.xp != null) {
    const xp = inteiro(o.xp, '"xp"', 0, 9999);
    if (mestre) f.xpDoMestre = xp;
    else if (xp) avisar(`O XP do arquivo (${xp}) não entra, e a ficha começa no nível 1: só o mestre importa XP, dentro da campanha dele.`);
  }
  if (o.despertar != null) {
    f.despertar = inteiro(o.despertar, '"despertar"', 0, 99);
    if (f.despertar && !mestre) erro('só o mestre importa ficha com despertar, e dentro da campanha dele. Tire o "despertar" ou deixe 0.');
  }

  // Perícias que a classe manda escolher. Vêm depois do XP e das perícias porque as opções dependem deles.
  const escolher = (chave, opcoes) => {
    const lista = o[chave];
    if (lista == null) return [];
    if (!Array.isArray(lista)) { erro(`"${chave}" precisa ser uma lista entre colchetes.`); return []; }
    if (lista.length && !opcoes) { erro(`"${chave}" não vale para ${classe ? `a classe ${classe.nome}` : 'ficha sem classe'}.`); return []; }
    const ids = lista.map((nomeDado) => {
      const alvo = achar((opcoes ?? []).map((id) => ({ id, nome: R.PERICIAS[id] })), nomeDado);
      if (!alvo) erro(`"${chave}" tem "${nomeDado}", que não está entre as opções da classe.`);
      return alvo?.id;
    });
    if (new Set(ids).size < ids.length) erro(`"${chave}" tem perícia repetida.`);
    return ids;
  };
  const daPassiva = escolher('pericias_da_passiva', f.pontosDaClasse?.bonusDaPassiva?.escolher && R.opcoesDaPassiva(f));
  if (daPassiva.length) f.pontosDaClasse.escolhidas = daPassiva;
  const troca = f.pontosDaClasse?.trocaDePericia;
  const trocadas = escolher('pericias_trocadas', troca && R.opcoesDaTroca(f));
  if (trocadas.length > (troca?.quantas ?? 0)) erro(`"pericias_trocadas" tem ${trocadas.length}. O máximo é ${troca?.quantas ?? 0}.`);
  else if (trocadas.length) {
    f.pontosDaClasse.trocadas = trocadas;
    if (trocadas.length === troca.quantas) R.confirmarTrocas(f);
  }

  const habilidades = o.habilidades ?? [];
  if (!Array.isArray(habilidades)) erro('"habilidades" precisa ser uma lista entre colchetes.');
  else {
    const peloNome = new Set();
    for (const item of habilidades) {
      if (typeof item === 'string') {
        const daClasse = classe && achar(classe.habilidades, item);
        const geral = achar(R.HABILIDADES_GERAIS, item);
        const hab = daClasse ? { ...R.copiaDaHabilidade(daClasse), tipo: 'classe', daClasse: true } : geral && { ...R.copiaDaHabilidade(geral), tipo: 'geral' };
        if (!hab) erro(`não achei a habilidade "${item}" ${classe ? `em ${classe.nome} nem ` : ''}nas gerais.`);
        else if (peloNome.has(hab.nome)) erro(`a habilidade "${hab.nome}" está repetida.`);
        else { peloNome.add(hab.nome); f.habilidades.push(hab); }
      } else {
        const hab = lerEscrita(ehObjeto(item) ? item : {}, classes, erro);
        if (hab) f.habilidades.push(hab);
      }
    }
    const { classe: c, geral: g, livres, sobrando } = R.escolhas(f, f.nivel);
    if (sobrando) erro(`tem ${sobrando} habilidade(s) a mais: são ${c.pode} da classe e ${g.pode} gerais${livres ? `, mais ${livres} do nível ${f.nivel}` : ''}. As outras vêm com o nível, depois das partidas.`);
    const copias = R.limiteDeCopias(f, f.nivel);
    for (const tipo of ['classe', 'geral']) {
      const tem = R.copiasDe(f, tipo).length;
      const pode = copias?.[tipo].pode ?? 0;
      if (tem > pode) erro(`tem ${tem} cópia(s) de habilidade ${tipo === 'classe' ? 'de classe' : 'geral'}. O máximo é ${pode}.`);
    }
  }

  if (o.token != null) {
    const { borda, cor, zoom, x, y } = ehObjeto(o.token) ? o.token : {};
    const entre = (v, min, max) => typeof v === 'number' && v >= min && v <= max;
    if (typeof borda === 'string' && borda.length <= 20 && /^#[0-9a-f]{6}$/i.test(cor) && entre(zoom, 1, 4) && entre(x, -1, 1) && entre(y, -1, 1)) f.token = { borda, cor, zoom, x, y };
    else erro('"token" não está como o site exporta. Tire o campo e refaça na aba Token.');
  }
  const fotos = {};
  for (const [chave, maximo] of Object.entries(FOTOS)) {
    if (o[chave] == null) continue;
    const certa = typeof o[chave] === 'string' && o[chave].length <= maximo && (chave === 'token_pronto' ? EH_TOKEN_PRONTO : EH_FOTO).test(o[chave]);
    if (certa) fotos[chave] = o[chave];
    else erro(`"${chave}" não é uma imagem que o site exportou. Tire o campo e envie a imagem pela ficha.`);
  }
  return { nome, numero, anotacoes: texto('anotacoes', 20000), dados: f, ...fotos };
}

// Habilidade em objeto: escrita à mão, ou copiada de outro jogador ("copia"). A cópia sem custo nem efeito traz o texto de hoje.
function lerEscrita(item, classes, erro) {
  const { nome: n, custo = 0, efeito = '', tipo, copia, de, sorteio } = item;
  if (copia != null && item.custo == null && item.efeito == null) {
    const origem = copia === 'classe' ? achar(classes, de) : null;
    const hab = achar(copia === 'geral' ? R.HABILIDADES_GERAIS : origem?.habilidades ?? [], n);
    if (!hab) { erro(`não achei a habilidade copiada "${n}"${de ? ` em ${de}` : ''}.`); return null; }
    return R.novaCopia({ hab, tipo: copia, slug: origem?.slug, classe: origem?.nome }, null);
  }
  const certo = typeof n === 'string' && n.trim() && n.length <= 80 && /^\d{1,2}(\/\d{1,2})*$/.test(custo) && String(custo).length <= 20
    && typeof efeito === 'string' && efeito.length <= 2000;
  if (!certo) { erro('habilidade escrita à mão precisa ser {"nome": "...", "custo": "8", "efeito": "..."}, com o custo em número ou como "9/11".'); return null; }
  if ([tipo, copia].some((t) => t != null && t !== 'classe' && t !== 'geral')) { erro(`"tipo" e "copia" da habilidade "${n}" só podem ser "classe" ou "geral".`); return null; }
  const hab = { nome: n.trim(), custo, efeito };
  if (sorteio != null) {
    const { bonus, minimo } = ehObjeto(sorteio) ? sorteio : {};
    if (![bonus, minimo].every((v) => Number.isInteger(v) && v >= 1 && v <= 20)) { erro(`"sorteio" da habilidade "${n}" precisa de "bonus" e "minimo" em número.`); return null; }
    hab.sorteio = { bonus, minimo };
  }
  if (copia) return R.novaCopia({ hab, tipo: copia, classe: typeof de === 'string' ? de.slice(0, 80) : null }, null);
  return tipo ? { ...hab, tipo } : hab;
}

export function lerFichas(texto, classes, mestre = false) {
  let lista;
  try { lista = abrir(texto); } catch (e) { return { fichas: [], erros: [e.message], avisos: [] }; }
  const erros = [];
  const avisos = [];
  const fichas = lista.map((o, i) => {
    const quem = `Ficha ${i + 1}${typeof o?.nome === 'string' && o.nome.trim() ? ` (${o.nome.trim().slice(0, 60)})` : ''}`;
    return lerFicha(o, classes, mestre, (e) => erros.push(`${quem}: ${e}`), (a) => avisos.push(`${quem}: ${a}`));
  });
  return erros.length ? { fichas: [], erros, avisos } : { fichas, erros, avisos };
}
