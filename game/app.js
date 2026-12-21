/* Duelo de Rotas: tela do jogo. As regras estão em engine.js; aqui ficam o mapa, a corrida e os painéis. */
(function () {
  'use strict';
  const D = window.Duelo, P1 = window.PilotoRotas, $ = id => document.getElementById(id);
  const cv = $('mapa'), ctx = cv.getContext('2d');
  const coresOriginais = ['#111111', '#f2f2f2', '#d1a984', '#8f8f8f'];
  let [BG, INK, ACC, MUT] = coresOriginais;
  let piloto = false, cores, gesto, fimEm = 0, simulacao = null;
  const sons = P1.criarSons();
  const somPiloto = acao => { if (save.som && !ARTE) sons.tocar(acao); };
  const params = new URLSearchParams(location.search), ARTE = +params.get('arte') || 0; // ?arte=N congela uma cena para as capturas do site
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const movimento = matchMedia('(prefers-reduced-motion: reduce)');
  let parado = movimento.matches;
  movimento.addEventListener('change', () => {
    parado = movimento.matches;
    if (piloto && parado && modo === 'corrida') terminar();
  });
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hoje = () => iso(new Date()), ontem = () => iso(new Date(Date.now() - 864e5));
  // o custo de uma rota é tempo de viagem: "31 h 20", "45 min"
  const tm = c => { const m = Math.round(D.horas(c) * 60), h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : '') : r + ' min'; };

  let save = { e: {}, som: false, dia: { ult: '', seq: 0 } };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem('duelo.v2'))); } catch (e) { /* sem armazenamento: joga sem guardar */ }
  const gravar = () => { try { localStorage.setItem('duelo.v2', JSON.stringify(save)); } catch (e) { /* idem */ } };
  const FASES = D.FASES.map((_, i) => D.fase(i));
  const liberada = i => i === 0 || (save.e[String(i)] || 0) >= 1;
  // patentes: a soma dos selos da campanha
  const PATENTES = [[0, 'Ajudante'], [8, 'Motorista'], [18, 'Carreteiro'], [30, 'Roteirista'], [44, 'Mestre das rotas']];
  const RAIO = matchMedia('(pointer: coarse)').matches ? 38 : 30; // alcance do toque em volta de uma cidade
  const selosTotal = () => FASES.reduce((s, f) => s + (save.e[f.id] || 0), 0);
  const patente = n => PATENTES.filter(p => n >= p[0]).pop()[1];

  // ---------- som: osciladores, sem arquivos ----------
  let ac = null;
  function bip(freq, dur, quando, tipo) {
    if (!save.som || ARTE) return;
    if (ac?.state === 'suspended') ac.resume().catch(() => {});
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (quando || 0);
      o.type = tipo || 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.11, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .05);
    } catch (e) { /* sem áudio: segue mudo */ }
  }
  const nota = i => 220 * 2 ** (([0, 2, 4, 7, 9][i % 5] + 12 * Math.floor(i / 5)) / 12); // escala pentatônica: cada parada sobe um degrau

  let botChave = '', botMax = 0; // altura dos controles de baixo: só cresce dentro de um modo, para o mapa não pular quando a frase muda
  let F, rota = [], modo = 'plano', t0 = 0, hover = 0, res = null, quadros = null, W = 0, H = 0, V = null, usouDica = false, dicaAlvo = 0, aviso = '', an = null;

  // ---------- estado ----------
  function carregar(f) {
    F = f;
    piloto = !ARTE && f === FASES[0];
    document.body.classList.toggle('piloto', piloto);
    $('somTopo').hidden = $('marcaPiloto').hidden = !piloto;
    document.querySelector('meta[name="theme-color"]').content = piloto ? '#191a1c' : '#111111';
    if (piloto) {
      const style = getComputedStyle(document.body), cor = nome => style.getPropertyValue(nome).trim();
      [BG, INK, ACC, MUT] = ['--p-bg', '--p-ink', '--p-accent', '--p-muted'].map(cor);
      cores = { texto: INK, jogador: ACC, rival: cor('--rota-rival'), malha: cor('--rota-malha'), simulacao: cor('--rota-relevo') };
      const marca = $('marcaPiloto'), m = marca.getContext('2d');
      marca.width = 72; marca.height = 52; m.scale(2, 2);
      m.strokeStyle = ACC; m.lineWidth = 1.5; m.lineCap = 'round';
      m.beginPath(); m.moveTo(1, 13); m.lineTo(11, 13);
      m.bezierCurveTo(20, 13, 23, 6, 34, 4);
      m.moveTo(1, 13); m.lineTo(11, 13); m.bezierCurveTo(20, 13, 23, 20, 34, 22);
      m.stroke();
    } else [BG, INK, ACC, MUT] = coresOriginais;
    rota = []; res = null; quadros = null; gesto = null; simulacao = null; hover = 0;
    modo = 'plano'; usouDica = false; dicaAlvo = 0; aviso = ''; an = null;
    $('resultado').hidden = true; $('fases').hidden = true; hud();
  }
  const fechada = () => rota.length === F.paradas;
  function rodado() { let s = 0; rota.forEach((c, i) => { s += F.D[i ? rota[i - 1] : 0][c]; }); return fechada() ? s + F.D[rota[rota.length - 1]][0] : s; }
  function parar(i) {
    if (modo !== 'plano' || !i || rota.includes(i)) return;
    if (piloto) { gesto = { tipo: 'entrada', inicio: performance.now(), cidade: i }; somPiloto('parada'); }
    else bip(nota(rota.length), .16);
    rota.push(i); hover = 0; dicaAlvo = 0; aviso = ''; hud();
  }
  function largar() {
    if (!fechada() || modo !== 'plano') return;
    modo = 'corrida'; t0 = performance.now();
    if (piloto && parado) { terminar(); return; }
    if (piloto) { somPiloto('largada'); hud(); $('verResultado').focus({ preventScroll: true }); }
    else { bip(330, .12); bip(495, .25, .13); hud(); }
  }
  // a dica mostra a próxima parada da melhor rota e limita a fase a 2 selos
  function pedirDica() {
    if (modo !== 'plano') return;
    if (fechada()) { usouDica = true; analisar('plano'); return; } // rota fechada: a dica vira a análise, antes da corrida
    usouDica = true;
    try {
      const melhor = D.otimizar(F.D, { prefixo: rota, urgente: F.urgente });
      dicaAlvo = melhor.rota[rota.length];
      aviso = `Siga para ${F.pts[dicaAlvo][0]}: é a melhor continuação das suas escolhas (${tm(melhor.custo)} no total). Com dica, até 2 selos.`;
    } catch (e) { aviso = 'A urgência já ficou para trás. Desfaça uma parada para poder atendê-la. Com dica, até 2 selos.'; }
    if (!piloto) bip(660, .1);
    hud();
  }

  function terminar() {
    const seu = rodado(), urg = F.urgente, ok = D.valida(rota, urg), estouro = seu > F.tanque + 1e-6, r = F.rivalNome, antes = selosTotal();
    let st = D.estrelas(seu, F, rota); if (usouDica) st = Math.min(st, 2);
    const ganhou = D.venceu(seu, F, rota), naMelhor = D.noPrazo(seu, F, rota) && seu <= F.melhorKm * 1.005;
    res = { seu, st }; modo = 'fim'; fimEm = performance.now();
    if (st > (save.e[F.id] || 0)) save.e[F.id] = st;
    if (F.data && st >= 1 && save.dia.ult !== F.data) save.dia = { ult: F.data, seq: save.dia.ult === ontem() ? save.dia.seq + 1 : 1 };
    gravar();
    const dif = Math.abs(seu - F.rivalKm), sobra = seu - F.melhorKm, subiu = patente(selosTotal()) !== patente(antes);
    $('selos').innerHTML = [1, 2, 3].map(n => `<i class="${n <= st ? 'on' : ''}"></i>`).join('');
    $('selos').setAttribute('aria-label', `${st} de 3 selos`);
    $('resT').textContent = !ok ? 'Entrega urgente atrasada' : estouro ? `Prazo estourado em ${tm(seu - F.tanque)}` : st === 3 ? (Math.abs(seu - F.melhorKm) < 1e-6 ? 'Rota perfeita' : 'Rota excelente') : naMelhor ? 'Rota excelente, com dica' : ganhou ? (dif < 1e-6 ? `Você empatou com o ${r}` : `Você venceu o ${r}`) : `O ${r} venceu por ${tm(dif)}`;
    $('resP').textContent = (!ok ? `${F.pts[urg.i][0]} precisava estar entre as ${urg.ate} primeiras paradas.`
      : estouro ? `Sua rota leva ${tm(seu)} e o prazo era de ${tm(F.tanque)}.`
      : st === 3 ? (F.rival === 'exato' ? 'Você chegou a até 0,5% da melhor rota deste desafio.' : `Você chegou a até 0,5% da melhor rota e ganhou 3 selos. Diferença para o ${r}: ${tm(dif)}.`)
      : naMelhor ? 'Você chegou a até 0,5% da melhor rota. Sem dica, essa faixa vale 3 selos.'
      : ganhou ? (dif < 1e-6 ? `Mesmo tempo do rival. Ainda dá para cortar ${tm(sobra)} da sua rota.` : `Chegou ${tm(dif)} na frente. Ainda dá para cortar ${tm(sobra)} da sua rota.`) : `Você chegou no prazo, mas dá para cortar ${tm(sobra)} da sua rota.`)
      + (subiu ? ` Nova patente: ${patente(selosTotal())}.` : '') + (F.data && st >= 1 && save.dia.seq > 1 ? ` Sequência de ${save.dia.seq} dias.` : '');
    const linha = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
    $('placar').innerHTML = linha('Você', tm(seu)) + linha(r, tm(F.rivalKm)) + linha('Melhor possível', tm(F.melhorKm));
    const i = FASES.indexOf(F), prox = i >= 0 && i < FASES.length - 1 && st >= 1;
    // uma ação principal, uma de apoio; o resto vira link de texto
    $('resAcoes').innerHTML = (prox ? `<button class="btn btn--primary" data-a="prox" type="button">Jogar a fase ${i + 2}</button><button class="btn btn--secondary" data-a="de-novo" type="button">Tentar de novo</button>`
      : `<button class="btn btn--primary" data-a="de-novo" type="button">Tentar de novo</button>`) + (F.data ? `<button class="btn btn--secondary" data-a="copiar" type="button">Copiar resultado</button>` : '');
    $('resMais').innerHTML = (naMelhor ? '' : `<button data-a="analise" type="button">Onde perdi tempo</button>`) + `<button data-a="replay" type="button">Ver o ${r} pensar</button><button data-a="exportar" type="button">Levar ao criador</button>`;
    $('resMargem').hidden = true;
    $('legendaResultado').hidden = !piloto;
    if (piloto) {
      const { estado, margem } = P1.resultado(seu, F.rivalKm, F.tanque, ok);
      $('resultado').dataset.estado = estado;
      const titulos = {
        vitoria: 'Você venceu', derrota: 'O Ligeiro venceu', empate: 'Você empatou',
        urgencia: 'Entrega urgente atrasada', prazo: 'Prazo excedido',
      };
      $('resT').textContent = titulos[estado];
      $('resMargem').hidden = estado === 'empate' || estado === 'urgencia';
      $('resValor').textContent = estado === 'prazo' ? tm(seu - F.tanque) : tm(margem);
      $('resUnidade').textContent = estado === 'prazo' ? 'acima do prazo' : estado === 'vitoria' ? 'de vantagem' : 'de diferença';
      $('resP').textContent = (estado === 'urgencia' ? `Visite ${F.pts[urg.i][0]} até a ${urg.ate}ª parada. `
        : estado === 'prazo' ? `O prazo era de ${tm(F.tanque)}. ` : '') +
        `${st} de 3 selos${usouDica ? ' · tentativa com ajuda' : ''}.` + (subiu ? ` Nova patente: ${patente(selosTotal())}.` : '');
      $('resAcoes').innerHTML = '<button class="btn btn--primary" data-a="replay" type="button">Rever duelo</button>' +
        (prox ? '<button class="btn btn--secondary" data-a="prox" type="button">Fase 2</button>' :
          '<button class="btn btn--secondary" data-a="de-novo" type="button">Tentar de novo</button>');
      $('resMais').innerHTML = (prox ? '<button data-a="de-novo" type="button">Tentar de novo</button>' : '') +
        (naMelhor ? '' : '<button data-a="analise" type="button">Onde perdi tempo</button>') +
        '<button data-a="exportar" type="button">Levar ao criador</button>';
      somPiloto('chegada');
    } else if (st >= 1) {
      for (let k = 0; k <= st; k++) bip(nota(4 + k * 2), .22, k * .11);
    } else { bip(220, .2, 0, 'triangle'); bip(165, .35, .18, 'triangle'); }
    $('resultado').hidden = false; hud();
    if (!ARTE) (piloto ? $('resT') : $('resAcoes').querySelector('button')).focus({ preventScroll: true });
  }
  // O replay explica dados que o algoritmo realmente comparou. O jogador controla o ritmo.
  let replayIndice = 0, replayAuto = false, replayUltimo = 0;
  function replay() {
    const nome = i => i ? F.pts[i][0] : 'a base', de = i => i ? 'de ' + F.pts[i][0] : 'da base', Nome = i => i ? F.pts[i][0] : 'Base', r = F.rivalNome, q = [], ord = n => n + 'ª';
    const ligeiro = () => D.explicarGuloso(F.D, F.urgente).forEach(p => {
      const outras = p.candidatos.filter(c => c.i !== p.para);
      q.push({ ...p, aberta: true, titulo: `${Nome(p.de)} → ${nome(p.para)}`,
        txt: p.motivo === 'urgencia'
          ? `${nome(p.para)} precisa ser atendida até a ${ord(F.urgente.ate)} parada. Esta é a última posição permitida, então a urgência vem antes da proximidade.`
          : `O trecho mais rápido a partir ${de(p.de)} é ${tm(F.D[p.de][p.para])}, até ${nome(p.para)}.${outras.length ? ' Ele olha só o próximo trecho, sem pensar nas entregas seguintes nem na volta.' : ' É a última cidade que falta.'}`,
        detalhe: (F.zonas.length || F.rodovias.length ? 'Os tempos já contam o terreno desta fase. ' : '') + 'A cidade mais rápida agora não garante que o resto da viagem será melhor.' });
    });
    const volta = t => q.push({ t, titulo: 'A volta também conta', txt: `${de(t.at(-1)).replace(/^d/, 'D')} até a base: ${tm(F.D[t.at(-1)][0])}. Total desta rota: ${tm(D.comprimento(F.D, t))}.`, detalhe: 'Escolhas locais rápidas não garantem o menor total.' });
    const buscaLocal = () => F.passos.forEach((p, k) => q.push({ ...p, titulo: `${r} · melhoria ${k + 1}`,
      txt: p.tipo === 'mover' ? `Leva ${p.bloco.map(nome).join(', ')} para outro ponto da rota. Economiza ${tm(p.ganho)}.` : `Inverte a ordem do trecho de ${nome(p.troca[0][1])} até ${nome(p.troca[1][0])}. Economiza ${tm(p.ganho)}.`,
      detalhe: 'O brilho marca os trechos que saem. Ele testa todas as inversões' + (F.rival === 'lapidador' ? ' e todas as mudanças de blocos de 1 a 3 paradas' : '') + ' e aplica a que mais economiza, até não sobrar nenhuma que ajude.' }));
    if (F.rival === 'arquiteto') D.explicarInsercao(F.D, F.urgente).forEach((p, k) => q.push({ ...p, aberta: false, titulo: `${r} · ${nome(p.para)} entra na rota`,
      txt: p.motivo === 'urgencia' ? `Começa pela entrega urgente, ${nome(p.para)}, para garantir que ela fique entre as primeiras.`
        : k === 0 ? `Começa por ${nome(p.para)}, a cidade com a ida e volta mais curta a partir da base: ${tm(p.custo)}.` : `Põe ${nome(p.para)} entre ${nome(p.entre[0])} e ${nome(p.entre[1])}: acrescenta ${tm(p.custo)} à viagem, o menor acréscimo entre as cidades que faltavam.`,
      detalhe: 'Ao contrário do Ligeiro, ele olha a rota inteira a cada passo, incluindo a volta à base. Na lista, quanto cada cidade acrescentaria no melhor ponto para ela.' }));
    else if (F.rival !== 'veterano') { ligeiro(); volta(F.gulosoRota); }
    if (F.rival === 'revisor' || F.rival === 'lapidador') buscaLocal();
    if (F.rival === 'veterano') { const ini = D.insercao(F.D, F.urgente); q.push({ t: ini, titulo: 'Veterano · ponto de partida', txt: `Começa pela rota do Arquiteto: ${tm(D.comprimento(F.D, ini))}. Daqui em diante, ele mexe nela milhares de vezes.`, detalhe: 'Cada mudança inverte um trecho ou leva uma cidade para outro ponto da rota.' }); }
    if (F.rival === 'veterano') q.push({ t: F.rivalRota, titulo: 'Veterano · tentativa e erro com método', txt: `Testou ${F.vet.tentativas.toLocaleString('pt-BR')} mudanças na rota. No começo aceitou ${F.vet.piores} que pioravam o tempo, para sair de becos; no fim, só melhoras.`, detalhe: 'É a têmpera simulada, parente das técnicas que os roteirizadores comerciais usam com limite de tempo. Ela costuma chegar perto da melhor rota, mas não prova que chegou.' });
    if (F.rival === 'exato') { const n = F.paradas; q.push({ t: F.melhorRota, titulo: 'Exato · melhor combinação', txt: `Em vez de testar as ${fatorial(n).toLocaleString('pt-BR')} ordens possíveis, guarda o melhor caminho para cada grupo de cidades: ${(n * 2 ** n).toLocaleString('pt-BR')} combinações. O menor total é ${tm(F.melhorKm)}.`, detalhe: 'É o algoritmo de Held–Karp. Ele prova o mínimo desta matriz de tempos, mas a conta dobra a cada cidade nova; por isso os roteirizadores comerciais usam heurísticas.' }); }
    q.push({ t: F.rivalRota, titulo: `O que aprender com o ${r}`, txt: `Total: ${tm(F.rivalKm)}. A melhor rota deste mapa leva ${tm(F.melhorKm)}.`,
      detalhe: { ligeiro: 'Antes de ir para a cidade mais perto, veja qual ficará isolada no final e como será a volta à base.', arquiteto: 'Agrupe antes de ordenar: decida quais cidades andam juntas e só depois a sequência.', revisor: 'Rotas que se cruzam quase sempre têm conserto: desfaça os cruzamentos.', lapidador: 'Às vezes basta tirar uma ou duas cidades do lugar e encaixá-las num trecho vizinho.', veterano: 'Uma rota boa às vezes exige aceitar um trecho pior para chegar a uma melhor.', exato: 'Contra o Exato, empatar já é vencer: você achou a melhor rota possível.' }[F.rival] });
    quadros = q; modo = 'replay'; replayIndice = piloto ? P1.primeiraDiferenca(rota, F.rivalRota) : 0;
    replayAuto = false; replayUltimo = performance.now();
    $('replayAlternativas').open = piloto;
    $('resultado').hidden = true; hud(); atualizarReplay();
    $('replayTitulo').setAttribute('tabindex', '-1');
    $('replayTitulo').focus({ preventScroll: true });
  }
  const fatorial = n => n < 2 ? 1 : n * fatorial(n - 1);
  function atualizarReplay() {
    const f = quadros[replayIndice];
    $('replayEtapa').textContent = `Passo ${replayIndice + 1} de ${quadros.length}`;
    $('replayTitulo').textContent = f.titulo; $('replayTexto').textContent = f.txt;
    $('replayDetalhe').textContent = f.detalhe;
    simulacao = null;
    $('replaySimulacao').hidden = true;
    const trecho = piloto && f.candidatos && f.de !== undefined;
    const jogador = trecho && rota[f.t.length - 1];
    const mesmoPrefixo = jogador && rota.slice(0, f.t.length - 1).every((cidade, i) => cidade === f.t[i]);
    $('replayComparacao').hidden = !mesmoPrefixo;
    if (mesmoPrefixo) {
      const linha = (rotulo, cidade, css) => `<span><i class="amostra ${css}"></i>${rotulo} · ${F.pts[cidade][0]} <b>${tm(F.D[f.de][cidade])}</b></span>`;
      const totais = jogador !== f.para
        ? `<p class="replay-totais">Viagem completa · Você ${tm(res.seu)} · ${F.rivalNome} ${tm(F.rivalKm)}</p>` : '';
      $('replayComparacao').innerHTML = linha('Você', jogador, '') + linha(F.rivalNome, f.para, 'amostra--rival') + totais;
    }
    $('replayOpcoes').innerHTML = (f.candidatos || []).map(c => {
      const escolhido = c.i === f.para;
      const item = `${F.pts[c.i][0]} <strong>${tm(c.custo)}${escolhido ? ' · escolhida' : ''}</strong>`;
      const conteudo = trecho ? `<button type="button" class="alternativa" data-cidade="${c.i}" aria-label="E se eu passasse por ${F.pts[c.i][0]}?">${item}</button>` : item;
      return `<li${escolhido ? ' class="escolhida"' : ''}>${conteudo}</li>`;
    }).join('');
    $('replayAlternativas').querySelector('summary').textContent = trecho ? 'E se eu passasse por aqui?' : 'Ver detalhes';
    $('replayAlternativas').open = Boolean(trecho);
    $('replayAnterior').disabled = replayIndice === 0;
    $('replayProximo').disabled = replayIndice === quadros.length - 1;
    $('replayPlay').textContent = replayAuto ? 'Pausar' : 'Reproduzir';
    $('replayPlay').setAttribute('aria-pressed', String(replayAuto));
  }
  // análise pós-corrida: a troca única que mais rende e onde o tempo foi embora
  function analisar(de) {
    const seu = rodado(), urg = F.urgente, nome = i => i ? F.pts[i][0] : 'a base', diagnostico = D.diagnosticar(F, rota), fix = diagnostico.fix, dif = diagnostico.dif, eu = D.terreno(F, rota), ela = D.terreno(F, F.melhorRota);
    const txt = fix && fix.tipo === 'urgencia' ? `Primeiro, cumpra a entrega urgente: mova ${nome(fix.cidade)} para a ${fix.t.indexOf(fix.cidade) + 1}ª parada. ${fix.ganho >= 0 ? 'Essa correção mantém ou reduz o tempo total.' : 'Ela acrescenta ' + tm(-fix.ganho) + ', mas atende a restrição.'}` : !fix && !dif.dela.length ? 'Esta já é a melhor rota possível. Não há o que trocar.' : fix ? `A troca que mais rende: ${fix.tipo === 'inverter' ? `inverter a ordem do trecho entre ${nome(fix.de)} e ${nome(fix.ate)}` : `passar em ${nome(fix.cidade)} entre ${nome(fix.entre[0])} e ${nome(fix.entre[1])}`}. Ela economiza ${tm(fix.ganho)}.${W < 760 ? '' : ' No mapa, o brilho marca os trechos que saem e as linhas brancas os que entram.'}`
      : `Nenhuma troca simples encurta esta rota: ela é um ótimo local. A melhor rota muda ${dif.dela.length} trechos de uma vez, os tracejados no mapa.`;
    const linha = (a, b, longa) => `<div${longa ? ' class="longa"' : ''}><dt>${a}</dt><dd>${b}</dd></div>`;
    $('analise').innerHTML = linha('Sua rota', tm(seu)) + linha('Melhor rota', tm(F.melhorKm)) + linha('Diferença', tm(seu - F.melhorKm))
      + (F.zonas.length ? linha('Serra e trânsito', `você +${tm(eu.lento)} · melhor +${tm(ela.lento)}`, 1) : '')
      + (F.rodovias.length ? linha('Rodovias', `você −${tm(eu.rapido)} · melhor −${tm(ela.rapido)}`, 1) : '')
      + (urg && !D.valida(rota, urg) ? linha('Entrega urgente', `${nome(urg.i)} foi a ${rota.indexOf(urg.i) + 1}ª parada; o limite era a ${urg.ate}ª`, 1) : '');
    an = { fix, dif, txt, de: de || 'fim' }; modo = 'analise'; $('resultado').hidden = true; hud();
  }
  function aplicarTroca() {
    if (!an || !an.fix) return; const g = an.fix.ganho, corrigeUrgencia = an.fix.tipo === 'urgencia';
    rota = an.fix.t.slice(); an = null; res = null; modo = 'plano'; usouDica = true;
    if (!piloto) { bip(660, .1); bip(880, .16, .1); }
    aviso = corrigeUrgencia ? 'Urgência corrigida. Confira o prazo total antes de largar. Com ajuda, até 2 selos.' : `Troca aplicada: ${tm(g)} a menos. Com ajuda, a fase vale até 2 selos.`; hud();
  }
  let quadroAtual = now => {
    if (replayAuto && !document.hidden && $('fases').hidden && now - replayUltimo > 4200) {
      if (replayIndice < quadros.length - 1) replayIndice++; else replayAuto = false;
      replayUltimo = now; atualizarReplay();
    }
    return quadros[replayIndice];
  };

  // ---------- painéis ----------
  function hud() {
    const n = F.paradas - rota.length, kmr = rodado(), r = F.rivalNome, urg = F.urgente, plano = modo === 'plano';
    document.body.dataset.modo = modo;
    $('faseTxt').innerHTML = piloto ? `Fase 01<span class="so-largo"> / ${F.regiaoNome}</span>` : `${F.titulo}<span class="so-largo"> · ${F.mundoNome}</span> · contra o ${r}`;
    $('dueloAoVivo').hidden = !piloto || modo !== 'corrida';
    $('corridaRivalNome').textContent = r;
    $('ordemPiloto').hidden = !piloto || !plano;
    if (piloto && plano) {
      const ordem = [F.pts[0][0], ...rota.map(i => F.pts[i][0])];
      if (fechada()) ordem.push(F.pts[0][0]);
      $('ordemPiloto').textContent = `${rota.length}/${F.paradas} paradas · ${ordem.join(' → ')}`;
    }
    const volta = rota.length && !fechada() ? kmr + F.D[rota[rota.length - 1]][0] : kmr, tarde = volta > F.tanque + 1e-6, urgTarde = !D.valida(rota, urg);
    $('rodado').textContent = `Viagem ${tm(kmr)}`; $('tanqueTxt').textContent = `Prazo ${tm(F.tanque)}`;
    $('tanqueFill').style.transform = `scaleX(${clamp(1 - kmr / F.tanque, 0, 1)})`;
    document.querySelector('.tanque').classList.toggle('seco', tarde);
    const urgTxt = urg ? ` Urgente: ${F.pts[urg.i][0]} até a ${urg.ate}ª parada.` : '', abre = FASES.indexOf(F) % 3 === 0;
    $('dica').textContent = modo === 'analise' ? an.txt : !plano ? '' : aviso ? aviso
      : !rota.length ? (F.mundo ? (abre && F.mundo < 5 ? 'Regra nova. ' : '') + F.mundoFala + urgTxt : piloto ? 'Escolha a ordem das 4 paradas e volte à base antes do Ligeiro.' : 'Toque nas cidades na ordem da viagem. O caminhão sai da base e volta a ela.')
      : urgTarde ? `A entrega urgente em ${F.pts[urg.i][0]} já atrasou. Desfaça paradas ou largue assim mesmo.`
      : !fechada() ? `Faltam ${n} ${n === 1 ? 'parada' : 'paradas'}.${tarde ? ' Desse jeito a volta à base passa do prazo.' : ''}`
      : tarde ? `Rota fechada em ${tm(kmr)}, mais do que o prazo. Refaça ou largue assim mesmo.` : `Rota fechada em ${tm(kmr)}. O ${r} já traçou a dele.`;
    $('chips').innerHTML = plano ? F.pts.map((p, i) => i && !rota.includes(i) ? `<button class="chip" data-i="${i}" type="button">${p[0]}</button>` : '').join('') : '';
    $('chips').hidden = !plano || fechada();
    $('desfazer').disabled = !rota.length; $('pedir').innerHTML = fechada() ? 'Analisar<span class="so-largo"> a rota</span>' : '<span class="so-largo">Pedir dica</span><span class="so-estreito">Dica</span>'; $('largada').disabled = !fechada();
    if (piloto && plano && fechada() && !aviso && !tarde && !urgTarde) $('dica').textContent = `Rota fechada · ${tm(F.tanque - kmr)} de folga. Rival: ${r}.`;
    $('pedir').classList.toggle('analisar-rota', fechada());
    document.querySelector('.acoes').hidden = !plano;
    const modal = !$('resultado').hidden || !$('fases').hidden;
    for (const seletor of ['.topo', '.base', '#mapa']) document.querySelector(seletor).inert = modal;
    $('replayPainel').hidden = modo !== 'replay';
    if (modo === 'analise') { $('chips').innerHTML = (an.fix ? '<button class="chip chip--forte" data-an="aplicar" type="button">Aplicar a troca<span class="so-largo"> e continuar</span></button>' : '') + '<button class="chip" data-fechar type="button">' + 'Voltar<span class="so-largo">' + (an.de === 'plano' ? ' à rota' : ' ao resultado') + '</span>' + '</button>'; $('chips').hidden = false; }
    $('analise').hidden = modo !== 'analise';
    for (const b of [$('som2'), $('somTopo')]) b.setAttribute('aria-pressed', String(save.som));
    $('som2').textContent = save.som ? 'Som ligado' : 'Som desligado';
    $('somTopo').title = save.som ? 'Som ligado' : 'Som desligado';
  }
  function abrirFases() {
    const d = D.diario(hoje()), [a, m, dd] = d.data.split('-'), selos = n => `<span class="tile__s">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`, tot = selosTotal();
    const prox = PATENTES.find(p => p[0] > tot);
    let h = `<p class="resumo"><b>${patente(tot)}</b> · ${tot} de ${FASES.length * 3} selos${prox ? ` · faltam ${prox[0] - tot} para ${prox[1]}` : ''}</p>`
      + `<button class="tile tile--dia" data-dia type="button"><b>Desafio do dia</b><small>${dd}/${m}/${a} · ${d.mundoNome} · ${d.regiaoNome} · 10 paradas, iguais para todo mundo${save.dia.seq > 1 && (save.dia.ult === hoje() || save.dia.ult === ontem()) ? ' · sequência de ' + save.dia.seq + ' dias' : ''}</small>${selos(save.e[d.id] || 0)}</button>`;
    D.MUNDOS.forEach((mu, k) => {
      h += `<h3 class="mundo">Mundo ${k + 1} · ${mu.nome}<small>${mu.fala} ${FASES.reduce((s, f) => s + (f.mundo === k ? save.e[f.id] || 0 : 0), 0)} de 9 selos.</small></h3>`
        + FASES.map((f, i) => f.mundo !== k ? '' : `<button class="tile" data-i="${i}" type="button"${liberada(i) ? '' : ' disabled'}><b>Fase ${i + 1}</b><small>${f.regiaoNome} · ${f.paradas} paradas · rival ${f.rivalNome}${liberada(i) ? '' : ' · termine a fase ' + i + ' para abrir'}</small>${selos(save.e[f.id] || 0)}</button>`).join('');
    });
    $('grade').innerHTML = h; $('fases').hidden = false; hud(); $('grade').querySelector('button').focus();
  }

  // ---------- mapa ----------
  function ajustar() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const limpa = document.body.classList.contains('arte-limpa'), estreita = W < 760;
    // o mapa ocupa o que sobra entre a barra do prazo e os controles de baixo, medidos na tela
    const top = limpa ? 70 : document.querySelector('.tanque').getBoundingClientRect().bottom + 26, chave = F.id + modo + W + 'x' + H, medido = H - document.querySelector('.base').getBoundingClientRect().top + 26, lado = limpa ? 150 : estreita ? 46 : 130;
    if (chave !== botChave) { botChave = chave; botMax = 0; } botMax = Math.max(botMax, medido); const bot = limpa ? 70 : botMax;
    const la = F.pts.map(p => p[1]), lo = F.pts.map(p => p[2]), la0 = Math.min(...la), la1 = Math.max(...la), lo0 = Math.min(...lo), lo1 = Math.max(...lo);
    const latC = (la0 + la1) / 2, lonC = (lo0 + lo1) / 2, cs = Math.cos(latC * Math.PI / 180);
    const painel = piloto && modo === 'replay' && !estreita ? $('replayPainel').offsetWidth + 40 : 0;
    const baixo = piloto && modo === 'replay'
      ? estreita ? H - $('replayPainel').getBoundingClientRect().top + 16 : 54 : bot;
    const margem = piloto ? estreita ? 53 : 145 : lado;
    const largura = Math.max(W - painel - 2 * margem, 72);
    const altura = Math.max(H - top - baixo, 72);
    V = { bot: baixo, latC, lonC, cs, k: Math.min(largura / ((lo1 - lo0) * cs), altura / (la1 - la0)),
      cx: (W - painel) / 2, cy: top + altura / 2, topo: top, limite: W - painel, altura, largura };
  }
  const proj = (lat, lon) => [V.cx + (lon - V.lonC) * V.cs * V.k, V.cy - (lat - V.latC) * V.k];
  const P = i => proj(F.pts[i][1], F.pts[i][2]);
  const ciclo = (t, aberta) => aberta ? [0, ...t] : [0, ...t, 0];
  function caminho(c, ate) { // desenha o ciclo c até o custo `ate` (ou inteiro)
    ctx.beginPath(); ctx.moveTo(...P(c[0])); let s = 0;
    for (let i = 1; i < c.length; i++) {
      const d = F.D[c[i - 1]][c[i]], a = P(c[i - 1]), b = P(c[i]);
      if (ate == null || ate >= s + d) ctx.lineTo(b[0], b[1]); else { const f = clamp((ate - s) / (d || 1), 0, 1); ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); break; }
      s += d;
    }
  }
  function ponto(c, ate) {
    let s = 0;
    for (let i = 1; i < c.length; i++) {
      const d = F.D[c[i - 1]][c[i]];
      if (ate <= s + d || i === c.length - 1) { const f = clamp((ate - s) / (d || 1), 0, 1), a = P(c[i - 1]), b = P(c[i]); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), sentido: c[i - 1] < c[i] ? 1 : -1 }; }
      s += d;
    }
  }
  // uma estrada: faixa colorida com a linha tracejada no meio
  function estrada(c, cor, larg, ate, alfa, now) { // estrada: núcleo fino com um halo largo e suave
    if (piloto) {
      const tracejada = cor === cores.rival;
      ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = larg >= 5 ? 2.6 : larg * .8;
      ctx.globalAlpha = alfa; ctx.lineCap = 'round';
      if (tracejada) ctx.setLineDash([5, 7]);
      let s = 0;
      for (let i = 1; i < c.length; i++) {
        const custo = F.D[c[i - 1]][c[i]];
        const fracao = ate == null ? 1 : clamp((ate - s) / (custo || 1), 0, 1);
        if (fracao <= 0) break;
        const [x, y] = P(c[i - 1]), [bx, by] = P(c[i]), dx = bx - x, dy = by - y;
        const tamanho = Math.hypot(dx, dy) || 1;
        const sentido = c[i - 1] < c[i] ? 1 : -1;
        const separacao = modo === 'plano' || cor === INK ? 0 : (tracejada ? 3.5 : -3.5) * sentido;
        const ox = -dy / tamanho * separacao, oy = dx / tamanho * separacao;
        ctx.beginPath(); ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + dx * fracao + ox, y + dy * fracao + oy); ctx.stroke();
        s += custo;
      }
      ctx.restore();
      return;
    }
    ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = cor; ctx.setLineDash([]);
    if (larg >= 5) { ctx.globalAlpha = alfa * .16; ctx.lineWidth = larg * 2.8; caminho(c, ate); ctx.stroke(); }
    ctx.globalAlpha = alfa; ctx.lineWidth = larg >= 5 ? larg * .5 : larg; caminho(c, ate); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function caixa(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function caminhao(q, cor) {
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang); ctx.fillStyle = cor; ctx.strokeStyle = BG; ctx.lineWidth = 2.5;
    caixa(-24, -8, 30, 16, 3); ctx.fill(); ctx.stroke(); caixa(8, -7, 11, 14, 3); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  const fonte = (peso, tam, fam) => { ctx.font = `${peso} ${tam}px ${fam === 'm' ? '"JetBrains Mono", ui-monospace, monospace' : fam === 'd' ? '"Epilogue", system-ui, sans-serif' : '"Epilogue", system-ui, sans-serif'}`; };
  // o terreno do mundo: serra (hachuras e curvas de nível), trânsito (anéis tracejados) e rodovias (pista dupla)
  function terreno(now) {
    const esc = V.k / (111.2 * 1.25);
    for (const z of F.zonas) {
      const [x, y] = proj(z.lat, z.lon), r = z.raio * esc;
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
      if (z.tipo === 'serra') {
        ctx.fillStyle = INK; ctx.globalAlpha = .05; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.globalAlpha = .13; ctx.beginPath();
        for (let d = -2 * r; d < 2 * r; d += 9) { ctx.moveTo(x + d - r, y + r); ctx.lineTo(x + d + r, y - r); } ctx.stroke();
        ctx.globalAlpha = .2; [.72, .46, .22].forEach((f, i) => { ctx.beginPath(); ctx.ellipse(x + r * .06 * i, y - r * .05 * i, r * f, r * f * .82, .4, 0, 7); ctx.stroke(); });
      } else {
        ctx.fillStyle = ACC; ctx.globalAlpha = .1; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        ctx.strokeStyle = ACC; ctx.lineWidth = 1.5; ctx.globalAlpha = .4; ctx.setLineDash([3, 6]);
        [.7, .4].forEach((f, i) => { ctx.lineDashOffset = parado || ARTE ? 0 : (i ? 1 : -1) * now / 90; ctx.beginPath(); ctx.arc(x, y, r * f, 0, 7); ctx.stroke(); }); ctx.setLineDash([]);
      }
      ctx.restore(); ctx.globalAlpha = z.tipo === 'serra' ? .3 : .6; ctx.strokeStyle = z.tipo === 'serra' ? INK : ACC; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const [i, j] of F.rodovias) {
      const a = P(i), b = P(j), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * 5, ny = (b[0] - a[0]) / l * 5;
      ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.globalAlpha = .05; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      ctx.globalAlpha = .28; ctx.lineWidth = 1;
      [1, -1].forEach(s => { ctx.beginPath(); ctx.moveTo(a[0] + nx * s, a[1] + ny * s); ctx.lineTo(b[0] + nx * s, b[1] + ny * s); ctx.stroke(); }); ctx.globalAlpha = 1;
    }
  }
  function desenhar(now) {
    ajustar(); ctx.clearRect(0, 0, W, H);
    if (piloto && modo === 'fim' && !$('resultado').hidden) {
      const painel = $('resultado').querySelector('.folha__in').getBoundingClientRect();
      const estreita = W < 761;
      $('resultado').toggleAttribute('data-painel-alto', estreita && painel.top < 78);
      const area = estreita ? { x: 0, y: 48, largura: W, altura: Math.max(110, painel.top - 55) }
        : { x: 20, y: 0, largura: painel.left - 40, altura: H };
      const entrada = parado ? 1 : clamp((now - fimEm) / 420, 0, 1);
      P1.desenharComposicao(ctx, F.D, rota, F.rivalRota, area, cores, entrada);
      return;
    }
    if (piloto) {
      const cx = V.cx, cy = V.cy, rx = Math.min(V.limite * .46, V.largura * .78 + 50), ry = V.altura * .65;
      ctx.fillStyle = cores.malha;
      for (let y = Math.max(100, cy - ry); y < Math.min(H, cy + ry); y += 13) {
        for (let x = Math.max(16, cx - rx); x < Math.min(V.limite - 16, cx + rx); x += 13) {
          const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
          if (d < 1) { ctx.globalAlpha = .76 * (1 - d * d); ctx.fillRect(x, y, 1.5, 1.5); }
        }
      }
      ctx.globalAlpha = 1;
    } else {
      // paralelos e meridianos de 1 em 1 grau
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.globalAlpha = .03;
      for (let la = Math.ceil(V.latC - (H - V.cy) / V.k); la <= V.latC + V.cy / V.k; la++) { const y = proj(la, 0)[1]; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      for (let lo = Math.ceil(V.lonC - V.cx / V.k / V.cs); lo <= V.lonC + (W - V.cx) / V.k / V.cs; lo++) { const x = proj(0, lo)[0]; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      // o nome da região, grande, atrás de tudo
      ctx.globalAlpha = .035; ctx.fillStyle = INK; fonte(400, 100, 'd'); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      fonte(400, Math.min(240, 100 * W * .94 / ctx.measureText(F.regiaoNome).width), 'd');
      ctx.fillText(F.regiaoNome, W * .03, H - (document.body.classList.contains('arte-limpa') ? 40 : V.bot - 16)); ctx.globalAlpha = 1;
    }
    terreno(now);

    const meu = ciclo(rota, !fechada()), rival = ciclo(F.rivalRota), seu = rodado();
    let ordem = rota, q = null;
    if (modo === 'plano') {
      if (rota.length) {
        let visivel = null;
        if (piloto && !parado && gesto?.tipo === 'entrada') {
          const de = rota.at(-2) || 0, custo = F.D[de][gesto.cidade];
          const volta = fechada() ? F.D[gesto.cidade][0] : 0;
          const p = clamp((now - gesto.inicio) / 160, 0, 1);
          visivel = seu - custo - volta + (custo + volta) * (1 - (1 - p) ** 3);
        }
        estrada(meu, ACC, 6, visivel, 1, now);
      }
      if (piloto && !parado && gesto?.tipo === 'saida') {
        const p = clamp((now - gesto.inicio) / 130, 0, 1);
        estrada([gesto.de, gesto.cidade], ACC, 5, F.D[gesto.de][gesto.cidade] * (1 - p), .75, now);
      }
      if (hover && !rota.includes(hover)) { const a = P(rota.length ? rota[rota.length - 1] : 0), b = P(hover); ctx.strokeStyle = piloto ? INK : ACC; ctx.globalAlpha = .7; ctx.lineWidth = 2; ctx.setLineDash([2, 7]); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    } else if (modo === 'corrida') {
      const t = ARTE ? (ARTE === 1 ? .58 : .46) * 6500 : now - t0, fimSeu = Math.min(seu, F.tanque), v = Math.max(fimSeu, F.rivalKm) / 6500;
      const corRival = piloto ? cores.rival : INK;
      estrada(rival, corRival, 2, null, .22, now); estrada(meu, ACC, 2, null, .3, now);
      const kr = Math.min(F.rivalKm, v * t), km = Math.min(fimSeu, v * t);
      estrada(rival, corRival, 5, kr, 1, now); estrada(meu, ACC, 6, km, 1, now);
      q = [[ponto(rival, kr), corRival], [ponto(meu, km), ACC]];
      const eu = tm(Math.max(0, seu - km)), ele = tm(Math.max(0, F.rivalKm - kr));
      if (piloto) {
        if ($('corridaEu').textContent !== eu) $('corridaEu').textContent = eu;
        if ($('corridaRival').textContent !== ele) $('corridaRival').textContent = ele;
      } else {
        const txt = `Faltam ${eu} para você e ${ele} para o ${F.rivalNome}. Toque no mapa para pular.`;
        if ($('dica').textContent !== txt) $('dica').textContent = txt;
      }
      if (!ARTE && t > 6500 + 600) terminar();
    } else if (modo === 'fim') { estrada(rival, INK, 3, null, .55, now); estrada(meu, ACC, 6, null, 1, now); }
    else if (modo === 'replay') {
      const f = quadroAtual(now);
      if (!f) { modo = 'fim'; $('resultado').hidden = false; hud(); }
      else {
        if (piloto && f.candidatos && f.de !== undefined) {
          const anterior = f.t.slice(0, -1);
          const seguindoJuntos = anterior.every((cidade, i) => rota[i] === cidade);
          if (anterior.length) estrada(ciclo(anterior, true), INK, 2, null, .4, now);
          if (simulacao?.rota) estrada(ciclo(simulacao.rota), cores.simulacao, 3, null, 1, now);
          if (seguindoJuntos) estrada([f.de, rota[anterior.length]], ACC, 6, null, 1, now);
          estrada([f.de, f.para], cores.rival, 5, null, 1, now);
          ordem = anterior;
        } else {
          estrada(meu, ACC, 2, null, .35, now);
          estrada(ciclo(f.t, f.aberta), piloto ? cores.rival : INK, 5, null, 1, now);
          ordem = f.t;
        }
        if (f.troca) { ctx.strokeStyle = ACC; ctx.lineWidth = 12; ctx.globalAlpha = .45; f.troca.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }); ctx.globalAlpha = 1; }
        if ($('dica').textContent) $('dica').textContent = '';
      }
    }
    // análise: o halo marca os trechos que saem, as linhas brancas os que entram; sem troca possível, mostra tudo o que difere da melhor rota
    if (modo === 'analise') {
      const linhas = (es, larg, alfa, traco) => { ctx.strokeStyle = INK; ctx.lineWidth = larg; ctx.lineCap = 'round'; ctx.globalAlpha = alfa; ctx.setLineDash(traco || []); es.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }); ctx.setLineDash([]); ctx.globalAlpha = 1; };
      const sai = an.fix ? an.fix.sai : an.dif.meus;
      ctx.strokeStyle = ACC; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.globalAlpha = parado || ARTE ? .42 : .3 + .16 * Math.sin(now / 260); sai.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }); ctx.globalAlpha = 1;
      estrada(meu, ACC, 5, null, 1, now);
      if (an.fix) { linhas(an.dif.dela, 1.5, .3, [4, 7]); linhas(an.fix.entra, 4, 1); } else linhas(an.dif.dela, 3, .95, [7, 7]);
    }
    // tempo de cada trecho da sua rota
    const pils = [], pilula = (txt, x, y) => { fonte(400, 12, 'm'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(txt).width + 12; pils.push([x - w / 2, y - 10, x + w / 2, y + 10]); ctx.fillStyle = BG; caixa(x - w / 2, y - 10, w, 20, 10); ctx.fill(); ctx.fillStyle = ACC; ctx.fillText(txt, x, y + 1); };
    if ((modo === 'plano' || modo === 'fim' || modo === 'analise') && rota.length) for (let i = 1; i < meu.length; i++) {
      if (W < 760 && (modo !== 'plano' || i < meu.length - 1)) continue; // no celular, só o trecho recém-traçado
      const a = P(meu[i - 1]), b = P(meu[i]); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 150) continue;
      pilula(tm(F.D[meu[i - 1]][meu[i]]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    // nomes: tenta à direita, à esquerda, abaixo e acima do ponto; se todos baterem em outro nome, fica sem
    const usados = F.pts.map((_, i) => { const [x, y] = P(i), r = i ? 11 : 17; return [x - r, y - r, x + r, y + r]; }).concat(pils); // nomes também desviam dos tempos dos trechos // o próprio ponto: menor que a distância do nome, senão o nome bate nele e some
    function rotulo(txt, x, y, d, cor) {
      fonte(500, piloto && W >= 761 ? 15 : 13, 't'); const w = ctx.measureText(txt).width, lados = x > W - 190 ? [1, 0, 2, 3] : [0, 1, 2, 3];
      for (const l of lados) {
        const cx = l === 0 ? x + d : l === 1 ? x - d - w : x - w / 2, cy = l === 2 ? y + d + 8 : l === 3 ? y - d - 8 : y, r = [cx - 3, cy - 10, cx + w + 3, cy + 10];
        if (r[0] < 4 || r[2] > V.limite - 4 || (piloto && (r[1] < V.topo - 14 || r[3] > H - V.bot + 13)) || usados.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue; // dentro da tela e sem bater em outro nome
        usados.push(r); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = BG; ctx.strokeText(txt, cx, cy); ctx.fillStyle = cor; ctx.fillText(txt, cx, cy); return;
      }
    }
    { const [x, y] = P(0); rotulo(piloto && W <= 760 ? F.pts[0][0] : F.pts[0][0] + ', base', x, y, piloto ? 24 : 22, piloto ? INK : ACC); }
    // cidades
    const urg = F.urgente;
    for (let i = 1; i < F.pts.length; i++) {
      const [x, y] = P(i), n = ordem.indexOf(i), branca = modo === 'replay', eUrg = urg && urg.i === i;
      if (eUrg) { ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      if (i === dicaAlvo && modo === 'plano') { const k = parado ? .5 : (now % 1200) / 1200; ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, y, 12 + k * 20, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      if (piloto && n < 0) {
        ctx.strokeStyle = cores.malha; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 24); ctx.stroke();
      }
      if (piloto && !parado && gesto?.tipo === 'entrada' && gesto.cidade === i && modo === 'plano') {
        const p = clamp((now - gesto.inicio) / 290, 0, 1);
        ctx.strokeStyle = ACC; ctx.lineWidth = 1; ctx.globalAlpha = .7 * (1 - p);
        ctx.beginPath(); ctx.arc(x, y, 12 + 19 * p, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.beginPath(); ctx.arc(x, y, n < 0 ? (i === hover ? 9 : 7) : 12, 0, 7); ctx.fillStyle = n < 0 ? BG : branca ? INK : ACC; ctx.fill(); ctx.lineWidth = n < 0 ? 1.5 : 2.5; ctx.strokeStyle = n < 0 ? (i === hover ? ACC : INK) : BG; ctx.stroke();
      if (n >= 0) { ctx.fillStyle = BG; fonte(500, 12, 'm'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n + 1, x, y + 1); }
      rotulo(F.pts[i][0] + (eUrg ? `, urgente: até a ${urg.ate}ª` : ''), x, y, eUrg ? 25 : n < 0 ? 14 : 21, eUrg ? ACC : INK);
    }
    for (const z of F.zonas) { const [x, y] = proj(z.lat, z.lon); rotulo(z.tipo === 'serra' ? 'Serra, trecho lento' : 'Trânsito parado', x, y, z.raio * V.k / (111.2 * 1.25) * .5, z.tipo === 'serra' ? MUT : ACC); }
    F.rodovias.forEach(([i, j], k) => { if (k) return; const a = P(i), b = P(j); rotulo('Rodovia', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 12, MUT); });
    // a base: um losango
    const [bx, by] = P(0);
    if (piloto) {
      ctx.fillStyle = BG; ctx.fillRect(bx - 10, by - 10, 20, 20);
      ctx.fillStyle = INK; ctx.fillRect(bx - 7, by - 7, 14, 14);
    } else {
      ctx.beginPath(); ctx.moveTo(bx, by - 16); ctx.lineTo(bx + 16, by); ctx.lineTo(bx, by + 16); ctx.lineTo(bx - 16, by); ctx.closePath();
      ctx.fillStyle = ACC; ctx.fill(); ctx.strokeStyle = BG; ctx.lineWidth = 3; ctx.stroke();
    }
    // quanto custa o próximo trecho, antes de tocar
    if (modo === 'plano' && hover && !rota.includes(hover)) { const [x, y] = P(hover); pilula('+ ' + tm(F.D[rota.length ? rota[rota.length - 1] : 0][hover]), x, y - 26); }
    if (q) q.forEach(([p, cor]) => {
      if (!piloto) { caminhao(p, cor); return; }
      const offset = (cor === ACC ? -1 : 1) * 5.5 * p.sentido;
      const x = p.x - Math.sin(p.ang) * offset, y = p.y + Math.cos(p.ang) * offset;
      ctx.fillStyle = cor; ctx.strokeStyle = BG; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (cor === ACC) ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      else ctx.rect(x - 5.5, y - 5.5, 11, 11);
      ctx.fill(); ctx.stroke();
    });
  }
  function laco(now) { desenhar(now); if (!ARTE) requestAnimationFrame(laco); }

  // ---------- entrada ----------
  function alvo(e) { if (!V) return 0; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let m = 0, md = RAIO; for (let i = 1; i < F.pts.length; i++) { const [px, py] = P(i), d = Math.hypot(px - x, py - y); if (d < md) { md = d; m = i; } } return m; }
  cv.addEventListener('pointerdown', e => {
    if (modo === 'corrida') { if (piloto) terminar(); else t0 = performance.now() - 6500; return; }
    const cidade = alvo(e);
    if (piloto && modo === 'replay' && cidade) { simular(cidade); return; }
    parar(cidade);
  });
  cv.addEventListener('pointermove', e => { if (modo !== 'plano' || e.pointerType === 'touch') return; const a = alvo(e); hover = rota.includes(a) ? 0 : a; cv.style.cursor = hover ? 'pointer' : 'crosshair'; });
  cv.addEventListener('pointerleave', () => { hover = 0; });
  $('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('fechar' in b.dataset) { modo = modo === 'analise' && an.de === 'plano' ? 'plano' : 'fim'; an = null; $('resultado').hidden = modo !== 'fim'; hud(); } else if (b.dataset.an === 'aplicar') aplicarTroca(); else {
      const cidade = +b.dataset.i;
      parar(cidade);
      if (piloto) ($('chips').querySelector('button') || $('largada')).focus({ preventScroll: true });
    }
  });
  $('chips').addEventListener('focusin', e => { if (piloto && e.target.dataset.i) hover = +e.target.dataset.i; });
  $('chips').addEventListener('focusout', e => { if (piloto && !e.currentTarget.contains(e.relatedTarget)) hover = 0; });
  $('desfazer').onclick = () => {
    const cidade = rota.pop(); dicaAlvo = 0; aviso = '';
    if (piloto && cidade) {
      gesto = { tipo: 'saida', inicio: performance.now(), cidade, de: rota.at(-1) || 0 };
      somPiloto('desfazer');
    } else bip(165, .1, 0, 'triangle');
    hud();
    if (piloto && !rota.length) $('chips').querySelector('button')?.focus({ preventScroll: true });
  };
  $('verResultado').onclick = () => { if (modo === 'corrida') terminar(); };
  $('pedir').onclick = pedirDica;
  $('largada').onclick = largar;
  $('somTopo').onclick = $('som2').onclick = () => {
    save.som = !save.som; gravar(); hud();
    if (save.som) {
      if (piloto) somPiloto('replay'); else bip(440, .1);
    } else {
      sons.parar();
      if (ac?.state === 'running') ac.close().catch(() => {});
      ac = null;
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) sons.parar(); });
  $('abrirFases').onclick = abrirFases;
  $('fecharFases').onclick = () => { $('fases').hidden = true; hud(); $('abrirFases').focus(); };
  $('grade').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; carregar('dia' in b.dataset ? D.diario(hoje()) : FASES[+b.dataset.i]); });
  const acaoRes = e => {
    const b = e.target.closest('button'), a = b && b.dataset.a; if (!a) return;
    if (a === 'exportar') { try { sessionStorage.setItem('duelo.transferencia', JSON.stringify({ versao: 1, titulo: F.titulo + ' · ' + F.regiaoNome, pontos: [F.pts[0], ...rota.map(i => F.pts[i])], retorno: true, fixarDestino: false, notas: '' })); location.href = 'criar.html'; } catch (e) { b.textContent = 'Armazenamento indisponível'; } } else if (a === 'prox') carregar(FASES[FASES.indexOf(F) + 1]); else if (a === 'de-novo') carregar(F); else if (a === 'editar') { modo = 'plano'; $('resultado').hidden = true; aviso = 'Sua tentativa foi preservada. Desfaça as últimas paradas ou peça uma análise.'; hud(); } else if (a === 'replay') replay(); else if (a === 'analise') analisar();
    else if (a === 'copiar') {
      const [, m, d] = F.data.split('-'), txt = `Duelo de Rotas, desafio de ${d}/${m} (${F.mundoNome}): ${res.st} de 3 selos, ${D.noPrazo(res.seu, F, rota) && Math.abs(res.seu - F.melhorKm) < 1e-6 ? 'na melhor rota possível' : (res.seu / F.melhorKm * 100 - 100).toFixed(1).replace('.', ',') + '% acima da melhor rota'}.${save.dia.seq > 1 ? ' Sequência de ' + save.dia.seq + ' dias.' : ''}`;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = 'Resultado copiado'; }, () => { b.textContent = txt; });
    }
  };
  $('resAcoes').addEventListener('click', acaoRes); $('resMais').addEventListener('click', acaoRes);
  const fecharReplay = () => {
    replayAuto = false; simulacao = null; modo = 'fim'; $('resultado').hidden = false; hud();
    $('resultado').querySelector('[data-a="replay"]').focus({ preventScroll: true });
  };
  let alternativaAtiva;
  function simular(cidade) {
    const quadro = quadros[replayIndice];
    if (quadro.de === undefined || !quadro.candidatos?.some(c => c.i === cidade)) return;
    replayAuto = false; atualizarReplay();
    alternativaAtiva = cidade;
    const alternativa = P1.simularEscolha(D, F, quadro.t.slice(0, -1), cidade);
    simulacao = alternativa;
    $('replaySimulacao').hidden = false;
    $('simulacaoTexto').textContent = alternativa
      ? `Por ${F.pts[cidade][0]} · ${tm(alternativa.custo)} no total com a melhor continuação até a base.`
      : 'Esta opção não cumpre o prazo da entrega urgente.';
    $('voltarDoTeste').focus();
  }
  $('replayOpcoes').addEventListener('click', e => {
    const botao = e.target.closest('[data-cidade]');
    if (piloto && botao) simular(+botao.dataset.cidade);
  });
  $('voltarDoTeste').onclick = () => {
    simulacao = null; $('replaySimulacao').hidden = true;
    $('replayOpcoes').querySelector(`[data-cidade="${alternativaAtiva}"]`)?.focus();
  };
  $('replayFechar').onclick = fecharReplay;
  function mudarPasso(delta) {
    replayAuto = false;
    replayIndice = clamp(replayIndice + delta, 0, quadros.length - 1);
    atualizarReplay();
    if (piloto) {
      somPiloto('replay');
      if (document.activeElement?.disabled || document.activeElement === document.body) {
        (delta > 0 ? $('replayAnterior') : $('replayProximo')).focus({ preventScroll: true });
      }
    }
  }
  $('replayAnterior').onclick = () => mudarPasso(-1);
  $('replayProximo').onclick = () => mudarPasso(1);
  $('replayPlay').onclick = () => { if (replayIndice === quadros.length - 1) replayIndice = 0; replayAuto = !replayAuto; replayUltimo = performance.now(); atualizarReplay(); };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('fases').hidden) $('fecharFases').click();
      else if (modo === 'replay' && !$('replaySimulacao').hidden) $('voltarDoTeste').click();
      else if (modo === 'replay') fecharReplay();
    }
    const modal = !$('fases').hidden ? $('fases') : !$('resultado').hidden ? $('resultado') : null;
    if (modal && e.key === 'Tab') {
      const bs = [...modal.querySelectorAll('button:not(:disabled), a[href]')], first = bs[0], last = bs.at(-1);
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  // ---------- início ----------
  if (ARTE) {
    // cenas fixas: [fase, modo]. 1 e 6 saem sem os painéis
    const cena = { 1: [16, 'corrida'], 2: [5, 'plano'], 3: [15, 'corrida'], 4: [1, 'fim'], 5: [7, 'replay'], 6: [8, 'plano'], 7: [13, 'plano'] }[ARTE] || [0, 'plano'];
    if (ARTE === 1 || ARTE === 6) document.body.classList.add('arte-limpa');
    carregar(FASES[cena[0]]);
    rota = ARTE === 2 || ARTE === 7 ? F.melhorRota.slice(0, 4) : ARTE === 4 || ARTE === 6 ? F.melhorRota.slice() : ARTE === 1 ? D.doisOpt(F.D, F.gulosoRota, null, F.urgente) : F.gulosoRota.slice();
    if (ARTE === 2 || ARTE === 7) hover = F.melhorRota[4];
    if (cena[1] === 'corrida') modo = 'corrida';
    if (cena[1] === 'fim') terminar();
    if (cena[1] === 'replay') { replay(); replayIndice = Math.min(quadros.length - 2, F.paradas - 1); atualizarReplay(); $('replayPainel').querySelector('details').open = true; }
    hud();
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { desenhar(0); setTimeout(() => desenhar(0), 300); });
    addEventListener('resize', () => desenhar(0));
  } else {
    const dia = params.has('dia'), n = +params.get('fase'), prox = FASES.findIndex((f, i) => liberada(i) && !(save.e[f.id] >= 1));
    carregar(dia ? D.diario(hoje()) : FASES[n && n <= FASES.length && liberada(n - 1) ? n - 1 : prox < 0 ? 0 : prox]);
    requestAnimationFrame(laco);
  }
})();
