// Toda conversa com o Supabase passa por aqui.
const { supabaseUrl, supabaseChave } = window.CONFIG;
export const configurado = Boolean(supabaseUrl && supabaseChave);
const sb = configurado ? window.supabase.createClient(supabaseUrl, supabaseChave) : null;

// O Supabase exige um e-mail por conta. O site monta um a partir do usuário; nada é enviado para ele.
// Não mude o domínio depois que houver contas: elas deixariam de entrar.
const DOMINIO = 'meusistemabl.netlify.app';
const CAMPANHA = 'id,nome,descricao,mestre_id,criada_em,mestre:perfis!mestre_id(usuario)';
const FICHA = 'id,dono_id,campanha_id,nome,numero,anotacoes,dados,feitos,atualizada_em,dono:perfis!dono_id(usuario),campanha:campanhas(id,nome,mestre_id),emprestimo:emprestimos(jogador_id,jogador:perfis(usuario))';

const MENSAGENS = [
  [/classe_invalida:(.*)/, 'A classe não foi salva: $1.'],
  [/gerais_invalidas:(.*)/, 'As habilidades não foram salvas: $1.'],
  [/classes_nome_idx/, 'Já existe outra classe com esse nome.'],
  [/trocas_so_o_mestre/, 'As perícias já foram confirmadas. Só o mestre da campanha libera outra escolha.'],
  [/despertar_so_o_mestre/, 'Só o mestre da campanha muda o despertar.'],
  [/xp_so_o_mestre/, 'Só o mestre da campanha dá ou tira XP.'],
  [/emprestimo_invalido/, 'Não deu para emprestar: a ficha precisa ser um NPC seu, e o jogador precisa estar na mesma campanha.'],
  [/numero_repetido:(\d+)/, 'A camisa $1 já está em outra ficha desta campanha. Escolha outro número.', 'numero'],
  [/classe_repetida:(.*)/, 'A classe $1 já está em outra ficha desta campanha. Escolha outra classe.', 'dados'],
  [/invalid login credentials/i, 'Usuário ou senha não conferem.'],
  [/already registered|user_already_exists|saving new user/i, 'Esse usuário já existe. Escolha outro ou entre com ele.'],
  [/should be different|same_password/i, 'A senha nova precisa ser diferente da atual.'],
  [/password/i, 'A senha precisa ter pelo menos 6 caracteres.'],
  [/rate limit|too many/i, 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'],
  [/not confirmed/i, 'O Supabase está pedindo confirmação de e-mail. O dono do site precisa desligar "Confirm email".'],
  [/fetch|network|load failed/i, 'Não consegui falar com o banco. Confira a internet. Se o site ficou dias parado, o projeto no Supabase pode estar pausado.'],
  [/partidas_time_|is still referenced from table "partidas"/, 'Esse time já tem partida. Apague as partidas dele antes.'],
  [/dono_fora_da_campanha/, 'O dono da ficha não participa dessa campanha.'],
];
function conferir({ data, error }) {
  if (!error) return data;
  console.error(error);
  const bruto = `${error.code ?? ''} ${error.message ?? ''}`;
  const [re, texto, repetida] = MENSAGENS.find(([r]) => r.test(bruto)) ?? [];
  // repetida: o campo da ficha que bateu com o de outro jogador.
  throw Object.assign(new Error(re ? texto.replace('$1', () => bruto.match(re)[1]) : `Algo deu errado: ${error.message}`), { repetida });
}

/* ---------- conta ---------- */
let eu = null;
export const quemSou = () => eu;
const guardar = (sessao) => {
  eu = sessao ? { id: sessao.user.id, usuario: sessao.user.email.split('@')[0] } : null;
};

export async function iniciarSessao(aoMudar) {
  guardar((await sb.auth.getSession()).data.session);
  sb.auth.onAuthStateChange((_evento, sessao) => {
    const antes = eu?.id;
    guardar(sessao);
    if (antes !== eu?.id) aoMudar();
  });
}

function credenciais(usuario, password) {
  const nome = usuario.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(nome)) throw new Error('O usuário tem de 3 a 20 caracteres: letras sem acento, números e _.');
  return { email: `${nome}@${DOMINIO}`, password };
}
export const entrar = async (usuario, senha) => conferir(await sb.auth.signInWithPassword(credenciais(usuario, senha)));
export async function criarConta(usuario, senha) {
  const { session } = conferir(await sb.auth.signUp(credenciais(usuario, senha)));
  if (!session) throw new Error('A conta foi criada, mas o Supabase está pedindo confirmação de e-mail. O dono do site precisa desligar "Confirm email".');
}
export async function trocarSenha(atual, nova) {
  await entrar(eu.usuario, atual);
  conferir(await sb.auth.updateUser({ password: nova, current_password: atual }));
}
export const sair = () => sb.auth.signOut({ scope: 'local' });

