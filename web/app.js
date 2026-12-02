// Bar do Pato | Truco - interface grafica
//
// Este arquivo NAO contem nenhuma regra do jogo. Todas as decisoes (quem
// pode jogar, quem venceu a rodada, taxa de fuga, manilha, etc.) vem do
// modulo WebAssembly compilado a partir do C existente (web/motor_web.c,
// que inclui os mesmos arquivos de include/ usados por main.c). Este
// arquivo so chama as funcoes exportadas pelo motor e desenha o
// resultado na tela.

(function () {
  "use strict";

  const NOME_MAX = 30;

  // ---------------------------------------------------------------------
  // Shim WASI minimo para as chamadas usadas pelo motor no navegador.
  // ---------------------------------------------------------------------
  function makeWasiShim(getMemory) {
    function mem() { return new DataView(getMemory().buffer); }
    function mem8() { return new Uint8Array(getMemory().buffer); }
    return {
      args_sizes_get(argcPtr, argvBufSizePtr) {
        mem().setUint32(argcPtr, 0, true);
        mem().setUint32(argvBufSizePtr, 0, true);
        return 0;
      },
      args_get() { return 0; },
      fd_close() { return 0; },
      fd_fdstat_get() { return 8; },
      fd_prestat_get() { return 8; },
      fd_prestat_dir_name() { return 8; },
      fd_read() { return 8; },
      fd_seek() { return 8; },
      fd_write(fd, iovsPtr, iovsLen, nwrittenPtr) {
        let total = 0;
        const view = mem();
        for (let i = 0; i < iovsLen; i++) {
          const base = iovsPtr + i * 8;
          const ptr = view.getUint32(base, true);
          const len = view.getUint32(base + 4, true);
          total += len;
          void mem8().slice(ptr, ptr + len); // descartado: a GUI nao usa stdout
        }
        view.setUint32(nwrittenPtr, total, true);
        return 0;
      },
      proc_exit(code) { throw new Error("O motor encerrou inesperadamente (codigo " + code + ")."); },
    };
  }

  let wasmExports = null;
  let wasmMemory = null;

  function lerCString(ptr, maxLen) {
    const bytes = new Uint8Array(wasmMemory.buffer);
    let end = ptr;
    const limite = maxLen ? ptr + maxLen : bytes.length;
    while (end < limite && bytes[end] !== 0) end++;
    return new TextDecoder("utf-8").decode(bytes.slice(ptr, end));
  }

  function escreverNomeNoScratch(indice, nome) {
    const base = wasmExports.motor_scratch_ptr();
    const bytes = new Uint8Array(wasmMemory.buffer);
    const slotBase = base + indice * NOME_MAX;
    bytes.fill(0, slotBase, slotBase + NOME_MAX);
    const codificado = new TextEncoder().encode(nome);
    bytes.set(codificado, slotBase);
  }

  function obterEstado() {
    const n = wasmExports.motor_estado_json();
    return JSON.parse(lerCString(wasmExports.motor_estado_ptr(), n));
  }
  function obterVar() {
    const n = wasmExports.motor_var_json();
    return JSON.parse(lerCString(wasmExports.motor_var_ptr(), n));
  }
  function obterStats() {
    const n = wasmExports.motor_estatisticas_json();
    return JSON.parse(lerCString(wasmExports.motor_estatisticas_ptr(), n));
  }

  // ---------------------------------------------------------------------
  // Carregamento do modulo (o .wasm vem embutido em base64 no proprio
  // HTML: a pagina funciona sem servidor e sem internet).
  // ---------------------------------------------------------------------
  async function carregarMotor() {
    const base64 = document.getElementById("motor-wasm-base64").textContent.trim();
    const binario = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const memRef = { buffer: null };
    const importObj = { wasi_snapshot_preview1: makeWasiShim(() => wasmMemory) };
    const { instance } = await WebAssembly.instantiate(binario.buffer, importObj);
    wasmExports = instance.exports;
    wasmMemory = instance.exports.memory;
    if (typeof wasmExports._initialize === "function") wasmExports._initialize();
    void memRef;
  }

  // ---------------------------------------------------------------------
  // Utilitarios de carta / UI
  // ---------------------------------------------------------------------
  const SIMBOLO_NAIPE = { ouros: "♦", espadas: "♠", copas: "♥", paus: "♣" };
  const COR_NAIPE = { ouros: "vermelha", espadas: "preta", copas: "vermelha", paus: "preta" };

  function elementoCarta(carta, { pequena = false, dorso = false, animar = false } = {}) {
    const div = document.createElement("div");
    div.className = "carta" + (pequena ? " pequena" : "");
    if (dorso || !carta) {
      div.classList.add("dorso");
      return div;
    }
    div.classList.add(COR_NAIPE[carta.naipe]);
    if (carta.manilha) div.classList.add("manilha");
    if (carta.zap) div.classList.add("zap");
    if (animar) div.classList.add("carta-entra");
    const simbolo = SIMBOLO_NAIPE[carta.naipe] || "?";
    div.innerHTML =
      `<div class="canto superior">${carta.rotulo}<br>${simbolo}</div>` +
      `<div class="naipe-centro"><span class="r">${carta.rotulo}</span><span class="s">${simbolo}</span></div>` +
      `<div class="canto inferior">${carta.rotulo}<br>${simbolo}</div>`;
    return div;
  }

  function nomeDaDupla(estado, dupla) {
    return estado.jogadores.filter((j) => j.dupla === dupla).map((j) => j.nome).join(" + ");
  }

  // ---------------------------------------------------------------------
  // Referencias de DOM
  // ---------------------------------------------------------------------
  const telaCadastro = document.getElementById("tela-cadastro");
  const telaJogo = document.getElementById("tela-jogo");
  const telaFim = document.getElementById("tela-fim");
  const formCadastro = document.getElementById("form-cadastro");
  const erroCadastro = document.getElementById("erro-cadastro");

  const elPlacar1 = document.getElementById("placar-d1");
  const elPlacar2 = document.getElementById("placar-d2");
  const elMaoRodada = document.getElementById("info-mao-rodada");
  const elValorMao = document.getElementById("info-valor-mao");
  const elVira = document.getElementById("vira-carta");
  const elCartasMesa = document.getElementById("cartas-na-mesa");
  const elAviso = document.getElementById("aviso-mesa");
  const elPainelVez = document.getElementById("painel-vez");
  const elQuemJoga = document.getElementById("quem-joga");
  const elLequeMao = document.getElementById("leque-mao");
  const assentosEl = [0, 1, 2, 3].map((i) => document.getElementById("assento-" + i));

  const botaoTruco = document.getElementById("botao-truco");
  const botaoSinal = document.getElementById("botao-sinal");
  const popoverSinal = document.getElementById("popover-sinal");
  const modalChat = document.getElementById("modal-chat");
  let sinais = [];
  let partidaAtiva = null;
  const botaoVar = document.getElementById("botao-var");
  const botaoStats = document.getElementById("botao-stats");
  const botaoNovoJogo = document.getElementById("botao-novo-jogo-topo");
  const barraAcoes = document.getElementById("barra-acoes-wrapper");

  const overlayPronto = document.getElementById("overlay-pronto");
  const overlayProntoNome = document.getElementById("overlay-pronto-nome");
  const botaoConfirmarPronto = document.getElementById("botao-confirmar-pronto");

  const overlayNegociacao = document.getElementById("overlay-negociacao");
  const negociacaoTexto = document.getElementById("negociacao-texto");
  const negociacaoMaos = document.getElementById("negociacao-maos");
  const botaoAceitar = document.getElementById("botao-aceitar");
  const botaoCorrer = document.getElementById("botao-correr");
  const botaoAumentar = document.getElementById("botao-aumentar");

  const painelResultado = document.getElementById("painel-resultado");
  const resultadoTitulo = document.getElementById("resultado-titulo");
  const resultadoTexto = document.getElementById("resultado-texto");
  const botaoContinuar = document.getElementById("botao-continuar");

  const modalVar = document.getElementById("modal-var");
  const varConteudo = document.getElementById("var-conteudo");
  const modalStats = document.getElementById("modal-stats");
  const statsConteudo = document.getElementById("stats-conteudo");
  const statsBusca = document.getElementById("stats-busca");
  const modalAjuda = document.getElementById("modal-ajuda");

  const elTrofeuTexto = document.getElementById("fim-vencedor");
  const elFimPlacar = document.getElementById("fim-placar");
  const elFimMaoCara = document.getElementById("fim-mao-cara");
  const botaoJogarNovamente = document.getElementById("botao-jogar-novamente");

  let ultimaQtdMesa = -1;
  let ultimaMao = -1;

  function fecharTodosOsOverlaysSecundarios() {
    modalVar.classList.add("escondido");
    modalStats.classList.add("escondido");
    modalAjuda.classList.add("escondido");
    modalChat.classList.add("escondido");
    popoverSinal.classList.add("escondido");
  }

  // ---------------------------------------------------------------------
  // Renderizacao principal: le o estado do motor e desenha tudo.
  // ---------------------------------------------------------------------
  const valoresCartas = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"];
  const naipesManilha = ["ouros", "espadas", "copas", "paus"];

  function mostrarRodadas(estado, registros) {
    const rodadas = registros.filter(r => r.mao === estado.mao && !r.em_andamento && !r.encerrada_por_fuga);
    document.getElementById("historico-mao").innerHTML = [1, 2, 3].map(i => {
      const r = rodadas.find(r => r.rodada === i);
      const texto = r ? (r.dupla_vencedora ? "D" + r.dupla_vencedora : "Empate") : "–";
      return `<span class="marca-d${r?.dupla_vencedora || 0}" aria-label="Rodada ${i}: ${texto}">${i} · ${texto}</span>`;
    }).join("");
    const rodada = rodadas.find(r => r.rodada === estado.rodada);
    if (!rodada || estado.mesa.length !== 4) return;
    const peso = c => c.manilha ? 10 + naipesManilha.indexOf(c.naipe) : valoresCartas.indexOf(c.rotulo);
    const maior = Math.max(...estado.mesa.map(e => peso(e.carta)));
    const fortes = estado.mesa.filter(e => peso(e.carta) === maior);
    fortes.forEach(e => elCartasMesa.querySelector(`[data-pos="${e.assento}"] .carta`)?.classList.add("carta-decisiva"));
    if (!rodada.dupla_vencedora) return "Rodada empatada";
    const e = fortes[0];
    const dono = fortes.length === 1 ? estado.jogadores[e.assento].nome : "Dupla " + rodada.dupla_vencedora;
    return `${dono} levou com ${e.carta.rotulo}${SIMBOLO_NAIPE[e.carta.naipe]}`;
  }

  function renderizar() {
    const estado = obterEstado();

    elPlacar1.textContent = estado.placar1;
    elPlacar2.textContent = estado.placar2;
    [1, 2].forEach((d) => {
      document.getElementById("nomes-d" + d).textContent = nomeDaDupla(estado, d);
      document.getElementById("pips-d" + d).innerHTML = Array.from({ length: 12 },
        (_, i) => `<i class="${i < estado["placar" + d] ? "on" : ""}"></i>`).join("");
    });
    elMaoRodada.textContent = `Mão ${estado.mao}, rodada ${estado.rodada} de 3`;
    elValorMao.textContent =
      estado.valor_mao === 1 ? "VALE 1 PONTO" : `VALE ${estado.valor_mao} PONTOS!`;
    elAviso.textContent = estado.aviso || "";

    elVira.innerHTML = "";
    elVira.appendChild(elementoCarta(estado.vira, { pequena: true }));

    // assentos ao redor da mesa
    estado.jogadores.forEach((j, i) => {
      const el = assentosEl[i];
      el.classList.toggle("vez", !!j.vez);
      el.dataset.dupla = j.dupla;
      const dorsos = Array.from({ length: j.cartas_na_mao })
        .map(() => '<span class="mini-dorso"></span>')
        .join("");
      el.querySelector(".cartao-assento").innerHTML =
        `<div class="nome">${escaparHtml(j.nome)}</div>` +
        `<span class="dupla-tag d${j.dupla}">Dupla ${j.dupla}</span>` +
        `<div class="mini-cartas-dorso">${dorsos}</div>`;
    });

    // cartas jogadas na mesa nesta rodada
    const novaRodada = estado.mesa.length < ultimaQtdMesa || estado.mao !== ultimaMao;
    if (novaRodada) { empilhar(estado.mao !== ultimaMao); elCartasMesa.innerHTML = buildSlots(); }
    estado.mesa.forEach((entrada) => {
      const slot = elCartasMesa.querySelector(`[data-pos="${entrada.assento}"]`);
      if (slot && !slot.dataset.preenchido) {
        slot.innerHTML = "";
        const cEl = elementoCarta(entrada.carta);
        slot.appendChild(cEl);
        slot.dataset.preenchido = "1";
        voar(cEl, assentosEl[entrada.assento], entrada.carta);
      }
    });
    const registros = obterVar();
    const resumoRodada = mostrarRodadas(estado, registros);
    ultimaQtdMesa = estado.mesa.length;
    ultimaMao = estado.mao;

    // painel do jogador da vez (visivel apenas quando a mao foi revelada)
    const jogadorVez = estado.jogadores.find((j) => j.vez);
    if (estado.fase === "jogando" && estado.visivel && jogadorVez && jogadorVez.mao) {
      elPainelVez.classList.remove("escondido");
      elQuemJoga.textContent = estado.mao === 1 && estado.rodada === 1 && !estado.mesa.length ? "Clique ou arraste uma carta" : "Escolha uma carta";
      elLequeMao.innerHTML = "";
      jogadorVez.mao.forEach((carta, idx) => {
        const el = elementoCarta(carta);
        el.classList.add("carta-jogavel");
        el.title = "Jogar " + carta.rotulo + " de " + carta.naipe;
        el.tabIndex = 0;
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", "Jogar " + carta.rotulo + " de " + carta.naipe);
        habilitarArraste(el, idx + 1);
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); jogarCarta(idx + 1); }
        });
        elLequeMao.appendChild(el);
      });
    } else {
      elPainelVez.classList.add("escondido");
      elLequeMao.replaceChildren();
    }

    // botoes de acao
    botaoTruco.disabled = !estado.acoes.pode_pedir;
    botaoTruco.textContent = estado.acoes.pode_pedir
      ? `Pedir ${nomePedido(estado.acoes.pedido_possivel)}`
      : "Pedir aumento";
    botaoSinal.disabled = !estado.acoes.pode_sinal;

    // overlays conforme a fase
    overlayPronto.classList.toggle("escondido", !estado.acoes.precisa_confirmar);
    if (estado.acoes.precisa_confirmar) {
      const alvo =
        estado.fase === "negociacao"
          ? estado.negociacao.respondente
          : (jogadorVez ? jogadorVez.nome : "");
      overlayProntoNome.textContent = estado.negociacao ? "Responder ao pedido" : "";
      document.getElementById("convite-revelar").textContent = alvo + ", toque para revelar";
      const jogador = estado.jogadores.find((j) => j.nome === alvo);
      botaoConfirmarPronto.querySelector(".dorsos-privados").innerHTML =
        '<i class="padrao-dorso-grande"></i>'.repeat(jogador.cartas_na_mao);

    }

    overlayNegociacao.classList.toggle(
      "escondido",
      !(estado.fase === "negociacao" && estado.visivel)
    );
    negociacaoMaos.replaceChildren();
    if (estado.fase === "negociacao" && estado.visivel) {
      const neg = estado.negociacao;
      negociacaoTexto.textContent = neg.pediu + " pediu " + neg.nome_pedido;
      botaoAceitar.textContent = "Aceitar · vale " + neg.valor_pedido;
      botaoCorrer.textContent = "Correr · dar " + estado.valor_mao + (estado.valor_mao === 1 ? " ponto" : " pontos");
      botaoAumentar.classList.toggle("escondido", !neg.pode_aumentar);
      if (neg.pode_aumentar) botaoAumentar.textContent = "Aumentar para " + neg.proximo_valor;
      estado.jogadores.filter((j) => j.nome === neg.respondente && j.mao).forEach((j) => {
        const grupo = document.createElement("div");
        const nome = document.createElement("h3");
        nome.textContent = j.nome;
        const cartas = document.createElement("div");
        cartas.className = "leque-consulta";
        j.mao.forEach((c) => cartas.appendChild(elementoCarta(c)));
        if (!j.mao.length) cartas.textContent = "Sem cartas restantes nesta rodada.";
        grupo.append(nome, cartas);
        negociacaoMaos.appendChild(grupo);
      });
    }

    painelResultado.classList.toggle(
      "escondido",
      !(estado.fase === "rodada_concluida" || estado.fase === "mao_concluida")
    );
    if (!painelResultado.classList.contains("escondido")) {
      elAviso.textContent = resumoRodada || "";
      resultadoTitulo.textContent = estado.resultado_mao
        ? `Dupla ${estado.resultado_mao.dupla} +${estado.resultado_mao.pontos}`
        : "Fim da rodada";
      resultadoTexto.textContent = "";
      botaoContinuar.textContent = estado.resultado_mao ? "Próxima mão" : "Próxima rodada";
    }

    if (estado.fase === "fim_partida") {
      telaJogo.classList.add("escondido");
      barraAcoes.classList.add("escondido");
      telaFim.classList.remove("escondido");
      fecharTodosOsOverlaysSecundarios();
      const vencedora = estado.fim.dupla_vencedora;
      elTrofeuTexto.textContent = `Dupla ${vencedora} venceu`;
      elFimPlacar.textContent = `${nomeDaDupla(estado, 1)}   ${estado.fim.placar1_final} × ${estado.fim.placar2_final}   ${nomeDaDupla(estado, 2)}`;
      const fichas = obterStats();
      const maximo = Math.max(...fichas.map(p => p.pedidos));
      document.getElementById("fim-pedidos").textContent = maximo > 0
        ? "Mais pedidos: " + fichas.filter(p => p.pedidos === maximo).map(p => p.nome).join(", ") + " (" + maximo + ")"
        : "Nenhum pedido de truco";
      elFimMaoCara.textContent =
        estado.fim.maior_mao > 0
          ? `Mão mais cara: nº ${estado.fim.numero_maior_mao} · ${estado.fim.maior_mao} pts`
          : "";
    }

    salvarPartida(estado, registros);
    mudarTrilha(trilhaDaMesa(estado));
    efeitos(estado);
    return estado;
  }

  function buildSlots() {
    return [0, 1, 2, 3].map((p) => `<div class="carta-mesa-pos" data-pos="${p}"></div>`).join("");
  }

  function escaparHtml(txt) {
    const d = document.createElement("div");
    d.textContent = txt;
    return d.innerHTML;
  }

  const NOMES_PEDIDO = { 3: "TRUCO", 6: "SEIS", 12: "DOZE" };
  function nomePedido(v) { return NOMES_PEDIDO[v] || ""; }

  // ---------------------------------------------------------------------
  // Acoes do jogador (cada uma chama o motor e depois re-renderiza)
  // ---------------------------------------------------------------------
  function executarAcao(tipo, valor) {
    switch (tipo) {
      case "confirmar": return wasmExports.motor_confirmar_pronto();
      case "jogar": return Number.isInteger(valor) && wasmExports.motor_jogar_carta(valor);
      case "pedir": return wasmExports.motor_pedir_aumento();
      case "responder": return Number.isInteger(valor) && wasmExports.motor_responder(valor);
      case "continuar": return wasmExports.motor_continuar();
      case "sinal": {
        const estado = obterEstado();
        if (!Number.isInteger(valor) || !wasmExports.motor_enviar_sinal(valor)) return false;
        sinais.push({ mao: estado.mao, rodada: estado.rodada, texto: obterEstado().aviso });
        return true;
      }
      default: return false;
    }
  }

  function registrarAcao(tipo, valor) {
    if (!executarAcao(tipo, valor)) return false;
    partidaAtiva.acoes.push(valor === undefined ? [tipo] : [tipo, valor]);
    return true;
  }

  const mesaDeJogo = document.querySelector(".mesa-oval");
  function habilitarArraste(carta, indice) {
    let gesto = null;
    let arrastou = false;
    let copia = null;
    function limpar() {
      copia?.remove();
      copia = null;
      gesto = null;
      mesaDeJogo.classList.remove("destino-carta");
    }
    carta.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      arrastou = false;
      gesto = { x: e.clientX, y: e.clientY, id: e.pointerId };
      carta.setPointerCapture(e.pointerId);
    });
    carta.addEventListener("pointermove", (e) => {
      if (!gesto || gesto.id !== e.pointerId) return;
      if (!arrastou && Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) < 7) return;
      if (!copia) {
        arrastou = true;
        copia = carta.cloneNode(true);
        copia.classList.add("carta-arrastada");
        copia.removeAttribute("role");
        copia.tabIndex = -1;
        copia.setAttribute("aria-hidden", "true");
        document.body.appendChild(copia);
      }
      copia.style.left = e.clientX + "px";
      copia.style.top = e.clientY + "px";
      mesaDeJogo.classList.toggle("destino-carta", sobreMesa(e));
    });
    function sobreMesa(e) {
      return document.elementFromPoint(e.clientX, e.clientY)?.closest(".mesa-oval") === mesaDeJogo;
    }
    carta.addEventListener("pointerup", (e) => {
      if (gesto?.id !== e.pointerId) return;
      const jogar = arrastou && sobreMesa(e);
      limpar();
      if (jogar) jogarCarta(indice);
    });
    carta.addEventListener("lostpointercapture", limpar);
    carta.addEventListener("pointercancel", limpar);
    carta.addEventListener("click", () => { if (!arrastou) jogarCarta(indice); });
  }

  function jogarCarta(indice) {
    if (registrarAcao("jogar", indice)) renderizar();
  }

  botaoConfirmarPronto.addEventListener("click", () => {
    if (registrarAcao("confirmar")) renderizar();
  });

  botaoTruco.addEventListener("click", () => {
    if (registrarAcao("pedir")) renderizar();
  });

  botaoAceitar.addEventListener("click", () => { if (registrarAcao("responder", 0)) renderizar(); });
  botaoCorrer.addEventListener("click", () => {
    const n = obterEstado().negociacao;
    if (!registrarAcao("responder", 1)) return;
    if (n) gritar(n.respondente + " correu!", "Fugiu do " + n.nome_pedido.toLowerCase(), "corre", true);
    renderizar();
  });
  botaoAumentar.addEventListener("click", () => { if (registrarAcao("responder", 2)) renderizar(); });

  botaoSinal.addEventListener("click", () => {
    popoverSinal.classList.toggle("escondido");
  });
  popoverSinal.querySelectorAll("[data-gesto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const gesto = parseInt(btn.dataset.gesto, 10);
      const enviou = registrarAcao("sinal", gesto);
      popoverSinal.classList.add("escondido");
      if (enviou) renderizar();
    });
  });

  function abrirChat(registros) {
    const conteudo = document.getElementById("chat-conteudo");
    conteudo.replaceChildren();
    if (!registros.length) {
      conteudo.textContent = "Nenhum sinal enviado nesta partida.";
    } else {
      const lista = document.createElement("ol");
      lista.className = "lista-chat";
      for (const sinal of registros) {
        const linha = document.createElement("li");
        linha.textContent = `Mão ${sinal.mao}, rodada ${sinal.rodada} · ${sinal.texto}`;
        lista.appendChild(linha);
      }
      conteudo.appendChild(lista);
    }
    modalChat.classList.remove("escondido");
  }
  document.getElementById("botao-chat").addEventListener("click", () => abrirChat(sinais));

  botaoContinuar.addEventListener("click", () => {
    if (registrarAcao("continuar")) renderizar();
  });

  botaoVar.addEventListener("click", () => {
    abrirVar();
  });
  let varIndiceAtual = 0;
  let varEmExibicao = [];
  function abrirVar(lista = obterVar()) {
    varEmExibicao = lista;
    varIndiceAtual = Math.max(0, lista.length - 1);
    desenharVar(varEmExibicao);
    modalVar.classList.remove("escondido");
  }
  function desenharVar(lista) {
    document.getElementById("var-anterior").disabled = varIndiceAtual === 0;
    document.getElementById("var-proxima").disabled = varIndiceAtual >= lista.length - 1;
    document.getElementById("var-posicao").textContent = lista.length
      ? `Rodada ${varIndiceAtual + 1} de ${lista.length}` : "";
    if (lista.length === 0) {
      varConteudo.innerHTML = "<p>O VAR ainda não tem nenhuma rodada registrada.</p>";
      return;
    }
    const r = lista[varIndiceAtual];
    let html = `<div class="linha-var-rodada ${r.em_andamento ? "andamento" : ""}">`;
    html += `<div class="titulo-var">Mão ${r.mao} · Rodada ${r.rodada}${r.em_andamento ? " (em andamento)" : ""}</div>`;
    r.jogadores.forEach((j) => {
      html += `<div class="jogada-var"><span>${escaparHtml(j.nome)}</span><span>${
        j.carta ? j.carta.rotulo + " de " + j.carta.naipe + (j.carta.manilha ? (j.carta.zap ? " (ZAP)" : " (manilha)") : "") : "ainda não jogou"
      }</span></div>`;
    });
    html += `<div class="negociacao-var">Manilha: ${r.manilha} · valor em jogo: ${r.pontos_em_jogo} ponto(s)</div>`;
    r.negociacoes.forEach((n) => {
      const verbo = n.resposta === "A" ? "aceitou" : n.resposta === "C" ? "correu" : "aumentou";
      html += `<div class="negociacao-var">${escaparHtml(n.pediu)} pediu ${n.valor}; ${escaparHtml(n.respondeu)} ${verbo}.</div>`;
    });
    if (!r.em_andamento) {
      html += `<div class="negociacao-var">${
        r.encerrada_por_fuga
          ? `Mão encerrada por fuga: Dupla ${r.dupla_vencedora} recebeu os pontos.`
          : r.dupla_vencedora === 0
          ? "Rodada empatada."
          : `Dupla vencedora da rodada: ${r.dupla_vencedora}.`
      }</div>`;
    }
    html += `</div>`;
    varConteudo.innerHTML = html;
  }
  document.getElementById("var-anterior").addEventListener("click", () => {
    if (varIndiceAtual > 0) varIndiceAtual--;
    desenharVar(varEmExibicao);
  });
  document.getElementById("var-proxima").addEventListener("click", () => {
    if (varIndiceAtual < varEmExibicao.length - 1) varIndiceAtual++;
    desenharVar(varEmExibicao);
  });
  document.getElementById("var-fechar").addEventListener("click", () => modalVar.classList.add("escondido"));

  function taxaFuga(jogador) {
    return jogador.recebidos > 0 ? 100 * jogador.corridos / jogador.recebidos : 0;
  }

  function tabelaStats(stats, mostrarVitorias = false) {
    let html = `<div class="rolagem-tabela"><table class="tabela-stats"><thead><tr>
      <th>Jogador</th><th>Partidas</th>${mostrarVitorias ? "<th>Vitórias</th>" : ""}<th>Mãos ganhas</th><th>Pedidos</th><th>Recebidos</th><th>Fugas</th><th>Taxa de fuga</th>
      </tr></thead><tbody>`;
    stats.forEach((p) => {
      html += `<tr><td>${escaparHtml(p.nome)}</td><td>${p.partidas}</td>` +
        (mostrarVitorias ? `<td>${p.vitorias}</td>` : "") + `<td>${p.maos_ganhas}</td>` +
        `<td>${p.pedidos}</td><td>${p.recebidos}</td><td>${p.corridos}</td>` +
        `<td>${p.recebidos > 0 ? taxaFuga(p).toFixed(1) + "%" : "sem pedidos recebidos"}</td></tr>`;
    });
    return html + "</tbody></table></div>";
  }
  function textoParaBusca(nome) {
    return nome.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "");
  }

  function desenharCaderneta() {
    const busca = textoParaBusca(statsBusca.value);
    const lista = rankingComUltima().filter(p => textoParaBusca(p.nome).includes(busca))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    statsConteudo.innerHTML = lista.length ? lista.map(p => `<article class="ficha-fregues"><h3>${escaparHtml(p.nome)}</h3>
      <dl>${[["Partidas", p.partidas], ["Vitórias", p.vitorias], ["Mãos ganhas", p.maos_ganhas],
        ["Pedidos", p.pedidos], ["Recebidos", p.recebidos], ["Fugas", p.corridos],
        ["Taxa de fuga", p.recebidos ? taxaFuga(p).toFixed(1) + "%" : "—"]].map(([nome, valor]) =>
        `<div><dt>${nome}</dt><dd>${valor}</dd></div>`).join("")}</dl></article>`).join("") : busca
      ? '<p role="status">Nenhum jogador encontrado.</p>'
      : '<p role="status">A caderneta ainda está vazia. Abra uma mesa para cadastrar os jogadores.</p>';
  }

  function abrirCaderneta() {
    statsBusca.value = "";
    desenharCaderneta();
    modalStats.classList.remove("escondido");
    statsBusca.focus();
  }

  botaoStats.addEventListener("click", abrirCaderneta);
  statsBusca.addEventListener("input", desenharCaderneta);

  function escolherGuia(id) {
    for (const botao of modalAjuda.querySelectorAll("[data-guia]")) {
      const ativo = botao.dataset.guia === id;
      botao.setAttribute("aria-pressed", String(ativo));
      document.getElementById("guia-" + botao.dataset.guia).hidden = !ativo;
    }
  }
  modalAjuda.addEventListener("click", (e) => {
    const aba = e.target.closest("[data-guia]");
    if (aba) escolherGuia(aba.dataset.guia);
  });
  document.getElementById("ajuda-fechar").addEventListener("click", () => {
    modalAjuda.classList.add("escondido");
    if (document.body.classList.contains("em-jogo"))
      document.getElementById("modal-menu").classList.remove("escondido");
  });

  function irParaCadastro(menu = false) {
    mudarTrilha("menu");
    document.body.classList.remove("em-jogo");
    document.body.classList.toggle("abertura-ativa", menu);
    efMao = -1; efPedido = ""; efPlacar = 0; efFim = false;
    telaFim.classList.add("escondido");
    telaJogo.classList.add("escondido");
    barraAcoes.classList.add("escondido");
    overlayPronto.classList.add("escondido");
    overlayNegociacao.classList.add("escondido");
    negociacaoMaos.replaceChildren();
    fecharTodosOsOverlaysSecundarios();
    telaCadastro.classList.remove("escondido");
    formCadastro.reset();
    erroCadastro.textContent = "";
    atualizarMenuSave();
  }
  botaoNovoJogo.addEventListener("click", () => {
    document.getElementById("modal-menu").classList.add("escondido");
    wasmExports.motor_reiniciar();
    partidaAtiva = null;
    irParaCadastro(true);
  });
  botaoJogarNovamente.addEventListener("click", () => {
    const nomes = obterEstado().jogadores.map((j) => j.nome);
    wasmExports.motor_reiniciar();
    irParaCadastro();
    iniciarPartida(nomes);
  });
  document.getElementById("fim-voltar-menu").addEventListener("click", () => {
    wasmExports.motor_reiniciar();
    irParaCadastro(true);
  });

  // ---------------------------------------------------------------------
  // Cadastro dos quatro jogadores
  // ---------------------------------------------------------------------
  formCadastro.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const nomes = [0, 1, 2, 3].map((i) => document.getElementById("nome-jogador-" + i).value.trim());
    if (nomes.some((nome) => new TextEncoder().encode(nome).length >= NOME_MAX)) {
      erroCadastro.textContent = "Um dos nomes ficou muito longo. Use um nome mais curto.";
      return;
    }
    iniciarPartida(nomes);
  });

  function iniciarPartida(nomes) {
    const semente = Date.now() & 0x7fffffff;
    const ok = iniciarMotor(nomes, semente);
    if (!ok) {
      const estado = obterEstado();
      erroCadastro.textContent = estado.aviso || "Não foi possível iniciar a partida.";
      return;
    }
    arquivarUltimaNoRanking();
    sinais = [];
    partidaAtiva = { nomes, semente, acoes: [] };
    salvarPartida(obterEstado());
    abrirMesa(true);
  }

  function iniciarMotor(nomes, semente) {
    nomes.forEach((nome, i) => escreverNomeNoScratch(i, nome));
    wasmExports.motor_definir_semente(semente);
    return wasmExports.motor_iniciar();
  }

  function abrirMesa(animar) {
    document.body.classList.remove("abertura-ativa");
    telaCadastro.classList.add("escondido");
    telaFim.classList.add("escondido");
    const mostrar = () => {
      document.body.classList.remove("mergulho");
      document.body.classList.add("em-jogo");
      telaJogo.classList.remove("escondido");
      barraAcoes.classList.remove("escondido");
      ultimaQtdMesa = -1;
      ultimaMao = -1;
      elCartasMesa.innerHTML = buildSlots();
      renderizar();
    };
    if (animar) {
      document.body.classList.add("mergulho");
      setTimeout(mostrar, 650);
    } else mostrar();
  }

  // ---------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------
  // ---------------------------------------------------------------------
  // Efeitos: sons (WebAudio, sem arquivos), cartas voando, grito e vitoria
  // ---------------------------------------------------------------------
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PAL = [["#8a5230", "#2b1a10", "#4cc9f0"], ["#e0a878", "#b9b9b9", "#e5412a"], ["#5c3820", "#1b1b1b", "#ffb100"], ["#c68a5c", "#5a3a1c", "#3da35d"]];
  let efMao = -1, efPedido = "", efPlacar = 0, efFim = false, ctxSom = null, ganhoEfeitos = null;

  const volumes = { musica: 100, efeitos: 100 };
  try {
    const salvos = JSON.parse(localStorage.getItem("barDoPatoVolumes"));
    for (const canal of Object.keys(volumes)) {
      const valor = salvos?.[canal];
      if (Number.isInteger(valor) && valor >= 0 && valor <= 100) volumes[canal] = valor;
    }
  } catch (_) {}

  function som(t) {
    if (!volumes.efeitos) return;
    if (t === "truco" || t === "vitoria" || t === "trovao" || t === "corre") abaixarMusica();
    try { ctxSom = ctxSom || new (window.AudioContext || window.webkitAudioContext)(); if (ctxSom.state === "suspended") ctxSom.resume(); } catch (_) { return; }
    const ctx = ctxSom, T = ctx.currentTime;
    if (!ganhoEfeitos) {
      ganhoEfeitos = ctx.createGain();
      ganhoEfeitos.gain.value = volumes.efeitos / 100;
      ganhoEfeitos.connect(ctx.destination);
    }
    const tom = (f, d, tipo = "sine", v = .2, w = 0, f2) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, T + w);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + w + d);
      g.gain.setValueAtTime(v, T + w); g.gain.exponentialRampToValueAtTime(.001, T + w + d);
      o.connect(g).connect(ganhoEfeitos); o.start(T + w); o.stop(T + w + d + .02);
    };
    const ruido = (d, v = .2, w = 0, hp = 800) => {
      const n = (ctx.sampleRate * d) | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; f.type = "highpass"; f.frequency.value = hp;
      g.gain.setValueAtTime(v, T + w); g.gain.exponentialRampToValueAtTime(.001, T + w + d);
      s.connect(f).connect(g).connect(ganhoEfeitos); s.start(T + w);
    };
    if (t === "carta") { ruido(.09, .35, 0, 1200); tom(160, .12, "sine", .35, 0, 60); }
    else if (t === "tic") ruido(.04, .12, 0, 3000);
    else if (t === "embaralha") for (let i = 0; i < 10; i++) ruido(.05, .12, i * .06, 2000);
    else if (t === "ding") { tom(880, .5, "sine", .25); tom(1320, .6, "sine", .15, .08); }
    else if (t === "truco") { tom(180, .5, "sawtooth", .3, 0, 70); ruido(.25, .4, 0, 300); tom(90, .6, "square", .2, .05, 40); }
    else if (t === "trovao") { tom(70, .9, "sawtooth", .4, .0, 28); ruido(.8, .5, 0, 90); }
    else if (t === "corre") { tom(900, .6, "sine", .25, 0, 150); ruido(.3, .2, .1, 1500); }
    else if (t === "vitoria") [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tom(f, .35, "triangle", .25, i * .14));
  }

  function voar(el, assento, carta) {
    som("carta");
    if (carta && carta.zap) explodir(el);
    if (reduz || !el.animate) return;
    const a = assento.getBoundingClientRect(), b = el.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const rot = (Math.random() * 16 - 8).toFixed(1);
    el.style.transform = `rotate(${rot}deg)`;
    el.animate([
      { transform: `translate(${dx}px,${dy}px) scale(1.5) rotate(-25deg)`, opacity: .7 },
      { transform: `translate(0,0) scale(1.1) rotate(${rot}deg)`, opacity: 1, offset: .8 },
      { transform: `rotate(${rot}deg)` },
    ], { duration: 460, easing: "cubic-bezier(.2,.8,.3,1)" });
  }

  function distribuir() {
    som("embaralha");
    if (reduz) return;
    const m = document.querySelector(".mesa-oval").getBoundingClientRect();
    const cx = m.left + m.width / 2, cy = m.top + m.height / 2;
    for (let i = 0; i < 12; i++) {
      const d = document.createElement("div");
      d.className = "carta dorso pequena voo";
      d.style.left = cx - 21 + "px"; d.style.top = cy - 30 + "px";
      document.body.appendChild(d);
      const s = assentosEl[i % 4].getBoundingClientRect();
      const dx = s.left + s.width / 2 - cx, dy = s.top + s.height / 2 - cy;
      const an = d.animate([{ transform: "scale(1)" }, { transform: `translate(${dx}px,${dy}px) rotate(${(i * 47) % 60 - 30}deg) scale(.7)` }],
        { duration: 420, delay: 250 + i * 75, easing: "ease-in", fill: "both" });
      an.onfinish = () => d.remove();
      setTimeout(() => som("tic"), 250 + i * 75 + 380);
    }
  }

  function gritar(nome, quem, snd = "truco", cartaz = false) {
    const g = document.getElementById("grito");
    g.querySelector("b").textContent = nome;
    g.querySelector("i").textContent = quem;
    g.classList.toggle("cartaz", !!cartaz);
    g.classList.remove("escondido");
    g.style.animation = "none"; void g.offsetWidth; g.style.animation = "";
    if (!reduz) document.body.classList.add("tremer");
    som(snd);
    setTimeout(() => { g.classList.add("escondido"); document.body.classList.remove("tremer"); }, 1200);
  }

  const particulas = []; let rodando = false;
  function confete() {
    if (reduz) return;
    const c = document.getElementById("confete");
    c.width = innerWidth; c.height = innerHeight; c.classList.remove("escondido");
    const cores = ["#ffd23f", "#e5412a", "#4cc9f0", "#3da35d", "#ffffff", "#ff7ab8"];
    for (let i = 0; i < 200; i++) {
      const lado = i % 2, ang = -(0.9 + Math.random() * 0.5), v = 14 + Math.random() * 14;
      particulas.push({ x: lado ? c.width : 0, y: c.height, vx: Math.cos(ang) * v * (lado ? -1 : 1), vy: Math.sin(ang) * v,
        r: Math.random() * 6, vr: Math.random() * .4 - .2, cor: cores[i % cores.length] });
    }
    if (rodando) return;
    rodando = true;
    const x = c.getContext("2d");
    (function quadro() {
      x.clearRect(0, 0, c.width, c.height);
      for (let i = particulas.length - 1; i >= 0; i--) {
        const p = particulas[i];
        p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > c.height + 20) { particulas.splice(i, 1); continue; }
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.cor; x.fillRect(-4, -6, 8, 12); x.restore();
      }
      if (particulas.length) requestAnimationFrame(quadro);
      else { rodando = false; c.classList.add("escondido"); }
    })();
  }

  function festejar(e) {
    som("vitoria"); confete(); setTimeout(confete, 1500);
    const v = e.fim.dupla_vencedora;
    document.getElementById("fim-podio").innerHTML = e.jogadores.filter((j) => j.dupla === v).map((j, i) =>
      `<div class="comemora" style="--d:${i * .25}s"><svg viewBox="-70 -85 140 150" width="92" height="98">${pessoaSvg(perfis[j.assento])}</svg><span>${escaparHtml(j.nome)}</span></div>`).join("");
  }

  function efeitos(e) {
    if (e.fase === "cadastro") return;
    if (e.mao !== efMao) { efMao = e.mao; distribuir(); }
    const neg = e.fase === "negociacao" && e.negociacao;
    const chave = neg ? e.mao + "|" + neg.nome_pedido + "|" + neg.pediu : "";
    if (chave && chave !== efPedido) gritar(neg.nome_pedido + "!", neg.pediu + " pediu!");
    efPedido = chave;
    const tot = e.placar1 + e.placar2;
    if (tot > efPlacar) som("ding");
    efPlacar = tot;
    if (e.fase === "fim_partida" && !efFim) { efFim = true; festejar(e); }
  }

  // ---------------------------------------------------------------------
  // Personagens prontos + acessorios, e temas (mesa, baralho, cenario)
  // ---------------------------------------------------------------------
  const PELES = ["#f3c9a0", "#e0a878", "#c68a5c", "#8a5230", "#5c3820"];
  const CABS = ["#1b1b1b", "#5a3a1c", "#b9b9b9", "#e0b43a", "#c0392b"];
  const ROUPAS = ["#4cc9f0", "#e5412a", "#ffb100", "#3da35d", "#9b59b6", "#ff7ab8"];
  const PRONTOS = [
    ["Seu Zé", { c: "m", pele: 1, hair: "curto", hc: 2, ac: "bone", ro: 1 }],
    ["Dona Neide", { c: "f", pele: 3, hair: "coque", hc: 2, ac: "brinco", ro: 5 }],
    ["Tiozão", { c: "m", pele: 2, hair: "careca", hc: 0, ac: "oculos", ro: 2 }],
    ["Dani", { c: "f", pele: 4, hair: "black", hc: 0, ac: "nenhum", ro: 0 }],
    ["Léo", { c: "m", pele: 0, hair: "curto", hc: 3, ac: "bandana", ro: 3 }],
    ["Vovó Cida", { c: "f", pele: 2, hair: "longo", hc: 2, ac: "nenhum", ro: 4 }],
    ["Beto", { c: "m", pele: 4, hair: "trancas", hc: 0, ac: "chapeu", ro: 1 }],
    ["Mari", { c: "f", pele: 1, hair: "trancas", hc: 1, ac: "oculos", ro: 5 }],
  ];
  const perfis = [3, 0, 1, 4].map((i) => ({ ...PRONTOS[i][1] }));

  function pessoaSvg(p) {
    const pele = PELES[p.pele], hc = CABS[p.hc], ro = ROUPAS[p.ro];
    const w = p.c === "m" ? 56 : p.c === "f" ? 46 : 51, rx = p.c === "f" ? 28 : 30, h = p.hair;
    let atras = "", frente = "";
    if (h === "longo") atras = `<path d="M-37-20Q-42 62-32 74H32Q42 62 37-20Z" fill="${hc}"/>`;
    if (h === "black") atras = `<circle cy="-30" r="47" fill="${hc}"/>`;
    if (h === "trancas") atras = [-38, -31, 31, 38].map((x) => `<rect x="${x - 4}" y="-30" width="8" height="78" rx="4" fill="${hc}"/>`).join("");
    if (h !== "careca") frente = `<path d="M-33-20Q-36-66 0-66Q36-66 33-20Q22-42 0-42Q-22-42-33-20Z" fill="${hc}"/>`;
    if (h === "coque") frente += `<circle cy="-70" r="15" fill="${hc}"/>`;
    const A = {
      bone: '<path d="M-34-30Q0-76 34-30Z" fill="#f4f4f4"/><rect x="-46" y="-33" width="52" height="7" rx="3" fill="#ddd"/>',
      oculos: '<rect x="-24" y="-24" width="21" height="13" rx="5" fill="#f5d327"/><rect x="3" y="-24" width="21" height="13" rx="5" fill="#f5d327"/>',
      bandana: '<rect x="-32" y="-48" width="64" height="9" rx="4" fill="#e5412a"/>',
      chapeu: '<ellipse cy="-44" rx="54" ry="9" fill="#e0b45a"/><path d="M-30-46Q0-84 30-46Z" fill="#cf9f3e"/>',
      brinco: '<circle cx="-31" cy="-6" r="5" fill="#f5d327"/><circle cx="31" cy="-6" r="5" fill="#f5d327"/>',
    }[p.ac] || "";
    return atras + `<path d="M${-w} 130Q${-w} 40-22 32H22Q${w} 40 ${w} 130Z" fill="${ro}"/><rect x="-9" y="8" width="18" height="28" fill="${pele}"/><ellipse cy="-18" rx="${rx}" ry="35" fill="${pele}"/>` + frente +
      '<circle class="olho" cx="-11" cy="-14" r="3.6"/><circle class="olho" cx="11" cy="-14" r="3.6"/><path d="M-9 4Q0 12 9 4" stroke="#2a1608" stroke-width="3" fill="none" stroke-linecap="round"/>' + A;
  }

  function aplicarPerfis() {
    const X = [235, 345, 455, 565], Y = [360, 345, 345, 360];
    document.getElementById("cena-pessoas").innerHTML = perfis.map((p, i) =>
      `<g class="p" style="--d:${i * .7}s"><g transform="translate(${X[i]} ${Y[i]})">${pessoaSvg(p)}</g></g>`).join("");
    assentosEl.forEach((el, i) => {
      el.style.setProperty("--pele", PELES[perfis[i].pele]); el.style.setProperty("--cab", CABS[perfis[i].hc]); el.style.setProperty("--cam", ROUPAS[perfis[i].ro]);
    });
    document.querySelectorAll(".botao-perfil").forEach((b) => {
      b.innerHTML = `<svg viewBox="-55 -85 110 120" width="48" height="50">${pessoaSvg(perfis[+b.dataset.i])}</svg>`;
    });
  }

  let editando = 0;
  function desenharPerfil() {
    const p = perfis[editando];
    document.getElementById("perfil-titulo").textContent = "Personagem do jogador " + (editando + 1);
    document.getElementById("perfil-preview").innerHTML = `<svg viewBox="-70 -90 140 150" width="150" height="160">${pessoaSvg(p)}</svg>`;
    const op = (k, v, txt, sw) => `<button type="button" class="opt${p[k] === v ? " on" : ""}" data-k="${k}" data-v="${v}"${sw ? ` style="background:${sw}" aria-label="${txt}"` : ""}>${sw ? "" : txt}</button>`;
    const G = (t, k, l) => `<div class="grp"><span>${t}</span>${l.map(([v, x]) => op(k, v, x)).join("")}</div>`;
    const C = (t, k, l) => `<div class="grp"><span>${t}</span>${l.map((c, v) => op(k, v, t + " " + (v + 1), c)).join("")}</div>`;
    document.getElementById("perfil-opcoes").innerHTML =
      `<div class="grp"><span>Personagens prontos</span>${PRONTOS.map(([n], j) => `<button type="button" class="opt" data-pronto="${j}">${n}</button>`).join("")}<button type="button" class="opt" data-sorteio="1">Sortear</button></div>` +
      G("Corpo", "c", [["f", "Feminino"], ["m", "Masculino"], ["n", "Neutro"]]) + C("Pele", "pele", PELES) +
      G("Cabelo", "hair", [["curto", "Curto"], ["longo", "Longo"], ["black", "Black power"], ["coque", "Coque"], ["trancas", "Tranças"], ["careca", "Careca"]]) + C("Cor do cabelo", "hc", CABS) +
      G("Acessório", "ac", [["nenhum", "Nenhum"], ["bone", "Boné"], ["oculos", "Óculos"], ["bandana", "Bandana"], ["chapeu", "Chapéu"], ["brinco", "Brincos"]]) + C("Roupa", "ro", ROUPAS);
    aplicarPerfis();
  }
  document.querySelectorAll(".botao-perfil").forEach((b) => b.addEventListener("click", () => {
    editando = +b.dataset.i; desenharPerfil(); document.getElementById("modal-perfil").classList.remove("escondido");
  }));
  document.getElementById("perfil-opcoes").addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const sort = (l) => l[Math.floor(Math.random() * l.length)];
    if (b.dataset.pronto) perfis[editando] = { ...PRONTOS[+b.dataset.pronto][1] };
    else if (b.dataset.sorteio) perfis[editando] = { c: sort(["f", "m", "n"]), pele: sort([0, 1, 2, 3, 4]), hair: sort(["curto", "longo", "black", "coque", "trancas", "careca"]), hc: sort([0, 1, 2, 3, 4]), ac: sort(["nenhum", "bone", "oculos", "bandana", "chapeu", "brinco"]), ro: sort([0, 1, 2, 3, 4, 5]) };
    else if (b.dataset.k) perfis[editando][b.dataset.k] = ["pele", "hc", "ro"].includes(b.dataset.k) ? +b.dataset.v : b.dataset.v;
    desenharPerfil();
  });
  document.getElementById("perfil-ok").addEventListener("click", () => document.getElementById("modal-perfil").classList.add("escondido"));

  const ESTILOS = [
    ["Mesa", "mesa", [["amarela", "Amarela de boteco"], ["xadrez", "Toalha xadrez"], ["madeira", "Madeira"], ["feltro", "Feltro verde"]]],
    ["Baralho", "baralho", [["classico", "Clássico"], ["neon", "Neon"], ["retro", "Retrô"]]],
  ];
  const estilo = { mesa: "amarela", baralho: "classico" };
  function desenharEstilo() {
    document.getElementById("amostra-cartas").replaceChildren(
      elementoCarta(null), elementoCarta({ rotulo: "A", naipe: "copas" })
    );
    document.getElementById("estilo-opcoes").innerHTML = ESTILOS.map(([t, k, l]) =>
      `<div class="grp"><span>${t}</span>${l.map(([v, x]) => `<button type="button" class="opt${estilo[k] === v ? " on" : ""}" data-k="${k}" data-v="${v}">${x}</button>`).join("")}</div>`).join("");
  }
  document.getElementById("estilo-opcoes").addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    estilo[b.dataset.k] = b.dataset.v;
    [...document.body.classList].filter((c) => /^(mesa|baralho|cen)-/.test(c)).forEach((c) => document.body.classList.remove(c));
    Object.keys(estilo).forEach((k) => document.body.classList.add(k + "-" + estilo[k]));
    desenharEstilo();
  });

  document.getElementById("estilo-ok").addEventListener("click", () => document.getElementById("modal-estilo").classList.add("escondido"));
  aplicarPerfis();

  // ---------------------------------------------------------------------
  // Ranking acumulado e cópia pública da última partida.
  // A partida atual substitui seu próprio registro a cada jogada. Ela só
  // entra no acumulado ao iniciar outra, para nunca contar duas vezes.
  // ---------------------------------------------------------------------
  const CHAVE_DADOS = "trucoBarDoPatoDados";
  // Alterar a versão se o embaralhamento ou o formato das ações mudar.
  const VERSAO_SAVE = 2;
  const CAMPOS_RANKING = ["partidas", "vitorias", "maos_ganhas", "pedidos", "recebidos", "corridos"];
  let armazenamentoDisponivel = true;

  function carregarDados() {
    const vazio = { ranking: [], ultima: null };
    try {
      const dados = JSON.parse(localStorage.getItem(CHAVE_DADOS));
      if (dados && Array.isArray(dados.ranking)) return dados;
      const legado = JSON.parse(localStorage.getItem("trucoRanking") || "{}");
      vazio.ranking = Object.values(legado || {}).filter((p) => typeof p?.nome === "string").map((p) => ({
        nome: p.nome, partidas: p.p || 0, vitorias: p.v || 0,
        maos_ganhas: 0, pedidos: 0, recebidos: 0, corridos: 0,
      }));
    } catch (_) {}
    return vazio;
  }

  const dadosBar = carregarDados();
  function gravarDados() {
    try {
      localStorage.setItem(CHAVE_DADOS, JSON.stringify(dadosBar));
      armazenamentoDisponivel = true;
    } catch (_) {
      armazenamentoDisponivel = false;
    }
  }

  function pontoDaMesa(e) {
    return JSON.stringify([
      e.fase, e.mao, e.rodada, e.placar1, e.placar2, e.valor_mao, e.vira, e.mesa,
      e.jogadores.map((j) => [j.nome, j.vez, j.cartas_na_mao]),
      e.negociacao && [e.negociacao.valor_pedido, e.negociacao.pediu, e.negociacao.respondente],
    ]);
  }

  function salvarPartida(estado, registros = obterVar()) {
    if (!estado.mao) return;
    dadosBar.ultima = {
      mao: estado.mao, rodada: estado.rodada, placar: [estado.placar1, estado.placar2],
      duplaVencedora: estado.fim?.dupla_vencedora ?? null,
      nomes: estado.jogadores.map((j) => j.nome),
      duplas: [nomeDaDupla(estado, 1), nomeDaDupla(estado, 2)],
      stats: obterStats().map((p) => ({
        ...p,
        vitorias: Number(!!estado.fim && estado.jogadores.some(
          (j) => j.nome === p.nome && j.dupla === estado.fim.dupla_vencedora)),
      })),
      var: registros, sinais: sinais.slice(),
      aviso: estado.aviso,
      // A semente e as ações reconstituem as mãos, a fila e o VAR pelo próprio motor.
      retomada: !estado.fim && partidaAtiva ? {
        versao: VERSAO_SAVE, ...partidaAtiva, ponto: pontoDaMesa(estado),
      } : null,
    };
    gravarDados();
  }

  const botaoCarregar = document.getElementById("ab-carregar");
  const avisoCarregar = document.getElementById("ab-carregar-aviso");
  function podeContinuar(ultima) {
    const save = ultima?.retomada;
    return !!save && ultima.duplaVencedora == null && ultima.mao >= 1 &&
      [1, VERSAO_SAVE].includes(save.versao) && Number.isInteger(save.semente) &&
      Array.isArray(save.nomes) && save.nomes.length === 4 &&
      save.nomes.every(n => typeof n === "string" && n.trim() && new TextEncoder().encode(n).length < NOME_MAX) &&
      Array.isArray(save.acoes) && typeof save.ponto === "string" && !!save.ponto;
  }

  function atualizarMenuSave() {
    const ultima = dadosBar.ultima;
    const duplas = (ultima?.duplas || []).map((dupla) => dupla.split(" + "));
    const nomes = ultima?.nomes || ultima?.retomada?.nomes ||
      [duplas[0]?.[0], duplas[1]?.[0], duplas[0]?.[1], duplas[1]?.[1]];
    document.querySelectorAll("#nomes-menu text").forEach((placa, i) => {
      const nome = nomes[i] || `Jogador ${i + 1}`;
      placa.textContent = nome.length > 12 ? nome.slice(0, 11) + "…" : nome;
      placa.setAttribute("aria-label", nome);
    });
    const temSave = podeContinuar(ultima);
    botaoCarregar.disabled = !temSave;
    document.getElementById("aviso-nova-partida").classList.toggle("escondido", !temSave);
    document.getElementById("ab-progresso").textContent = temSave ? `Mão ${ultima.mao} · Rodada ${ultima.rodada}` : "";
    botaoCarregar.title = temSave ? "" : "Nenhuma partida salva";
    avisoCarregar.classList.add("escondido");
  }

  botaoCarregar.addEventListener("click", () => {
    const save = dadosBar.ultima?.retomada;
    if (!wasmExports || !podeContinuar(dadosBar.ultima)) return;
    try {
      wasmExports.motor_reiniciar();
      if (!iniciarMotor(save.nomes, save.semente)) throw new Error("Não foi possível restaurar os jogadores.");
      sinais = [];
      const antigas = save.versao === 1 ? save.acoes.length : save.acoesLegadas || 0;
      for (const [i, acao] of save.acoes.entries()) {
        wasmExports.motor_replay_legado(i < antigas ? 1 : 0);
        if (!Array.isArray(acao) || !executarAcao(...acao)) throw new Error("Jogada incompatível com o save.");
      }
      wasmExports.motor_replay_legado(0);
      if (pontoDaMesa(obterEstado()) !== save.ponto) throw new Error("O estado salvo não corresponde à mesa.");
      wasmExports.motor_ocultar_maos();
    } catch (_) {
      wasmExports.motor_replay_legado(0);
      wasmExports.motor_reiniciar();
      dadosBar.ultima.retomada = null;
      gravarDados();
      atualizarMenuSave();
      avisoCarregar.textContent = "Não foi possível carregar a partida. Você pode consultar os dados em Última partida.";
      avisoCarregar.classList.remove("escondido");
      return;
    }
    partidaAtiva = { nomes: save.nomes, semente: save.semente, acoes: save.acoes.slice(),
      acoesLegadas: save.versao === 1 ? save.acoes.length : save.acoesLegadas || 0 };
    abrirMesa(false);
  });

  function rankingComUltima() {
    const porNome = new Map();
    const ultima = dadosBar.ultima;
    for (const p of [...dadosBar.ranking, ...(ultima && !ultima.foraDoRanking ? ultima.stats : [])]) {
      const chave = p.nome;
      const total = porNome.get(chave) || { nome: p.nome };
      CAMPOS_RANKING.forEach((campo) => { total[campo] = (total[campo] || 0) + (p[campo] || 0); });
      porNome.set(chave, total);
    }
    return [...porNome.values()];
  }

  function arquivarUltimaNoRanking() {
    dadosBar.ranking = rankingComUltima();
  }

  function desenharRanking() {
    const lista = rankingComUltima().sort((a, b) => b.vitorias - a.vitorias ||
      b.maos_ganhas - a.maos_ganhas || a.partidas - b.partidas || a.nome.localeCompare(b.nome));
    document.getElementById("ranking-corpo").innerHTML = lista.length
      ? tabelaStats(lista, true)
      : "<p>Ninguém no mural ainda. Jogue uma partida para aparecer aqui.</p>";

    const fugiram = lista.filter(p => p.corridos > 0 && p.recebidos > 0)
      .sort((a, b) => taxaFuga(b) - taxaFuga(a) || a.nome.localeCompare(b.nome, "pt-BR"));
    document.getElementById("vergonha-corpo").innerHTML = fugiram.length
      ? `<div class="rolagem-tabela"><table class="tabela-stats">
          <thead><tr><th>Jogador</th><th>Fugas</th><th>Pedidos recebidos</th><th>Taxa de fuga</th></tr></thead>
          <tbody>${fugiram.map(p => `<tr><td>${escaparHtml(p.nome)}</td><td>${p.corridos}</td>
            <td>${p.recebidos}</td><td>${taxaFuga(p).toFixed(1)}%</td></tr>`).join("")}</tbody>
        </table></div>`
      : "<p>Nenhuma fuga registrada.</p>";
  }

  function desenharUltima() {
    const jogo = dadosBar.ultima;
    const resumo = document.getElementById("ultima-resumo");
    document.getElementById("ultima-stats").innerHTML = jogo ? tabelaStats(jogo.stats) : "";
    document.getElementById("ultima-var").disabled = !jogo;
    document.getElementById("ultima-chat").disabled = !jogo;
    if (!jogo) {
      resumo.textContent = "Nenhuma partida registrada.";
      return;
    }
    const status = jogo.duplaVencedora ? "Concluída · Dupla " + jogo.duplaVencedora + " venceu" :
      jogo.retomada ? "Pausada · disponível para carregar no menu" : "Interrompida";
    resumo.innerHTML = `<p><b>${status}</b> · Mão ${jogo.mao}, rodada ${jogo.rodada}</p>
      <p>${escaparHtml(jogo.duplas[0])}: <b>${jogo.placar[0]}</b> × <b>${jogo.placar[1]}</b> (${escaparHtml(jogo.duplas[1])})</p>
      <p>${escaparHtml(jogo.aviso || "")}</p>` +
      (armazenamentoDisponivel ? "" : "<p>O navegador bloqueou o salvamento. Os dados só ficam disponíveis nesta aba.</p>");
  }
  const modalUltima = document.getElementById("modal-ultima");
  document.getElementById("ultima-var").addEventListener("click", () => {
    modalUltima.classList.add("escondido");
    abrirVar(dadosBar.ultima.var);
  });
  document.getElementById("ultima-chat").addEventListener("click", () => {
    modalUltima.classList.add("escondido");
    abrirChat(dadosBar.ultima.sinais);
  });

  const viraGuia = document.getElementById("guia-vira");
  viraGuia.innerHTML = valoresCartas.map(v => `<option>${v}</option>`).join("");
  viraGuia.value = "7";
  function mostrarManilhas() {
    const rotulo = valoresCartas[(valoresCartas.indexOf(viraGuia.value) + 1) % valoresCartas.length];
    document.getElementById("guia-manilhas").replaceChildren(...naipesManilha.map(naipe => {
      const carta = elementoCarta({ rotulo, naipe }, { pequena: true });
      carta.setAttribute("aria-label", rotulo + " de " + naipe);
      return carta;
    }));
  }
  viraGuia.addEventListener("change", mostrarManilhas);
  const projetor = document.getElementById("modo-projetor");
  try { projetor.checked = localStorage.getItem("barProjetor") === "1"; } catch (_) {}
  document.body.classList.toggle("projetor", projetor.checked);
  projetor.addEventListener("change", () => {
    document.body.classList.toggle("projetor", projetor.checked);
    try { localStorage.setItem("barProjetor", projetor.checked ? "1" : "0"); } catch (_) {}
  });
  function desenharForca() {
    mostrarManilhas();
    document.getElementById("forca-cartas").innerHTML = valoresCartas.map((r, i) =>
      `<div class="carta pequena"><div class="naipe-centro"><span class="r">${r}</span></div><span class="peso">${i + 1}</span></div>`).join("");
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-abre]");
    if (a) {
      a.closest(".sobreposicao")?.classList.add("escondido");
      if (a.dataset.abre === "modal-ajuda") {
        escolherGuia("jogada");
        desenharForca();
      }
      if (a.dataset.abre === "modal-estilo") desenharEstilo();
      if (a.dataset.abre === "modal-stats") {
        abrirCaderneta();
        return;
      }
      if (a.dataset.abre === "modal-ranking") desenharRanking();
      if (a.dataset.abre === "modal-ultima") desenharUltima();
      document.getElementById(a.dataset.abre).classList.remove("escondido");
      if (a.classList.contains("jukebox-parede")) jukebox.focus();
    }
    const f = e.target.closest("[data-fecha]");
    if (f) f.closest(".sobreposicao").classList.add("escondido");
  });
  document.getElementById("ranking-limpar").addEventListener("click", () => {
    if (!confirm("Limpar os dados acumulados do mural e da caderneta? O registro da última partida será mantido.")) return;
    dadosBar.ranking = [];
    if (dadosBar.ultima) dadosBar.ultima.foraDoRanking = true;
    gravarDados();
    desenharRanking();
  });
  document.getElementById("ab-jogar").addEventListener("click", () => document.body.classList.remove("abertura-ativa"));
  document.getElementById("botao-menu").addEventListener("click", () => document.body.classList.add("abertura-ativa"));

  function explodir(el) {
    if (reduz) { som("trovao"); return; }
    setTimeout(() => {
      som("trovao");
      const b = el.getBoundingClientRect(), d = document.createElement("div");
      d.className = "explosao"; d.style.left = b.left + b.width / 2 - 10 + "px"; d.style.top = b.top + b.height / 2 - 10 + "px";
      document.body.appendChild(d); setTimeout(() => d.remove(), 800);
      document.body.classList.add("tremer"); setTimeout(() => document.body.classList.remove("tremer"), 600);
    }, 450);
  }
  function empilhar(reiniciar) {
    const pil = document.getElementById("pilha");
    if (reiniciar) { pil.innerHTML = ""; return; }
    elCartasMesa.querySelectorAll("[data-preenchido] .carta").forEach((c) => {
      const k = c.cloneNode(true), n = pil.children.length;
      k.classList.add("pequena"); k.classList.remove("carta-entra");
      k.style.cssText = `position:absolute;left:0;top:0;transform:translate(${n * 2}px,${-n * 2}px) rotate(${(n * 37) % 24 - 12}deg)`;
      pil.appendChild(k);
    });
  }

  // ---------------------------------------------------------------------
  // Musica de fundo sintetizada: samba de mesa de bar em La menor, 100 BPM
  // (violao, baixo, surdo, pandeiro e melodia; tudo gerado no navegador)
  // ---------------------------------------------------------------------
  const PASSO = 60 / 100 / 4;
  const ACORDES = { Am: [45, [57, 60, 64]], E7: [40, [56, 59, 62]], Dm: [38, [57, 62, 65]], F: [41, [57, 60, 65]] };
  const PROG = ["Am", "Am", "E7", "E7", "Dm", "Dm", "E7", "Am", "F", "E7", "Am", "Am", "Dm", "E7", "Am", "E7"];
  const SAMBA = [0, 3, 6, 8, 11, 14];
  const ACENTO = [1, .35, .6, .35, .8, .35, .6, .35, 1, .35, .6, .35, .8, .35, .6, .5];
  // melodia por compasso: [passo, nota MIDI, duracao em passos]
  const MEL = [
    [[0, 69, 2], [3, 72, 1], [4, 71, 2], [6, 69, 2], [8, 67, 4], [14, 64, 2]],
    [[0, 64, 2], [3, 67, 1], [4, 69, 2], [6, 72, 2], [8, 71, 6]],
    [[0, 71, 2], [3, 68, 1], [4, 71, 2], [6, 74, 2], [8, 72, 4], [12, 71, 2], [14, 68, 2]],
    [[0, 68, 2], [3, 71, 1], [4, 68, 2], [6, 64, 2], [8, 68, 6]],
    [[0, 65, 2], [3, 69, 1], [4, 74, 2], [6, 72, 2], [8, 69, 4], [12, 65, 4]],
    [[0, 65, 2], [2, 69, 2], [4, 72, 4], [8, 69, 2], [10, 65, 2], [12, 62, 4]],
    [[0, 64, 2], [2, 68, 2], [4, 71, 2], [6, 74, 2], [8, 72, 2], [10, 71, 2], [12, 68, 4]],
    [[0, 69, 8], [10, 67, 2], [12, 64, 4]],
    [[0, 72, 4], [6, 69, 2], [8, 65, 4]],
    [[0, 71, 4], [6, 68, 2], [8, 64, 4]],
    [[0, 69, 2], [3, 72, 1], [4, 76, 4], [8, 72, 4]],
    [[0, 71, 2], [3, 69, 1], [4, 67, 4], [8, 64, 8]],
    [[0, 65, 2], [3, 69, 1], [4, 74, 4], [8, 77, 4]],
    [[0, 76, 2], [3, 74, 1], [4, 71, 4], [8, 68, 4]],
    [[0, 69, 4], [4, 72, 2], [6, 76, 2], [8, 72, 8]],
    [[0, 71, 2], [3, 68, 1], [4, 64, 4], [8, 68, 2], [10, 71, 2], [12, 68, 4]],
  ];
  let mus = null, lead = null, atraso = null, ruidoBuf = null, musTimer = null, musProx = 0, musPasso = 0;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function ctxMus() {
    try { ctxSom = ctxSom || new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return null; }
    if (!mus) {
      const c = ctxSom, comp = c.createDynamicsCompressor();
      mus = c.createGain(); mus.gain.value = (volumes.musica / 200); mus.connect(comp).connect(c.destination);
      atraso = c.createDelay(1); atraso.delayTime.value = PASSO * 3;
      const fb = c.createGain(), molhado = c.createGain(); fb.gain.value = .3; molhado.gain.value = .35;
      atraso.connect(fb).connect(atraso); atraso.connect(molhado).connect(mus);
      lead = c.createGain(); lead.connect(mus); lead.connect(atraso);
      ruidoBuf = c.createBuffer(1, (c.sampleRate * .2) | 0, c.sampleRate);
      const a = ruidoBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    }
    return ctxSom;
  }
  function voz(c, tipo, f, t, d, v, lp, dest) {
    const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter();
    o.type = tipo; o.frequency.value = f; l.type = "lowpass"; l.frequency.value = lp;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(l).connect(g).connect(dest || mus); o.start(t); o.stop(t + d + .05);
  }
  function pandeiro(c, t, v, hp) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = ruidoBuf; f.type = "highpass"; f.frequency.value = hp;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .07);
    s.connect(f).connect(g).connect(mus); s.start(t);
  }
  function agendar(c, p, t) {
    const comp = Math.floor(p / 16) % 16, s = p % 16, [baixo, nt] = ACORDES[PROG[comp]];
    if (SAMBA.includes(s)) nt.forEach((n, i) => voz(c, "triangle", mtof(n), t + i * .011, .55, s === 0 ? .075 : .055, 2400));
    if (s === 0) voz(c, "sine", mtof(baixo), t, .5, .32, 500);
    if (s === 8) { voz(c, "sine", mtof(baixo + 7), t, .45, .28, 500); voz(c, "sine", 70, t, .3, .3, 200); }
    pandeiro(c, t, .05 * ACENTO[s], s % 4 === 0 ? 5500 : 8000);
    MEL[comp].forEach(([ps, m, d]) => {
      if (ps !== s) return;
      voz(c, "triangle", mtof(m), t, Math.min(d * PASSO + .1, .6), .1, 3200, lead);
      voz(c, "square", mtof(m), t, .2, .02, 2000, lead);
    });
  }
  function tique() {
    const c = ctxSom;
    while (musProx < c.currentTime + .15) { agendar(c, musPasso, musProx); musProx += PASSO; musPasso = (musPasso + 1) % 256; }
  }
  function ligarMusicaSintetizada() {
    if (volumes.musica === 0 || document.hidden || playerTrilha.hasAttribute("src")) return;
    const c = ctxMus(); if (!c) return;
    if (c.state !== "running") {
      c.resume().then(() => { if (c.state === "running") ligarMusicaSintetizada(); }).catch(() => {});
      return;
    }
    if (musTimer) return;
    mus.gain.value = (volumes.musica / 200);
    musProx = c.currentTime + .08;
    musTimer = setInterval(tique, 40);
  }
  function pararMusica() { clearInterval(musTimer); musTimer = null; }
  function abaixarMusica() {
    if (!mus || volumes.musica === 0 || playerTrilha.hasAttribute("src") || vitoriaTerminou) return;
    const T = ctxSom.currentTime, v = (volumes.musica / 200);
    mus.gain.cancelScheduledValues(T); mus.gain.setTargetAtTime(v * .25, T, .05); mus.gain.setTargetAtTime(v, T + 1.6, .4);
  }
  // Uma playlist por momento da mesa. Aproveita as músicas locais sem conexão.
  // Grupos: menu, partida, truco (pedidos de 3 e 6), pediramtrucoetrucode12, fimdejogo.
  const GRUPOS_TRILHA = /^(menu|partida|truco|pediramtrucoetrucode12|fimdejogo)_([1-9]\d*)\.mp3$/i;
  const playerTrilha = new Audio();
  playerTrilha.preload = "none";
  const playlists = new Map();
  const sacolas = new Map();   // faixas ainda não tocadas de cada grupo (ordem aleatória)
  const ultimaFaixa = new Map();
  const jukebox = document.getElementById("jukebox");
  const estilosMusicais = {
    sertanejo: ["evidencias", "sinonimos", "saudade-da-minha-terra"],
    samba: ["cheia-de-manias", "nao-deixe-o-samba-morrer", "camisa-10"],
    rock: ["i-was-made-for-lovin-you"],
  };
  try {
    const salvo = localStorage.getItem("barDoPatoJukebox");
    if (salvo === "original" || Object.hasOwn(estilosMusicais, salvo)) jukebox.value = salvo;
  } catch (_) {}
  jukebox.addEventListener("change", () => {
    try { localStorage.setItem("barDoPatoJukebox", jukebox.value); } catch (_) {}
    vitoriaTerminou = false;
    carregarFaixa();
  });
  const botaoPular = document.getElementById("pular-musica");
  // "chave" identifica o momento: o grupo, e no truco também o nível (3 ou 6).
  // Enquanto a chave não muda a música continua; mudou, sorteia outra faixa.
  let chaveTrilha = "menu";
  let vitoriaTerminou = false;

  function trilhaDaMesa(estado) {
    if (estado.fase === "fim_partida") return "fimdejogo";
    let nivel = 0;
    if (estado.fase === "negociacao" && estado.negociacao) nivel = estado.negociacao.valor_pedido;
    else if ([3, 6, 12].includes(estado.valor_mao) && estado.fase !== "mao_concluida") nivel = estado.valor_mao;
    if (nivel === 12) return "pediramtrucoetrucode12";
    if (nivel === 3 || nivel === 6) return "truco:" + nivel;
    return "partida";
  }
  const grupoDaChave = (chave) => chave.split(":")[0];

  function atualizarVolume() {
    const volume = (volumes.musica / 200);
    playerTrilha.volume = volume;
    if (mus) {
      mus.gain.cancelScheduledValues(ctxSom.currentTime);
      mus.gain.setTargetAtTime(playerTrilha.hasAttribute("src") ? 0 : volume, ctxSom.currentTime, .05);
    }
    if (volume === 0 || document.hidden) {
      playerTrilha.pause();
      pararMusica();
    } else if (playerTrilha.hasAttribute("src")) {
      if (playerTrilha.paused) playerTrilha.play().catch(() => {});
    } else if (!vitoriaTerminou) ligarMusicaSintetizada();
  }

  // Sorteio sem repetição: esvazia uma "sacola" embaralhada antes de repetir faixa,
  // e nunca repete a faixa que acabou de tocar.
  function sortearFaixa(grupo, faixas) {
    let sacola = sacolas.get(grupo);
    if (!sacola || !sacola.length) {
      sacola = faixas.slice();
      for (let i = sacola.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [sacola[i], sacola[j]] = [sacola[j], sacola[i]];
      }
      const ult = ultimaFaixa.get(grupo);
      if (sacola.length > 1 && sacola[sacola.length - 1] === ult) sacola.unshift(sacola.pop());
      sacolas.set(grupo, sacola);
    }
    const faixa = sacola.pop();
    ultimaFaixa.set(grupo, faixa);
    return faixa;
  }

  function carregarFaixa() {
    const grupo = jukebox.value === "original" ? grupoDaChave(chaveTrilha) : jukebox.value;
    const faixas = playlists.get(grupo) || playlists.get(grupo === "menu" ? "menu" : "partida");
    if (faixas?.length) {
      pararMusica();
      const faixa = sortearFaixa(grupo, faixas);
      playerTrilha.src = faixa.url;
      const titulo = decodeURIComponent(faixa.url.split("/").pop()).replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      botaoPular.dataset.faixa = titulo;
      botaoPular.title = "Pular música · " + titulo;
    } else {
      playerTrilha.removeAttribute("src");
      playerTrilha.load();
    }
    botaoPular.classList.toggle("escondido", !faixas?.length);
    atualizarVolume();
  }

  function mudarTrilha(chave) {
    if (chave === chaveTrilha) return;
    chaveTrilha = chave;
    if (jukebox.value !== "original") return;
    vitoriaTerminou = false;
    carregarFaixa();
  }

  function configurarTrilhas(arquivos) {
    playlists.clear();
    for (const [estilo, nomes] of Object.entries(estilosMusicais)) {
      playlists.set(estilo, nomes.map(nome => ({ url: "audio/jukebox/" + nome + ".ogg" })));
    }
    sacolas.clear();
    ultimaFaixa.clear();
    for (const { nome, url } of arquivos) {
      const correspondencia = GRUPOS_TRILHA.exec(nome);
      if (!correspondencia) continue;
      const grupo = correspondencia[1].toLowerCase();
      if (!playlists.has(grupo)) playlists.set(grupo, []);
      playlists.get(grupo).push({ url, ordem: Number(correspondencia[2]) });
    }
    vitoriaTerminou = false;
    carregarFaixa();
  }

  botaoPular.addEventListener("click", () => {
    vitoriaTerminou = false;
    carregarFaixa();
  });

  playerTrilha.addEventListener("ended", () => {
    if (jukebox.value !== "original" || grupoDaChave(chaveTrilha) !== "fimdejogo") carregarFaixa();
    else {
      vitoriaTerminou = true;
      playerTrilha.removeAttribute("src");
      playerTrilha.load();
    }
  });
  playerTrilha.addEventListener("error", () => {
    if (!playerTrilha.hasAttribute("src")) return;
    playerTrilha.removeAttribute("src");
    playerTrilha.load();
    atualizarVolume();
  });
  for (const canal of Object.keys(volumes)) {
    const controle = document.getElementById("volume-" + canal);
    const saida = controle.labels[0].querySelector("output");
    controle.value = volumes[canal];
    saida.value = controle.value + "%";
    controle.addEventListener("input", () => {
      volumes[canal] = controle.valueAsNumber;
      saida.value = controle.value + "%";
      if (canal === "musica") atualizarVolume();
      else if (ganhoEfeitos) ganhoEfeitos.gain.value = volumes.efeitos / 100;
      try { localStorage.setItem("barDoPatoVolumes", JSON.stringify(volumes)); } catch (_) {}
    });
  }
  const retomarMusica = () => {
    if (playerTrilha.paused) atualizarVolume();
  };
  document.addEventListener("click", retomarMusica, true);
  document.addEventListener("keydown", retomarMusica, true);
  document.addEventListener("visibilitychange", atualizarVolume);
  const trilhaLocal = document.getElementById("trilha-local");
  configurarTrilhas(trilhaLocal ? JSON.parse(trilhaLocal.textContent) : []);

  // Parallax da cena do bar e nomes ao vivo nas placas dos personagens
  const raiz = document.documentElement;
  document.addEventListener("pointermove", (e) => {
    raiz.style.setProperty("--px", ((e.clientX / innerWidth - 0.5) * 2).toFixed(3));
    raiz.style.setProperty("--py", ((e.clientY / innerHeight - 0.5) * 2).toFixed(3));
  });
  carregarMotor()
    .then(() => {
      document.getElementById("carregando").classList.add("escondido");
      telaCadastro.classList.remove("escondido");
      atualizarMenuSave();
    })
    .catch((erro) => {
      document.getElementById("carregando").textContent =
        "Não foi possível carregar o motor do jogo: " + erro.message;
      console.error(erro);
    });
})();
