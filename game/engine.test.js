// node game/engine.test.js  -> falha se a lógica do jogo quebrar
const assert = require('assert'), D = require('./engine.js');
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
D.FASES.forEach((def, i) => {
  const f = D.fase(i), ids = f.pts.slice(1).map((_, k) => k + 1), n = 'fase ' + (i + 1) + ': ';
  assert.strictEqual(new Set(f.melhorRota).size, f.paradas, n + 'a melhor rota visita cada parada uma vez');
  for (const t of [f.melhorRota, f.rivalRota, f.gulosoRota]) assert(D.valida(t, f.urgente), n + 'toda rota do jogo respeita a entrega urgente');
  assert(f.melhorKm <= f.rivalKm + 1e-6, n + 'ninguém ganha do Exato');
  if (f.paradas <= 8) assert(Math.abs(Math.min(...perms(ids).filter(t => D.valida(t, f.urgente)).map(t => D.comprimento(f.D, t))) - f.melhorKm) < 1e-6, n + 'Held-Karp bate com a força bruta');
  if (f.rival !== 'exato') assert(f.rivalKm > f.melhorKm * 1.01, n + 'o rival precisa ser vencível');
  if (Object.keys(def.o).length) assert(Math.abs(D.comprimento(f.K, f.melhorRota) - D.comprimento(f.K, D.exato(f.K))) > 1, n + 'o terreno muda a melhor rota');
  assert.strictEqual(D.estrelas(f.melhorKm, f, f.melhorRota), 3); assert.strictEqual(D.estrelas(f.tanque * 1.01, f, f.melhorRota), 0);
  assert(D.venceu(f.melhorKm, f, f.melhorRota) && !D.venceu(f.tanque * 1.01, f, f.melhorRota));
  // análise: cada troca rende exatamente o que promete, nunca passa da melhor rota e termina num ótimo local
  let t = f.gulosoRota, voltas = 0;
  for (let mv; (mv = D.melhorTroca(f.D, t, f.urgente)); t = mv.t) {
    assert(Math.abs(D.comprimento(f.D, t) - D.comprimento(f.D, mv.t) - mv.ganho) < 1e-6, n + 'o ganho da troca confere');
    assert(D.valida(mv.t, f.urgente) && new Set(mv.t).size === f.paradas && ++voltas < 200, n + 'a troca devolve uma rota válida');
  }
  assert(D.comprimento(f.D, t) >= f.melhorKm - 1e-6, n + 'troca nenhuma bate o Exato');
  assert.strictEqual(D.melhorTroca(f.D, f.melhorRota, f.urgente), null, n + 'a melhor rota não tem conserto');
  assert.strictEqual(D.diferenca(f.melhorRota, f.melhorRota).meus.length, 0);
  const te = D.terreno(f, f.rivalRota); assert(Math.abs(D.comprimento(f.K, f.rivalRota) + te.lento - te.rapido - f.rivalKm) < 1e-6, n + 'o tempo no terreno fecha a conta');
  if (f.urgente) { const tarde = [...f.melhorRota.filter(c => c !== f.urgente.i), f.urgente.i]; assert.strictEqual(D.estrelas(f.melhorKm, f, tarde), 0, n + 'atrasar a urgente zera os selos'); }
});
const a = D.diario('2026-11-11'), b = D.diario('2026-11-11'), c = D.diario('2026-11-12');
assert.deepStrictEqual(a.pts, b.pts, 'o desafio do dia é igual para todo mundo'); assert.notDeepStrictEqual(a.pts, c.pts);
// progressão em dente de serra: dentro de um mundo a folga do prazo só encolhe; cada mundo abre com um respiro,
// mas nunca mais folgado que a abertura do mundo anterior, na sua fase mais curta e contra o Ligeiro
D.FASES.forEach((f, i) => {
  if (i % 3) assert(f.folga <= D.FASES[i - 1].folga + 1e-9, 'a folga não cresce dentro do mundo, fase ' + (i + 1));
  else if (i) assert(f.folga <= D.FASES[i - 3].folga + 1e-9, 'a abertura do mundo ' + (i / 3 + 1) + ' não é mais folgada que a anterior');
  if (i % 3 === 0) assert((f.rival === 'ligeiro' || i === 15) && f.paradas <= D.FASES[i + 1].paradas && f.paradas <= D.FASES[i + 2].paradas, 'o mundo ' + (i / 3 + 1) + ' abre fácil');
});
console.log('ok: ' + D.FASES.length + ' fases em ' + D.MUNDOS.length + ' mundos e o desafio do dia conferidos');
