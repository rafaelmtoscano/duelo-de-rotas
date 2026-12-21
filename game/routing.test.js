const assert = require('node:assert/strict');
const E = require('./engine.js');
assert.equal(typeof E.otimizar, 'function', 'o motor deve otimizar rotas abertas, dirigidas e com prefixo');
const perms = a => a.length < 2 ? [a] : a.flatMap((v,i)=>perms(a.filter((_,j)=>i!==j)).map(p=>[v,...p]));
const custo = (M,t,r=true) => t.reduce((s,c,i)=>s+M[i?t[i-1]:0][c],0)+(r&&t.length?M[t.at(-1)][0]:0);
for(let seed=1;seed<=35;seed++) {
  const rnd=E.rng(seed), n=6, M=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:1+Math.floor(rnd()*100)));
  for(const opts of [{},{retorno:false},{retorno:false,destino:3},{prefixo:[2,4]},{urgente:{i:4,ate:2}},{prefixo:[2],urgente:{i:4,ate:2},retorno:false}]) {
    const all=perms([1,2,3,4,5]).filter(t=>(opts.prefixo||[]).every((c,i)=>t[i]===c)&&(!opts.destino||t.at(-1)===opts.destino)&&E.valida(t,opts.urgente));
    const expected=Math.min(...all.map(t=>custo(M,t,opts.retorno!==false))), got=E.otimizar(M,opts);
    assert(Math.abs(got.custo-expected)<1e-8, 'Held-Karp dirigido bate força bruta seed '+seed);
    assert.equal(got.custo,custo(M,got.rota,opts.retorno!==false));
  }
  const start=E.guloso(M), change=E.melhorTroca(M,start);
  if(change) assert(Math.abs(change.ganho-(custo(M,start)-custo(M,change.t)))<1e-8,'ganho 2-opt inclui os arcos invertidos');
  assert(custo(M,E.doisOpt(M,start))<=custo(M,start),'2-opt dirigido nunca piora');
}
assert.deepEqual(E.otimizar([[0]]).rota,[]);
assert.throws(()=>E.otimizar([[0,2],[3,0]],{prefixo:[1,1]}),/prefixo/i);
assert.throws(()=>E.otimizar([[0,NaN],[3,0]]),/matriz/i);
assert.throws(()=>E.otimizar([[0,Infinity],[Infinity,0]]),/viável/i);
assert.throws(()=>E.otimizar([[0,1],[1,0]],{urgente:{i:1,ate:0}}),/urg/i);
assert.throws(()=>E.otimizar(Array.from({length:18},()=>Array(18).fill(0))),/16/);
assert.throws(()=>E.otimizar([[0,1,2],[1,0,2],[1,2,0]],{prefixo:[2],urgente:{i:1,ate:1}}),/urg/i);
const M=[[0,1,3,8],[1,0,4,2],[3,4,0,2],[8,2,2,0]], u={i:3,ate:2};
const steps=E.explicarGuloso(M,u);
assert.deepEqual(steps.map(p=>p.para),E.guloso(M,u));
assert.equal(steps[1].motivo,'urgencia');
steps.forEach(p=>p.candidatos.forEach(c=>assert.equal(c.custo,M[p.de][c.i])));
const f=E.fase(0); assert.equal(E.noPrazo(0,f,[]),false,'não premiar rota incompleta');
console.log('ok: 210 comparações exaustivas dirigidas, trocas, prefixos, limites e explicações');
assert.equal(typeof E.diagnosticar,'function','a análise precisa priorizar viabilidade sobre custo');
const urgente=E.fase(12), invertida=urgente.melhorRota.slice().reverse();
assert.equal(E.valida(invertida,urgente.urgente),false);
const diagnostico=E.diagnosticar(urgente,invertida);
assert.equal(diagnostico.naMelhor,false);
assert.equal(diagnostico.fix.tipo,'urgencia');
assert(E.valida(diagnostico.fix.t,urgente.urgente));
assert(Math.abs(E.comprimento(urgente.D,invertida)-E.comprimento(urgente.D,diagnostico.fix.t)-diagnostico.fix.ganho)<1e-8);
console.log('ok: rota de mesmo custo com urgência atrasada recebe correção viável');
// TSPLIB burma14 (Reinelt, Heidelberg): ótimo publicado 3323, métrica GEO da própria biblioteca
const burma = [[16.47,96.10],[16.47,94.44],[20.09,92.54],[22.39,93.37],[25.23,97.24],[22.00,96.05],[20.47,97.02],[17.20,96.29],[16.30,97.38],[14.05,98.12],[16.53,97.38],[21.52,95.59],[19.41,97.13],[20.09,94.55]];
const rad = x => { const g = Math.trunc(x); return 3.141592 * (g + 5 * (x - g) / 3) / 180; };
const geo = (a, b) => { const q1 = Math.cos(rad(a[1]) - rad(b[1])), q2 = Math.cos(rad(a[0]) - rad(b[0])), q3 = Math.cos(rad(a[0]) + rad(b[0])); return Math.trunc(6378.388 * Math.acos(.5 * ((1 + q1) * q2 - (1 - q1) * q3)) + 1); };
const MB = burma.map(a => burma.map(b => a === b ? 0 : geo(a, b)));
assert.equal(E.otimizar(MB).custo, 3323, 'o Exato reproduz o ótimo publicado da burma14');
const cb = f => custo(MB, f);
const ordem = [cb(E.guloso(MB)), cb(E.doisOpt(MB, E.guloso(MB))), cb(E.ajustar(MB, E.guloso(MB))), cb(E.veterano(MB, null, 7).rota)];
assert(ordem.every(v => v >= 3323) && ordem[1] <= ordem[0] && ordem[2] <= ordem[1], 'cada rival de busca local melhora o anterior e nenhum passa do ótimo');
for (const t of [E.insercao(MB), E.veterano(MB, null, 7).rota]) assert.equal(new Set(t).size, 13, 'Arquiteto e Veterano visitam cada cidade uma vez');
const u2 = { i: 9, ate: 2 }; for (const t of [E.insercao(MB, u2), E.ajustar(MB, E.guloso(MB, u2), null, u2), E.veterano(MB, u2, 3).rota]) assert(E.valida(t, u2), 'os rivais novos respeitam a entrega urgente');
assert.deepEqual(E.veterano(MB, null, 7).rota, E.veterano(MB, null, 7).rota, 'mesma semente, mesma rota do Veterano');
console.log('ok: burma14 = 3323 e rivais novos conferidos (' + ordem.join(' ≥ ') + ')');
