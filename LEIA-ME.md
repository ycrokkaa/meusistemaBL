# Fichas Blue Lock

Site de fichas e campanhas do RPG, só para o grupo. HTML, CSS e JavaScript puros: o Netlify serve a pasta `site/`, sem build. Os dados ficam no Supabase.

## Quem vê o quê

- Quem cria a campanha é o **mestre** dela. A mesma pessoa pode mestrar uma e jogar outra.
- Os jogadores entram com o link ou o código de convite. O mestre pode trocar o código e tirar alguém.
- Cada pessoa vê e edita as próprias fichas. O mestre vê e edita as fichas que estão na campanha dele, mas não apaga. Só ele muda o número do despertar e dá XP à mão.
- Um jogador não vê a ficha de outro, porque os dois podem ser adversários.

Quem garante isso é o banco (as regras estão em `supabase/migrations/`), não a tela.

## Mudar uma regra

Atributos, perícias, dados, deslocamento, fôlego e as contas da carta (pesos, notas e letras) ficam em `site/js/regras.js`. A ficha se ajusta sozinha; as fichas já salvas não perdem nada.

Os atributos começam em 0. Ficha salva quando começavam em 1 não tem `atributosDeZero` nos dados: `completar()` tira esse 1 ao ler, e a próxima gravação guarda a marca. Quem gravar atributos direto no banco precisa pôr `atributosDeZero: true`.

## NPCs

A aba **Classes** da campanha mostra as que já têm dono. Quem joga recebe só as classes dos jogadores, sem o dono, pela função `classes_pegas` do banco. O mestre vê também de quem é cada uma e as dos NPCs.

Entre as fichas dos jogadores, camisa e classe não se repetem na campanha. Quem trava é o banco (`conferir_repetida`), na entrada e em qualquer troca. NPC não ocupa nem é barrado, e o mestre pode repetir na ficha de um jogador: a tela só avisa.

Na aba **Partidas**, cada grupo da 1ª fase mostra todos os jogos em rodadas, cada dupla uma vez, com folga quando o número de times é ímpar. A conta está em `rodadas()`, no `fases.js`, e nada fica guardado: a ordem vem dos ids dos times, então só muda se entrar ou sair um time do grupo. A partida só existe no banco quando o mestre cria.

NPC é uma ficha do próprio mestre que está na campanha dele; não há tabela nem marca separada no banco. Elas ficam na aba **NPCs**, que só o mestre vê, e a aba **Elenco** mostra só as dos jogadores. Em **Classificação**, o mestre sorteia os NPCs nos times de um grupo da 1ª fase ou cria times sorteados na 2ª. A conta está em `sortear()`, no `site/js/fases.js`: primeiro iguala o tamanho dos times, depois as posições. A posição vem do começo das anotações da ficha (`posicao()`, em `site/js/regras.js`).

### Emprestar um NPC

Na aba NPCs, **Emprestar a jogador** passa uma ou mais fichas para alguém da campanha. Cada NPC fica com uma pessoa por vez. Quem recebe vê a ficha no Elenco e no início, gasta e recupera fôlego e usa as habilidades. O resto é só leitura, e as anotações não aparecem.

Acaba quando o mestre clica em **Tirar**, quando ele encerra a partida em que o NPC jogou, ou quando o jogador ou o NPC sai da campanha.

O empréstimo fica na tabela `emprestimos`. Quem recebeu não ganha acesso à tabela `fichas`: lê por `fichas_emprestadas()`, que devolve as anotações vazias, e grava por `gravar_emprestada()`, que só guarda `folego` e `sorteio`. No Owlbear, o token passa para quem recebeu e volta para o mestre no fim, com o mestre na sala.

## Atualização sem recarregar

A cada 3 segundos, com a aba visível, a tela pede ao banco uma marca (`novidades`) que muda quando muda algo que aquela conta pode ver. Só então ela busca o resto. A função roda com o acesso de quem chama: para o jogador, a marca não se mexe com NPC, chutes, dribles ou roubos. Tabela nova que aparece na tela precisa entrar nela.

Cada tela devolve `olhar`, e as abas usam `viva()`, em `site/js/vivo.js`. A troca mantém foco, rolagem e blocos abertos. A ficha espera enquanto há gravação, janela ou habilidade em edição. Se duas pessoas gravam a mesma ficha, `site/js/juntar.js` junta as mudanças e só para quando as duas mudaram a mesma coisa.

O Netlify escreve `site/versao.txt` a cada publicação (comando no `netlify.toml`). O site aberto confere esse arquivo a cada minuto e recarrega quando a pessoa está parada. No repositório ele fica vazio.

