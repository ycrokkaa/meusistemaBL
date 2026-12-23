// Roda antes de a página aparecer, para não piscar no tema errado. A escolha vale para este navegador.
// [id, nome, descrição, grupo no seletor]
window.TEMAS = [
  ['bluelock', 'Blue Lock', 'O azul do projeto', 'Blue Lock'],
  ['despertar', 'Despertar', 'Escuro, com a aura azul', 'Blue Lock'],
  ['manga', 'Mangá', 'Preto, branco e retícula', 'Blue Lock'],
  ['gramado', 'Gramado', 'Verde, com o corte do campo', 'Blue Lock'],
  ['monstro', 'Monstro', 'Bachira: amarelo, preto e roxo', 'Jogadores'],
  ['pantera', 'Pantera', 'Chigiri: rosa em alta velocidade', 'Jogadores'],
  ['genio', 'Gênio', 'Nagi: lilás e branco', 'Jogadores'],
  ['rei', 'Rei', 'Barou: vermelho com garras pretas', 'Jogadores'],
  ['destruidor', 'Destruidor', 'Rin: verde-azulado, escuro', 'Jogadores'],
  ['heroi', 'Herói', 'Kunigami: laranja', 'Jogadores'],
  ['rosa', 'Rosa azul', 'Kaiser: azul-claro e dourado', 'Jogadores'],
  ['bastard', 'Bastard München', 'Vinho, preto e dourado', 'Times'],
  ['barcha', 'FC Barcha', 'Azul e grená em faixas', 'Times'],
  ['manshine', 'Manshine City', 'Azul-celeste', 'Times'],
  ['pxg', 'Paris X Gen', 'Azul-marinho e vermelho', 'Times'],
  ['ubers', 'Ubers', 'Listras pretas e brancas', 'Times'],
];
window.usarTema = (id) => {
  if (!window.TEMAS.some(([t]) => t === id)) id = 'bluelock';
  document.documentElement.dataset.tema = id;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--campo').trim();
};
{
  let salvo;
  try { salvo = localStorage.getItem('tema'); } catch { /* navegador sem armazenamento: fica o padrão */ }
  window.usarTema(salvo);
}
