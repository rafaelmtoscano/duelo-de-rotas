/* Duelo de Rotas: tela do jogo. As regras estão em engine.js; aqui ficam o mapa, a corrida e os painéis. */
(function () {
  'use strict';
  const D = window.Duelo, P1 = window.PilotoRotas, $ = id => document.getElementById(id);
  const cv = $('mapa'), ctx = cv.getContext('2d');
  const estilo = getComputedStyle(document.body), cor = nome => estilo.getPropertyValue(nome).trim();
  const [BG, INK, ACC, MUT] = ['--p-bg', '--p-ink', '--p-accent', '--p-muted'].map(cor);
  const cores = { texto: INK, jogador: ACC, rival: cor('--rota-rival'), malha: cor('--rota-malha'), simulacao: cor('--rota-relevo') };
  const terrenoCores = {
    serra: cor('--serra'),
    rodovia: cor('--rodovia'),
    transito: cor('--transito'),
  };
  const contornos = P1.contornosSerra(22);
  const nomeTerreno = { serra: 'Serra', rodovia: 'Rodovia', transito: 'Trânsito' };
  const fundo = $('mapaFundo');
  let gesto, fimEm = 0, simulacao = null, resultadoPorTempo = false;
  const sons = P1.criarSons();
  const tocar = acao => { if (save.som && !ARTE) sons.tocar(acao); };
  const params = new URLSearchParams(location.search), ARTE = +params.get('arte') || 0; // ?arte=N congela uma cena para as capturas do site
  const chaveSave = 'duelo.v2';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const movimento = matchMedia('(prefers-reduced-motion: reduce)');
  let parado = movimento.matches;
  movimento.addEventListener('change', () => {
    parado = movimento.matches;
    if (parado && modo === 'corrida') terminar();
    if (parado && automatico) reproduzir(false);
  });
  function realcar(elemento) {
    if (parado || ARTE || !elemento.animate) return;
    elemento.animate([{opacity:.45, translate:'0 5px'}, {opacity:1, translate:'none'}],
      {duration:250, easing:'cubic-bezier(.22,.82,.24,1)'});
  }
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hoje = () => iso(new Date()), ontem = () => iso(new Date(Date.now() - 864e5));
  // o custo de uma rota é tempo de viagem: "31 h 20", "45 min"
  const minutos = c => Math.round(D.horas(c) * 60);
  const formatarMinutos = m => {
    const h = Math.floor(m / 60), r = m % 60;
    return h ? h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : '') : r + ' min';
  };
  const tm = c => formatarMinutos(minutos(c));

  let save = { tempos: {}, e: {}, som: false, dia: { ult: '', seq: 0 } };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(chaveSave))); } catch (e) { /* sem armazenamento: joga sem guardar */ }
  const gravar = () => { try { localStorage.setItem(chaveSave, JSON.stringify(save)); } catch (e) { /* idem */ } };
  const FASES = D.FASES.map((_, i) => D.fase(i));
  const liberada = i => P1.faseLiberada(i, save.e);
  // patentes: a soma dos selos da campanha
  const PATENTES = [[0, 'Ajudante'], [8, 'Motorista'], [18, 'Carreteiro'], [30, 'Roteirista'], [44, 'Mestre das rotas']];
  const RAIO = matchMedia('(pointer: coarse)').matches ? 38 : 30; // alcance do toque em volta de uma cidade
  const selosTotal = () => FASES.reduce((s, f) => s + (save.e[f.id] || 0), 0);
  const patente = n => PATENTES.filter(p => n >= p[0]).pop()[1];

  let botChave = '', botMax = 0; // altura dos controles de baixo: só cresce dentro de um modo, para o mapa não pular quando a frase muda
  let F, rota = [], modo = 'plano', t0 = 0, hover = 0, res = null, quadros = null, W = 0, H = 0, V = null, usouDica = false, dicaAlvo = 0, aviso = '', an = null;

  // ---------- estado ----------
  let edicoes = [], origem = 0, arraste = null, inverter = false;
  function limparEdicao() {
    origem = 0; arraste = null; inverter = false; hover = 0;
  }
  let exemploAte = 0, visto = false, entradaMapa = 0;
  function carregar(f) {
    if (!visto && !ARTE) exemploAte = performance.now() + 3300;
    visto = true;
    limparEdicao(); edicoes = [];
    F = f;
    entradaMapa = performance.now();
    fundo.dataset.regiao = f.regiao;
    realcarFundo();
    resultadoPorTempo = false;
    rota = []; res = null; quadros = null; gesto = null; simulacao = null; hover = 0;
    modo = 'plano'; usouDica = false; dicaAlvo = 0; aviso = ''; an = null;
    $('resultado').hidden = true; $('fases').hidden = true; hud();
    realcar($('faseTxt'));
  }
  const fechada = () => rota.length === F.paradas;
  function rodado(t = rota) { let s = 0; t.forEach((c, i) => { s += F.D[i ? t[i - 1] : 0][c]; }); return t.length === F.paradas ? s + F.D[t.at(-1)][0] : s; }
  function parar(i) {
    if (modo !== 'plano' || !i || rota.includes(i)) return;
    exemploAte = 0;
    limparEdicao(); edicoes.push(rota.slice());
    gesto = { tipo: 'entrada', inicio: performance.now(), cidade: i };
    tocar('parada');
    rota.push(i); hover = 0; dicaAlvo = 0; aviso = ''; hud();
    realcar($('contagemParadas')); realcar($('previewTrecho')); realcarFundo();
  }
  function largar() {
    if (!fechada() || modo !== 'plano') return;
    limparEdicao(); modo = 'corrida'; t0 = performance.now();
    if (parado) { terminar(true); return; }
    tocar('largada'); hud(); $('verResultado').focus({ preventScroll: true });
  }
  // a dica mostra a próxima parada da melhor rota e limita a fase a 2 selos
  function pedirDica() {
    if (modo !== 'plano') return;
    if (fechada()) { usouDica = true; analisar('plano'); return; } // rota fechada: a dica vira a análise, antes da corrida
    usouDica = true;
    try {
      const melhor = D.otimizar(F.D, { prefixo: rota, urgente: F.urgente });
      dicaAlvo = melhor.rota[rota.length];
      aviso = `${F.pts[dicaAlvo][0]} · ${tm(melhor.custo)} no total · até 2 selos.`;
    } catch (e) { aviso = 'Desfaça uma parada para entregar a tempo.'; }
    tocar('controle');
    hud(); realcar($('dica'));
  }

  const duracaoTrecho = 1850;
  let trechoAtivo = 0, automatico = false, inicioTrecho = 0, pausa = duracaoTrecho;
  function reproduzir(ativo) {
    if (!ativo && automatico) pausa = Math.min(duracaoTrecho, performance.now() - inicioTrecho);
    automatico = ativo;
    $('animar').textContent = ativo ? 'Ⅱ' : '▶';
    $('animar').setAttribute('aria-label', ativo ? 'Pausar comparação' : 'Reproduzir comparação');
    agendar();
  }
  function selecionarTrecho(indice) {
    trechoAtivo = indice;
    inicioTrecho = performance.now();
    pausa = duracaoTrecho;
    const t = res.trechos[indice];
    $('trecho').value = indice + 1;
    [...$('barras').children].forEach((b,i) => b.classList.toggle('atual', i === indice));
    const ganho = minutos(t.outro) - minutos(t.eu);
    const saldo = !ganho ? 'Mesmo tempo'
      : (ganho > 0 ? 'Ganhou ' : 'Perdeu ') + formatarMinutos(Math.abs(ganho));
    $('etapaTempo').textContent = indice === rota.length ? 'Volta à base' : 'Trecho ' + (indice+1) + '/' + res.trechos.length;
    $('saldoTempo').textContent = saldo;
    const linha = (quem, caminho, custo) => `<div><b>${quem}</b><span>${caminho.map(i=>F.pts[i][0]).join(' → ')}</span><strong>${tm(custo)}</strong></div>`;
    $('caminhos').innerHTML = linha('Você', t.jogador, t.eu) + linha(F.rivalNome, t.rival, t.outro);
    const descricao = [...$('caminhos').children].map(el => [...el.children].map(c=>c.textContent).join(' '));
    $('trecho').setAttribute('aria-valuetext', [$('etapaTempo').textContent, saldo, ...descricao].join('. '));
    realcar($('caminhos')); agendar();
  }
  function iniciarComparacao() {
    res.trechos = P1.compararTrechos(F.D,rota,F.rivalRota);
    const max = Math.max(1,...res.trechos.map(t=>Math.abs(t.ganho)));
    $('trecho').max = res.trechos.length;
    $('regua').style.setProperty('--passo', 100 / res.trechos.length + '%');
    $('barras').innerHTML = res.trechos.map(t =>
      `<i class="${t.ganho < 0 ? 'perda' : ''}" style="--nivel:${Math.max(2,Math.round(16*Math.abs(t.ganho)/max))}px"></i>`).join('');
    $('extras').hidden = true;
    $('maisResultado').textContent = 'Mais opções';
    $('maisResultado').setAttribute('aria-expanded','false');
    $('comparador').hidden = false;
    $('resAcoes').hidden = false;
    reproduzir(!parado && !ARTE);
    selecionarTrecho(0);
  }
  $('animar').onclick = () => {
    if (!automatico) {
      if (pausa < duracaoTrecho) inicioTrecho = performance.now() - pausa;
      else selecionarTrecho(trechoAtivo === res.trechos.length-1 ? 0 : trechoAtivo);
    }
    reproduzir(!automatico); tocar('controle');
  };
  $('trecho').oninput = e => { reproduzir(false); selecionarTrecho(+e.target.value-1); };
  $('trecho').onpointerdown = () => reproduzir(false);
  $('regua').onclick = e => {
    if (e.target === $('trecho')) return;
    const r = $('regua').getBoundingClientRect();
    reproduzir(false);
    selecionarTrecho(clamp(Math.floor((e.clientX-r.left)/r.width*res.trechos.length),0,res.trechos.length-1));
  };
  $('maisResultado').onclick = () => {
    const abrir = $('extras').hidden;
    reproduzir(false);
    $('extras').hidden = !abrir;
    $('comparador').hidden = $('resAcoes').hidden = abrir;
    $('maisResultado').textContent = abrir ? 'Voltar à comparação' : 'Mais opções';
    $('maisResultado').setAttribute('aria-expanded', String(abrir));
    if (!abrir) {
      resultadoPorTempo = false;
      $('modoResultado').textContent = 'Tempo acumulado';
    }
    const destino = abrir ? $('extras') : $('comparador');
    destino.parentElement.scrollTop = 0;
    realcar(destino); agendar();
  };
  function sair(painel, fim) {
    if (parado || !painel.animate) return fim();
    if (painel.dataset.saindo) return;
    painel.dataset.saindo = '1';
    painel.animate([{opacity:1},{opacity:0,translate:'0 12px'}],{duration:150,easing:'ease-in'})
      .finished.then(() => { delete painel.dataset.saindo; fim(); });
  }
  $('fecharResultado').onclick = () => {
    reproduzir(false);
    sair($('resultado'), () => {
      $('resultado').hidden = true; hud(); $('reabrir').focus();
    });
  };
  $('reabrir').onclick = () => {
    $('resultado').hidden = false; hud(); $('resT').focus({preventScroll:true});
  };

  function terminar(interacao = false, demonstracao = false) {
    const seu = rodado(), urg = F.urgente, ok = D.valida(rota, urg), r = F.rivalNome;
    const antes = selosTotal();
    const st = Math.min(D.estrelas(seu, F, rota), usouDica ? 2 : 3);
    const naMelhor = D.noPrazo(seu, F, rota) && seu <= F.melhorKm + 1e-6;
    res = { seu, st, chave: P1.decisaoChave(D,F,rota) }; modo = 'fim'; fimEm = performance.now();
    const anterior = demonstracao ? null : save.tempos[F.id];
    const tempos = P1.registrarTempo(anterior, seu, st > 0);
    if (!ARTE && !demonstracao) {
      save.tempos[F.id] = tempos;
      if (F.treino) gravar();
    }
    if (!ARTE && !demonstracao && !F.treino) {
      if (st > (save.e[F.id] || 0)) save.e[F.id] = st;
      if (F.data && st >= 1 && save.dia.ult !== F.data) {
        save.dia = { ult: F.data, seq: save.dia.ult === ontem() ? save.dia.seq + 1 : 1 };
      }
      gravar();
    }

    const { estado } = P1.resultado(seu, F.rivalKm, F.tanque, ok);
    const titulos = {
      vitoria: 'Você venceu', derrota: `${r} venceu`, empate: 'Empate',
      urgencia: 'Entrega atrasada', prazo: 'Prazo excedido',
    };
    $('resultado').dataset.estado = estado;
    resultadoPorTempo = false;
    $('modoResultado').textContent = 'Tempo acumulado';
    $('legendaRivalNome').textContent = r;
    $('totais').innerHTML = `<span>Você <b>${tm(seu)}</b></span><span>${r} <b>${tm(F.rivalKm)}</b></span>`;
    $('selos').innerHTML = [1, 2, 3].map(n => `<i class="${n <= st ? 'on' : ''}"></i>`).join('');
    $('selos').setAttribute('aria-label', `${st} de 3 selos`);
    $('resT').textContent = titulos[estado];
    $('resMargem').hidden = estado === 'empate' || estado === 'urgencia';
    const diferenca = Math.abs(minutos(seu) - minutos(estado === 'prazo' ? F.tanque : F.rivalKm));
    $('resValor').textContent = diferenca ? formatarMinutos(diferenca) : '< 1 min';
    $('resUnidade').textContent = estado === 'prazo' ? 'acima do prazo' : estado === 'vitoria' ? 'de vantagem' : 'de diferença';
    const notas = [];
    const comparar = (base, alvo) => {
      const ganho = minutos(base) - minutos(seu);
      return !ganho ? 'Mesmo tempo ' + alvo : (ganho > 0 ? '−' : '+') + formatarMinutos(Math.abs(ganho)) + ' ' + alvo;
    };
    if (anterior) {
      if (st && anterior.melhor != null && seu < anterior.melhor - 1e-6) notas.push('Novo recorde');
      notas.push(comparar(anterior.ultimo, 'em relação à última'));
      if (anterior.melhor != null && anterior.ultimo !== anterior.melhor) notas.push(comparar(anterior.melhor, 'em relação ao recorde'));
    }
    if (estado === 'urgencia') notas.push(`${F.pts[urg.i][0]} até a ${urg.ate}ª parada`);
    if (estado === 'prazo') notas.push(`Limite: ${tm(F.tanque)}`);
    if (F.treino) {
      const excesso = Math.max(0, seu - F.melhorKm);
      notas.push(Math.abs(excesso) < 1e-6 ? 'Menor rota encontrada' : `${tm(excesso)} acima da melhor rota`);
    }
    if (usouDica) notas.push('Com ajuda');
    if (patente(selosTotal()) !== patente(antes)) notas.push(`Nova patente: ${patente(selosTotal())}`);
    if (F.data && save.dia.seq > 1) notas.push(`${save.dia.seq} dias seguidos`);
    $('resP').textContent = notas.join(' · ');
    $('resP').hidden = !notas.length;
    const linha = (a, b) => `<div><dt>${a}</dt><dd>${tm(b)}</dd></div>`;
    $('placar').innerHTML = linha('Você', seu) + linha(r, F.rivalKm) + (demonstracao || tempos.melhor == null ? '' : linha('Recorde pessoal', tempos.melhor)) + linha('Melhor rota', F.melhorKm);
    const i = FASES.indexOf(F), prox = i >= 0 && i < FASES.length - 1 && st >= 1;
    $('resAcoes').innerHTML =
      (prox ? `<button class="btn btn--primary" data-a="prox" type="button">Próxima fase</button>` :
        '<button class="btn btn--primary" data-a="de-novo" type="button">Jogar de novo</button>') +
      '<button class="btn btn--secondary" data-a="replay" type="button">Como o rival jogou</button>';
    const chave = res.chave;
    $('resMais').innerHTML = (chave ? `<button data-a="chave" type="button">Rever a ${chave.k+1}ª parada · ${chave.depois ? '+' + tm(chave.perda) : 'urgência'}</button>` : '') +
      (F.treino ? '<button data-a="campanha" type="button">Jogar campanha</button>' : '') +
      (prox ? '<button data-a="de-novo" type="button">Revanche</button>' : '') +
      (naMelhor ? '' : '<button data-a="editar" type="button">Ajustar rota</button><button data-a="analise" type="button">Analisar</button>') +
      (F.data ? '<button data-a="copiar" type="button">Copiar resultado</button>' : '') +
      '<button data-a="exportar" type="button">Abrir no criador</button>';
    iniciarComparacao();
    if (interacao) tocar('chegada');
    $('resultado').hidden = false; hud();
    $('resultado').querySelector('.folha__in').scrollTop = 0;
    if (!ARTE) $('resT').focus({ preventScroll: true });
  }
  // O replay explica dados que o algoritmo realmente comparou. O jogador controla o ritmo.
  let replayIndice = 0, replayAuto = false, replayUltimo = 0;
  function replay(destacar = false) {
    const nome = i => F.pts[i][0], r = F.rivalNome, q = [];
    if (F.rival === 'arquiteto') {
      D.explicarInsercao(F.D, F.urgente).forEach(p => q.push({
        ...p, titulo: `${nome(p.para)} entra na rota`,
        txt: p.motivo === 'urgencia' ? 'Entrega urgente primeiro.'
          : `${p.entre.every(i => i === 0) ? 'Ida e volta' : `Entre ${nome(p.entre[0])} e ${nome(p.entre[1])}`} · +${tm(p.custo)}.`,
        detalhe: 'Cada opção mostra o menor acréscimo à viagem.',
      }));
    } else if (F.rival === 'veterano') {
      const inicial = D.insercao(F.D, F.urgente);
      q.push({ t: inicial, titulo: 'Rota inicial', txt: `${tm(D.comprimento(F.D, inicial))} com a inserção mais barata.` });
      q.push({ t: F.rivalRota, titulo: 'Tentativa e erro', txt: `${F.vet.tentativas.toLocaleString('pt-BR')} trocas testadas.`,
        detalhe: `Aceitou ${F.vet.piores.toLocaleString('pt-BR')} pioras para escapar de rotas sem melhorias locais.` });
    } else if (F.rival === 'exato') {
      q.push({ t: F.rivalRota, titulo: 'Melhor combinação', txt: `${tm(F.melhorKm)} · menor tempo da fase.`,
        detalhe: 'O algoritmo guarda o melhor caminho para cada grupo de cidades.' });
    } else {
      D.explicarGuloso(F.D, F.urgente).forEach(p => q.push({
        ...p, aberta: true, titulo: `${nome(p.de)} → ${nome(p.para)}`,
        txt: p.motivo === 'urgencia' ? 'Última posição para a entrega urgente.'
          : `${tm(F.D[p.de][p.para])} · menor tempo do próximo trecho.`,
        detalhe: 'A escolha ignora as paradas seguintes e o retorno.',
      }));
      q.push({ t: F.gulosoRota, titulo: 'Volta à base',
        txt: `${nome(F.gulosoRota.at(-1))} → ${nome(0)} · ${tm(F.D[F.gulosoRota.at(-1)][0])}.` });
      F.passos.forEach((p, k) => q.push({
        ...p, titulo: `Troca ${k + 1} · −${tm(p.ganho)}`,
        txt: p.tipo === 'mover' ? `Move ${p.bloco.map(nome).join(', ')}.`
          : `Inverte de ${nome(p.troca[0][1])} até ${nome(p.troca[1][0])}.`,
        detalhe: 'O mapa destaca os trechos substituídos.',
      }));
    }
    q.push({ t: F.rivalRota, titulo: 'Rota final', txt: `${r} ${tm(F.rivalKm)} · melhor rota ${tm(F.melhorKm)}.` });
    const chave = res.chave;
    if (chave) {
      const { prefixo, sugestao, k, antes, depois } = chave;
      const de = prefixo.at(-1) || 0;
      const candidatos = F.pts.flatMap((_, i) => i && !prefixo.includes(i) ? [{i,custo:F.D[de][i]}] : []);
      q.push({ chave:true, de, para:sugestao, t:[...prefixo,sugestao], candidatos,
        titulo: `${k+1}ª parada · ${nome(de)}`,
        txt: depois ? `Ao escolher ${nome(rota[k])}, o menor tempo possível passou de ${tm(antes)} para ${tm(depois)}. Tente ${nome(sugestao)}.`
          : `Era a última chance de entregar em ${nome(sugestao)}.`,
        detalhe:'Selecione uma cidade para comparar a melhor continuação, incluindo a volta.' });
    }
    quadros = q; modo = 'replay';
    replayIndice = F.rival === 'ligeiro' ? P1.primeiraDiferenca(rota, F.rivalRota) : 0;
    if (destacar && chave) replayIndice = q.length - 1;
    replayAuto = false; replayUltimo = performance.now();
    $('resultado').hidden = true; hud(); atualizarReplay();
    $('replayTitulo').focus({ preventScroll: true });
  }
  function atualizarReplay() {
    const f = quadros[replayIndice];
    agendar();
    realcar($('replayTitulo')); realcar($('replayTexto'));
    $('replayPainel').querySelector('.replay-leitura').scrollTop = 0;
    $('replayEtapa').textContent = f.chave ? 'Decisão-chave' : `Passo ${replayIndice + 1} de ${quadros.length}`;
    $('replayTitulo').textContent = f.titulo; $('replayTexto').textContent = f.txt;
    $('replayDetalhe').textContent = f.detalhe || '';
    simulacao = null;
    $('replaySimulacao').hidden = true;
    const trecho = f.candidatos && f.de !== undefined;
    const jogador = trecho && rota[f.t.length - 1];
    const mesmoPrefixo = jogador && rota.slice(0, f.t.length - 1).every((cidade, i) => cidade === f.t[i]);
    $('replayComparacao').hidden = !mesmoPrefixo;
    if (mesmoPrefixo) {
      const linha = (rotulo, cidade, css) => `<span><i class="amostra ${css}"></i>${rotulo} · ${F.pts[cidade][0]} <b>${tm(F.D[f.de][cidade])}</b></span>`;
      const totais = !f.chave && jogador !== f.para
        ? `<p class="replay-totais">Viagem completa · Você ${tm(res.seu)} · ${F.rivalNome} ${tm(F.rivalKm)}</p>` : '';
      $('replayComparacao').innerHTML = linha('Você', jogador, '') + linha(f.chave ? 'Sugestão' : F.rivalNome, f.para, 'amostra--rival') + totais;
    }
    $('replayOpcoes').innerHTML = (f.candidatos || []).map(c => {
      const escolhido = c.i === f.para;
      const item = `${F.pts[c.i][0]} <strong>${tm(c.custo)}${escolhido ? (f.chave ? ' · sugestão' : ' · escolhida') : ''}</strong>`;
      const conteudo = trecho ? `<button type="button" class="alternativa" data-cidade="${c.i}" aria-label="E se eu passasse por ${F.pts[c.i][0]}?">${item}</button>` : item;
      return `<li${escolhido ? ' class="escolhida"' : ''}>${conteudo}</li>`;
    }).join('');
    $('replayAlternativas').querySelector('summary').textContent = trecho ? 'E se eu passasse por aqui?' : 'Ver detalhes';
    $('replayAlternativas').hidden = !f.detalhe && !f.candidatos?.length;
    $('replayAlternativas').open = Boolean(trecho && (f.chave || f.candidatos.length <= 4));
    $('replayAnterior').disabled = replayIndice === 0;
    $('replayProximo').disabled = replayIndice === quadros.length - 1;
    $('replayPlay').textContent = replayAuto ? 'Pausar' : 'Reproduzir';
    $('replayPlay').setAttribute('aria-pressed', String(replayAuto));
  }
  // análise pós-corrida: a troca única que mais rende e onde o tempo foi embora
  function analisar(de) {
    const seu = rodado(), urg = F.urgente, nome = i => i ? F.pts[i][0] : 'a base', diagnostico = D.diagnosticar(F, rota), fix = diagnostico.fix, dif = diagnostico.dif, eu = D.terreno(F, rota), ela = D.terreno(F, F.melhorRota);
    let txt = 'Melhor rota.';
    if (fix?.tipo === 'urgencia') txt = `Mova ${nome(fix.cidade)} para a ${fix.t.indexOf(fix.cidade) + 1}ª parada.`;
    else if (fix?.tipo === 'inverter') txt = `Inverta de ${nome(fix.de)} a ${nome(fix.ate)} · −${tm(fix.ganho)}.`;
    else if (fix) txt = `Mova ${nome(fix.cidade)} para depois de ${nome(fix.entre[0])} · −${tm(fix.ganho)}.`;
    else if (dif.dela.length) txt = 'Uma troca só não basta. Compare o tracejado.';
    const linha = (a, b, longa) => `<div${longa ? ' class="longa"' : ''}><dt>${a}</dt><dd>${b}</dd></div>`;
    $('analise').innerHTML = linha('Sua rota', tm(seu)) + linha('Melhor rota', tm(F.melhorKm)) + linha('Diferença', tm(seu - F.melhorKm))
      + (F.zonas.length ? linha('Serra e trânsito', `você +${tm(eu.lento)} · melhor +${tm(ela.lento)}`, 1) : '')
      + (F.rodovias.length ? linha('Rodovias', `você −${tm(eu.rapido)} · melhor −${tm(ela.rapido)}`, 1) : '')
      + (urg && !D.valida(rota, urg) ? linha('Entrega urgente', `${nome(urg.i)} foi a ${rota.indexOf(urg.i) + 1}ª parada; o limite era a ${urg.ate}ª`, 1) : '');
    an = { fix, dif, txt, de: de || 'fim' }; modo = 'analise'; $('resultado').hidden = true; hud();
    $('chips').querySelector('button').focus({ preventScroll: true });
  }
  function aplicarTroca() {
    if (!an || !an.fix) return; const g = an.fix.ganho, corrigeUrgencia = an.fix.tipo === 'urgencia';
    limparEdicao(); edicoes.push(rota.slice()); rota = an.fix.t.slice(); an = null; res = null; modo = 'plano'; usouDica = true;
    tocar('controle');
    aviso = corrigeUrgencia ? 'Urgência corrigida · até 2 selos.' : `−${tm(g)} · até 2 selos.`;
    hud();
    $('largada').focus({ preventScroll: true });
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
    const kmr = rodado(), urg = F.urgente, plano = modo === 'plano';
    const fechou = fechada(), volta = rota.length && !fechou ? kmr + F.D[rota.at(-1)][0] : kmr;
    const tarde = volta > F.tanque + 1e-6, urgTarde = !D.valida(rota, urg);
    agendar();
    document.body.dataset.modo = modo;
    $('reabrir').hidden = modo !== 'fim' || !$('resultado').hidden || !$('fases').hidden;
    if (modo !== 'fim') automatico = false;
    $('faseTxt').innerHTML = `${F.data ? 'Desafio diário' : F.titulo}<span class="so-largo"> / ${F.regiaoNome}</span>`;
    const meta = save.tempos[F.id]?.melhor;
    $('infoFase').textContent = plano && meta != null ? 'Recorde ' + tm(meta) : '';
    const legenda = $('terrenoLegenda');
    legenda.hidden = !plano || (!F.rodovias.length && !F.zonas.length);
    if (!legenda.hidden) {
      const regras = F.rodovias.length ? ['<li class="rodovia">Rodovia −45%</li>'] : [];
      for (const zona of F.zonas) {
        regras.push(`<li class="${zona.tipo}">${zona.nome} ×${String(zona.f).replace('.', ',')}</li>`);
      }
      legenda.innerHTML = regras.join('');
    }
    $('dueloAoVivo').hidden = modo !== 'corrida';
    $('corridaRivalNome').textContent = F.rivalNome;
    $('ordemRota').hidden = !plano;
    if (plano) {
      $('contagemParadas').textContent = `${rota.length}/${F.paradas} paradas`;
      const ordem = [F.pts[0][0], ...rota.map(i => F.pts[i][0])];
      if (fechou) ordem.push(F.pts[0][0]);
      $('inverter').hidden = rota.length < 2;
      $('inverter').setAttribute('aria-pressed', String(inverter));
      $('ordemPiloto').innerHTML = ordem.map((nome, i) => !i || i > rota.length ? nome :
        `<button type="button" data-ordem="${rota[i-1]}" aria-pressed="${origem === rota[i-1]}">${i} · ${nome}</button>`).join(' → ');
      $('ordemPiloto').title = ordem.join(' → ');
      $('ordemPiloto').scrollLeft = $('ordemPiloto').scrollWidth;
    }
    $('rodado').textContent = `Viagem ${tm(kmr)}`;
    $('tanqueTxt').textContent = `Prazo ${tm(F.tanque)}`;
    $('tanqueFill').style.transform = `scaleX(${clamp(1 - kmr / F.tanque, 0, 1)})`;
    document.querySelector('.tanque').classList.toggle('seco', tarde || urgTarde);
    $('dica').textContent = modo === 'analise' ? an.txt : !plano ? '' : aviso
      || (urgTarde ? 'Entrega atrasada.'
        : tarde ? 'A volta passa do prazo.'
        : fechou ? `${tm(Math.max(0, F.tanque - kmr))} de folga.`
        : !rota.length ? F.treino === 'serra' ? 'Toque em Pelotas para cruzar a serra.'
          : 'Toque nas cidades para ligar os pontos.' : '');
    if (plano && (origem || inverter)) $('dica').textContent = inverter
      ? (origem ? 'Escolha o fim do trecho.' : 'Escolha o início do trecho.')
      : 'Escolha a nova posição ou toque de novo para cancelar.';
    else if (plano && rota.length === 2 && !$('dica').textContent) $('dica').textContent = 'Arraste os números para mudar a ordem.';
    $('regraUrgente').hidden = !plano || !urg || rota.includes(urg.i) || urgTarde;
    if (!$('regraUrgente').hidden) $('regraUrgente').textContent = `Urgente · ${F.pts[urg.i][0]} até a ${urg.ate}ª`;
    $('chips').innerHTML = plano ? F.pts.map((p, i) => i && !rota.includes(i)
      ? `<button class="chip" data-i="${i}" type="button"${urg?.i === i ? ' data-urgente' : ''}>${p[0]}</button>` : '').join('') : '';
    $('chips').hidden = !plano || fechou;
    const trecho = plano && rota.length ? resumoTrecho(rota.at(-2) || 0, rota.at(-1), true) : '';
    if ($('previewTrecho').textContent !== trecho) $('previewTrecho').textContent = trecho;
    $('desfazer').disabled = !rota.length;
    $('pedir').textContent = fechou ? 'Analisar' : 'Dica';
    $('pedir').setAttribute('aria-label', $('pedir').textContent);
    $('largada').disabled = !fechou;
    $('largada').hidden = !fechou;
    $('desfazer').hidden = !rota.length;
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
  function exibirMundo(k) {
    for (const el of $('grade').querySelectorAll('[data-mundo]'))
      el.classList.toggle('visivel', +el.dataset.mundo === k);
    for (const el of $('grade').querySelectorAll('[data-ir]'))
      el.setAttribute('aria-pressed', String(+el.dataset.ir === k));
  }
  function abrirFases() {
    limparEdicao();
    tocar('controle');
    const d = D.diario(hoje()), [a, m, dd] = d.data.split('-'), selos = n => `<span class="tile__s">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`, tot = selosTotal();
    let h = `<button class="tile tile--dia" data-dia type="button"><b>Desafio diário</b><small>${dd}/${m}/${a} · ${d.mundoNome} · ${d.regiaoNome} · 10 paradas${save.dia.seq > 1 && (save.dia.ult === hoje() || save.dia.ult === ontem()) ? ' · sequência de ' + save.dia.seq + ' dias' : ''}</small>${selos(save.e[d.id] || 0)}</button>`;
    h += '<button class="tile tile--treino" data-treino="caixeiro" type="button"><b>Caixeiro viajante</b><small>Treino · 3 paradas</small></button>' +
      '<button class="tile tile--treino" data-treino="serra" type="button"><b>Treino de serra</b><small>Treino · 5 paradas</small></button>';
    const proxima = FASES.findIndex((f,i) => liberada(i) && !save.e[f.id]);
    const coresMundo = ['#e2f3a2','#a9c9d1','#ffad92','#f1b6bb','#eac888','#cbbbf7'];
    const trofeus = FASES.filter(f => save.e[f.id] === 3).length;
    const completos = FASES.filter(f => save.e[f.id]).length;
    const mapa = D.MUNDOS.map((mu,k) => {
      const inicio = k * 3;
      const pontos = FASES.slice(inicio,inicio+3).map(f => save.e[f.id] || 0);
      const total = pontos.reduce((a,b) => a+b,0);
      const atual = proxima >= inicio && proxima < inicio+3;
      const titulo = total === 9 ? '✦ Perfeito' : pontos.every(Boolean) ? '✓ Concluído' : atual ? 'Em curso' : 'Bloqueado';
      const trilhas = contornos.filter((_,i) => i%2 === 0).map(c =>
        '<path d="M' + c.map(([x,y]) => (148+x*152).toFixed(1)+','+(72+y*78).toFixed(1)).join('L')+'Z"/>').join('');
      const fases = pontos.map((n,j) => {
        const i = inicio+j, f = FASES[i], aberto = liberada(i);
        const legenda = aberto ? f.paradas + ' paradas' : 'Requer fase ' + i;
        return `<button class="etapa" type="button" data-i="${i}" ${aberto ? '' : 'disabled'}
          ${i === proxima ? 'aria-current="step"' : ''} aria-label="Fase ${i+1} · ${f.regiaoNome} · ${f.rivalNome} · ${legenda} · ${n} ${n === 1 ? 'selo' : 'selos'}">
          <b>${String(i+1).padStart(2,'0')}</b><span>${f.regiaoNome}</span>
          <small>${f.rivalNome}</small>${selos(n)}<small>${legenda}</small></button>`;
      }).join('');
      return `<section class="territorio" style="--tom:${coresMundo[k]}" data-mundo="${k}">
        <h3>${String(k+1).padStart(2,'0')} / ${mu.nome}<small>${titulo} · ${total}/9</small></h3>
        <div class="caminho">
          <svg viewBox="0 0 300 130" preserveAspectRatio="none" aria-hidden="true">
            <g opacity=".21" stroke-width=".55">${trilhas}</g>
            <path d="M50 25 C95 25 101 62 150 62 S209 25 250 25" stroke-dasharray="3 4"/>
          </svg>${fases}
        </div></section>`;
    }).join('');
    const resumo = `<div class="jornada"><strong>${patente(tot)}</strong>
      <span>${completos}/18 fases · ${tot}/54 selos · ${trofeus} ${trofeus === 1 ? 'perfeita' : 'perfeitas'}</span>
      <div class="marcos">${D.MUNDOS.map((m,k) => `<button type="button" data-ir="${k}" aria-label="Mundo ${k+1} · ${m.nome}" style="--tom:${coresMundo[k]}" ${liberada(k*3) ? 'class="aberto"' : ''}>${k+1}</button>`).join('')}</div></div>`;
    $('grade').innerHTML = resumo + mapa + h;
    exibirMundo(proxima < 0 ? 5 : Math.floor(proxima / 3));
    $('fases').hidden = false; hud();
    const alvo = $('grade').querySelector('[aria-current="step"]') || $('grade').querySelector('.visivel .etapa');
    alvo.focus({preventScroll:true});
    const painel = $('fases').querySelector('.folha__in');
    painel.scrollTop = 0;
    if (alvo.getBoundingClientRect().bottom > painel.getBoundingClientRect().bottom)
      alvo.closest('.territorio').scrollIntoView({block:'center'});
  }

  // ---------- mapa ----------
  function ajustar() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const limpa = document.body.classList.contains('arte-limpa'), estreita = W <= 760;
    // o mapa ocupa o que sobra entre a barra do prazo e os controles de baixo, medidos na tela
    const top = modo === 'fim' ? (estreita ? 64 : 94) : limpa ? 70 : document.querySelector('.tanque').getBoundingClientRect().bottom + 26, chave = F.id + modo + W + 'x' + H, medido = H - document.querySelector('.base').getBoundingClientRect().top + 26;
    if (chave !== botChave) { botChave = chave; botMax = 0; } botMax = Math.max(botMax, medido); const bot = limpa ? 70 : botMax;
    const la = F.pts.map(p => p[1]), lo = F.pts.map(p => p[2]), la0 = Math.min(...la), la1 = Math.max(...la), lo0 = Math.min(...lo), lo1 = Math.max(...lo);
    const latC = (la0 + la1) / 2, lonC = (lo0 + lo1) / 2, cs = Math.cos(latC * Math.PI / 180);
    const resultado = modo === 'fim' && !$('resultado').hidden;
    const cartao = resultado ? $('resultado').querySelector('.folha__in').getBoundingClientRect() : null;
    const painel = estreita ? 0 : resultado ? W - cartao.left + 20
      : modo === 'replay' ? $('replayPainel').offsetWidth + 40 : 0;
    const baixo = resultado ? estreita ? H - cartao.top + 30 : 75
      : modo === 'replay' ? estreita ? H - $('replayPainel').getBoundingClientRect().top + 16 : 54 : bot;
    const margem = estreita ? 38 : resultado ? 90 : 128;
    const largura = Math.max(W - painel - 2 * margem, 72);
    const altura = Math.max(H - top - baixo, 72);
    const inclinacao = F.zonas.length || F.rodovias.length ? .72 : 1;
    const k = Math.min(largura / ((lo1 - lo0) * cs), altura / ((la1 - la0) * inclinacao));
    V = { bot: baixo, latC, lonC, cs, k, inclinacao,
      cx: (W - painel) / 2, cy: top + altura / 2, topo: top, limite: W - painel, altura, largura };
  }
  const proj = (lat, lon) => [V.cx + (lon - V.lonC) * V.cs * V.k, V.cy - (lat - V.latC) * V.k * V.inclinacao];
  const P = i => proj(F.pts[i][1], F.pts[i][2]);
  const ciclo = (t, aberta) => aberta ? [0, ...t] : [0, ...t, 0];
  function ponto(c, ate) {
    let s = 0;
    for (let i = 1; i < c.length; i++) {
      const d = F.D[c[i - 1]][c[i]];
      if (ate <= s + d || i === c.length - 1) { const f = clamp((ate - s) / (d || 1), 0, 1), a = P(c[i - 1]), b = P(c[i]); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), sentido: c[i - 1] < c[i] ? 1 : -1 }; }
      s += d;
    }
  }
  // uma estrada: faixa colorida com a linha tracejada no meio
  function estrada(c, cor, larg, ate, alfa) {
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
  }
  function caixa(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  const fonte = (peso, tam, fam) => { ctx.font = `${peso} ${tam}px ${fam === 'm' ? '"JetBrains Mono", ui-monospace, monospace' : fam === 'd' ? '"Epilogue", system-ui, sans-serif' : '"Epilogue", system-ui, sans-serif'}`; };
  function resumoTrecho(origem, cidade, incluirRegra = false) {
    const tempo = F.D[origem][cidade];
    const diferenca = minutos(tempo) - minutos(F.K[origem][cidade]);
    const efeitos = F.trechosTerra[origem][cidade];
    const regra = efeitos.map(tipo => nomeTerreno[tipo]).join(' + ');
    const saldo = diferenca ? `${diferenca > 0 ? '+' : '−'}${formatarMinutos(Math.abs(diferenca))}` : '';
    return [tm(tempo), [incluirRegra ? regra : '', saldo].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  }

  // A luz responde à entrada e às paradas. O tabuleiro fica imóvel entre as interações.
  let luzMapa;
  function realcarFundo() {
    if (parado || ARTE || !fundo.animate) return;
    luzMapa?.cancel();
    luzMapa = fundo.animate([{ opacity: .52 }, { opacity: 1 }, { opacity: .74 }],
      { duration: 1050, easing: 'ease-out' });
  }

  function malhaMapa() {
    const { cx, cy, limite, topo, altura, largura } = V;
    const rx = Math.min(limite * .49, largura * .78 + 50);
    const ry = altura * .64;
    ctx.save();
    ctx.fillStyle = cores.malha;
    for (let y = Math.max(topo - 12, cy - ry); y < Math.min(H - V.bot + 8, cy + ry);) {
      const profundidade = clamp((y - cy) / ry * .5 + .5, 0, 1);
      const passo = 10 + profundidade * 8;
      for (let x = Math.ceil(Math.max(8, cx - rx) / passo) * passo; x < Math.min(limite - 8, cx + rx); x += passo) {
        const distancia = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (distancia >= 1) continue;
        ctx.globalAlpha = .83 * (1 - distancia);
        const tamanho = 1 + .75 * profundidade;
        ctx.fillRect(x, y, tamanho, tamanho);
      }
      y += 7 + profundidade * 9;
    }
    ctx.restore();
  }

  function formaZona(zona) {
    const [x, y] = proj(zona.lat, zona.lon);
    const raio = zona.raio * V.k / (111.2 * 1.25);
    return { x, y, raio, profundidade: raio * V.inclinacao };
  }

  function terreno(now) {
    const de = rota.at(-1) || 0;
    const destino = modo === 'plano' && hover && !rota.includes(hover) ? hover : 0;
    const efeitos = destino ? F.trechosTerra[de][destino] : [];
    const entrada = parado || ARTE ? 1 : clamp((now - entradaMapa) / 660, 0, 1);
    for (const zona of F.zonas) {
      const { x, y, raio, profundidade } = formaZona(zona);
      const destaque = efeitos.includes(zona.tipo);
      ctx.save();
      ctx.translate(x, y);
      ctx.lineWidth = 1;
      if (zona.tipo === 'serra') {
        // A elipse graduada marca a zona de custo. As curvas empilhadas mostram o relevo.
        ctx.strokeStyle = cores.simulacao;
        const marcas = raio > 100 ? 144 : raio > 55 ? 96 : 56;
        ctx.beginPath();
        for (let i = 0; i < marcas; i++) {
          const a = 2 * Math.PI * i / marcas;
          const u = Math.cos(a), v = Math.sin(a);
          const comprimento = i % 6 === 0 ? 8 : 4;
          ctx.moveTo(u * raio, v * profundidade);
          ctx.lineTo(u * (raio + comprimento), v * (profundidade + comprimento));
        }
        ctx.globalAlpha = destaque ? .8 : .49;
        ctx.stroke();
        const salto = raio < 45 ? 2 : 1;
        for (const [i, curva] of contornos.entries()) {
          if (i % salto && i !== contornos.length - 1) continue;
          const nivel = i / (contornos.length - 1);
          const revelado = clamp((entrada - nivel * .56) / .44, 0, 1);
          if (!revelado) continue;
          ctx.beginPath();
          for (const [j, [px, py]] of curva.entries()) {
            const posY = py * profundidade + (1 - revelado) * nivel * 13;
            if (j === 0) ctx.moveTo(px * raio * 1.065, posY);
            else ctx.lineTo(px * raio * 1.065, posY);
          }
          ctx.closePath();
          ctx.fillStyle = i % 5 === 0 ? '#20262a' : '#1c2023';
          ctx.globalAlpha = revelado;
          ctx.fill();
          ctx.globalAlpha = revelado * ((destaque ? .59 : .41) + nivel * .21);
          ctx.stroke();
        }
      } else {
        // Brilho difuso dentro da zona e contornos interrompidos para diferenciar da serra.
        ctx.scale(1, V.inclinacao);
        const gradiente = ctx.createRadialGradient(0, 0, 0, 0, 0, raio);
        gradiente.addColorStop(0, terrenoCores.transito + (destaque ? '58' : '36'));
        gradiente.addColorStop(.73, terrenoCores.transito + '15');
        gradiente.addColorStop(1, terrenoCores.transito + '03');
        ctx.fillStyle = gradiente;
        ctx.strokeStyle = terrenoCores.transito;
        ctx.globalAlpha = .66 + .34 * entrada;
        ctx.beginPath();
        ctx.arc(0, 0, raio, 0, Math.PI * 2);
        ctx.fill();
        ctx.setLineDash([3, 5]);
        ctx.stroke();
        ctx.globalAlpha = destaque ? .63 : .38;
        ctx.setLineDash([5, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, raio * .71, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const [i, j] of F.rodovias) {
      const [x, y] = P(i), [bx, by] = P(j);
      const l = Math.hypot(bx - x, by - y) || 1;
      const nx = -(by - y) / l * 4, ny = (bx - x) / l * 4;
      const selecionada = (i === de && j === destino) || (j === de && i === destino);
      const caminho = (ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(bx + ox, by + oy);
        ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = terrenoCores.rodovia;
      ctx.globalAlpha = selecionada ? .24 : .085;
      ctx.lineWidth = 10;
      caminho(0, 0);
      ctx.globalAlpha = selecionada ? .95 : .58;
      ctx.lineWidth = 1.25;
      caminho(nx, ny);
      caminho(-nx, -ny);
      ctx.setLineDash([2, 7]);
      ctx.globalAlpha = selecionada ? .83 : .34;
      caminho(0, 0);
      ctx.restore();
    }
  }
  function desenhar(now) {
    ajustar(); ctx.clearRect(0, 0, W, H);
    if (modo === 'fim' && !$('resultado').hidden && resultadoPorTempo) {
      const painel = $('resultado').querySelector('.folha__in').getBoundingClientRect();
      const estreita = W <= 760;
      const area = estreita ? { x: 0, y: 48, largura: W, altura: Math.max(110, painel.top - 55) }
        : { x: 20, y: 0, largura: painel.left - 40, altura: H };
      const entrada = parado ? 1 : clamp((now - fimEm) / 420, 0, 1);
      P1.desenharComposicao(ctx, F.D, rota, F.rivalRota, area, cores, entrada);
      return;
    }
    malhaMapa();
    terreno(now);

    const prevista = arraste?.prevista || rota;
    const meu = ciclo(prevista, !fechada()), rival = ciclo(F.rivalRota), seu = rodado(prevista);
    let ordem = prevista, q = null;
    if (modo === 'plano') {
      if (rota.length) {
        let visivel = null;
        if (!parado && gesto?.tipo === 'entrada') {
          const de = rota.at(-2) || 0, custo = F.D[de][gesto.cidade];
          const volta = fechada() ? F.D[gesto.cidade][0] : 0;
          const p = clamp((now - gesto.inicio) / 160, 0, 1);
          visivel = seu - custo - volta + (custo + volta) * (1 - (1 - p) ** 3);
        }
        estrada(meu, ACC, 6, visivel, 1);
      }
      if (!parado && gesto?.tipo === 'saida') {
        const p = clamp((now - gesto.inicio) / 130, 0, 1);
        estrada([gesto.de, gesto.cidade], ACC, 5, F.D[gesto.de][gesto.cidade] * (1 - p), .75);
      }
      if (!parado && !rota.length && !hover && now < exemploAte && $('fases').hidden) {
        const duracao = 3300 - (exemploAte-now);
        const p = (duracao%1650)/1650;
        const demo = F.treino === 'serra' ? F.pts.findIndex(c=>c[0]==='Pelotas') : 1;
        const [x,y] = P(demo);
        ctx.save(); ctx.globalAlpha = Math.min(1,(1-p)*4);
        ctx.strokeStyle = ACC; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x,y,10+22*Math.max(0,1-p*3),0,7); ctx.stroke();
        ctx.setLineDash([3,6]); const [a,b] = P(0), f = clamp((p-.26)*2,0,1);
        ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(a+(x-a)*f,b+(y-b)*f); ctx.stroke();
        ctx.restore();
      }
      if (hover && !rota.includes(hover)) {
        const a = P(rota.at(-1) || 0), b = P(hover);
        ctx.save(); ctx.strokeStyle = INK; ctx.globalAlpha = .78;
        ctx.lineWidth = 1.5; ctx.setLineDash([6, 7]);
        if (!parado) ctx.lineDashOffset = -(now / 45) % 13;
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.restore();
      }
    } else if (modo === 'corrida') {
      const t = ARTE ? (ARTE === 1 ? .58 : .46) * 6500 : now - t0, fimSeu = Math.min(seu, F.tanque), v = Math.max(fimSeu, F.rivalKm) / 6500;
      const corRival = cores.rival;
      estrada(rival, corRival, 2, null, .22); estrada(meu, ACC, 2, null, .3);
      const kr = Math.min(F.rivalKm, v * t), km = Math.min(fimSeu, v * t);
      estrada(rival, corRival, 5, kr, 1); estrada(meu, ACC, 6, km, 1);
      q = [[ponto(rival, kr), corRival], [ponto(meu, km), ACC]];
      const eu = tm(Math.max(0, seu - km)), ele = tm(Math.max(0, F.rivalKm - kr));
      if ($('corridaEu').textContent !== eu) $('corridaEu').textContent = eu;
      if ($('corridaRival').textContent !== ele) $('corridaRival').textContent = ele;
      if (!ARTE && t > 6500 + 600) terminar();
    } else if (modo === 'fim') {
      const comparar = !$('resultado').hidden && !$('comparador').hidden;
      if (comparar && automatico && now-inicioTrecho >= duracaoTrecho) {
        if (trechoAtivo+1 === res.trechos.length) reproduzir(false);
        else selecionarTrecho(trechoAtivo+1);
      }
      estrada(rival, cores.rival, 5, null, comparar ? .32 : .95);
      estrada(meu, ACC, 6, null, comparar ? .36 : 1);
      if (comparar) {
        const t = res.trechos[trechoAtivo];
        const p = parado ? 1 : clamp((automatico ? now-inicioTrecho : pausa)/1100,0,1);
        const tempo = Math.max(t.eu,t.outro)*p;
        estrada(t.rival,cores.rival,5,tempo,1);
        estrada(t.jogador,ACC,6,tempo,1);
        q = [];
        if (tempo < t.outro) q.push([ponto(t.rival,tempo),cores.rival]);
        if (tempo < t.eu) q.push([ponto(t.jogador,tempo),ACC]);
        for (const [c,cor] of [[t.rival,cores.rival],[t.jogador,ACC]]) {
          ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(...P(c[1]),cor === ACC ? 18 : 23,0,Math.PI*2); ctx.stroke(); ctx.restore();
        }
      }
    }
    else if (modo === 'replay') {
      const f = quadroAtual(now);
      if (!f) { modo = 'fim'; $('resultado').hidden = false; hud(); }
      else {
        if (f.candidatos && f.de !== undefined) {
          const anterior = f.t.slice(0, -1);
          const seguindoJuntos = anterior.every((cidade, i) => rota[i] === cidade);
          if (anterior.length) estrada(ciclo(anterior, true), INK, 2, null, .4);
          if (simulacao?.rota) estrada(ciclo(simulacao.rota), cores.simulacao, 3, null, 1);
          if (seguindoJuntos) estrada([f.de, rota[anterior.length]], ACC, 6, null, 1);
          estrada([f.de, f.para], cores.rival, 5, null, 1);
          ordem = anterior;
        } else {
          estrada(meu, ACC, 2, null, .35);
          estrada(ciclo(f.t, f.aberta), cores.rival, 5, null, 1);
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
      estrada(meu, ACC, 5, null, 1);
      if (an.fix) { linhas(an.dif.dela, 1.5, .3, [4, 7]); linhas(an.fix.entra, 4, 1); } else linhas(an.dif.dela, 3, .95, [7, 7]);
    }
    // tempo de cada trecho da sua rota
    const pils = [], pilula = (txt, x, y) => { fonte(400, 12, 'm'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(txt).width + 12; pils.push([x - w / 2, y - 10, x + w / 2, y + 10]); ctx.fillStyle = BG; caixa(x - w / 2, y - 10, w, 20, 10); ctx.fill(); ctx.fillStyle = ACC; ctx.fillText(txt, x, y + 1); };
    if ((modo === 'plano' || modo === 'analise') && rota.length) for (let i = 1; i < meu.length; i++) {
      if (W < 760 && (modo !== 'plano' || i < meu.length - 1)) continue; // no celular, só o trecho recém-traçado
      const a = P(meu[i - 1]), b = P(meu[i]); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 150) continue;
      pilula(tm(F.D[meu[i - 1]][meu[i]]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    // nomes: tenta à direita, à esquerda, abaixo e acima do ponto; se todos baterem em outro nome, fica sem
    const usados = F.pts.map((_, i) => { const [x, y] = P(i), r = i ? 11 : 17; return [x - r, y - r, x + r, y + r]; }).concat(pils); // nomes também desviam dos tempos dos trechos // o próprio ponto: menor que a distância do nome, senão o nome bate nele e some
    function rotulo(txt, x, y, d, cor) {
      fonte(500, W >= 761 ? 15 : 12, 't'); const w = ctx.measureText(txt).width, lados = x > W - 190 ? [1, 0, 2, 3] : [0, 1, 2, 3];
      for (const l of lados) {
        const cx = l === 0 ? x + d : l === 1 ? x - d - w : x - w / 2, cy = l === 2 ? y + d + 8 : l === 3 ? y - d - 8 : y, r = [cx - 3, cy - 10, cx + w + 3, cy + 10];
        if (r[0] < 4 || r[2] > V.limite - 4 || (r[1] < V.topo - 14 || r[3] > H - V.bot + 13) || usados.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue; // dentro da tela e sem bater em outro nome
        usados.push(r); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = BG; ctx.strokeText(txt, cx, cy); ctx.fillStyle = cor; ctx.fillText(txt, cx, cy); return;
      }
    }
    { const [x, y] = P(0); rotulo(W <= 760 ? F.pts[0][0] : F.pts[0][0] + ', base', x, y, 24, INK); }
    // cidades
    const urg = F.urgente;
    for (let i = 1; i < F.pts.length; i++) {
      const [x, y] = P(i), n = ordem.indexOf(i), branca = modo === 'replay', eUrg = urg && urg.i === i;
      if (eUrg) { ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      if (i === dicaAlvo && modo === 'plano') { const k = .3; ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, y, 12 + k * 20, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      if (modo === 'plano' && (i === (origem || prevista.at(-1)) || i === hover)) {
        ctx.save(); ctx.fillStyle = ACC; ctx.strokeStyle = ACC;
        for (const r of [21, 30, 40]) {
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.globalAlpha = .06; ctx.fill(); ctx.globalAlpha = .18; ctx.stroke();
        }
        ctx.restore();
      }
      if (n < 0) {
        ctx.strokeStyle = '#909798'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + (W > 760 ? 36 : 23)); ctx.stroke();
      }
      if (!parado && gesto?.tipo === 'entrada' && gesto.cidade === i && modo === 'plano') {
        const p = clamp((now - gesto.inicio) / 290, 0, 1);
        ctx.strokeStyle = ACC; ctx.lineWidth = 1; ctx.globalAlpha = .7 * (1 - p);
        ctx.beginPath(); ctx.arc(x, y, 12 + 19 * p, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.beginPath(); ctx.arc(x, y, n < 0 ? (i === hover ? 9 : 7) : 12, 0, 7); ctx.fillStyle = n < 0 ? BG : branca ? INK : ACC; ctx.fill(); ctx.lineWidth = n < 0 ? 1.5 : 2.5; ctx.strokeStyle = n < 0 ? (i === hover ? ACC : INK) : BG; ctx.stroke();
      if (n >= 0) { ctx.fillStyle = BG; fonte(500, 12, 'm'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n + 1, x, y + 1); }
      rotulo(F.pts[i][0], x, y, eUrg ? 25 : n < 0 ? 14 : 21, eUrg ? ACC : INK);
    }
    for (const z of F.zonas) {
      const { x, y, raio, profundidade } = formaZona(z);
      if (z.tipo !== 'serra') {
        rotulo('Trânsito', x, y - profundidade * .69, 11, terrenoCores.transito);
        continue;
      }
      const px = x + raio * .1, py = y - profundidade * .83;
      const alto = py - (W > 760 ? 44 : 31);
      const txt = 'Serra ×' + String(z.f).replace('.', ',');
      fonte(600, W > 760 ? 13 : 11, 't');
      const largura = ctx.measureText(txt).width + 22;
      const lado = [1, -1].find(s => {
        const a = px + Math.min(s * largura, 0), b = a + largura;
        return a > 4 && b < V.limite - 4 && alto > V.topo - 16 &&
          !usados.some(u => a < u[2] && b > u[0] && alto < u[3] && alto + 23 > u[1]);
      });
      if (!lado) continue;
      ctx.save(); ctx.translate(px, alto); ctx.scale(lado, 1);
      ctx.strokeStyle = ctx.fillStyle = terrenoCores.serra; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, py - alto); ctx.lineTo(0, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(largura, 1); ctx.lineTo(largura - 8, 12);
      ctx.lineTo(largura, 23); ctx.lineTo(0, 23); ctx.fill();
      ctx.scale(lado, 1); ctx.fillStyle = BG; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, lado === 1 ? 7 : 15 - largura, 13); ctx.restore();
    }
    const [bx, by] = P(0);
    ctx.fillStyle = BG; ctx.fillRect(bx - 10, by - 10, 20, 20);
    ctx.fillStyle = INK; ctx.fillRect(bx - 7, by - 7, 14, 14);
    if (modo === 'plano' && hover && !rota.includes(hover)) {
      const origem = rota.at(-1) || 0, [x, y] = P(hover);
      pilula(resumoTrecho(origem, hover), clamp(x, 80, W - 80), Math.max(y - 26, V.topo - 9));
    }
    if (arraste?.movendo) {
      ctx.save(); ctx.setLineDash([3,5]); ctx.strokeStyle = ACC; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(...P(origem)); ctx.lineTo(arraste.x, arraste.y); ctx.stroke(); ctx.restore();
      pilula(D.valida(prevista, F.urgente) ? tm(seu) : 'Entrega atrasada', clamp(arraste.x,90,W-90), arraste.y-36);
    }
    if (q) q.forEach(([p, cor]) => {
      const offset = (cor === ACC ? -1 : 1) * 5.5 * p.sentido;
      const x = p.x - Math.sin(p.ang) * offset, y = p.y + Math.cos(p.ang) * offset;
      ctx.fillStyle = cor; ctx.strokeStyle = BG; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (cor === ACC) ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      else ctx.rect(x - 5.5, y - 5.5, 11, 11);
      ctx.fill(); ctx.stroke();
    });
  }
  // Quando o tabuleiro está parado, não redesenhe milhares de pontos a cada quadro.
  let pendente = false;
  function agendar() {
    if (pendente || ARTE) return;
    pendente = true;
    requestAnimationFrame(laco);
  }
  function laco(now) {
    pendente = false;
    desenhar(now);
    const animando = !parado && (modo === 'analise' ||
      (modo === 'plano' && (now < exemploAte || now - entradaMapa < 680 || (gesto && now - gesto.inicio < 310))) ||
      (modo === 'fim' && now - fimEm < 460));
    if ((modo === 'fim' && automatico) || animando || modo === 'corrida' || (modo === 'replay' && replayAuto)) agendar();
  }

  // ---------- entrada ----------
  function alvo(e) { if (!V) return 0; const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let m = 0, md = RAIO; for (let i = 1; i < F.pts.length; i++) { const [px, py] = P(i), d = Math.hypot(px - x, py - y); if (d < md) { md = d; m = i; } } return m; }
  function escolherPosicao(i) {
    if (!origem || origem === i) {
      origem = origem === i ? 0 : i;
      if (!origem) inverter = false;
    } else {
      const antes = rodado();
      edicoes.push(rota.slice());
      rota = P1.reordenar(rota, origem, i, inverter);
      const delta = rodado() - antes;
      limparEdicao(); gesto = null; dicaAlvo = 0;
      aviso = !D.valida(rota,F.urgente) ? 'Entrega atrasada.' : rodado() > F.tanque ? 'Prazo excedido.' :
        Math.abs(delta) < 1e-6 ? 'Mesmo tempo.' : (delta < 0 ? '−' : '+') + tm(Math.abs(delta)) + ' na viagem';
      realcar($('rodado'));
    }
    tocar('controle'); hud();
  }
  $('inverter').onclick = () => {
    inverter = !inverter; origem = 0; aviso = ''; hud();
  };
  $('ordemPiloto').onclick = e => {
    const i = +e.target.dataset.ordem;
    if (!i) return;
    escolherPosicao(i);
    $('ordemPiloto').querySelector('[data-ordem="' + i + '"]').focus();
  };
  cv.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    if (modo === 'corrida') { terminar(true); return; }
    const cidade = alvo(e);
    if (modo === 'replay' && cidade) { simular(cidade); return; }
    if (modo !== 'plano') return;
    if (!cidade) { limparEdicao(); hud(); return; }
    if (rota.includes(cidade) && rota.length >= 2) {
      if (origem) { escolherPosicao(cidade); return; }
      cv.setPointerCapture(e.pointerId);
      origem = cidade; hover = 0; gesto = null;
      arraste = { id:e.pointerId, x0:e.clientX, y0:e.clientY };
    } else parar(cidade);
  });
  cv.addEventListener('pointermove', e => {
    if (modo !== 'plano') return;
    const a = alvo(e);
    if (arraste && arraste.id === e.pointerId) {
      if (Math.hypot(e.clientX-arraste.x0,e.clientY-arraste.y0) > 6) arraste.movendo = true;
      arraste.x = e.clientX; arraste.y = e.clientY;
      arraste.prevista = P1.reordenar(rota,origem,a,inverter);
      $('rodado').textContent = 'Viagem ' + tm(rodado(arraste.prevista));
      return;
    }
    if (e.pointerType === 'touch') return;
    hover = rota.includes(a) ? 0 : a;
    cv.style.cursor = hover ? 'pointer' : a && rota.length > 1 ? 'grab' : 'crosshair';
  });
  cv.addEventListener('pointerup', e => {
    if (!arraste || arraste.id !== e.pointerId) return;
    const a = alvo(e), mover = arraste.movendo;
    arraste = null;
    if (mover && a !== origem && rota.includes(a)) escolherPosicao(a);
    else { if (mover) limparEdicao(); hud(); }
  });
  cv.addEventListener('lostpointercapture', () => {
    if (arraste) { limparEdicao(); hud(); }
  });
  cv.addEventListener('pointerleave', () => { hover = 0; });
  $('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('fechar' in b.dataset) { modo = modo === 'analise' && an.de === 'plano' ? 'plano' : 'fim'; an = null; $('resultado').hidden = modo !== 'fim'; hud(); (modo === 'fim' ? $('resT') : $('pedir')).focus({ preventScroll: true }); } else if (b.dataset.an === 'aplicar') aplicarTroca(); else {
      const cidade = +b.dataset.i;
      parar(cidade);
      if (e.detail) return;
      const restante = $('chips').querySelector('button');
      (restante || $('largada')).focus({ preventScroll: true });
      restante?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
  $('chips').addEventListener('pointerover', e => { if (e.pointerType !== 'touch' && e.target.dataset.i) hover = +e.target.dataset.i; });
  $('chips').addEventListener('pointerleave', () => { hover = 0; });
  $('chips').addEventListener('focusin', e => { if (e.target.dataset.i && e.target.matches(':focus-visible')) hover = +e.target.dataset.i; });
  $('chips').addEventListener('focusout', e => { if (!e.currentTarget.contains(e.relatedTarget)) hover = 0; });
  $('desfazer').onclick = () => {
    limparEdicao();
    const cidade = rota.at(-1);
    const antes = rota.length;
    rota = edicoes.pop() || rota.slice(0,-1);
    gesto = null;
    dicaAlvo = 0; aviso = '';
    if (cidade) {
      if (antes > rota.length) gesto = { tipo: 'saida', inicio: performance.now(), cidade, de: rota.at(-1) || 0 };
      tocar('desfazer');
    }
    hud();
    if (!rota.length) $('pedir').focus({ preventScroll: true });
  };
  $('verResultado').onclick = () => { if (modo === 'corrida') terminar(true); };
  $('pedir').onclick = pedirDica;
  $('largada').onclick = largar;
  $('somTopo').onclick = $('som2').onclick = () => {
    save.som = !save.som; gravar(); hud();
    if (save.som) tocar('controle');
    else sons.parar();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) sons.parar(); });
  $('abrirFases').onclick = abrirFases;
  $('fecharFases').onclick = () => sair($('fases'), () => { $('fases').hidden = true; hud(); $('abrirFases').focus(); });
  $('grade').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    tocar('controle');
    if ('ir' in b.dataset) {
      exibirMundo(+b.dataset.ir);
      const mundo = $('grade').querySelector('.visivel');
      realcar(mundo);
      mundo.scrollIntoView({block:'nearest', behavior:parado ? 'instant' : 'smooth'});
      return;
    }
    sair($('fases'), () => {
      carregar(b.dataset.treino ? P1.criarTreino(D, b.dataset.treino)
        : 'dia' in b.dataset ? D.diario(hoje()) : FASES[+b.dataset.i]);
      $('abrirFases').focus({ preventScroll: true });
    });
  });
  const acaoRes = e => {
    const b = e.target.closest('button'), a = b && b.dataset.a; if (!a) return;
    tocar('controle');
    if (['prox','de-novo','replay','chave'].includes(a)) {
      reproduzir(false);
      sair($('resultado'), () => {
        if (a === 'replay' || a === 'chave') return replay(a === 'chave');
        carregar(a === 'prox' ? FASES[FASES.indexOf(F)+1] : F);
        $('abrirFases').focus({preventScroll:true});
      });
      return;
    }
    if (a === 'campanha') { location.href = 'jogar.html'; return; }
    if (a === 'exportar') { try { sessionStorage.setItem('duelo.transferencia', JSON.stringify({ versao: 1, titulo: F.titulo + ' · ' + F.regiaoNome, pontos: [F.pts[0], ...rota.map(i => F.pts[i])], retorno: true, fixarDestino: false, notas: '' })); location.href = 'criar.html'; } catch (e) { b.textContent = 'Armazenamento indisponível'; } } else if (a === 'editar') { modo = 'plano'; $('resultado').hidden = true; aviso = 'Arraste os números para mudar a ordem.'; hud(); $('desfazer').focus({ preventScroll: true }); } else if (a === 'analise') analisar();
    else if (a === 'copiar') {
      const [, m, d] = F.data.split('-'), txt = `Duelo de Rotas, desafio de ${d}/${m} (${F.mundoNome}): ${res.st} de 3 selos, ${D.noPrazo(res.seu, F, rota) && Math.abs(res.seu - F.melhorKm) < 1e-6 ? 'na melhor rota possível' : (res.seu / F.melhorKm * 100 - 100).toFixed(1).replace('.', ',') + '% acima da melhor rota'}.${save.dia.seq > 1 ? ' Sequência de ' + save.dia.seq + ' dias.' : ''}`;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = 'Resultado copiado'; }, () => { b.textContent = txt; });
    }
  };
  $('resAcoes').addEventListener('click', acaoRes); $('resMais').addEventListener('click', acaoRes);
  $('modoResultado').onclick = () => {
    resultadoPorTempo = !resultadoPorTempo;
    fimEm = performance.now();
    if (!resultadoPorTempo) realcar(cv);
    $('modoResultado').textContent = resultadoPorTempo ? 'Ver mapa' : 'Tempo acumulado';
    tocar('controle');
  };
  const fecharReplay = () => {
    replayAuto = false; simulacao = null; modo = 'fim'; $('resultado').hidden = false; hud();
    $('resT').focus({ preventScroll: true });
  };
  let alternativaAtiva;
  function simular(cidade) {
    const quadro = quadros[replayIndice];
    if (quadro.de === undefined || !quadro.candidatos?.some(c => c.i === cidade)) return;
    replayAuto = false; atualizarReplay();
    alternativaAtiva = cidade;
    const alternativa = P1.simularEscolha(D, F, quadro.t.slice(0, -1), cidade);
    simulacao = alternativa;
    const referencia = P1.simularEscolha(D,F,quadro.t.slice(0,-1),quadro.para);
    const delta = alternativa && referencia ? alternativa.custo - referencia.custo : 0;
    const impacto = Math.abs(delta) < 1e-6 ? 'mesmo total' :
      (delta < 0 ? '−' : '+') + tm(Math.abs(delta));
    tocar('controle');
    $('replaySimulacao').hidden = false;
    $('simulacaoTexto').textContent = alternativa
      ? `${F.pts[cidade][0]} · melhor volta ${tm(alternativa.custo)} · ${impacto} vs. ${F.pts[quadro.para][0]}.`
      : 'Esta opção não cumpre o prazo da entrega urgente.';
    $('replayAlternativas').open = true;
    $('voltarDoTeste').focus();
    $('replaySimulacao').scrollIntoView({block:'nearest'});
  }
  $('replayOpcoes').addEventListener('click', e => {
    const botao = e.target.closest('[data-cidade]');
    if (botao) simular(+botao.dataset.cidade);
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
    tocar('replay');
    if (document.activeElement?.disabled || document.activeElement === document.body) {
      (delta > 0 ? $('replayAnterior') : $('replayProximo')).focus({ preventScroll: true });
    }
  }
  $('replayAnterior').onclick = () => mudarPasso(-1);
  $('replayProximo').onclick = () => mudarPasso(1);
  $('replayPlay').onclick = () => { if (replayIndice === quadros.length - 1) replayIndice = 0; replayAuto = !replayAuto; replayUltimo = performance.now(); atualizarReplay(); };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('fases').hidden) $('fecharFases').click();
      else if (!$('resultado').hidden) $('fecharResultado').click();
      else if (modo === 'plano') { limparEdicao(); hud(); }
      else if (modo === 'replay' && !$('replaySimulacao').hidden) $('voltarDoTeste').click();
      else if (modo === 'replay') fecharReplay();
    }
    const modal = !$('fases').hidden ? $('fases') : !$('resultado').hidden ? $('resultado') : null;
    if (modal && e.key === 'Tab') {
      const bs = [...modal.querySelectorAll('button:not(:disabled), a[href], input')].filter(el=>el.getClientRects().length), first = bs[0], last = bs.at(-1);
      if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  // ---------- início ----------
  const marca = $('marcaPiloto'), logo = marca.getContext('2d');
  marca.width = 72; marca.height = 52; logo.scale(2, 2);
  logo.strokeStyle = ACC; logo.lineWidth = 1.5; logo.lineCap = 'round';
  logo.moveTo(1, 13); logo.lineTo(11, 13); logo.bezierCurveTo(20, 13, 23, 6, 34, 4);
  logo.moveTo(11, 13); logo.bezierCurveTo(20, 13, 23, 20, 34, 22); logo.stroke();
  if (ARTE) {
    // cenas fixas: [fase, modo]. 1 e 6 saem sem os painéis
    const cena = { 1: [16, 'corrida'], 2: [5, 'plano'], 3: [15, 'corrida'], 4: [1, 'fim'], 5: [7, 'replay'], 6: [8, 'plano'], 7: [13, 'plano'] }[ARTE] || [0, 'plano'];
    if (ARTE === 1 || ARTE === 6) document.body.classList.add('arte-limpa');
    carregar(FASES[cena[0]]);
    rota = ARTE === 2 || ARTE === 7 ? F.melhorRota.slice(0, 4) : ARTE === 4 || ARTE === 6 ? F.melhorRota.slice() : ARTE === 1 ? D.doisOpt(F.D, F.gulosoRota, null, F.urgente) : F.gulosoRota.slice();
    if (ARTE === 2 || ARTE === 7) hover = F.melhorRota[4];
    if (cena[1] === 'corrida') modo = 'corrida';
    if (cena[1] === 'fim') terminar();
    if (cena[1] === 'replay') { res = { seu: rodado() }; replay(); replayIndice = Math.min(quadros.length - 2, F.paradas - 1); atualizarReplay(); $('replayPainel').querySelector('details').open = true; }
    hud();
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { desenhar(0); setTimeout(() => desenhar(0), 300); });
    addEventListener('resize', () => desenhar(0));
  } else {
    const dia = params.has('dia'), n = +params.get('fase'), prox = FASES.findIndex((f, i) => liberada(i) && !(save.e[f.id] >= 1));
    const treino = P1.criarTreino(D, params.get('treino'));
    carregar(treino || (dia ? D.diario(hoje()) : FASES[n && n <= FASES.length && Number.isInteger(n) && liberada(n - 1) ? n - 1 : prox < 0 ? 0 : prox]));
    // Exemplo reproduzível nos treinos, sem registrar recorde nem alterar a campanha.
    if (treino && params.get('resultado') === '1') {
      rota = treino.melhorRota.slice();
      terminar(false, true);
      visto = false;
    }
    for (const tipo of ['pointermove', 'pointerdown', 'pointerleave', 'keydown', 'focusin', 'focusout', 'click', 'toggle'])
      document.addEventListener(tipo, agendar, true);
    addEventListener('resize', agendar);
    addEventListener('pageshow', agendar);
    movimento.addEventListener('change', agendar);
    document.fonts?.ready.then(agendar);
    const tamanho = new ResizeObserver(agendar);
    for (const seletor of ['.base', '.tanque', '#resultado .folha__in', '#replayPainel'])
      tamanho.observe(document.querySelector(seletor));
    agendar();
  }
})();
