# Evolução do Duelo de Rotas — plano de implementação

> **For agentic workers:** usar superpowers:executing-plans, na sessão atual. O usuário delegou as escolhas e autorizou implementar em 11/11/2026.

**Goal:** tornar o jogo didático e oferecer um criador de roteiros exportáveis, com otimização confiável.

**Architecture:** manter HTML/CSS/JS estático. Motor puro compartilhado, campanha preservada, criador em página própria. Dados viários opcionais com matriz dirigida; sem conta, chave ou contratação.

**Tech Stack:** JavaScript, Canvas, Leaflet 1.9.4, dados OpenStreetMap e OSRM sob demanda.

**Spec:** pedido do usuário nesta conversa + decisões abaixo.

## Decisões e limites

- Criador com cidades do catálogo, clique no mapa e coordenadas livres; até 12 paradas além da origem.
- Otimização exata para esse limite; ida ou ida e volta. Em ida, destino final fixo opcional.
- Distâncias/tempos estimados identificados como tais. Cálculo viário depende da disponibilidade do OSRM e não inclui trânsito ao vivo.
- PNG com mapa esquemático e textos, TXT e JSON reimportável. Salvar localmente. Google Maps em partes compatíveis com celular; Waze por parada.
- Replay pausado por padrão, anterior/próximo/reproduzir, alternativas comparáveis e explicações verificáveis. Nenhuma narração inventada de IA.
- Dica considera o prefixo que o jogador já escolheu, sem exigir reiniciar a rota. Comparar desempenho e permitir editar a tentativa.
- Preservar identidade visual e campanha; nenhum deploy nesta tarefa.

## Review Focus

- Matrizes assimétricas: nenhuma troca pode piorar o custo anunciado.
- Importações inválidas, repetidas e acima do limite: erro legível, preservar rascunho.
- Requisição atrasada depois de editar pontos: descartar resposta obsoleta.
- Exportações: todas as paradas, origem/retorno e rótulos coerentes, inclusive nomes longos.
- Tela pequena e teclado: mapa utilizável, replay controlável, modais com foco contido.

### 1. Motor

Arquivos: game/engine.js, game/engine.test.js, game/routing.test.js.
Interface: otimizar(D, {retorno, destino, prefixo, urgente}) → {rota,custo,otimo}; explicarGuloso(D,u) → passos verificáveis.

- [ ] Criar testes de força bruta dirigida, prefixo, destino, urgência, validação de entrada e deltas 2-opt.
- [ ] Confirmar falha, implementar e passar a suíte completa.

### 2. Jogo didático

Arquivos: game/app.js, game/game.css, jogar.html.

- [ ] Replay manual com tempos das alternativas, motivo da urgência e limite da decisão local.
- [ ] Dica contextual, editar tentativa e textos precisos sobre ótimo, tolerância e terreno.
- [ ] Verificar UI no navegador, teclado e viewport móvel.

### 3. Criador e exportação

Arquivos: criar.html, planner/*, index.html.
Interfaces: modelo serializável validado; linksMaps(pts,rota,retorno); linksWaze; roteiroTexto.

- [ ] Testar validação, custos abertos/fechados, import/export e encadeamento dos links.
- [ ] Implementar editor, mapa, otimização, consulta viária e exportação.
- [ ] Verificar salvamento, reabertura, download PNG/TXT/JSON, falha de rede e ordem preservada.

### 4. Entrega

- [ ] Salvar análise com capturas e prioridades; atualizar README.
- [ ] Rodar todas as suítes, checks de sintaxe e revisão de código.
- [ ] Registrar evidências finais e limitações observadas.

Não há repositório Git nesta pasta, portanto não haverá commits.