## Importar fichas em JSON

O botão **Importar JSON** fica ao lado de **Criar ficha**, no início, no Elenco do jogador e na aba NPCs do mestre. **Baixar modelo**, na mesma janela, dá um arquivo de exemplo. Só `nome` é obrigatório.

- `classe` e `habilidades` vão pelo nome. O site soma os pontos e a passiva da classe do jeito que ela está hoje.
- `pontos_livres` são os 3 pontos de atributo da criação da ficha, como `{"Potência": 2, "Velocidade": 1}`. O que faltar pode ser posto depois, na aba Atributos.
- `atributos_a_mais` e `pericias_a_mais` levam só o que passa do atributo inicial e da classe. O bônus da passiva entra sozinho: não ponha em `pericias_a_mais`.
- Habilidade que não é da classe nem geral vai como `{"nome": "...", "custo": "8", "efeito": "..."}`.
- `despertar` só o mestre importa, dentro da campanha dele.

Se houver qualquer erro, nenhuma ficha é criada e a janela lista o que corrigir. As contas ficam em `site/js/importar.js`.

## Exportar uma ficha

**Exportar JSON** fica na aba Jogador da ficha, para o dono e o mestre da campanha. Quem está com um NPC emprestado não tem o botão, porque não pode ver as anotações. O arquivo usa o formato de cima, então dá para editar à mão e importar como ficha nova. A conta fica em `site/js/exportar.js`, que simula a importação e escreve só a diferença.

Além dos campos de cima, o arquivo pode ter:

- `folego` como `{"atual": 12, "max": 20, "dado": 4, "atributo": "Potência"}`.
- `xp`: o total da ficha. Só entra quando o mestre importa dentro da campanha dele, como XP dado por ele, porque a ficha nova não tem partidas. Para o jogador, o site avisa e começa do nível 1.
- `passiva_inteira`: o texto da passiva, quando a pessoa mudou o da classe. `classe_propria`: classe escrita à mão.
- `pericias_da_passiva` e `pericias_trocadas`: as perícias escolhidas nas classes que pedem isso.
- Habilidade com `tipo` (`classe` ou `geral`) é uma que a pessoa editou e que ainda gasta escolha; com `copia`, é copiada de outro jogador.
- `token` e as fotos (`foto`, `foto_carta`, `foto_token`, `token_pronto`), que são opcionais ao exportar.

Os treinos vão somados nos pontos, sem a lista, para a ficha nova não ficar devendo treino. Não vão o bônus sorteado que ainda dura, a escolha de perícia trocada que não foi confirmada nem a campanha. Classe desativada é exportada, mas a importação recusa.

## Nível e XP

O banco conta partidas jogadas, gols, chutes a gol que não entraram, assistências, roubos e dribles das partidas **encerradas** da campanha em que a ficha está, na coluna `fichas.feitos`, que ninguém edita pelo site. Reabrir, corrigir ou apagar uma partida refaz a conta. Gol contra e gols da prova individual da 2ª fase não contam. Quem sai da campanha fica com o XP; em outra campanha, valem as partidas de lá.

O XP e o nível não são gravados: saem de `GANHOS_DE_XP`, `XP_PARA_SUBIR` e `XP_A_MAIS_POR_NIVEL`, em `site/js/regras.js`. Mudar um deles muda o nível de todas as fichas. O mestre pode dar ou tirar XP por fora (`xpDoMestre`), na ficha ou na aba **XP** do painel do Owlbear, e o banco recusa essa mudança vinda do jogador.

## Treino da 1ª fase

Cada partida **encerrada** da 1ª fase que o personagem jogou dá 1 treino, escolhido na aba Atributos: +2 num atributo, +2 numa perícia ou +4 de fôlego máximo (`TREINO`, em `site/js/regras.js`). O treino leva a perícia até +5 (`PERICIA_COM_TREINO`), contando a classe e sem a passiva; o que sobrar vai para outra perícia, à escolha. Perícia que já passa de 5 fica como está. O banco conta as partidas em `feitos.fase1`; a ficha guarda os treinos feitos em `treinos`, e o valor já entra no número. Depois de escolhido, só o mestre desfaz pela tela. Reabrir a partida não tira o treino feito, e encerrar de novo não dá outro.

## Habilidades copiadas

