/* Cartão independente das imagens do provedor: exporta mesmo sem tiles ou rede. */
(function(root) {
  'use strict';
  async function imagem(model, resumo, geometry) {
    if (document.fonts) await document.fonts.ready;
    const c=document.createElement('canvas'), x=c.getContext('2d'), w=1600;
    const wrap=(str,width,font)=>{x.font=font;const lines=[];for(const paragraph of str.split('\n')){let line='';for(const word of paragraph.split(/\s+/)){if(x.measureText((line?line+' ':'')+word).width>width&&line){lines.push(line);line='';}if(x.measureText(word).width>width){for(const ch of word){if(x.measureText(line+ch).width>width){lines.push(line);line='';}line+=ch;}}else line+=(line?' ':'')+word;}lines.push(line);}return lines;};
    const titleLines=wrap(model.titulo,1456,'500 48px Epilogue, sans-serif');
    const list=model.pontos.map((p,i)=>wrap(`${i?'Parada '+i:'Saída'} · ${p[0]}  (${p[1].toFixed(5)}, ${p[2].toFixed(5)})`,1430,'25px Epilogue, sans-serif'));
    const notes=wrap(model.notas.replace(/\s+/g, ' ').trim(),1456,'25px Epilogue, sans-serif');
    const head=140+titleLines.length*58, mapTop=head+70, listTop=mapTop+650;
    c.width=w;c.height=listTop+list.reduce((n,l)=>n+l.length*34+14,0)+230+notes.length*34;
    x.fillStyle='#111111';x.fillRect(0,0,c.width,c.height);x.fillStyle='#e2f3a2';x.font='18px "JetBrains Mono", monospace';x.fillText('DUELO DE ROTAS / SEU ROTEIRO',72,66);
    x.fillStyle='#fff';x.font='500 48px Epilogue, sans-serif';titleLines.forEach((t,i)=>x.fillText(t,72,130+i*58));
    x.font='26px Epilogue, sans-serif';x.fillText(`${root.Roteiro.tempo(resumo.minutos)}${resumo.km!=null?' · '+resumo.km.toFixed(1)+' km':''} · ${model.retorno?'ida e volta':'somente ida'}`,72,head);
    x.fillStyle='#9a9a9a';x.font='20px Epilogue, sans-serif';x.fillText(resumo.fonte+' · desenho geográfico do percurso',72,head+38);
    x.fillStyle='#222a2c';x.fillRect(72,mapTop,1456,580);
    const seq=root.Roteiro.trajeto(model.pontos,model.retorno);
    const coords=geometry?.coordinates?.length?geometry.coordinates.map(p=>[p[1],p[0]]):seq.map(p=>p.slice(1));
    const all=[...coords,...model.pontos.map(p=>p.slice(1))];
    const lats=all.map(p=>p[0]),lons=all.map(p=>p[1]),mid=(Math.min(...lats)+Math.max(...lats))/2,cs=Math.max(.1,Math.cos(mid*Math.PI/180));
    const a=Math.min(...lons),b=Math.max(...lons),d=Math.min(...lats),e=Math.max(...lats),scale=Math.min(1260/Math.max(.001,(b-a)*cs),420/Math.max(.001,e-d));
    const project=p=>[800+(p[1]-(a+b)/2)*cs*scale,mapTop+290-(p[0]-(d+e)/2)*scale];
    x.strokeStyle='#e2f3a2';x.lineWidth=5;x.setLineDash(geometry?[]:[12,10]);x.beginPath();coords.forEach((p,i)=>{const q=project(p);if(i)x.lineTo(...q);else x.moveTo(...q);});x.stroke();x.setLineDash([]);
    model.pontos.forEach((p,i)=>{const q=project(p.slice(1));x.fillStyle='#e2f3a2';x.beginPath();if(i)x.arc(...q,17,0,Math.PI*2);else x.rect(q[0]-16,q[1]-16,32,32);x.fill();x.fillStyle='#111111';x.font='bold 17px system-ui';x.textAlign='center';x.textBaseline='middle';x.fillText(i?String(i):'S',...q);});
    x.textAlign='left';x.textBaseline='alphabetic';let y=listTop;x.font='25px Epilogue, sans-serif';
    list.forEach(lines=>{x.fillStyle='#fff';lines.forEach(t=>{x.fillText(t,72,y);y+=34;});y+=14;});
    if(model.retorno&&model.pontos.length>1){x.fillStyle='#e2f3a2';x.fillText('Volta à saída (S)',72,y);y+=46;}
    x.fillStyle='#9a9a9a';notes.forEach(t=>{x.fillText(t,72,y);y+=34;});
    x.font='20px Epilogue, sans-serif';x.fillText('Sem trânsito ao vivo e sem duração das paradas. Confira a navegação no Maps/Waze.',72,c.height-74);
    x.fillText(geometry?'Traçado viário: OSRM · dados © OpenStreetMap contributors':resumo.fonte.startsWith('Ruas') ? 'Tempos: OSRM. Traçado indisponível; as linhas pontilhadas indicam apenas a ordem.' : 'Estimativa: linha reta × 1,25, a 70 km/h. As linhas não representam ruas.',72,c.height-40);
    return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('Não foi possível gerar a imagem.')),'image/png'));
  }
  root.RoteiroImagem=imagem;
})(window);
