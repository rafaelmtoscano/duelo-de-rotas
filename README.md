# Duelo de Rotas

**[Jogar no navegador → duelo-de-rotas.netlify.app](https://duelo-de-rotas.netlify.app/)**

Duelo de Rotas é um jogo de estratégia sobre o **Problema do Caixeiro Viajante**. Organize as paradas, volte à base e compare sua viagem com a de um rival. O replay explica as escolhas do algoritmo e permite testar outra parada para ver o impacto no percurso inteiro.

## O que dá para fazer

- **Campanha** com 18 fases, seis rivais e desbloqueio progressivo. Um selo na fase anterior libera a próxima.
- **[Desafio diário](https://duelo-de-rotas.netlify.app/jogar?dia=1)** e treinos livres de **[Caixeiro Viajante](https://duelo-de-rotas.netlify.app/jogar?treino=caixeiro)** e **[serra](https://duelo-de-rotas.netlify.app/jogar?treino=serra)**.
- **[Criador de rotas](https://duelo-de-rotas.netlify.app/criar)** para organizar paradas no mapa, otimizar a ordem e exportar em JSON, TXT ou PNG. O Google Maps recebe o percurso em partes e o Waze abre cada parada separadamente.
- **Comparação trecho a trecho** para descobrir onde você ganhou ou perdeu tempo. O progresso fica salvo neste navegador.

## Como o motor funciona

O jogo transforma as conexões entre cidades em uma matriz de tempos. Serra e trânsito aumentam o custo da parte do trecho que cruza a zona. Rodovias reduzem o tempo-base dos trechos indicados, e algumas fases exigem que uma entrega aconteça entre as primeiras paradas.

| Rival | Estratégia |
| --- | --- |
| Ligeiro | Vizinho mais próximo, com escolha pelo menor tempo do próximo trecho. |
| Arquiteto | Inserção mais barata, com a nova parada no ponto em que ela menos aumenta o percurso parcial. |
| Revisor e Lapidador | Busca local com 2-opt. O Lapidador também usa Or-opt para mover blocos de paradas. |
| Veterano | Têmpera simulada seguida de busca local. |
| Exato | Held–Karp, com programação dinâmica para encontrar a melhor rota dentro do modelo. |

A campanha usa tempos simulados. No criador, a estimativa inicial também é geográfica. A opção **Usar tempos das ruas** envia as coordenadas das paradas ao serviço OSRM configurado em [planner/config.json](planner/config.json). O cálculo depende da disponibilidade do serviço e os tempos fornecidos são estáticos.

## Rodar localmente

O projeto usa HTML, CSS e JavaScript, sem dependências para instalar ou etapa de build. Use Python 3 para servir os arquivos e Node.js 22 ou mais recente para rodar os testes.

```sh
git clone https://github.com/rafaelmtoscano/duelo-de-rotas.git
cd duelo-de-rotas
python3 -m http.server 8766 --bind 127.0.0.1
```

Abra [http://localhost:8766/](http://localhost:8766/). A home fica em [index.html](index.html), o jogo em [jogar.html](jogar.html) e o criador em [criar.html](criar.html).

### Testes

```sh
node --test game/engine.test.js game/routing.test.js game/piloto.test.js planner/core.test.js
```

A suíte cobre o desbloqueio das fases, a comparação das rotas, o cálculo exato contra força bruta e os formatos de importação e exportação do criador.

## Organização do código

| Caminho | Responsabilidade |
| --- | --- |
| [game/engine.js](game/engine.js) | Regras das fases, matriz de custos e algoritmos. |
| [game/app.js](game/app.js) e [game/piloto.js](game/piloto.js) | Tabuleiro, progressão, replay e comparação de rotas. |
| [planner/](planner/) | Editor no mapa, otimização, persistência e exportação. |
| [assets/](assets/) | Estilos da home e estilos compartilhados. |
| [tools/](tools/) | Utilitários para testar rivais e encontrar sementes de fases. |

## Como contribuir

1. Abra uma [issue](https://github.com/rafaelmtoscano/duelo-de-rotas/issues/new) para relatar um problema ou propor uma melhoria. Inclua a fase ou o modo de jogo e os passos para reproduzir.
2. Faça um fork, crie uma branch para a mudança e rode os testes.
3. Abra um pull request para a `main`. Explique o que mudou e como você testou. Se a mudança for visual, inclua uma captura.

Boas contribuições incluem melhorias de acessibilidade, explicações dos algoritmos e casos de teste para as regras de roteirização.

## Créditos e licença

O criador usa [Leaflet](https://leafletjs.com/) ([licença BSD de 2 cláusulas](planner/vendor/LEAFLET-LICENSE)), dados do [OpenStreetMap](https://www.openstreetmap.org/copyright) e, opcionalmente, o [OSRM](https://project-osrm.org/).

A licença do código próprio do projeto será definida posteriormente.