`COPIAS`, em `site/js/regras.js`, diz que classe guarda habilidades de outros jogadores e quantas. Hoje é só o Atacante Completo: 1 de classe e 2 gerais no nível 1, mais 1 de cada por nível. A cópia fica em `habilidades`, com `tipo: 'copia'`, e não gasta as escolhas normais.

Na partida em que foi feita, ela custa 2/3 do fôlego e os bônus valem 2 a menos. A ficha sabe que essa partida acabou quando muda `feitos.partidas`, o número de partidas encerradas que o personagem jogou. Quem não usa as partidas do site toca em **A partida acabou**.

## Sorteio de atributo

`sorteio` numa habilidade da classe, como `{"bonus": 3, "minimo": 2}`, faz a ficha sortear ao usar: 1d6 para o atributo e 1d6 para os turnos. O bônus vale em todas as perícias do atributo, entra também no deslocamento, na defesa, na DT de atenção e no Owlbear, e fica fora da nota da carta. O site não sabe quando um turno passa: a pessoa toca em **Passou 1 turno**. Hoje só o Modo Aleatório, do Herói, tem. Bônus e mínimo mudam em **Editar classes**.

## Fôlego

**Rolar fôlego inicial** aparece enquanto o máximo é 0: 1d6 + 10 + metade da Potência, da Agilidade ou da Técnica, arredondada para baixo. O jogador escolhe o atributo ao rolar; se ele mudar depois, o máximo acompanha. Para escolher de novo, ponha o máximo em 0. Quem digitou o fôlego à mão fica com o número que digitou.

O fôlego pode ficar negativo. De 0 para baixo, o personagem fica com -1 dado e -3 em tudo (`SEM_FOLEGO`), até voltar a 1; quem só tem 1 dado rola 2 e fica com o menor. As rolagens, o deslocamento, a defesa, a DT de atenção, o escudo e o Owlbear já saem com o desconto; a nota da carta não muda.

Fratura: cada gasto que termina em -5 ou menos (`RISCO_DE_FRATURA`) deixa uma rolagem pendente, na ficha e na cola do Owlbear. O risco e os graus estão em `RISCOS` e `FRATURAS`. Vale no resto da partida e depois nas partidas inteiras do grau, contadas pelas partidas encerradas que o personagem jogou (`feitos.partidas`). Não soma com o fôlego negativo: vale o pior (`desconto`). Fraturar de novo sobe um grau; quem já está com a grave sai da partida (`fora`), e o site só avisa, não mexe na escalação. O mestre pode tirar antes. Fica em `dados.folego`, que é o que o banco grava de NPC emprestado, e não vai na exportação, porque a contagem é das partidas da campanha.

## Classes

Nomes, pontos, passivas e habilidades ficam no banco, na tabela `classes`, e são a versão que vale. Quem edita muda pela tela **Editar classes**, no alto do site. A migração `classes_iniciais` é só o ponto de partida: não a use para atualizar um banco em uso.

- Para dar a edição a uma conta, rode no SQL Editor do Supabase: `insert into privado.editores select id from public.perfis where usuario = 'usuario_da_pessoa';`.
- Antes de gravar, o banco confere a classe (`privado.conferir_classe`), mesmo quando a mudança vem do painel do Supabase, e guarda como ela era em `classes_historico`.
- O `slug` não muda: ele liga a ficha à classe e dá nome à imagem, `site/classes/<slug>.webp`. Classe nova precisa de uma linha na tabela e de uma imagem.
- Cada habilidade guarda em `antes` os nomes que já teve. É assim que a ficha pronta a reconhece depois de uma troca de nome.

A ficha guarda uma cópia do que a classe preencheu e, ao abrir, traz o que vale hoje: nome, textos, custos, bônus da passiva e pontos. Nos pontos entra só a diferença. O que a pessoa editou à mão fica como está.

`bonusDaPassiva` diz o que a passiva soma sempre nas perícias, sem condição (o formato está em `site/js/regras.js`). A ficha soma sozinha na hora de usar, e o número precisa ser o mesmo do texto da passiva.

`comBola` troca, só naquela classe, quantos metros o deslocamento muda ao conduzir a bola: `{"normal": 0, "reta": 0}` é quem não perde nada. Sem o campo vale a regra geral (`COM_BOLA`).

`deslocamento` troca, só naquela classe, o atributo da conta do deslocamento: `{"atributo": "agilidade"}` é 10 + Agilidade + Corrida.

`desativada: true` tira a classe da escolha, da importação e das habilidades que dá para copiar. Quem já usa continua com ela. Para ativar de novo, tire o campo ou desmarque em **Editar classes**.

## Habilidades gerais

