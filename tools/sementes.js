// Procura, para cada fase, a menor semente que serve à progressão. Uso: node tools/sementes.js
// Critérios: o rival erra o bastante para ser vencido (mais ainda na fase que abre cada mundo), mas chega
// dentro do prazo, e a regra da fase muda a melhor rota em relação à estrada livre.
const D = require('../game/engine.js');
const ALVO = { ligeiro: [.06, .35], arquiteto: [.03, .25], revisor: [.02, .15], lapidador: [.015, .10], veterano: [.011, .08], exato: [0, 0] };
console.log(D.FASES.map((f, i) => {
  const alvo = ALVO[f.rival], min = i % 3 === 0 && f.rival === 'ligeiro' ? .10 : alvo[0], max = Math.min(alvo[1], f.folga - .02);
  for (let seed = 1; seed < 4000; seed++) {
    const m = D.montar({ ...f, seed }), erro = m.rivalKm / m.melhorKm - 1;
    const muda = !Object.keys(f.o).length || Math.abs(D.comprimento(m.K, m.melhorRota) - D.comprimento(m.K, D.exato(m.K))) > 1;
    if (muda && (f.rival === 'exato' || (erro >= min && erro <= max))) return seed;
  }
  return 'nenhuma';
}).join(', '));
