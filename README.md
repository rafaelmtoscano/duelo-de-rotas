# Duelo de Rotas

Um jogo de navegador sobre decisões de roteirização: planeje a ordem das entregas, dispute com algoritmos e descubra onde sua rota pode melhorar. O projeto também inclui um criador de roteiros para organizar paradas reais e levar o planejamento para o Google Maps ou o Waze.

[Jogar](https://duelo-de-rotas.netlify.app/) · [Caixeiro viajante](https://duelo-de-rotas.netlify.app/jogar?treino=caixeiro) · [Serra](https://duelo-de-rotas.netlify.app/jogar?treino=serra) · [Revisão de UX](docs/revisao-ui.md)

## Comece por aqui

É um site estático: não precisa instalar pacotes nem executar uma etapa de build. Para desenvolver, tenha Python 3 e Node.js disponíveis.

```sh
python3 -m http.server 8766
```

Acesse [localhost:8766](http://localhost:8766). A página inicial fica em `index.html`, o jogo em `jogar.html` e o criador em `criar.html`. Use um servidor HTTP local para que arquivos e serviços sejam carregados corretamente.

## O jogo

- São 18 fases em seis mundos, com rodovias, serra, trânsito e entregas urgentes simulados, além de um desafio diário.
- Um selo na fase anterior libera a próxima. Os dois treinos são livres e não alteram a campanha ou a sequência diária.
- O mapa da home é esquemático. Escolha uma cidade para conferir o tempo simulado saindo de Curitiba. A bandeira indica o multiplicador aplicado apenas à parte do percurso dentro da serra.
- A chegada mantém a geografia do tabuleiro. “Ver por tempo” distribui as paradas pela fração de tempo acumulado de cada volta.
- As animações respeitam a preferência de movimento reduzido. O áudio é opcional e responde apenas a interações.
- Planeje a sequência das cidades e compare sua viagem com rivais que usam estratégias diferentes, do vizinho mais próximo até uma busca exata.
- O replay apresenta os passos dos algoritmos; a análise mostra possíveis trocas. Dicas consideram as escolhas já feitas e limitam os selos da tentativa.
- Fases concluídas, configurações de som e sequência diária ficam no armazenamento local do navegador.

Os tempos da campanha são **simulações**: partem da distância geográfica multiplicada por 1,25, com velocidade-base de 70 km/h e modificadores fictícios para o terreno. O ótimo é calculado para as regras e custos da fase, não para o trânsito real.

## Revanche e jornada

- Arraste uma parada numerada sobre outra para movê-la. Também é possível selecionar duas posições no mapa ou na lista. Ative **Inverter** antes de escolher as extremidades para inverter um trecho. **Desfazer** recupera a ordem anterior.
- O tempo anterior e o menor tempo válido ficam salvos neste navegador para cada fase, treino ou data. Uma chegada atrasada conta como tentativa, sem substituir o recorde.
- Na chegada, abra a parada destacada. O motor fixa as escolhas anteriores e compara o menor tempo total viável antes e depois da decisão. Uma urgência perdida tem prioridade. O replay permite simular outras cidades.
- Em **Fases**, use os números de 1 a 6 para navegar entre mundos. Cada território mostra o adversário, os selos e a etapa disponível. Um mundo perfeito vale nove selos.

## Criador de rotas

Escolha cidades do catálogo ou marque locais no mapa, organize as paradas, escolha se deseja retornar à origem e peça uma ordem otimizada. O roteiro pode ser salvo no navegador, exportado e importado em JSON, baixado em TXT ou gerado como imagem PNG com textos. Também é possível levar uma rota da campanha para o criador.

O criador começa com uma estimativa geográfica. A opção de usar os tempos das ruas consulta o serviço OSRM configurado em `planner/config.json`, enviando as coordenadas das paradas. Esse cálculo depende da disponibilidade do serviço e não inclui trânsito em tempo real nem o tempo gasto nas paradas. O desenho da imagem exportada é um esquema geográfico; quando disponível, inclui o traçado viário.

O Google Maps recebe a rota em partes para preservar a ordem em dispositivos móveis; o Waze abre cada parada separadamente. Os aplicativos de navegação recalculam os trajetos. O mapa usa dados dos [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright). Consulte as políticas e a capacidade dos serviços de mapa e roteamento antes de publicar uma versão com muitos usuários.

## Testes

```sh
node game/piloto.test.js
node game/engine.test.js
node game/routing.test.js
node planner/core.test.js
```

Os testes cobrem as fases, a validade das rotas, o cálculo exato comparado com força bruta em matrizes dirigidas, as explicações e a importação e exportação do criador. Utilitários adicionais em `tools/` ajudam a analisar os rivais, encontrar sementes e atualizar capturas; `capturas.sh` usa o Google Chrome no macOS.

## Organização

```text
index.html             Página inicial
jogar.html             Tela da campanha e do desafio diário
criar.html             Editor de roteiros
game/                  Motor, interface, estilos e testes do jogo
planner/               Editor, exportações, configuração, testes e Leaflet
assets/                Componentes, estilos e recursos visuais compartilhados
img/                   Imagens e vídeo da interface anterior
favicon.svg, share.jpg Identidade visual e imagem de compartilhamento
tools/                 Scripts auxiliares de desenvolvimento
docs/                  Plano e capturas de análise do projeto
```

`game/engine.js` contém regras sem dependência do DOM. O algoritmo exato encontra o menor custo para a matriz informada, respeitando opções como rota aberta, destino fixo, prefixo e entrega urgente. Isso não torna as estimativas equivalentes a uma previsão viária: a qualidade do resultado depende da matriz fornecida.

## Publicação

Qualquer hospedagem de arquivos estáticos pode servir a pasta do projeto. Antes de publicar o site, revise a configuração dos provedores em `planner/config.json`, as políticas de uso e o endereço de compartilhamento em `index.html`. Criar um repositório no GitHub não publica o site automaticamente.

O Leaflet é distribuído com sua licença em `planner/vendor/LEAFLET-LICENSE`. Os demais recursos de terceiros devem ser avaliados conforme suas respectivas licenças antes de redistribuição pública.