/* ---------- campanhas ---------- */
// Muda quando muda algo que esta conta pode ver na campanha; sem campanha, na tela inicial.
export const novidades = async (cid = null) => conferir(await sb.rpc('novidades', { cid }));
export const listarCampanhas = async () => conferir(await sb.from('campanhas').select(CAMPANHA).order('criada_em'));
export const lerCampanha = async (id) => conferir(await sb.from('campanhas').select(CAMPANHA).eq('id', id).maybeSingle());
export const criarCampanha = async (nome) => conferir(await sb.from('campanhas').insert({ nome }).select('id').single()).id;
export const editarCampanha = async (id, dados) => conferir(await sb.from('campanhas').update(dados).eq('id', id));
export const apagarCampanha = async (id) => conferir(await sb.from('campanhas').delete().eq('id', id));
export const lerCodigo = async (cid) => conferir(await sb.rpc('codigo_da_campanha', { cid }));
export const trocarCodigo = async (cid) => conferir(await sb.rpc('trocar_codigo', { cid }));
export async function entrarNaCampanha(cod) {
  const id = conferir(await sb.rpc('entrar_na_campanha', { cod }));
  if (!id) throw new Error('Nenhuma campanha usa esse código. Peça o atual ao mestre.');
  return id;
}
export const listarParticipantes = async (id) =>
  conferir(await sb.from('participantes').select('jogador_id,jogador:perfis(usuario)').eq('campanha_id', id).order('entrou_em'));
export const tirarParticipante = async (id, jogador) =>
  conferir(await sb.from('participantes').delete().eq('campanha_id', id).eq('jogador_id', jogador));

// Só as classes dos jogadores, sem dono: é o que cada um pode saber das fichas dos outros.
export const classesPegas = async (cid) => conferir(await sb.rpc('classes_pegas', { cid }));

/* ---------- fichas ---------- */
export const minhasFichas = async () => conferir(await sb.from('fichas').select(FICHA).eq('dono_id', eu.id).order('criada_em').order('numero'));
export const fichasDaCampanha = async (id) => conferir(await sb.from('fichas').select(FICHA).eq('campanha_id', id).order('criada_em').order('numero'));
// NPCs que o mestre me emprestou. O banco só os entrega por estas funções, e sem as anotações.
export const fichasEmprestadas = async (cid = null) => {
  const pedido = sb.rpc('fichas_emprestadas').select(FICHA).order('nome');
  return conferir(await (cid ? pedido.eq('campanha_id', cid) : pedido));
};
// O que a tabela não entregou pode ser ficha emprestada.
const comEmprestadas = async (ids, achadas, funcao, colunas) => {
  const faltam = ids.filter((id) => !achadas.some((f) => f.id === id));
  return faltam.length ? [...achadas, ...conferir(await sb.rpc(funcao).select(colunas).in('id', faltam))] : achadas;
};
const lerFichas = async (ids, colunas) =>
  comEmprestadas(ids, conferir(await sb.from('fichas').select(colunas).in('id', ids)), 'fichas_emprestadas', colunas);
