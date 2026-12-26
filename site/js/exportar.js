// Escreve uma ficha no formato que importar.js lê.
import * as R from './regras.js';
import { achar, FOTOS, PERNAS } from './importar.js';

const NOMES_DAS_PERNAS = Object.fromEntries(['Direita', 'Esquerda', 'As duas'].map((n) => [PERNAS[n.toLowerCase()], n]));
const mesmoTexto = (a, b) => String(a.custo) === String(b.custo) && a.efeito === b.efeito;

function lerHabilidade(hab, classe, classes) {
  const { nome, custo, efeito, tipo, sorteio, copia } = hab;
  const escrita = { nome: nome.trim() || 'Habilidade sem nome', custo, efeito, ...(sorteio && { sorteio }) };
  if (copia) {
    const de = copia.classe && { de: copia.classe };
    const origem = copia.tipo === 'geral' ? R.HABILIDADES_GERAIS : classes.find((c) => c.slug === copia.slug)?.habilidades ?? [];
    const atual = achar(origem, nome);
    return atual && mesmoTexto(atual, hab) ? { nome, copia: copia.tipo, ...de } : { ...escrita, copia: copia.tipo, ...de };
  }
  const daClasse = classe && achar(classe.habilidades, nome);
  if (hab.daClasse && daClasse) return nome;
  const geral = tipo === 'geral' && !daClasse && achar(R.HABILIDADES_GERAIS, nome);
  if (geral && mesmoTexto(geral, hab)) return nome;
  return { ...escrita, ...(tipo && { tipo }) };
}

// ficha: { nome, numero, anotacoes, dados, feitos } e as fotos, com dados já passados por completar() e atualizarTextos().
export function exportarFicha({ nome, numero, anotacoes, dados: f, feitos, ...fotos }, classes, comFotos = false) {
  const classe = classes.find((c) => c.slug === f.classeSlug);
  if (f.classeSlug && !classe) throw new Error(`Não achei a classe ${f.classe} para montar o arquivo.`);

  // O que a importação faria sozinha com a classe e os pontos livres. O arquivo leva só o que passa disso.
  const base = R.completar();
  if (classe) R.usarClasse(base, classe);
  for (const [id, v] of Object.entries(f.pontosLivres)) R.porPontoLivre(base, id, v);
  const aMais = (grupo, nomes) => Object.fromEntries(Object.entries(nomes)
    .map(([id, n]) => [id, n, f[grupo][id] - base[grupo][id]])
    .filter(([id, , v]) => v || (grupo === 'pericias' && f.periciasDeClasse.includes(id) && !base.periciasDeClasse.includes(id)))
    .map(([, n, v]) => [n, v]));
  const nomesDosAtributos = Object.fromEntries(R.ATRIBUTOS.map((a) => [a.id, a.nome]));
  const nomesDe = (ids = []) => ids.filter(Boolean).map((id) => R.PERICIAS[id]);

  const daClasse = classe?.passiva ?? '';
  const propria = (daClasse ? f.passiva.split(daClasse).join('') : f.passiva).trim();
  const juntaSozinha = [propria, daClasse].filter(Boolean).join('\n\n') === f.passiva.trim();

  const { atual, max, dado, atributo } = f.folego;
  const { escolher, trocaDePericia } = { ...f.pontosDaClasse?.bonusDaPassiva, ...f.pontosDaClasse };
  const campos = {
    nome, numero, idade: f.idade, altura: f.altura, perna: NOMES_DAS_PERNAS[f.perna],
    classe: classe?.nome, classe_propria: classe ? '' : f.classe,
    pontos_livres: Object.fromEntries(Object.entries(f.pontosLivres).filter(([, v]) => v).map(([id, v]) => [nomesDosAtributos[id], v])),
    atributos_a_mais: aMais('atributos', nomesDosAtributos),
    pericias_a_mais: aMais('pericias', R.PERICIAS),
    folego: dado != null ? { atual, max, dado, atributo: nomesDosAtributos[atributo] } : atual === max ? max || null : { atual, max },
    xp: R.xpTotal(feitos, f.xpDoMestre) || null,
    despertar: f.despertar || null,
    passiva: juntaSozinha ? propria : '',
    pericias_da_passiva: escolher ? nomesDe(f.pontosDaClasse.escolhidas) : [],
    pericias_trocadas: trocaDePericia ? nomesDe(R.trocasConfirmadas(f)?.slice(0, trocaDePericia.quantas)) : [],
    habilidades: f.habilidades.filter((x) => x.nome.trim() || x.efeito.trim()).map((x) => lerHabilidade(x, classe, classes)),
    anotacoes,
    token: f.token,
    ...(comFotos && Object.fromEntries(Object.keys(FOTOS).map((k) => [k, fotos[k]]))),
  };
  // Campo vazio só atrapalha quem for ler ou editar o arquivo.
  const cheio = (v) => v != null && v !== '' && (typeof v !== 'object' || Object.keys(v).length > 0);
  const ficha = Object.fromEntries(Object.entries(campos).filter(([, v]) => cheio(v)));
  if (!juntaSozinha) ficha.passiva_inteira = f.passiva; // vazia também conta: a pessoa apagou a da classe
  return { fichas: [ficha] };
}
