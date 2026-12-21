/* Contrato de arquivo e exportações do criador; independente de DOM e serviços. */
(function(root) {
  'use strict';
  function validar(raw) {
    if (!raw || raw.versao !== 1) throw new Error('Arquivo de rota incompatível. Use um JSON exportado pelo criador.');
    if (!Array.isArray(raw.pontos) || raw.pontos.length > 13) throw new Error('Use até 12 paradas além da origem.');
    if (typeof raw.retorno !== 'boolean' || typeof raw.fixarDestino !== 'boolean') throw new Error('As opções da rota são inválidas.');
    const pontos = raw.pontos.map(p => {
      if (!Array.isArray(p) || typeof p[0] !== 'string' || !p[0].trim() || p[0].length > 100 || !Number.isFinite(p[1]) || !Number.isFinite(p[2]) || Math.abs(p[1]) > 85 || Math.abs(p[2]) > 180) throw new Error('Confira o nome e as coordenadas de cada parada (latitude entre −85 e 85; longitude entre −180 e 180).');
      return [p[0].trim(), p[1], p[2]];
    });
    if (pontos.some((p,i)=>pontos.slice(0,i).some(q=>Math.abs(p[1]-q[1])<1e-6&&Math.abs(p[2]-q[2])<1e-6))) throw new Error('Duas paradas estão no mesmo ponto. Use a opção de retorno para voltar à origem.');
    if (typeof raw.titulo !== 'string' || raw.titulo.length > 100 || typeof raw.notas !== 'string' || raw.notas.length > 2000) throw new Error('Título ou observações fora do limite.');
    return { versao:1, titulo:raw.titulo.trim() || 'Minha rota', pontos, retorno:raw.retorno, fixarDestino:raw.fixarDestino, notas:raw.notas };
  }
  const coord = p => p.slice(1).join(',');
  const trajeto = (pts,retorno) => retorno && pts.length > 1 ? [...pts,pts[0]] : [...pts];
  function linksMaps(pts,retorno) {
    const t=trajeto(pts,retorno), links=[];
    // Limite conservador: três pontos intermediários por link, compatível com navegador móvel.
    for(let i=0;i<t.length-1;i+=4) {
      const trecho=t.slice(i,i+5), url=new URL('https://www.google.com/maps/dir/');
      url.search=new URLSearchParams({api:'1',origin:coord(trecho[0]),destination:coord(trecho.at(-1)),travelmode:'driving',...(trecho.length>2?{waypoints:trecho.slice(1,-1).map(coord).join('|')}:{})});
      links.push({nome:`Parte ${links.length+1} · ${trecho[0][0]} → ${trecho.at(-1)[0]}`,url:url.href});
    }
    return links;
  }
  const linksWaze = (pts,retorno) => trajeto(pts,retorno).slice(1).map((p,i)=>({nome:`${i+1}. ${p[0]}`,url:'https://waze.com/ul?'+new URLSearchParams({ll:coord(p),navigate:'yes',utm_source:'duelo_de_rotas'})}));
  const tempo = min => {const m=Math.round(min); return `${Math.floor(m/60)} h ${String(m%60).padStart(2,'0')} min`;};
  const custo = (M,retorno) => M.reduce((s,_,i)=>s+(i?M[i-1][i]:0),0)+(retorno&&M.length>1?M.at(-1)[0]:0);
  function texto(model, resumo) {
    return [model.titulo,'Duelo de Rotas · roteiro',`Cálculo: ${resumo.fonte}`,`Tempo de deslocamento: ${tempo(resumo.minutos)}${resumo.km!=null?' · '+resumo.km.toFixed(1)+' km':''}`,
      model.retorno?'Ida e volta à saída':'Somente ida', '', ...model.pontos.map((p,i)=>`${i===0?'Saída:':i+'.'} ${p[0]} (${coord(p)})`), ...(model.retorno&&model.pontos.length>1?[`Retorno: ${model.pontos[0][0]}`]:[]), '',model.notas,'',
      'Tempos não incluem paradas nem trânsito ao vivo. Os aplicativos recalculam o percurso pelas ruas.',
      '', 'Google Maps (abrir cada parte na ordem):', ...linksMaps(model.pontos,model.retorno).map(l=>l.nome+'\n'+l.url), '', 'Waze (uma parada por vez):', ...linksWaze(model.pontos,model.retorno).map(l=>l.nome+'\n'+l.url)].join('\n');
  }
  const API={validar,coord,trajeto,linksMaps,linksWaze,tempo,custo,texto}; root.Roteiro=API;
  if(typeof module!=='undefined') module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:this);