export const lerFicha = async (id) => (await lerFichas([id], `${FICHA},foto,foto_carta,foto_token,token_pronto`))[0] ?? null;
export const lerFotos = async (ids) => (ids.length ? lerFichas(ids, 'id,foto') : []);
// Para a extensão do Owlbear. O banco devolve só o que a conta pode ver.
export const fichasQueVejo = async () => (await Promise.all([sb.from('fichas').select(FICHA).order('nome').then(conferir), fichasEmprestadas()])).flat();
export const versoesDasFichas = async (ids) =>
  comEmprestadas(ids, conferir(await sb.from('fichas').select('id,atualizada_em').in('id', ids)), 'versoes_emprestadas', 'id,atualizada_em');
export const fichasPorId = async (ids) => lerFichas(ids, FICHA);
export const criarFicha = async (dados) => conferir(await sb.from('fichas').insert(dados).select('id').single()).id;
// Um pedido só: ou entram todas, ou nenhuma.
export const criarFichas = async (lista) => conferir(await sb.from('fichas').insert(lista));
export const mudarDeCampanha = async (ids, campanha_id) => conferir(await sb.from('fichas').update({ campanha_id }).in('id', ids));
export const apagarFicha = async (id) => conferir(await sb.from('fichas').delete().eq('id', id));

// Só grava se ninguém mexeu na ficha desde a versão que está na tela. Devolve a versão nova, ou nulo se alguém mexeu.
export async function salvarFicha(id, versao, dados) {
  const linhas = conferir(await sb.from('fichas').update(dados).eq('id', id).eq('atualizada_em', versao).select('atualizada_em'));
  return linhas[0]?.atualizada_em ?? null;
}

// Igual, para quem recebeu o NPC emprestado: o banco guarda só o fôlego e o sorteio.
export const salvarEmprestada = async (fid, versao, { dados }) =>
  conferir(await sb.rpc('gravar_emprestada', { fid, versao, novos: { folego: dados.folego, sorteio: dados.sorteio } }));
// Sem jogador, as fichas voltam para o mestre.
export const emprestarFichas = async (fids, jid = null) => conferir(await sb.rpc('emprestar_fichas', { fids, jid }));

// Para mudar uma ficha de fora da tela dela. mexer recebe a ficha recém-lida e devolve o que muda em dados.
// Se a ficha mudar no meio, lê de novo e mexe em cima. Devolve a ficha gravada.
export async function mexerNaFicha(id, mexer) {
  for (let i = 0; i < 5; i++) {
    const [ficha] = await fichasPorId([id]);
    if (!ficha) throw new Error('Esta ficha não existe mais ou você não controla mais ela.');
    const dados = { ...ficha.dados, ...mexer(ficha) };
    const eu = quemSou().id;
    const emprestada = ficha.dono_id !== eu && ficha.emprestimo?.jogador_id === eu;
    const atualizada_em = await (emprestada ? salvarEmprestada : salvarFicha)(id, ficha.atualizada_em, { dados });
    if (atualizada_em) return { ...ficha, dados, atualizada_em };
  }
  throw new Error('A ficha está mudando sem parar em outro lugar. Nada foi gravado: tente de novo.');
}

/* ---------- classes ---------- */
let souEditor = null; // pergunta uma vez por conta
const semResposta = (e) => { souEditor = null; throw e; };
export const editoClasses = () => {
  if (souEditor?.de !== eu.id) souEditor = { de: eu.id, sim: sb.rpc('edita_classes').then(conferir).catch(semResposta) };
  return souEditor.sim;
};
// Muda quando muda uma classe ou uma habilidade geral.
export const marcaDasClasses = async () => {
  const [classes, gerais] = await Promise.all([
    sb.from('classes').select('atualizada_em').order('atualizada_em', { ascending: false }).limit(1), sb.from('habilidades_gerais').select('atualizada_em')]);
  return [classes, gerais].map((r) => conferir(r)[0]?.atualizada_em).join();
};
export const listarClasses = async () => conferir(await sb.from('classes').select('slug,dados').order('ordem')).map(({ slug, dados }) => ({ slug, ...dados }));
export const lerClasse = async (slug) => conferir(await sb.from('classes').select('slug,dados,atualizada_em').eq('slug', slug).maybeSingle());
export const historicoDaClasse = async (slug) => conferir(await sb.from('classes_historico').select('id,dados,mudou_em').eq('slug', slug).order('id', { ascending: false }).limit(50));
// Devolve falso se a classe mudou desde a versão que está na tela.
export const salvarClasse = async (slug, versao, dados) =>
  conferir(await sb.from('classes').update({ dados }).eq('slug', slug).eq('atualizada_em', versao).select('slug')).length > 0;