Ficam no banco, na tabela `habilidades_gerais`, numa linha só com a lista inteira. Quem edita as classes muda, cria e tira pela tela **Editar gerais**, no alto do site. A migração `gerais_editaveis` é só o ponto de partida: não a use para atualizar um banco em uso.

- O banco confere a lista antes de gravar (`privado.conferir_gerais`) e guarda como ela era em `habilidades_gerais_historico`.
- Cada habilidade guarda em `anteriores` as versões que já teve. A ficha pronta que ainda tem uma delas passa para a atual ao abrir; o texto que o jogador reescreveu fica. Habilidade tirada continua com quem já tem.
- `lerClasses()` traz as gerais junto com as classes e as deixa em `HABILIDADES_GERAIS`, no `regras.js`.

## Habilidades na nota da carta

O site lê o bônus fixo no texto da habilidade ("+4 em chute ou pontaria") e soma na nota conforme o uso: geral 2 vezes por jogo e da classe 1 vez, contando 15 testes de cada perícia por jogo (`USOS_POR_JOGO` e `TESTES_POR_JOGO`, em `site/js/regras.js`). Bônus depois de "caso", "se" ou "gaste", punição no rival e bônus de aliado não contam.

## Fotos, carta e token

A ficha tem a foto do personagem, e a carta e o token podem usar essa ou uma própria (`site/js/telas/fotos.js`). O token (`site/js/telas/token.js`) sai em PNG de 512 px com fundo transparente. Para uma borda nova, acrescente um item em `BORDAS`: `fora` é o contorno, `dentro` é onde a foto aparece, e a cor escolhida tinge o resto. Quem já tem um token feito em outro site envia a imagem em **Já tenho o token pronto**: ela fica em `token_pronto`, com a transparência, e entra sem borda nem recorte.

## Owlbear Rodeo

A pasta `site/owlbear/` é uma extensão do Owlbear. Link de instalação: `https://meusistemabl.netlify.app/owlbear/manifest.json`.

1. No perfil do Owlbear, o mestre clica em **Add Extension**, cola o link e liga a extensão na sala. Os jogadores não instalam nada.
2. Na sala, em **Player Permissions**, ligue **Owner Only** em Characters. Sem isso, qualquer jogador move o token de qualquer um.
3. Cada pessoa abre o painel **Fichas Blue Lock**, no alto da sala, e entra com a conta do site.
4. No menu de um token, **Ligar ficha**. O texto do token vira o nome da ficha. Quando o dono da ficha está na sala com a conta dele, o token passa a ser dele no Owlbear.

Fôlego, atenção, movimento e defesa aparecem no painel e acima do token, só para o dono da ficha e o mestre da campanha. O token guarda apenas o vínculo; os números vêm do banco, com as regras de acesso de sempre, e se atualizam em até 5 segundos.

**Cola da ficha**: ao clicar num token ligado, o menu do Owlbear mostra as abas Perícias (dados de cada atributo e bônus de cada perícia) e Habilidades (nome e custo, com o efeito ao clicar, e a passiva), só para o dono da ficha e o mestre.

**Calcular**: terceira aba da cola. A pessoa escolhe o teste, marca a situação (`SITUACOES`) e as habilidades, digita o que caiu nos dados e lê o total. Dados, bônus, fôlego, fratura e crítico da passiva vêm da ficha. O bônus das habilidades é lido do texto (`bonusDoTexto`), que não pega o que tem condição: esse vai em Outro bônus. Não rola dados nem grava nada.

**Ações da bola**: no menu do token, o mestre escolhe Está com a bola, e um quadro no pé da tela mostra para a sala toda quem está com ela, se é a 1ª ou a 2ª ação e o que os outros fazem. Só o mestre avança ou tira. Fica nos metadados da cena; `fundo.js` abre o quadro e `bola.js` o desenha. Trocar de dono não volta para a 1ª ação.

**Fôlego**: ao clicar no token, a cola tem botões para gastar e devolver, e cada habilidade tem o botão com o custo dela. Vale para o dono, o mestre e quem está com o NPC emprestado.

**Aba XP**: no painel, mostra o nível e o XP de cada ficha ligada e a colinha de como se ganha. As jogadas entram sozinhas quando a partida é encerrada; os botões do mestre são para XP por fora. O jogador só vê o dele.

