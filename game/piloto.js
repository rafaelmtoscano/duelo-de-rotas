(function (root) {
  'use strict';

  function primeiraDiferenca(jogador, rival) {
    return Math.max(0, rival.findIndex((parada, i) => jogador[i] !== parada));
  }

  function simularEscolha(motor, fase, percorrido, cidade) {
    const prefixo = [...percorrido, cidade];
    if (!motor.valida(prefixo, fase.urgente)) return null;
    return motor.otimizar(fase.D, { prefixo, urgente: fase.urgente });
  }

  function comporRota(matriz, ordem) {
    const paradas = [0, ...ordem, 0];
    let custo = 0;
    const pontos = paradas.map((cidade, i) => {
      if (i) custo += matriz[paradas[i - 1]][cidade];
      return { cidade, custo };
    });
    return pontos.map(p => ({ cidade: p.cidade, fracao: custo ? p.custo / custo : 0 }));
  }

  function resultado(seu, rival, prazo, valida) {
    const margem = Math.abs(seu - rival);
    const estado = !valida ? 'urgencia' : seu > prazo + 1e-6 ? 'prazo'
      : margem <= 0.5 ? 'empate' : seu < rival ? 'vitoria' : 'derrota';
    return { estado, margem };
  }

  const faseLiberada = (indice, selos) => indice === 0 || (selos[String(indice)] || 0) >= 1;

  function criarTreino(motor, tipo) {
    if (tipo === 'serra') return { ...motor.fase(6), titulo: 'Treino de serra', id: 'treino-serra', treino: tipo };
    if (tipo !== 'caixeiro') return null;
    return {
      ...motor.montar({ regiao: 'sp', paradas: 3, rival: 'ligeiro', seed: 8, folga: .35, o: {} }),
      titulo: 'Caixeiro viajante', id: 'treino-caixeiro', treino: tipo,
    };
  }

  const efeitoTrecho = (fase, a, b) => fase.D[a][b] - fase.K[a][b];

  function contornosSerra(niveis) {
    return Array.from({ length: niveis }, (_, i) => {
      const nivel = i / niveis, escala = 1 - .96 * nivel;
      return Array.from({ length: 113 }, (_, j) => {
        const a = j * Math.PI / 56;
        const irregular = .87 + .065 * Math.sin(3 * a + nivel) + .04 * Math.cos(5 * a - nivel * 2) + .023 * Math.sin(9 * a + nivel * 3);
        return [Math.cos(a) * irregular * escala + .10 * nivel,
          Math.sin(a) * irregular * escala * (.79 - nivel * .19) - .89 * nivel];
      });
    });
  }

  function criarSons() {
    const timbres = {
      parada: [560, .072, 'sine'],
      desfazer: [245, .067, 'sine'],
      largada: [370, .11, 'triangle'],
      replay: [425, .053, 'sine'],
      chegada: [490, .14, 'triangle'],
      controle: [385, .05, 'sine'],
    };
    let contexto, ativo, revisao = 0;
    function parar() {
      revisao++;
      if (ativo) {
        ativo.ganho.gain.setTargetAtTime(.0001, contexto.currentTime, .006);
        ativo = null;
      }
    }
    async function tocar(acao) {
      parar();
      const pedido = revisao;
      try {
        contexto ??= new (window.AudioContext || window.webkitAudioContext)();
        if (contexto.state !== 'running') await contexto.resume();
        if (pedido !== revisao || contexto.state !== 'running') return;
        const [frequencia, duracao, onda] = timbres[acao];
        const oscilador = contexto.createOscillator(), ganho = contexto.createGain();
        const t = contexto.currentTime;
        oscilador.type = onda;
        oscilador.frequency.value = frequencia;
        ganho.gain.setValueAtTime(.0001, t);
        ganho.gain.linearRampToValueAtTime(.074, t + .006);
        ganho.gain.exponentialRampToValueAtTime(.0001, t + duracao);
        oscilador.connect(ganho).connect(contexto.destination);
        ativo = { ganho };
        oscilador.onended = () => {
          oscilador.disconnect();
          ganho.disconnect();
          if (ativo?.ganho === ganho) ativo = null;
        };
        oscilador.start(t);
        oscilador.stop(t + duracao + .01);
      } catch { /* A interação segue disponível quando o áudio estiver bloqueado. */ }
    }
    return { tocar, parar };
  }

  function desenharComposicao(ctx, matriz, jogador, rival, area, cores, entrada) {
    const { x, y, largura, altura } = area;
    const raio = Math.min(largura * .31, altura * .34, 250);
    const cx = x + largura / 2, cy = y + altura / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(.972 + .028 * entrada, .972 + .028 * entrada);
    ctx.globalAlpha = .74 + .26 * entrada;
    ctx.strokeStyle = cores.malha;
    ctx.fillStyle = cores.malha;
    for (let i = 0; i < 80; i++) {
      const a = i * Math.PI * 2 / 80;
      const r = raio * 1.21, p = r + (i % 5 ? 4 : 9);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * p, Math.sin(a) * p);
      ctx.stroke();
    }
    for (let i = -raio; i < raio; i += 13) for (let j = -raio; j < raio; j += 13) {
      if (Math.hypot(i, j) < raio * .94) ctx.fillRect(i, j, 1.2, 1.2);
    }

    const trilhas = [
      { pontos: comporRota(matriz, rival), cor: cores.rival, raio: raio * .87, tracejado: true },
      { pontos: comporRota(matriz, jogador), cor: cores.jogador, raio, tracejado: false },
    ];
    for (const trilha of trilhas) {
      const pos = (p, variacao = 0) => {
        const angulo = p.fracao * Math.PI * 2 - Math.PI / 2;
        const seno = Math.sin(p.fracao * Math.PI);
        const r = trilha.raio + (Math.sin(p.cidade * 4.8) * raio * .24 + variacao) * seno;
        return [Math.cos(angulo) * r, Math.sin(angulo) * r];
      };
      ctx.strokeStyle = trilha.cor;
      const curva = variacao => {
        ctx.beginPath();
        trilha.pontos.forEach((p, i) => {
          const [px, py] = pos(p, variacao);
          if (!i) return ctx.moveTo(px, py);
          const a = trilha.pontos[i - 1], [ax, ay] = pos(a, variacao);
          const inicio = a.fracao * Math.PI * 2 - Math.PI / 2;
          const fim = p.fracao * Math.PI * 2 - Math.PI / 2;
          const tensao = Math.min(raio * .72, trilha.raio * (fim - inicio) * .42);
          ctx.bezierCurveTo(ax - Math.sin(inicio) * tensao, ay + Math.cos(inicio) * tensao,
            px + Math.sin(fim) * tensao, py - Math.cos(fim) * tensao, px, py);
        });
        ctx.stroke();
      };
      ctx.save();
      ctx.globalAlpha *= .23;
      ctx.lineWidth = .8;
      if (trilha.tracejado) ctx.setLineDash([3, 5]);
      for (let i = -3; i <= 3; i++) curva(i * raio * .037);
      ctx.restore();
      ctx.lineWidth = 2;
      if (trilha.tracejado) ctx.setLineDash([5, 5]);
      curva(0);
      ctx.setLineDash([]);
      trilha.pontos.slice(0, -1).forEach((p, i) => {
        const [px, py] = pos(p);
        ctx.fillStyle = trilha.cor;
        if (!i) ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
        else {
          ctx.beginPath();
          ctx.arc(px, py, trilha.tracejado ? 3 : 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    ctx.fillStyle = cores.texto;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TEMPO ACUMULADO', 0, -2);
    ctx.restore();
  }

  function registrarTempo(anterior, tempo, valido) {
    const melhor = anterior?.melhor ?? null;
    return { ultimo: tempo, melhor: valido ? Math.min(melhor ?? Infinity, tempo) : melhor };
  }

  function reordenar(rota, de, para, inverter = false) {
    const a = rota.indexOf(de), b = rota.indexOf(para), nova = rota.slice();
    if (a < 0 || b < 0 || a === b) return nova;
    if (inverter) {
      const inicio = Math.min(a,b), fim = Math.max(a,b) + 1;
      nova.splice(inicio, fim - inicio, ...rota.slice(inicio, fim).reverse());
    } else {
      nova.splice(a, 1);
      nova.splice(b, 0, de);
    }
    return nova;
  }

  // Compara dois ótimos condicionados ao mesmo caminho já percorrido.
  function decisaoChave(motor, fase, rota) {
    let antes = { custo: fase.melhorKm, rota: fase.melhorRota }, chave = null;
    for (let k = 0; k < rota.length; k++) {
      const prefixo = rota.slice(0,k);
      const depois = simularEscolha(motor, fase, prefixo, rota[k]);
      const perda = depois ? depois.custo - antes.custo : Infinity;
      if (perda > (chave?.perda || 0) + 1e-6) {
        chave = { k, perda, prefixo, sugestao: antes.rota[k], antes: antes.custo, depois: depois?.custo };
      }
      if (!depois) break;
      antes = depois;
    }
    return chave;
  }

  // Compara a mesma posição nas duas viagens, incluindo o retorno.
  function compararTrechos(matriz, jogador, rival) {
    const caminho = ordem => [0, ...ordem, 0];
    const a = caminho(jogador), b = caminho(rival);
    return a.slice(1).map((para, i) => {
      const eu = matriz[a[i]][para], outro = matriz[b[i]][b[i+1]];
      return { jogador:[a[i],para], rival:[b[i],b[i+1]], eu, outro, ganho: outro - eu };
    });
  }

  const piloto = { compararTrechos, decisaoChave, reordenar, registrarTempo, primeiraDiferenca, simularEscolha, comporRota, resultado, faseLiberada, criarTreino, efeitoTrecho, contornosSerra, criarSons, desenharComposicao };
  if (typeof module !== 'undefined' && module.exports) module.exports = piloto;
  else root.PilotoRotas = piloto;
})(typeof globalThis !== 'undefined' ? globalThis : this);
