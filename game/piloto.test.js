const assert = require('node:assert/strict');
const D = require('./engine.js');
const { primeiraDiferenca, simularEscolha, comporRota, resultado } = require('./piloto.js');
const fase = D.fase(0);
const jogador = [4, 3, 2, 1];
const minutos = custo => Math.round(D.horas(custo) * 60);

assert.equal(primeiraDiferenca(jogador, fase.rivalRota), 1);
assert.equal(primeiraDiferenca(fase.rivalRota, fase.rivalRota), 0);
const simulacao = simularEscolha(D, fase, [4], 2);
assert.equal(minutos(simulacao.custo), 1024);
assert.deepEqual(simulacao.rota.slice(0, 2), [4, 2]);
assert.equal(simularEscolha(D, { ...fase, urgente: { i: 1, ate: 2 } }, [4], 2), null);
const desenho = comporRota(fase.D, jogador);
assert.deepEqual(desenho.map(p => p.cidade), [0, 4, 3, 2, 1, 0]);
assert.equal(desenho[0].fracao, 0);
assert.equal(desenho.at(-1).fracao, 1);
assert(desenho.every((p, i) => !i || p.fracao > desenho[i - 1].fracao));
assert.deepEqual(resultado(965, 1081, 1254, true), { estado: 'vitoria', margem: 116 });
assert.equal(resultado(1081, 1081, 1254, true).estado, 'empate');
assert.equal(resultado(1200, 1081, 1254, true).estado, 'derrota');
assert.equal(resultado(1300, 1081, 1254, true).estado, 'prazo');
assert.equal(resultado(1300, 1081, 1254, false).estado, 'urgencia');
console.log('ok: divergência do replay, simulação, composição e estados de resultado');

const { efeitoTrecho, contornosSerra } = require('./piloto.js');
const serra = D.fase(6);
const pelotas = serra.pts.findIndex(([nome]) => nome === 'Pelotas');
assert.equal(minutos(efeitoTrecho(serra, 0, pelotas)), 251);
assert.equal(efeitoTrecho(fase, 0, 1), 0);
const curvas = contornosSerra(16);
assert(curvas.length >= 5 && curvas.every(curva => curva.length > 20));
assert(curvas.flat().every(([x, y]) => Math.hypot(x, y) <= 1));

const { criarTreino, faseLiberada } = require('./piloto.js');
const treino = criarTreino(D, 'caixeiro');
assert.equal(treino.paradas, 3);
assert.equal(treino.zonas.length, 0);
assert(treino.rivalKm > treino.melhorKm);
const treinoSerra = criarTreino(D, 'serra');
assert.equal(treinoSerra.zonas[0].tipo, 'serra');
assert.equal(treinoSerra.id, 'treino-serra');
assert.equal(criarTreino(D, 'fase-7'), null);
assert(faseLiberada(0, {}));
assert(!faseLiberada(6, {}));
assert(!faseLiberada(1, { 'treino-serra': 3 }));
assert(faseLiberada(1, { '1': 1 }));

const { registrarTempo } = require('./piloto.js');
const fora = registrarTempo(null, 120, false);
assert.equal(fora.melhor, null);
const marca = registrarTempo(fora, 150, true);
assert.deepEqual(registrarTempo(marca, 100, false), { ultimo: 100, melhor: 150 });
assert.equal(registrarTempo(marca, 140, true).melhor, 140);
assert.equal(registrarTempo(marca, 160, true).melhor, 150);

const { reordenar } = require('./piloto.js');
assert.deepEqual(reordenar(jogador,4,2), [3,2,4,1]);
assert.deepEqual(reordenar(jogador,1,3,true), [4,1,2,3]);
assert.deepEqual(reordenar(jogador,1,0), jogador);
assert.deepEqual(jogador,[4,3,2,1]);

const { decisaoChave } = require('./piloto.js');
assert.equal(decisaoChave(D,treino,treino.melhorRota),null);
const chave = decisaoChave(D,treino,treino.rivalRota);
assert(chave.perda > 0);
assert.equal(simularEscolha(D,treino,chave.prefixo,chave.sugestao).custo,chave.antes);
assert.equal(decisaoChave(D,{...fase,urgente:{i:1,ate:1}},jogador).perda,Infinity);

const { compararTrechos } = require('./piloto.js');
for (const f of [...D.FASES.map((_,i)=>D.fase(i)),treino,treinoSerra,D.diario('2026-12-21')]) {
  const trechos = compararTrechos(f.D,f.melhorRota,f.rivalRota);
  assert.equal(trechos.length,f.paradas+1);
  assert.equal(trechos.at(-1).jogador[1],0);
  assert.equal(trechos.at(-1).rival[1],0);
  assert(Math.abs(trechos.reduce((s,t)=>s+t.ganho,0)-(f.rivalKm-f.melhorKm)) < 1e-6);
  assert(compararTrechos(f.D,f.rivalRota,f.rivalRota).every(t=>t.ganho===0));
}
