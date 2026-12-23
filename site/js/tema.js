// Roda antes de a página aparecer, para não piscar no tema errado. A escolha vale para este navegador.
window.TEMAS = [
  ['bluelock', 'Blue Lock', 'O azul do projeto'],
  ['despertar', 'Despertar', 'Escuro, com a aura azul'],
  ['bastard', 'Bastard München', 'Vinho, preto e dourado'],
  ['barcha', 'FC Barcha', 'Azul e grená em faixas'],
  ['manshine', 'Manshine City', 'Azul-celeste'],
  ['pxg', 'Paris X Gen', 'Azul-marinho e vermelho'],
  ['ubers', 'Ubers', 'Listras pretas e brancas'],
  ['manga', 'Mangá', 'Preto, branco e retícula'],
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
