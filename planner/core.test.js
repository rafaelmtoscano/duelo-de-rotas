const assert=require('node:assert/strict');
let C; try { C=require('./core.js'); } catch { C={}; }
assert.equal(typeof C.validar,'function','o criador deve validar arquivos antes de substituir o rascunho');
const pts=Array.from({length:13},(_,i)=>['Parada '+i,-3-i*.01,-38-i*.02]);
const m=C.validar({versao:1,titulo:'Minha rota',pontos:pts,retorno:true,fixarDestino:false,notas:'Levar água'});
assert.deepEqual(C.validar(JSON.parse(JSON.stringify(m))),m);
for(const bad of [{...m,pontos:[pts[0],pts[0]]},{...m,pontos:[['x',91,0]]},{...m,pontos:[...pts,pts[0]]},{...m,versao:2},{...m,pontos:[['x',null,2]]},{...m,retorno:'false'}]) assert.throws(()=>C.validar(bad));
const links=C.linksMaps(pts,true); assert.equal(links.length,4);
const rebuilt=[];
links.forEach((l,i)=>{const u=new URL(l.url),middle=(u.searchParams.get('waypoints')||'').split('|').filter(Boolean);assert(middle.length<=3); const path=[u.searchParams.get('origin'),...middle,u.searchParams.get('destination')];if(i)assert.equal(path[0],rebuilt.at(-1));rebuilt.push(...path.slice(i?1:0));});
assert.deepEqual(rebuilt,[...pts,pts[0]].map(p=>p.slice(1).join(',')));
assert.equal(C.linksWaze(pts,true).length,13);
assert.equal(new URL(C.linksWaze(pts,false)[0].url).searchParams.get('ll'),'-3.01,-38.02');
const txt=C.texto(m,{minutos:80,km:95,fonte:'estimativa'}); assert(txt.includes('Parada 12'));assert(txt.includes('Levar água'));assert(txt.includes('Retorno'));assert(txt.includes('estimativa'));
assert.equal(C.custo([[0,1,9],[3,0,2],[5,4,0]],false),3);assert.equal(C.custo([[0,1,9],[3,0,2],[5,4,0]],true),8);
console.log('ok: validação, roundtrip JSON, todas as paradas nos links Maps/Waze e roteiro');