export const lerGerais = async () => conferir(await sb.from('habilidades_gerais').select('lista,atualizada_em').single());
export const historicoDasGerais = async () => conferir(await sb.from('habilidades_gerais_historico').select('id,lista,mudou_em').order('id', { ascending: false }).limit(50));
// Devolve falso se a lista mudou desde a versão que está na tela.
export const salvarGerais = async (versao, lista) =>
  conferir(await sb.from('habilidades_gerais').update({ lista }).eq('id', true).eq('atualizada_em', versao).select('id')).length > 0;

/* ---------- partidas e fases ---------- */
const PARTIDA = 'id,campanha_id,fase,time_a,time_b,dados,criada_em,encerrada_em,atualizada_em';
export const listarTimes = async (cid) => conferir(await sb.from('times').select('id,fase,grupo,nome,jogadores,criado_em').eq('campanha_id', cid).order('criado_em').order('nome'));
export const criarTimes = async (times) => conferir(await sb.from('times').insert(times));
export const editarTime = async (id, dados) => conferir(await sb.from('times').update(dados).eq('id', id));
export const apagarTime = async (id) => conferir(await sb.from('times').delete().eq('id', id));

export const listarPartidas = async (cid) => conferir(await sb.from('partidas').select(PARTIDA).eq('campanha_id', cid).order('criada_em'));
export const lerPartida = async (id) => conferir(await sb.from('partidas').select(PARTIDA).eq('id', id).maybeSingle());
export const criarPartida = async (dados) => conferir(await sb.from('partidas').insert(dados).select('id').single()).id;
// Todas ou nenhuma, para uma falha no meio não deixar a rodada pela metade.
export const criarPartidas = async (lista) => conferir(await sb.from('partidas').insert(lista));
export const apagarPartida = async (id) => conferir(await sb.from('partidas').delete().eq('id', id));
// Como na ficha: só grava em cima da versão que está na tela.
export async function salvarPartida(p, dados) {
  const linhas = conferir(await sb.from('partidas').update(dados).eq('id', p.id).eq('atualizada_em', p.atualizada_em).select(PARTIDA));
  if (!linhas[0]) throw new Error('Esta partida mudou em outra aba ou aparelho. Feche esta janela, espere a tela se atualizar e marque de novo.');
  return linhas[0];
}

// Só o mestre recebe estas linhas; para os outros o banco devolve uma lista vazia.
export const listarContagens = async (cid) => conferir(await sb.from('contagens').select('partida_id,jogador_id,dribles,roubos,chutes,partidas!inner(campanha_id)').eq('partidas.campanha_id', cid))
  .map(({ partidas: _, ...l }) => l);
export const contar = async (pid, jid, campo, quanto) => conferir(await sb.rpc('contar', {
  pid, jid, mais_dribles: campo === 'dribles' ? quanto : 0, mais_roubos: campo === 'roubos' ? quanto : 0, mais_chutes: campo === 'chutes' ? quanto : 0,
}));

export const lerProva = async (cid) => conferir(await sb.from('provas').select('resultados').eq('campanha_id', cid).maybeSingle())?.resultados ?? [];
export const salvarProva = async (cid, resultados) => conferir(await sb.from('provas').upsert({ campanha_id: cid, resultados }));
export const lerNotas = async (cid) => conferir(await sb.from('notas_do_mestre').select('texto').eq('campanha_id', cid).maybeSingle())?.texto ?? '';
export const salvarNotas = async (cid, texto) => conferir(await sb.from('notas_do_mestre').upsert({ campanha_id: cid, texto }));
