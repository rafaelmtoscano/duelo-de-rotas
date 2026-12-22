(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const mapa = $('mapaHome'), linha = $('linha');
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
  const D = window.Duelo, P = window.PilotoRotas, fase = P.criarTreino(D, 'serra');
  // Esquema da fase, com mais espaço para as curvas de nível. Tempos vêm do motor.
  const pontos = {
    Curitiba: [648, 82], Cascavel: [301, 81], 'Foz do Iguaçu': [88, 117],
    'Santa Maria': [95, 395], Pelotas: [263, 482], Chapecó: [209, 241],
  };
  const minutos = custo => Math.round(D.horas(custo) * 60);
  const tempo = min => Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0');
  const svg = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    $('relevo').append(el);
    return el;
  };
  let marcas = '';
  for (let i = 0; i < 144; i++) {
    const a = Math.PI * i / 72, c = Math.cos(a), s = Math.sin(a);
    const t = i % 6 ? 5 : 11;
    marcas += 'M' + (504 + 220*c) + ',' + (361 + 120*s) + 'l' + t*c + ',' + t*s;
  }
  svg('path', {d: marcas, stroke: '#a9c9d1', opacity: .68});
  P.contornosSerra(22).forEach((curva, i) => {
    const d = curva.map(([x,y], j) => (j ? 'L' : 'M') + (504+x*229).toFixed(1) + ',' + (362+y*140).toFixed(1)).join('') + 'Z';
    const el = svg('path', {d, fill:'#191a1c', stroke:'url(#fio)', 'stroke-width': i % 5 ? 1 : 1.5});
    if (!reduzir.matches && el.animate) el.animate([{opacity:0, transform:'translateY(9px)'}, {opacity:1, transform:'none'}],
      {duration:450, delay: i*19, fill:'backwards', easing:'ease-out'});
  });

  function selecionar(i, entrada = false) {
    const nome = fase.pts[i][0], [x,y] = pontos[nome];
    for (const b of mapa.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.textContent === nome));
    const curva = {
      'Foz do Iguaçu': 'C538 166 256 126',
      Cascavel: 'C560 145 450 75',
      'Santa Maria': 'C532 165 168 75',
      Pelotas: 'C554 172 403 387',
      Chapecó: 'C590 157 353 98',
    }[nome];
    linha.setAttribute('d', 'M648 82 ' + curva + ' ' + x + ' ' + y);
    const duracao = minutos(fase.D[0][i]);
    const delta = duracao - minutos(fase.K[0][i]);
    $('duracao').textContent = tempo(duracao);
    $('custo').textContent = delta > 0 ? ' · +' + tempo(delta) + ' pela serra' : ' · sem serra';
    if (!reduzir.matches && linha.animate) {
      linha.getAnimations().forEach(a => a.cancel());
      linha.animate([{strokeDashoffset:1},{strokeDashoffset:0}], {duration:entrada ? 900 : 470, easing:'cubic-bezier(.3,0,.2,1)'});
      $('duracao').parentNode.animate([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:240});
    }
  }
  for (const [i, [nome]] of fase.pts.entries()) {
    const [x,y] = pontos[nome], pin = document.createElement(i ? 'button' : 'span');
    pin.className = 'pino';
    pin.style.left = x/7.6 + '%';
    pin.style.top = y/5.5 + '%';
    pin.textContent = nome;
    if (i) pin.onclick = () => selecionar(i);
    mapa.append(pin);
  }
  selecionar(fase.pts.findIndex(p => p[0] === 'Pelotas'), true);
})();
