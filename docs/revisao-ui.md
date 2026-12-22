# Duelo de Rotas · Revisão de interface e experiência

A decisão central do jogo é a ordem das paradas. Cada tela deve ajudar a prever o custo de uma escolha, ver a consequência ou tentar de novo.

## O que mudou

| Momento | Dificuldade observada | Mudança |
| --- | --- | --- |
| Entrada | Era preciso avançar até o terceiro mundo para entender a serra. | A home permite escolher uma das cinco cidades e comparar tempos saindo de Curitiba. O relevo é esquemático e usa os custos do jogo. |
| Primeira volta | A campanha reúne várias regras. | O treino do caixeiro propõe uma volta com três cidades, sem relevo ou urgência. Mostra quanto faltou para o mínimo. |
| Planejamento | Uma linha cruzando a serra parecia ter o mesmo custo de um trecho livre. | A bandeira marca o multiplicador na área. A prévia do trecho e o último tempo mostram a diferença. |
| Desafio diário | Dez paradas competem por espaço no celular. | A lista desliza na horizontal. O mapa e o contador mostram a sequência. A ordem completa continua disponível. |
| Chegada | O diagrama circular parecia outra rota. | O tabuleiro conserva as posições geográficas. A linha contínua representa o jogador e a tracejada, o rival. O diagrama opcional mede a fração do tempo total de cada rota. |
| Nova tentativa | Recomeçar apagava decisões úteis. | “Ajustar rota” mantém as paradas quando há margem para melhorar. “Desfazer” remove a última. O replay permite testar alternativas nos passos do vizinho mais próximo. |
| Criador | Era difícil localizar a exportação. | Atalho no topo, saída quadrada, animação de reordenação e acesso a imagem, texto e navegação. Os tempos do jogo não são reutilizados como previsão de trânsito. |

## O que testar a seguir

1. **Revanche pessoal.** Mostrar a diferença para a tentativa anterior depois de editar a rota. Avaliar se mais jogadores completam uma segunda tentativa e se conseguem reduzir o tempo.
2. **Comparação de dois trechos.** No celular, testar uma prévia por toque prolongado que permita comparar antes de confirmar. Manter o toque simples para marcar e o teclado como alternativa. Observar se caem os desfazimentos imediatos.
3. **Desafio semanal.** Usar uma única regra por semana e permitir compartilhar o mesmo tabuleiro. Observar quantas pessoas voltam para resolver a próxima edição.

São hipóteses para testes com jogadores. A revisão cobre a interface e os fluxos, sem coleta de dados de uso.
