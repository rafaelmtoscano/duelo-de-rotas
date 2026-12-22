/* Duelo de Rotas: regras do jogo, sem DOM. Roda no navegador (window.Duelo) e no Node (require). */
(function (root) {
  'use strict';

  // ---------- geografia ----------
  const FATOR = 1.25; // linha reta x 1,25 aproxima a distância por estrada
  function km(a, b) {
    const r = Math.PI / 180, dl = (b[1] - a[1]) * r, dn = (b[2] - a[2]) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dn / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h)) * FATOR;
  }
  const matriz = pts => pts.map(a => pts.map(b => km(a, b)));
  // rota t = ordem das paradas (índices 1..n); sai da base (0) e volta a ela
  const comprimento = (D, t) => t.reduce((s, c, i) => s + D[i ? t[i - 1] : 0][c], 0) + (t.length ? D[t[t.length - 1]][0] : 0);

  // ---------- os três rivais ----------
  // entrega urgente: a cidade u.i precisa estar entre as u.ate primeiras paradas
  const valida = (t, u) => !u || (t.indexOf(u.i) >= 0 ? t.indexOf(u.i) < u.ate : t.length < u.ate);
  function explicarGuloso(D, u) {
    const t = [], passos = [], resta = new Set(D.keys()); resta.delete(0); let de = 0;
    while (resta.size) {
      const candidatos = [...resta].map(i => ({ i, custo: D[de][i] })).sort((a, b) => a.custo - b.custo || a.i - b.i);
      const forcar = u && resta.has(u.i) && t.length === u.ate - 1;
      const para = forcar ? u.i : candidatos[0].i;
      t.push(para);
      passos.push({ de, para, t: [...t], candidatos, motivo: forcar ? 'urgencia' : 'menor-tempo' });
      resta.delete(para); de = para;
    }
    return passos;
  }
  const guloso = (D, u) => explicarGuloso(D, u).map(p => p.para);
  // urgência numa rota ainda incompleta: se a cidade urgente já entrou, ela precisa estar entre as u.ate primeiras
  const validaParcial = (t, u) => !u || t.indexOf(u.i) < 0 || t.indexOf(u.i) < u.ate;
  // Inserção mais barata (Arquiteto): começa pela urgente, se houver, e a cada passo põe a cidade que menos
  // acrescenta à viagem, no ponto da rota em que ela acrescenta menos. Olha a rota inteira, não só o próximo trecho.
  function explicarInsercao(D, u) {
    const t = u ? [u.i] : [], passos = [], resta = new Set(D.keys()); resta.delete(0); if (u) resta.delete(u.i);
    if (u) passos.push({ para: u.i, entre: [0, 0], t: [...t], custo: D[0][u.i] + D[u.i][0], candidatos: [], motivo: 'urgencia' });
    while (resta.size) {
      const melhores = [...resta].map(c => {
        let b = null;
        for (let p = 0; p <= t.length; p++) {
          const a = p ? t[p - 1] : 0, z = p < t.length ? t[p] : 0, custo = D[a][c] + D[c][z] - D[a][z], nt = [...t.slice(0, p), c, ...t.slice(p)];
          if (validaParcial(nt, u) && (!b || custo < b.custo - 1e-9)) b = { i: c, custo, p, entre: [a, z] };
        }
        return b;
      }).filter(Boolean).sort((a, b) => a.custo - b.custo || a.i - b.i);
      const m = melhores[0]; t.splice(m.p, 0, m.i); resta.delete(m.i);
      passos.push({ para: m.i, entre: m.entre, t: [...t], custo: m.custo, candidatos: melhores.map(x => ({ i: x.i, custo: x.custo })), motivo: 'menor-acrescimo' });
    }
    return passos;
  }
  const insercao = (D, u) => explicarInsercao(D, u).at(-1)?.t || [];
  // movimentos de busca local sobre a rota t: inverter um trecho (2-opt) e mover um bloco de 1 a 3 paradas (Or-opt)
  function* inversoes(t) {
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++)
      yield { t: [...t.slice(0, i), ...t.slice(i, j + 1).reverse(), ...t.slice(j + 1)], tipo: 'inverter', troca: [[i ? t[i - 1] : 0, t[i]], [t[j], t[j + 1] || 0]] };
  }
  function* blocos(t) {
    for (let L = 1; L <= 3; L++) for (let i = 0; i + L <= t.length; i++) {
      const bloco = t.slice(i, i + L), resto = [...t.slice(0, i), ...t.slice(i + L)];
      for (let p = 0; p <= resto.length; p++) if (p !== i)
        yield { t: [...resto.slice(0, p), ...bloco, ...resto.slice(p)], tipo: 'mover', bloco, troca: [[i ? t[i - 1] : 0, t[i]], [t[i + L - 1], t[i + L] || 0]] };
    }
  }
  // Recalcula a rota inteira a cada movimento: inverter um trecho também inverte suas ruas internas.
  // Aplica sempre a maior melhoria disponível e para num ótimo local.
  function buscaLocal(D, t, passos, u, movimentos) {
    let atual = [...t];
    for (;;) {
      const custo = comprimento(D, atual); let best = null;
      for (const gera of movimentos) for (const m of gera(atual)) {
        const ganho = custo - comprimento(D, m.t);
        if (ganho > 1e-6 && (!best || ganho > best.ganho) && valida(m.t, u)) best = { ...m, ganho };
      }
      if (!best) return atual;
      atual = best.t; if (passos) passos.push(best);
    }
  }
  const doisOpt = (D, t, passos, u) => buscaLocal(D, t, passos, u, [inversoes]); // Revisor
  const ajustar = (D, t, passos, u) => buscaLocal(D, t, passos, u, [inversoes, blocos]); // Lapidador
  // Têmpera simulada (Veterano), com limite de tentativas como nos roteirizadores comerciais: no começo aceita
  // mudanças que pioram a rota, para sair de becos; com o tempo só aceita melhoras. Semente fixa: o mesmo mapa dá a mesma rota.
  function veterano(D, u, seed, tentativas) {
    const r = rng(seed), n = D.length - 1; let atual = insercao(D, u), c = comprimento(D, atual), best = atual, cb = c, piores = 0;
    const medio = c / (n + 1), N = tentativas || 400 * n, T0 = medio * .5;
    for (let k = 0; k < N && n > 2; k++) {
      const T = T0 * Math.pow(.002, k / N), i = Math.floor(r() * n), j = Math.floor(r() * n); if (i === j) continue;
      const a = Math.min(i, j), b = Math.max(i, j);
      const nt = r() < .5 ? [...atual.slice(0, a), ...atual.slice(a, b + 1).reverse(), ...atual.slice(b + 1)]
        : (x => { const resto = atual.filter((_, q) => q !== i); return [...resto.slice(0, j), x, ...resto.slice(j)]; })(atual[i]);
      if (!valida(nt, u)) continue;
      const nc = comprimento(D, nt), d = nc - c;
      if (d < 0 || r() < Math.exp(-d / T)) { if (d > 0) piores++; atual = nt; c = nc; if (c < cb - 1e-9) { best = atual; cb = c; } }
    }
    return { rota: ajustar(D, best, null, u), tentativas: N, piores }; // termina com o polimento do Lapidador
  }
  // Held-Karp: ótimo para a matriz fornecida. O(n² 2^n) tempo, O(n 2^n) memória.
  // Também resolve ida, destino fixo e a melhor continuação de um prefixo já escolhido.
  function otimizar(D, { retorno = true, destino = null, prefixo = [], urgente = null } = {}) {
    const n = D.length, k = n - 1;
    if (!n || D.some(l => !Array.isArray(l) || l.length !== n || l.some(v => typeof v !== 'number' || Number.isNaN(v) || v < 0))) throw new Error('Matriz de custos inválida.');
    if (k > 16) throw new Error('O cálculo exato aceita até 16 paradas.');
    const indice = i => Number.isInteger(i) && i > 0 && i < n;
    if (!Array.isArray(prefixo) || new Set(prefixo).size !== prefixo.length || !prefixo.every(indice)) throw new Error('Prefixo inválido.');
    if (destino !== null && (!indice(destino) || retorno)) throw new Error('Destino fixo requer uma rota de ida válida.');
    if (urgente && (!indice(urgente.i) || !Number.isInteger(urgente.ate) || urgente.ate < 1 || !valida(prefixo, urgente))) throw new Error('A entrega urgente não pode ser atendida com esse prefixo.');
    if (destino !== null && prefixo.includes(destino) && (prefixo.length !== k || prefixo.at(-1) !== destino)) throw new Error('O destino precisa ser a última parada.');
    const custoPrefixo = prefixo.reduce((v, c, i) => v + D[i ? prefixo[i - 1] : 0][c], 0);
    const restantes = Array.from({ length: k }, (_, i) => i + 1).filter(i => !prefixo.includes(i));
    const r = restantes.length, inicio = prefixo.at(-1) || 0;
    if (!r) {
      const custo = custoPrefixo + (retorno && k ? D[inicio][0] : 0);
      if (!Number.isFinite(custo)) throw new Error('Não existe uma rota viável.');
      return { rota: [...prefixo], custo, otimo: true };
    }
    const F = 1 << r, dp = new Float64Array(F * r).fill(Infinity), pai = new Int8Array(F * r).fill(-1);
    const counts = new Uint8Array(F); for (let m = 1; m < F; m++) counts[m] = counts[m >> 1] + (m & 1);
    const ui = urgente ? restantes.indexOf(urgente.i) : -1;
    const permitido = (m, j) => {
      const pos = prefixo.length + counts[m] + 1;
      return !(destino === restantes[j] && pos < k) && !(ui >= 0 && !(m >> ui & 1) && j !== ui && pos >= urgente.ate);
    };
    for (let j = 0; j < r; j++) if (permitido(0, j)) dp[(1 << j) * r + j] = custoPrefixo + D[inicio][restantes[j]];
    for (let m = 1; m < F; m++) for (let j = 0; j < r; j++) {
      const v = dp[m * r + j]; if (!Number.isFinite(v)) continue;
      for (let x = 0; x < r; x++) if (!(m >> x & 1) && permitido(m, x)) {
        const idx = (m | 1 << x) * r + x, w = v + D[restantes[j]][restantes[x]];
        if (w < dp[idx]) { dp[idx] = w; pai[idx] = j; }
      }
    }
    let m = F - 1, j = -1, custo = Infinity;
    for (let x = 0; x < r; x++) {
      const w = dp[m * r + x] + (retorno ? D[restantes[x]][0] : 0);
      if (w < custo) { custo = w; j = x; }
    }
    if (j < 0) throw new Error('Não existe uma rota viável.');
    const t = []; while (m) { t.unshift(restantes[j]); const prev = pai[m * r + j]; m ^= 1 << j; j = prev; }
    return { rota: [...prefixo, ...t], custo, otimo: true };
  }
  const exato = (D, urgente) => otimizar(D, { urgente }).rota;

  // ---------- sorteio com semente ----------
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function sortear(lista, n, seed) { const r = rng(seed), p = [...lista]; for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, n); }
  const hashData = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  // ---------- regiões: [nome, lat, lon]; a primeira cidade é a base ----------
  const REGIOES = {
    sp: { nome: 'Interior paulista', cidades: [['Campinas', -22.91, -47.06], ['São Paulo', -23.55, -46.63], ['Santos', -23.96, -46.33], ['Sorocaba', -23.5, -47.46], ['Ribeirão Preto', -21.18, -47.81], ['Bauru', -22.31, -49.06], ['S. J. do Rio Preto', -20.82, -49.38], ['Presidente Prudente', -22.13, -51.39], ['Araçatuba', -21.21, -50.43], ['Marília', -22.21, -49.95], ['S. J. dos Campos', -23.18, -45.89], ['Franca', -20.54, -47.4], ['Piracicaba', -22.73, -47.65], ['Araraquara', -21.79, -48.18], ['Barretos', -20.56, -48.57], ['Botucatu', -22.89, -48.44], ['Registro', -24.49, -47.84]] },
    sul: { nome: 'Sul', cidades: [['Curitiba', -25.43, -49.27], ['Londrina', -23.31, -51.16], ['Maringá', -23.42, -51.94], ['Cascavel', -24.96, -53.46], ['Foz do Iguaçu', -25.55, -54.59], ['Ponta Grossa', -25.09, -50.16], ['Guarapuava', -25.39, -51.46], ['Joinville', -26.3, -48.85], ['Florianópolis', -27.6, -48.55], ['Blumenau', -26.92, -49.07], ['Chapecó', -27.1, -52.62], ['Lages', -27.82, -50.33], ['Criciúma', -28.68, -49.37], ['Porto Alegre', -30.03, -51.23], ['Caxias do Sul', -29.17, -51.18], ['Passo Fundo', -28.26, -52.41], ['Santa Maria', -29.68, -53.81], ['Pelotas', -31.77, -52.34]] },
    mg: { nome: 'Minas Gerais', cidades: [['Belo Horizonte', -19.92, -43.94], ['Uberlândia', -18.92, -48.28], ['Uberaba', -19.75, -47.93], ['Juiz de Fora', -21.76, -43.35], ['Montes Claros', -16.73, -43.86], ['Gov. Valadares', -18.85, -41.95], ['Ipatinga', -19.47, -42.54], ['Divinópolis', -20.14, -44.88], ['Varginha', -21.55, -45.43], ['Poços de Caldas', -21.79, -46.56], ['Patos de Minas', -18.58, -46.52], ['Teófilo Otoni', -17.86, -41.51], ['Diamantina', -18.24, -43.6], ['Barbacena', -21.23, -43.77], ['Sete Lagoas', -19.47, -44.25], ['Pouso Alegre', -22.23, -45.94], ['Ouro Preto', -20.39, -43.5]] },
    ne: { nome: 'Nordeste', cidades: [['Recife', -8.05, -34.88], ['Salvador', -12.97, -38.5], ['Fortaleza', -3.73, -38.53], ['Natal', -5.79, -35.21], ['João Pessoa', -7.12, -34.86], ['Maceió', -9.67, -35.74], ['Aracaju', -10.91, -37.07], ['Teresina', -5.09, -42.8], ['São Luís', -2.53, -44.3], ['Campina Grande', -7.23, -35.88], ['Caruaru', -8.28, -35.97], ['Petrolina', -9.39, -40.5], ['Juazeiro do Norte', -7.21, -39.32], ['Mossoró', -5.19, -37.34], ['Feira de Santana', -12.27, -38.97], ['Vitória da Conquista', -14.86, -40.84], ['Sobral', -3.69, -40.35], ['Imperatriz', -5.53, -47.48]] },
    co: { nome: 'Centro-Oeste', cidades: [['Goiânia', -16.69, -49.25], ['Brasília', -15.79, -47.88], ['Cuiabá', -15.6, -56.1], ['Campo Grande', -20.44, -54.65], ['Rondonópolis', -16.47, -54.64], ['Sinop', -11.86, -55.51], ['Sorriso', -12.55, -55.72], ['Dourados', -22.22, -54.81], ['Três Lagoas', -20.79, -51.7], ['Rio Verde', -17.8, -50.92], ['Jataí', -17.88, -51.72], ['Anápolis', -16.33, -48.95], ['Catalão', -18.17, -47.94], ['Barra do Garças', -15.89, -52.26], ['Corumbá', -19.01, -57.65], ['Palmas', -10.18, -48.33], ['Itumbiara', -18.42, -49.22]] },
  };
  // do mais simples ao que prova o ótimo: construção, busca local, metaheurística e método exato
  const RIVAIS = {
    ligeiro: { nome: 'Ligeiro', fala: 'Vai sempre para a cidade mais rápida a partir de onde está.', tecnica: 'vizinho mais próximo' },
    arquiteto: { nome: 'Arquiteto', fala: 'Monta a rota inteira, inserindo cada cidade onde ela acrescenta menos tempo.', tecnica: 'inserção mais barata' },
    revisor: { nome: 'Revisor', fala: 'Parte da rota do Ligeiro e inverte trechos até não achar mais ganho.', tecnica: '2-opt' },
    lapidador: { nome: 'Lapidador', fala: 'Inverte trechos e também muda blocos de até 3 paradas de lugar.', tecnica: '2-opt e Or-opt' },
    veterano: { nome: 'Veterano', fala: 'Arrisca pioras no começo para fugir de becos, como os roteirizadores comerciais.', tecnica: 'têmpera simulada' },
    exato: { nome: 'Exato', fala: 'Prova qual é a melhor rota. Contra ele, empatar é vencer.', tecnica: 'Held-Karp' },
  };

  // ---------- mundos: cada um acrescenta um tipo de estrada ----------
  const VEL = 70; // km/h em estrada livre; o custo de cada trecho é o tempo de viagem
  const MUNDOS = [ // o: a versão cheia do mundo, usada no desafio do dia
    { nome: 'Estrada livre', fala: 'Só a distância conta.', o: {} },
    { nome: 'Rodovias', fala: 'Os trechos de rodovia levam quase metade do tempo.', o: { rodovias: 3 } },
    { nome: 'Serra', fala: 'Cruzar a serra é lento. Às vezes vale dar a volta.', o: { serra: 1, rodovias: 1 } },
    { nome: 'Trânsito', fala: 'Uma cidade está travada. Passar por perto dela custa caro.', o: { transito: 1, rodovias: 1 } },
    { nome: 'Entrega urgente', fala: 'Uma parada tem hora e precisa vir entre as primeiras.', o: { urgente: 1, transito: 1 } },
    { nome: 'Rota completa', fala: 'Rodovia, serra, trânsito e urgência na mesma viagem.', o: { rodovias: 2, serra: 1, transito: 1, urgente: 1 } },
  ];
  // Progressão. Cada mundo abre com uma fase curta que traz só a regra nova, contra o Guloso e com prazo folgado.
  // Dali em diante sobem as paradas, as regras se somam, o rival melhora e a folga do prazo encolhe (30% -> 8%).
  // As sementes saem de tools/sementes.js: o rival precisa ser vencível e a regra nova precisa mudar a melhor rota.
  const F3 = (mundo, regiao, paradas, rival, folga, o, seed) => ({ mundo, regiao, paradas, rival, folga, o, seed });
  const TUDO = { rodovias: 2, serra: 1, transito: 1, urgente: 1 };
  // Cada mundo abre contra o Ligeiro; os rivais sobem na ordem de força medida em tools/gaps.js
  // (Ligeiro, Arquiteto, Revisor, Lapidador, Veterano, Exato). As sementes saem de tools/sementes.js.
  const FASES = [
    F3(0, 'sp', 4, 'ligeiro', .30, {}, 4), F3(0, 'sul', 5, 'ligeiro', .25, {}, 2), F3(0, 'mg', 6, 'arquiteto', .22, {}, 4),
    F3(1, 'ne', 4, 'ligeiro', .22, { rodovias: 1 }, 1), F3(1, 'co', 6, 'arquiteto', .20, { rodovias: 2 }, 6), F3(1, 'sp', 7, 'revisor', .18, { rodovias: 3 }, 35),
    F3(2, 'sul', 5, 'ligeiro', .20, { serra: 1 }, 47), F3(2, 'mg', 6, 'arquiteto', .17, { serra: 1, rodovias: 1 }, 4), F3(2, 'ne', 8, 'revisor', .15, { serra: 1, rodovias: 1 }, 20),
    F3(3, 'co', 5, 'ligeiro', .18, { transito: 1 }, 300), F3(3, 'sp', 7, 'revisor', .15, { transito: 1, rodovias: 1 }, 8), F3(3, 'sul', 8, 'lapidador', .14, { transito: 1, serra: 1 }, 161),
    F3(4, 'mg', 5, 'ligeiro', .18, { urgente: 1 }, 17), F3(4, 'ne', 7, 'lapidador', .14, { urgente: 1, transito: 1 }, 6), F3(4, 'co', 9, 'exato', .12, { urgente: 1, serra: 1, rodovias: 1 }, 1),
    F3(5, 'sp', 8, 'lapidador', .12, TUDO, 4), F3(5, 'sul', 10, 'veterano', .10, TUDO, 6), F3(5, 'ne', 12, 'exato', .08, TUDO, 1),
  ];
  const FOLGA = .10; // folga do prazo no desafio do dia

  // fração do segmento a-b que passa dentro do círculo (c, r)
  function dentro(a, b, c, r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c[0], fy = a[1] - c[1], A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), disc = B * B - 4 * A * (fx * fx + fy * fy - r * r);
    if (!A || disc <= 0) return 0; const q = Math.sqrt(disc); return Math.max(0, Math.min(1, (-B + q) / (2 * A)) - Math.max(0, (-B - q) / (2 * A)));
  }
  function montar({ mundo = 0, regiao, paradas, rival, seed, folga = FOLGA, o = MUNDOS[mundo].o }) {
    const R = REGIOES[regiao], pts = [R.cidades[0], ...sortear(R.cidades.slice(1), paradas, seed)], n = pts.length, K = matriz(pts), r = rng(seed * 7919 + mundo * 101 + 13);
    const cs = Math.cos(pts.reduce((s, p) => s + p[1], 0) / n * Math.PI / 180), E = 111.2 * FATOR, XY = pts.map(p => [p[2] * cs * E, p[1] * E]);
    const diag = Math.max(...K.map(l => Math.max(...l))), zonas = [], rodovias = [];
    if (o.serra) { // no caminho entre a base e a cidade mais distante
      const longe = K[0].indexOf(Math.max(...K[0])), t = .35 + r() * .3, x = XY[0][0] + (XY[longe][0] - XY[0][0]) * t, y = XY[0][1] + (XY[longe][1] - XY[0][1]) * t;
      zonas.push({ tipo: 'serra', nome: 'Serra', f: 1.9, x, y, raio: diag * .17, lat: y / E, lon: x / cs / E });
    }
    if (o.transito) { const c = 1 + Math.floor(r() * paradas); zonas.push({ tipo: 'transito', nome: 'Trânsito', f: 2.6, x: XY[c][0], y: XY[c][1], raio: diag * .13, lat: pts[c][1], lon: pts[c][2], cidade: c }); }
    for (let k = 0; k < 60 && rodovias.length < (o.rodovias || 0); k++) {
      const i = Math.floor(r() * n), j = Math.floor(r() * n);
      if (i < j && K[i][j] > diag * .22 && K[i][j] < diag * .7 && !rodovias.some(p => p[0] === i && p[1] === j)) rodovias.push([i, j]);
    }
    const rod = (i, j) => rodovias.some(p => (p[0] === i && p[1] === j) || (p[0] === j && p[1] === i));
    // custo = tempo, em km de estrada livre: rodovia rende mais, serra e trânsito rendem menos
    const trechosTerra = K.map(linha => linha.map(() => []));
    const D = K.map((linha, i) => linha.map((distancia, j) => {
      if (rod(i, j)) {
        trechosTerra[i][j].push('rodovia');
        return distancia * .55;
      }
      let acrescimo = 0;
      for (const zona of zonas) {
        const fracao = dentro(XY[i], XY[j], [zona.x, zona.y], zona.raio);
        if (fracao > 0) trechosTerra[i][j].push(zona.tipo);
        acrescimo += fracao * (zona.f - 1);
      }
      return distancia * (1 + acrescimo);
    }));
    let urgente = null;
    if (o.urgente) { const c = pts.map((_, i) => i).slice(1).sort((a, b) => D[0][b] - D[0][a]); urgente = { i: c[Math.floor(r() * Math.ceil(c.length / 2))], ate: paradas > 8 ? 3 : 2 }; }
    const g = guloso(D, urgente), e = exato(D, urgente), passos = [];
    let vet = null;
    const rota = rival === 'ligeiro' ? g : rival === 'arquiteto' ? insercao(D, urgente) : rival === 'revisor' ? doisOpt(D, g, passos, urgente)
      : rival === 'lapidador' ? ajustar(D, g, passos, urgente) : rival === 'veterano' ? (vet = veterano(D, urgente, seed)).rota : e, melhorKm = comprimento(D, e);
    return { mundo, mundoNome: MUNDOS[mundo].nome, mundoFala: MUNDOS[mundo].fala, regiao, regiaoNome: R.nome, paradas, rival, rivalNome: RIVAIS[rival].nome, rivalFala: RIVAIS[rival].fala,
      pts, D, K, zonas, rodovias, trechosTerra, urgente, rivalRota: rota, rivalKm: comprimento(D, rota), melhorRota: e, melhorKm, folga, tanque: melhorKm * (1 + folga),
      gulosoRota: g, gulosoKm: comprimento(D, g), passos, vet };
  }
  const fase = i => Object.assign(montar(FASES[i]), { id: String(i + 1), titulo: 'Fase ' + (i + 1) });
  // o desafio do dia é igual para todo mundo: a data vira a semente, o dia da semana escolhe o mundo
  function diario(data) {
    const h = hashData(data), regs = Object.keys(REGIOES);
    return Object.assign(montar({ mundo: h % MUNDOS.length, regiao: regs[(h >>> 3) % regs.length], paradas: 10, rival: 'lapidador', seed: h % 100000 }), { id: 'dia-' + data, titulo: 'Desafio do dia', data });
  }
  const noPrazo = (seu, f, t) => t.length === f.paradas && new Set(t).size === f.paradas && t.every(i => Number.isInteger(i) && i > 0 && i < f.D.length) && seu <= f.tanque + 1e-6 && valida(t, f.urgente);
  // 3 selos: a melhor rota; 2: até 4% acima; 1: chegou no prazo; 0: estourou o prazo ou atrasou a urgente
  function estrelas(seu, f, t) { const g = seu / f.melhorKm - 1; return !noPrazo(seu, f, t) ? 0 : g <= 0.005 ? 3 : g <= 0.04 ? 2 : 1; }
  const venceu = (seu, f, t) => noPrazo(seu, f, t) && seu <= f.rivalKm + 0.5;
  const horas = c => c / VEL;

  // ---------- análise pós-corrida ----------
  const arestas = t => { const c = [0, ...t, 0], s = []; for (let i = 1; i < c.length; i++) s.push(c[i - 1] < c[i] ? [c[i - 1], c[i]] : [c[i], c[i - 1]]); return s; };
  // trechos que só uma das duas rotas usa
  function diferenca(t, m) { const k = e => e[0] + '-' + e[1], A = arestas(t), B = arestas(m), sa = new Set(A.map(k)), sb = new Set(B.map(k)); return { meus: A.filter(e => !sb.has(k(e))), dela: B.filter(e => !sa.has(k(e))) }; }
  // quanto tempo a rota perdeu em serra e trânsito e quanto ganhou em rodovia
  function terreno(f, t) { const c = [0, ...t, 0]; let lento = 0, rapido = 0; for (let i = 1; i < c.length; i++) { const d = f.D[c[i - 1]][c[i]] - f.K[c[i - 1]][c[i]]; if (d > 0) lento += d; else rapido -= d; } return { lento, rapido }; }
  // a troca única que mais encurta a rota: inverter um trecho (2-opt) ou mover uma parada. null = ótimo local
  function melhorTroca(D, t, u) {
    const c = [0, ...t], m = c.length; let best = null;
    const tenta = (nt, ganho, mov) => { ganho = comprimento(D, t) - comprimento(D, nt); if (ganho > 1e-6 && (!best || ganho > best.ganho) && valida(nt, u)) best = Object.assign({ t: nt, ganho }, mov); };
    for (let i = 1; i < m; i++) for (let j = i + 1; j < m; j++) {
      const a = c[i - 1], b = c[i], p = c[j], q = c[(j + 1) % m];
      tenta([...c.slice(1, i), ...c.slice(i, j + 1).reverse(), ...c.slice(j + 1)], D[a][b] + D[p][q] - D[a][p] - D[b][q], { tipo: 'inverter', de: b, ate: p, sai: [[a, b], [p, q]], entra: [[a, p], [b, q]] });
    }
    for (let i = 1; i < m; i++) {
      const x = c[i], pr = c[i - 1], nx = c[(i + 1) % m], r = [...c.slice(0, i), ...c.slice(i + 1)]; // o ciclo sem x
      for (let j = 0; j < r.length; j++) {
        const a = r[j], b = r[(j + 1) % r.length]; if (a === pr && b === nx) continue;
        tenta([...r.slice(1, j + 1), x, ...r.slice(j + 1)], D[pr][x] + D[x][nx] + D[a][b] - D[pr][nx] - D[a][x] - D[x][b], { tipo: 'mover', cidade: x, entre: [a, b], sai: [[pr, x], [x, nx], [a, b]], entra: [[pr, nx], [a, x], [x, b]] });
      }
    }
    return best;
  }

  function diagnosticar(f, t) {
    const custo = comprimento(f.D, t), ok = noPrazo(custo, f, t);
    let fix = melhorTroca(f.D, t, f.urgente);
    if (f.urgente && !valida(t, f.urgente)) {
      const restantes = t.filter(i => i !== f.urgente.i); let melhor = null;
      for (let pos = 0; pos < f.urgente.ate; pos++) {
        const nt = [...restantes.slice(0, pos), f.urgente.i, ...restantes.slice(pos)], v = comprimento(f.D, nt);
        if (!melhor || v < melhor.custo) melhor = { t: nt, custo: v };
      }
      const dif = diferenca(t, melhor.t);
      fix = { tipo: 'urgencia', cidade: f.urgente.i, t: melhor.t, ganho: custo - melhor.custo, sai: dif.meus, entra: dif.dela };
    }
    return { naMelhor: ok && custo <= f.melhorKm * 1.005, fix, dif: diferenca(t, f.melhorRota) };
  }

  const Duelo = { km, matriz, comprimento, guloso, explicarGuloso, insercao, explicarInsercao, doisOpt, ajustar, veterano, exato, otimizar, valida, rng, sortear, REGIOES, RIVAIS, MUNDOS, FASES, FOLGA, VEL, montar, fase, diario, estrelas, venceu, noPrazo, horas, diferenca, terreno, melhorTroca, diagnosticar };
  root.Duelo = Duelo;
  if (typeof module !== 'undefined' && module.exports) module.exports = Duelo;
})(typeof globalThis !== 'undefined' ? globalThis : this);
