(function() {
  'use strict';
  const E=window.Duelo,C=window.Roteiro,$=id=>document.getElementById(id), KEY='duelo.roteiro.v1';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const exemplo=()=>({versao:1,titulo:'Interior paulista · exemplo',pontos:[['Campinas',-22.91,-47.06],['Franca',-20.54,-47.4],['Santos',-23.96,-46.33],['Barretos',-20.56,-48.57],['Piracicaba',-22.73,-47.65]],retorno:true,fixarDestino:false,notas:''});
  const vazio=()=>({versao:1,titulo:'Minha rota',pontos:[],retorno:true,fixarDestino:false,notas:''});
  let model=exemplo(), road=null, revision=0, controller=null, busy=false, history=[], ganho='', map, layer;
  let config={tiles:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',routing:'https://router.project-osrm.org'};
  const status=t=>{$('status').textContent=t;};
  const clone=v=>JSON.parse(JSON.stringify(v));
  let initial='';
  try {const transfer=sessionStorage.getItem('duelo.transferencia'); if(transfer){model=C.validar(JSON.parse(transfer));sessionStorage.removeItem('duelo.transferencia');initial='Rota do jogo importada. O terreno simulado fica de fora.';}else if(localStorage.getItem(KEY)){model=C.validar(JSON.parse(localStorage.getItem(KEY)));}}catch(e){initial='Não foi possível recuperar o rascunho: '+e.message;}
  function salvar(){try{localStorage.setItem(KEY,JSON.stringify(C.validar(model)));$('salvo').textContent='Salvo neste navegador.';}catch(e){$('salvo').textContent='Este navegador não salvou a rota. Use Arquivo JSON para guardar uma cópia.';}}
  function remember(){history.push(clone(model));if(history.length>20)history.shift();}
  function invalidate(){revision++;controller?.abort();controller=null;busy=false;road=null;ganho='';}
  function mudar(fn,notice='') {remember();invalidate();fn();sync();salvar();render(true);status(notice);}
  const matriz=()=>road?.matriz||E.matriz(model.pontos).map(row=>row.map(km=>km/E.VEL*60));
  function resumo(){return {minutos:C.custo(matriz(),model.retorno),km:road?road.km:C.custo(E.matriz(model.pontos),model.retorno),fonte:road?'Ruas · OSRM, sem trânsito ao vivo':'estimativa geográfica'};}
  function sync(){$('titulo').value=model.titulo;$('notas').value=model.notas;$('retorno').checked=model.retorno;$('destino').checked=model.fixarDestino;}
  function linkBtn(el,link,txt){el.textContent=txt;if(link){el.href=link.url;el.removeAttribute('aria-disabled');}else{el.removeAttribute('href');el.setAttribute('aria-disabled','true');}}
  // Anima apenas as paradas que mudaram de posição.
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
  let anteriores = new Map();
  function atualizarOrdem() {
    const atuais = new Map();
    const itens = $('paradas').querySelectorAll('.parada');
    model.pontos.forEach((p, i) => {
      const chave = p.slice(1).join(','), item = itens[i], antes = anteriores.get(chave);
      atuais.set(chave, item.offsetTop);
      if (reduzir.matches || !item.animate) return;
      if (antes == null) item.classList.add('nova');
      else if (antes !== item.offsetTop) {
        item.animate([{transform:'translateY(' + (antes - item.offsetTop) + 'px)'}, {transform:'none'}],
          {duration:280, easing:'cubic-bezier(.22,.82,.24,1)'});
      }
    });
    anteriores = atuais;
  }
  function render(fit=false){
    const s=resumo(),ready=model.pontos.length>1,n=model.pontos.length;
    $('contador').textContent=n>1?`${n-1} de 12`:'';
    $('paradas').innerHTML=n?model.pontos.map((p,i)=>`<li class="parada"><span class="parada__n" aria-hidden="true">${i||'S'}</span><input aria-label="${i?'Nome da parada '+i:'Nome da saída'}" data-nome="${i}" value="${esc(p[0])}" maxlength="100"><button class="icone" data-action="subir" data-i="${i}" type="button" ${i?'':'disabled'} aria-label="${i===1?'Usar '+esc(p[0])+' como saída':'Subir '+esc(p[0])}" title="${i===1?'Virar a saída':'Subir'}">↑</button><button class="icone" data-action="remover" data-i="${i}" type="button" aria-label="Remover ${esc(p[0])}" title="Remover">×</button></li>`).join('')
      :'<li class="vazio micro">Adicione o ponto de saída.<br><button class="btn btn--secondary btn--sm" data-action="exemplo" type="button">Ver exemplo</button></li>';
    atualizarOrdem();
    $('destino').disabled=model.retorno;
    $('tempo').textContent=ready?C.tempo(s.minutos):'—';
    $('distancia').textContent=ready?`${s.km==null?'calculando o traçado':s.km.toFixed(0)+' km'} · ${road?'tempos das ruas':'estimativa'} · ${model.retorno?'ida e volta':'só ida'}`:'Adicione a saída e pelo menos uma parada.';
    $('ganho').hidden=!ganho;$('ganho').textContent=ganho;
    for(const id of ['otimizar','ruas','png','txt'])$(id).disabled=!ready||busy;
    $('desfazerMudanca').disabled=!history.length||busy;
    $('ruas').textContent=busy?'Consultando as ruas…':road?'Tempos das ruas em uso':'Usar tempos das ruas';
    const maps=ready?C.linksMaps(model.pontos,model.retorno):[],waze=ready?C.linksWaze(model.pontos,model.retorno):[];
    linkBtn($('mapsBtn'),maps[0],maps.length>1?`Maps · 1 de ${maps.length}`:'Google Maps');
    linkBtn($('wazeBtn'),waze[0],'Waze');
    $('mapsNota').textContent=maps.length>1?`${maps.length} partes no Maps. Abra em ordem.`:'Google Maps:';
    $('mapsLinks').innerHTML=maps.map(l=>`<a target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">${esc(l.nome)}</a>`).join('');
    $('wazeLinks').innerHTML=waze.map(l=>`<a target="_blank" rel="noopener noreferrer" href="${esc(l.url)}">${esc(l.nome)}</a>`).join('');
    drawMap(fit);
  }
  function drawMap(fit){if(!map)return;layer.clearLayers();
    const points=model.pontos.map(p=>p.slice(1));
    if(points.length>1){const line=road?.geometry?road.geometry.coordinates.map(p=>[p[1],p[0]]):C.trajeto(model.pontos,model.retorno).map(p=>p.slice(1));L.polyline(line,{color:'#111111',weight:9,opacity:.35}).addTo(layer);L.polyline(line,{color:'#e2f3a2',weight:5,opacity:.95,dashArray:road?.geometry?null:'8 9'}).addTo(layer);}
    model.pontos.forEach((p,i)=>{L.marker(p.slice(1),{icon:L.divIcon({className:'route-marker'+(i?'':' origem'),html:String(i||'S'),iconSize:[32,32],iconAnchor:[16,16]}),title:p[0]}).addTo(layer).bindTooltip((i?'Parada '+i:'Saída')+' · '+esc(p[0]));});
    if(fit&&points.length){map.invalidateSize();map.fitBounds(points,{padding:[40,40],maxZoom:12,animate:!reduzir.matches});}
  }
  function add(p){try{C.validar({...model,pontos:[...model.pontos,p]});mudar(()=>model.pontos.push(p),model.pontos.length?'':'Saída marcada. Agora adicione as paradas.');$('cidade').value='';}catch(e){status(e.message);}}
  const catalogo=Object.values(E.REGIOES).flatMap(r=>r.cidades);
  $('cidades').innerHTML=catalogo.map(p=>`<option value="${esc(p[0])}"></option>`).join('');
  // aceita uma cidade do catálogo ou coordenadas coladas ("-23.5, -46.6")
  $('busca').onsubmit=e=>{e.preventDefault();const raw=$('cidade').value.trim(),val=raw.toLocaleLowerCase('pt-BR'),p=catalogo.find(p=>p[0].toLocaleLowerCase('pt-BR')===val),c=raw.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if(p)add([...p]);else if(c)add(['Ponto '+model.pontos.length,+c[1],+c[2]]);else status(raw?'Cidade fora do catálogo. Use o mapa ou coordenadas.':'Digite uma cidade.');};
  $('paradas').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const i=Number(b.dataset.i),a=b.dataset.action;
    if(a==='exemplo')return mudar(()=>model=exemplo(),'Exemplo carregado.');
    mudar(()=>{if(a==='remover')model.pontos.splice(i,1);else [model.pontos[i-1],model.pontos[i]]=[model.pontos[i],model.pontos[i-1]];});});
  $('paradas').addEventListener('change',e=>{if(!e.target.matches('[data-nome]'))return;const name=e.target.value.trim(),i=Number(e.target.dataset.nome);if(!name){e.target.value=model.pontos[i][0];return status('A parada precisa de um nome.');}remember();model.pontos[i][0]=name;salvar();render();});
  $('titulo').oninput=()=>{model.titulo=$('titulo').value;salvar();};$('notas').oninput=()=>{model.notas=$('notas').value;salvar();};
  $('retorno').onchange=()=>mudar(()=>model.retorno=$('retorno').checked);$('destino').onchange=()=>mudar(()=>model.fixarDestino=$('destino').checked);
  $('nova').onclick=()=>mudar(()=>model=vazio(),'Nova rota.');
  $('exemplo').onclick=()=>mudar(()=>model=exemplo(),'Exemplo carregado.');
  $('desfazerMudanca').onclick=()=>{if(!history.length)return;invalidate();model=history.pop();sync();salvar();render(true);status('');};
  $('otimizar').onclick=async()=>{
    try{const M=matriz(),antes=C.custo(M,model.retorno),out=E.otimizar(M,{retorno:model.retorno,destino:!model.retorno&&model.fixarDestino?model.pontos.length-1:null}),indices=[0,...out.rota],eco=Math.max(0,antes-out.custo);
      remember();revision++;model.pontos=indices.map(i=>model.pontos[i]);
      if(road){road={...road,matriz:indices.map(i=>indices.map(j=>M[i][j])),geometry:null,km:null};}
      ganho=eco>=1?`${C.tempo(eco)} a menos · ${(eco/antes*100).toFixed(0)}%`:'Já estava na melhor ordem';
      salvar();render(true);status('');
      if(road)await geometria(revision);
    }catch(e){status(e.message);}
  };
  async function request(path,signal){const r=await fetch(config.routing.replace(/\/$/,'')+path,{signal});if(!r.ok)throw new Error('Serviço de ruas indisponível ('+r.status+').');const data=await r.json();if(data.code!=='Ok')throw new Error('Não há caminho por estrada entre esses pontos.');return data;}
  const osrm=p=>p.map(p=>p[2]+','+p[1]).join(';');
  async function geometria(rev,signal){try{const d=await request('/route/v1/driving/'+osrm(C.trajeto(model.pontos,model.retorno))+'?overview=full&geometries=geojson',signal||AbortSignal.timeout(18000));if(rev!==revision||!road)return;const r=d.routes?.[0];if(!r||!Number.isFinite(r.distance)||!r.geometry?.coordinates?.length)throw new Error();road.geometry=r.geometry;road.km=r.distance/1000;render(true);}catch(e){if(rev===revision&&e.name!=='AbortError')status('Tempos das ruas disponíveis. A linha mostra só a ordem.');}}
  $('ruas').onclick=async()=>{
    if(road)return;const rev=revision;controller?.abort();controller=new AbortController();const activeController=controller,signal=activeController.signal,timer=setTimeout(()=>activeController.abort(),20000);busy=true;render();status('');
    try{const data=await request('/table/v1/driving/'+osrm(model.pontos)+'?annotations=duration',signal);if(rev!==revision)return;
      const M=data.durations;if(!Array.isArray(M)||M.length!==model.pontos.length||M.some(row=>!Array.isArray(row)||row.length!==M.length||row.some(v=>!Number.isFinite(v)||v<0)))throw new Error('Alguma parada não tem estrada até as outras. Mova o ponto no mapa.');
      if(data.sources?.some(p=>p.distance>1000))throw new Error('Um ponto fica a mais de 1 km de uma rua. Marque-o mais perto da estrada.');
      road={matriz:M.map(row=>row.map(v=>v/60)),geometry:null,km:null};status('Tempos das ruas prontos. Otimize para recalcular a ordem.');await geometria(rev,signal);
    }catch(e){if(rev===revision){road=null;status(e.name==='AbortError'?'As ruas demoraram a responder. A rota segue na estimativa.':e.message+' A rota segue na estimativa.');}}
    finally{clearTimeout(timer);if(rev===revision){busy=false;controller=null;render();}}
  };
  function download(blob,ext){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(model.titulo||'minha-rota').replace(/[^\p{L}\p{N}\-_ ]/gu,'').slice(0,70)+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('json').onclick=()=>{try{download(new Blob([JSON.stringify(C.validar(model),null,2)],{type:'application/json'}),'json');}catch(e){status(e.message);}};
  $('txt').onclick=()=>download(new Blob([C.texto(model,resumo())],{type:'text/plain;charset=utf-8'}),'txt');
  $('png').onclick=async()=>{const b=$('png');b.disabled=true;try{download(await window.RoteiroImagem(clone(model),resumo(),road?.geometry),'png');status('Imagem baixada.');}catch(e){status(e.message);}finally{b.disabled=false;}};
  $('importar').onclick=()=>$('arquivo').click();$('arquivo').onchange=async()=>{const file=$('arquivo').files[0];if(!file)return;try{if(file.size>100000)throw new Error('O arquivo deve ter até 100 KB.');const next=C.validar(JSON.parse(await file.text()));mudar(()=>model=next,'Roteiro aberto.');}catch(e){status('Arquivo recusado: '+e.message+' A rota atual foi mantida.');}finally{$('arquivo').value='';}};
  $('enquadrar').onclick=()=>drawMap(true);
  async function iniciar(){try{const r=await fetch('planner/config.json');if(r.ok)config={...config,...await r.json()};}catch{}
    if(window.L){map=L.map('mapaCriador',{scrollWheelZoom:false,zoomAnimation:!reduzir.matches,fadeAnimation:!reduzir.matches}).setView([-15,-48],4);layer=L.layerGroup().addTo(map);
      L.tileLayer(config.tiles,{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
      // tocar no mapa adiciona a parada na hora; o nome se edita na lista
      map.on('click',e=>add([model.pontos.length?'Ponto '+model.pontos.length:'Saída',+e.latlng.lat.toFixed(6),+e.latlng.lng.toFixed(6)]));
    }else $('mapaCriador').textContent='O mapa não carregou. Dá para montar a rota pelo campo de cidades.';
    sync();render(true);status(initial);setTimeout(()=>drawMap(true),400); // reenquadra depois que as fontes e o layout assentam
  }
  iniciar();
})();