**Furtivo**: o dono ou o mestre escolhe **Ficar furtivo**. O mestre precisa estar na sala, porque só ele pode esconder um token no Owlbear. O dono passa a mover uma cópia que só existe na tela dele, e o original acompanha, escondido. É segredo de mesa, não cofre: o Owlbear envia a posição de token escondido para todos os navegadores, e quem souber usar as ferramentas de programador consegue achar. A régua do Owlbear aparece para todos: para medir furtivo, use a **Régua furtiva**, que fica dentro da ferramenta de medir e só existe na tela de quem mede. Arrastando a partir do token, ela começa no centro dele.

`regras.js` tem as decisões, `fundo.js` faz o trabalho, `regua.js` é a régua furtiva, `cola.js` é a cola da ficha, `calculadora.js` é a aba Calcular, `xp.js` é a aba XP e `mesa.js` é o que as páginas dividem. O teste usa uma mesa de mentira, então mudança aqui precisa ser conferida no Owlbear de verdade. `site/vendor/obr.js` é o SDK num arquivo só. Para atualizar, numa pasta à parte: `npm i @owlbear-rodeo/sdk esbuild`, um `e.js` com `export { default, buildLabel, buildImage, buildRuler } from "@owlbear-rodeo/sdk";` e `npx esbuild e.js --bundle --format=esm --minify --outfile=obr.js`.

## Partidas e fases

As regras das duas seleções (pontos, quem passa, gols para vencer, tamanho dos times) ficam em `site/js/fases.js`. A tabela e os elencos da 2ª fase são calculados pelas partidas encerradas, então reabrir ou apagar uma partida corrige tudo sozinho. Só o mestre cria e muda; os jogadores acompanham. As notas do escudo só o mestre lê. Os pontos por jogador também: gol e assistência saem da partida, e chutes sem gol, dribles e roubos ficam na tabela `contagens`, que o banco não entrega aos jogadores. Quanto vale cada coisa está em `PONTOS_DO_JOGADOR`, no `fases.js`.

A aba **Tabelas importantes** (`site/js/telas/importantes.js`) é a consulta das regras para todos. Os números vêm de `site/js/regras.js`; os dos goleiros ficam só no escudo.

As imagens (resultado, classificação, tabela de times e tabela do grupo) são desenhadas em `site/js/telas/arte.js`. Os pontos BL estão desligados em `MOSTRAR_BL`, no `fases.js`.

## Abas e visual

`site/js/telas/abas.js` monta as abas de uma tela e guarda a aberta no endereço (`#/ficha/…/atributos`). A capa do alto, os cartões de jogador e outras peças repetidas ficam em `site/js/telas/pecas.js`. Para uma escolha com a animação de encaixe, use a classe `escolha` num `label` com um rádio dentro.

Quantas habilidades cada ficha pode ter, no começo e por nível, está em `ESCOLHAS_INICIAIS` e `LIVRES_POR_NIVEL`, em `site/js/regras.js`.

## Temas

As cores e estampas ficam em `site/temas.css` e a lista de nomes em `site/js/tema.js`. Para um tema novo, copie um bloco, mude as cores e acrescente o nome na lista. O teste `testes/temas.test.js` reprova texto difícil de ler. O último item de cada linha da lista é o grupo em que o tema aparece no seletor.

## Colocar no ar (uma vez)

1. Crie um projeto novo no Supabase, separado do site antigo.
2. **SQL Editor**: cole cada arquivo de `supabase/migrations/`, na ordem dos nomes, e clique em **Run**.
3. **Authentication → Sign In / Providers → Email**: desligue **Confirm email**. Sem isso ninguém consegue criar conta, porque o login é só usuário e senha.
4. Copie o endereço do projeto e a chave **publishable** para `site/config.js`. A chave secreta nunca entra no repositório, que é público.
5. No Netlify, importe este repositório. O `netlify.toml` já diz o que publicar.

## Alguém esqueceu a senha

Não há recuperação por e-mail. No **SQL Editor** do Supabase, troque os dois valores e rode. Depois a pessoa muda a senha clicando no próprio nome, no topo do site.

```sql
update auth.users
   set encrypted_password = extensions.crypt('senha-provisoria', extensions.gen_salt('bf'))
 where email = 'usuario@meusistemabl.netlify.app';
```

O final `@meusistemabl.netlify.app` é fixo no código e não depende do endereço real do site.

## Projeto pausado

No plano grátis, o Supabase pausa o projeto depois de cerca de 7 dias com pouco uso. Para voltar, abra o painel do Supabase e clique em **Resume project**. Os dados continuam lá.

## Testes

Precisa de Docker e Node. Tudo roda num Supabase local, nunca no de verdade.

```sh
npm install
npx playwright install chromium
npm run banco
npm test
```
