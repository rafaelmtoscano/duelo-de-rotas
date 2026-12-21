// Mede quanto cada rival fica acima da melhor rota em mapas aleatórios. Uso: node tools/gaps.js
// Sai uma tabela pronta para o kit do professor: média e pior caso, por número de paradas.
const D = require('../game/engine.js');
const rivais = { Ligeiro: (M) => D.guloso(M), Arquiteto: (M) => D.insercao(M), Revisor: (M) => D.doisOpt(M, D.guloso(M)),
  Lapidador: (M) => D.ajustar(M, D.guloso(M)), Veterano: (M, s) => D.veterano(M, null, s).rota };
const linhas = [];
for (const n of [6, 9, 12]) {
  const soma = {}, pior = {}, iguais = {}, R = D.rng(n * 31), N = n === 12 ? 120 : 300;
  for (let k = 0; k < N; k++) {
    const pts = Array.from({ length: n + 1 }, (_, i) => ['p' + i, -20 + R() * 4, -48 + R() * 4]), M = D.matriz(pts), otimo = D.comprimento(M, D.exato(M));
    for (const [nome, f] of Object.entries(rivais)) {
      const g = D.comprimento(M, f(M, k + 1)) / otimo - 1;
      soma[nome] = (soma[nome] || 0) + g; pior[nome] = Math.max(pior[nome] || 0, g); iguais[nome] = (iguais[nome] || 0) + (g < 1e-9);
    }
  }
  for (const nome in rivais) linhas.push([n, nome, (soma[nome] / N * 100).toFixed(1) + '%', (pior[nome] * 100).toFixed(1) + '%', Math.round(iguais[nome] / N * 100) + '%']);
}
console.log('paradas  rival       média   pior    acha o ótimo');
for (const l of linhas) console.log(String(l[0]).padEnd(9) + l[1].padEnd(12) + l[2].padEnd(8) + l[3].padEnd(8) + l[4]);
