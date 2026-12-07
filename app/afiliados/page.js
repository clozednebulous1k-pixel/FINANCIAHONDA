"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../components/AuthProvider";
import WhatsappStatus from "../../components/WhatsappStatus";
import {
  atualizarGrupoAfiliado,
  criarGrupoAfiliado,
  excluirGrupoAfiliado,
  ouvirConfigAfiliados,
  ouvirGruposAfiliados,
  registrarDisparoAfiliado,
  salvarConfigAfiliados,
} from "../../lib/afiliados";
import { emailPermitido, loginDoCrm, validarWhatsapp } from "../../lib/security";
import { montarTextoOferta } from "../../lib/textoAchadinho";
import { ritmoAuto, RITMOS_AUTO } from "../../lib/ritmoAfiliados";

const MENUS = [
  { id: "ofertas", label: "Robô", icon: "🤖" },
  { id: "grupos", label: "Grupos", icon: "👥" },
  { id: "disparo", label: "Postar", icon: "🚀" },
  { id: "auto", label: "Auto", icon: "⏰" },
  { id: "conexao", label: "Conexão", icon: "📶" },
  { id: "config", label: "Links", icon: "🔗" },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function delayGrupoMs() {
  return 8000 + Math.floor(Math.random() * 7000);
}

export default function AfiliadosPage() {
  const router = useRouter();
  const { user, loading, logout, pronto } = useAuth();
  const [menu, setMenu] = useState("ofertas");
  const [instanciasAfiliados, setInstanciasAfiliados] = useState([
    "afiliados",
    "afiliados-2",
    "afiliados-11929009134",
  ]);
  const [instanciaAtiva, setInstanciaAtiva] = useState("afiliados");
  const [waStatusPorInstancia, setWaStatusPorInstancia] = useState({});
  const [waInfoPorInstancia, setWaInfoPorInstancia] = useState({});
  const [novaInstanciaNome, setNovaInstanciaNome] = useState("");
  const waQualquerConectado = useMemo(() => {
    return Object.values(waStatusPorInstancia).some(Boolean);
  }, [waStatusPorInstancia]);
  const waConectado = Boolean(waStatusPorInstancia[instanciaAtiva]) || waQualquerConectado;
  const [erro, setErro] = useState("");
  const [grupos, setGrupos] = useState([]);
  const [config, setConfig] = useState({
    meliAffiliateId: "65131013",
    meliAffiliateWord: "fernandoribeirosilva2010",
    shopeeAffiliateId: "",
    autoAtivo: false,
    autoRitmo: "volume",
    autoIntervaloMin: 8,
    autoMaxDia: 100,
    autoHoraIni: 8,
    autoHoraFim: 22,
    autoGancho: "🔥 ACHADINHO",
    autoStatus: "",
    autoMsgsDia: 0,
    autoProdutosDia: 0,
    autoDia: "",
    autoLastTitulo: "",
    autoLastGrupo: "",
  });
  const [termo, setTermo] = useState("oferta do dia");
  const [origem, setOrigem] = useState("todos");
  const [soPromo, setSoPromo] = useState(true);
  const [produtos, setProdutos] = useState([]);
  const [avisos, setAvisos] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [selecionados, setSelecionados] = useState({});
  const [textoExtra, setTextoExtra] = useState("🔥 ACHADINHO");
  const [cupomManual, setCupomManual] = useState("");
  const [disparando, setDisparando] = useState(false);
  const [progresso, setProgresso] = useState("");
  const [syncGrupos, setSyncGrupos] = useState(false);
  const [novoGrupo, setNovoGrupo] = useState({ nome: "", tipo: "whatsapp", jid: "", pessoas: "" });
  const [urlOferta, setUrlOferta] = useState("");
  const [importando, setImportando] = useState(false);
  const [modoRobo, setModoRobo] = useState(true);
  const [autoPing, setAutoPing] = useState("");
  const [grupoDestinoId, setGrupoDestinoId] = useState("todos");
  const [pilotoAutomatico, setPilotoAutomatico] = useState(false);
  const [statusPiloto, setStatusPiloto] = useState("");
  const pilotoRef = useRef(false);
  const pararRef = useRef(false);

  const escolhidos = useMemo(
    () => produtos.filter((p) => selecionados[p.id]),
    [produtos, selecionados],
  );
  const gruposAtivos = useMemo(() => grupos.filter((g) => g.ativo !== false), [grupos]);
  const preview = useMemo(
    () => (escolhidos[0] ? montarTextoOferta(escolhidos[0], textoExtra, cupomManual) : textoExtra),
    [escolhidos, textoExtra, cupomManual],
  );

  useEffect(() => {
    if (!loading && !user) router.replace(loginDoCrm("afiliados"));
    if (!loading && user && !emailPermitido(user.email)) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return undefined;
    const a = ouvirGruposAfiliados(setGrupos, () => setErro("Sem permissão nos grupos. Publique as regras novas do Firebase."));
    const b = ouvirConfigAfiliados((dados) => {
      const toolSalvo = dados?.meliAffiliateId || "";
      const wordSalvo = dados?.meliAffiliateWord || "";
      setConfig((atual) => ({
        ...atual,
        meliAffiliateId: !toolSalvo || toolSalvo === "62300245" ? "65131013" : toolSalvo,
        meliAffiliateWord: !wordSalvo || wordSalvo === "bbhgadcfe38621" ? "fernandoribeirosilva2010" : wordSalvo,
        shopeeAffiliateId: dados?.shopeeAffiliateId || "",
        autoAtivo: Boolean(dados?.autoAtivo),
        autoRitmo: dados?.autoRitmo || "volume",
        autoIntervaloMin: Number(dados?.autoIntervaloMin) || 8,
        autoMaxDia: Number(dados?.autoMaxDia) >= 20 ? Number(dados.autoMaxDia) : 100,
        autoHoraIni: Number(dados?.autoHoraIni) || 8,
        autoHoraFim: Number(dados?.autoHoraFim) || 22,
        autoGancho: dados?.autoGancho || "🔥 ACHADINHO",
        autoStatus: dados?.autoStatus || "",
        autoMsgsDia: Number(dados?.autoMsgsDia) || 0,
        autoProdutosDia: Number(dados?.autoProdutosDia) || 0,
        autoDia: dados?.autoDia || "",
        autoLastTitulo: dados?.autoLastTitulo || "",
        autoLastGrupo: dados?.autoLastGrupo || "",
      }));
    });
    return () => {
      a?.();
      b?.();
    };
  }, [user]);

  useEffect(() => {
    try {
      const salvas = JSON.parse(window.localStorage.getItem("afiliados_instancias") || "[]");
      if (Array.isArray(salvas) && salvas.length > 0) {
        const lista = [...salvas];
        const tem92900 = lista.some((i) => i === "afiliados-11929009134" || i === "afiliados-3" || String(i).includes("929009134"));
        if (!tem92900) {
          lista.push("afiliados-11929009134");
          window.localStorage.setItem("afiliados_instancias", JSON.stringify(lista));
        }
        setInstanciasAfiliados(lista);
      }
      const ativa = window.localStorage.getItem("afiliados_instancia_ativa");
      if (ativa) setInstanciaAtiva(ativa);
    } catch {
      // ignore
    }
  }, []);

  function adicionarInstancia(e) {
    e?.preventDefault?.();
    const limpo = novaInstanciaNome.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!limpo) return;
    const nomeFinal = limpo.startsWith("afiliados") ? limpo : `afiliados-${limpo}`;
    if (instanciasAfiliados.includes(nomeFinal)) {
      setErro("Essa conta já existe.");
      return;
    }
    const novas = [...instanciasAfiliados, nomeFinal];
    setInstanciasAfiliados(novas);
    setInstanciaAtiva(nomeFinal);
    setNovaInstanciaNome("");
    try {
      window.localStorage.setItem("afiliados_instancias", JSON.stringify(novas));
      window.localStorage.setItem("afiliados_instancia_ativa", nomeFinal);
    } catch {}
  }

  function removerInstancia(nome) {
    if (instanciasAfiliados.length <= 1) {
      alert("Mantenha ao menos uma conexão configurada.");
      return;
    }
    if (!window.confirm(`Remover a conexão ${nome}?`)) return;
    const novas = instanciasAfiliados.filter((i) => i !== nome);
    setInstanciasAfiliados(novas);
    const proxAtiva = novas.includes(instanciaAtiva) ? instanciaAtiva : novas[0];
    setInstanciaAtiva(proxAtiva);
    try {
      window.localStorage.setItem("afiliados_instancias", JSON.stringify(novas));
      window.localStorage.setItem("afiliados_instancia_ativa", proxAtiva);
    } catch {}
  }

  function nomeRealEvolution(inst) {
    if (inst === "afiliados") return "afiliados-crm";
    const suf = inst.startsWith("afiliados-") ? inst.slice("afiliados-".length) : "";
    if (suf && suf.length <= 5 && !inst.includes("afiliados-crm")) return `afiliados-crm-${suf}`;
    return inst;
  }

  function rotuloInstancia(inst, idx) {
    const info = waInfoPorInstancia[inst];
    if (info?.numeroFormatado) {
      const perfil = info.profileName ? ` · ${info.profileName}` : "";
      return `Conta #${idx + 1} (${info.numeroFormatado}${perfil})`;
    }
    if (inst === "afiliados") return "Conta #1 (11 95202-5568)";
    if (inst === "afiliados-2") return "Conta #2 (11 92603-1750)";
    if (inst === "afiliados-3" || inst === "afiliados-11929009134") return `Conta #${idx + 1} (11 92900-9134)`;
    if (inst === "afiliados-11952025568") return `Conta #${idx + 1} (11 95202-5568)`;
    return `Conta #${idx + 1} (${inst})`;
  }

  async function sincronizarInstanciasEvolution(ativoCheck = () => true) {
    try {
      const res = await fetch("/api/whatsapp/instancias", { cache: "no-store" });
      const data = await res.json();
      if (!ativoCheck() || !res.ok || !Array.isArray(data.instancias)) return false;

      const porNome = new Map();
      for (const item of data.instancias) {
        if (!item?.instanceName) continue;
        porNome.set(item.instanceName, item);
      }

      setInstanciasAfiliados((atuais) => {
        const lista = [...atuais];
        const nomesMapeados = new Set(lista.map((i) => nomeRealEvolution(i)));
        for (const item of data.instancias) {
          if (item.isHonda) continue;
          if (!item.connected) continue;
          if (!lista.includes(item.instanceName) && !nomesMapeados.has(item.instanceName)) {
            lista.push(item.instanceName);
            nomesMapeados.add(item.instanceName);
          }
        }
        return lista;
      });

      setWaStatusPorInstancia((prev) => {
        const next = { ...prev };
        for (const inst of instanciasAfiliados) {
          const evo = porNome.get(inst) || porNome.get(nomeRealEvolution(inst));
          if (evo) next[inst] = Boolean(evo.connected);
        }
        for (const item of data.instancias) {
          if (!item.isHonda) next[item.instanceName] = Boolean(item.connected);
        }
        return next;
      });

      setWaInfoPorInstancia((prev) => {
        const next = { ...prev };
        for (const inst of instanciasAfiliados) {
          const evo = porNome.get(inst) || porNome.get(nomeRealEvolution(inst));
          if (evo) next[inst] = evo;
        }
        for (const item of data.instancias) {
          if (!item.isHonda) next[item.instanceName] = item;
        }
        return next;
      });
      return true;
    } catch {
      return false;
    }
  }

  function selecionarInstancia(nome) {
    setInstanciaAtiva(nome);
    try {
      window.localStorage.setItem("afiliados_instancia_ativa", nome);
    } catch {}
    checarUmaInstancia(nome);
  }

  async function checarUmaInstancia(inst) {
    if (!inst) return;
    await sincronizarInstanciasEvolution();
    try {
      const res = await fetch(`/api/whatsapp/status?conta=${encodeURIComponent(inst)}&somenteEstado=1`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && typeof data.connected === "boolean") {
        setWaStatusPorInstancia((prev) => ({
          ...prev,
          [inst]: data.connected,
        }));
      }
    } catch {
      // mantém último estado conhecido em caso de falha momentânea de rede
    }
  }

  useEffect(() => {
    if (!user) return undefined;
    let ativo = true;
    async function checarWa() {
      const sincronizou = await sincronizarInstanciasEvolution(() => ativo);
      if (sincronizou) return;
      await Promise.allSettled(
        instanciasAfiliados.map(async (inst) => {
          try {
            const res = await fetch(`/api/whatsapp/status?conta=${encodeURIComponent(inst)}&somenteEstado=1`, { cache: "no-store" });
            const data = await res.json();
            if (ativo && res.ok && typeof data.connected === "boolean") {
              setWaStatusPorInstancia((prev) => ({
                ...prev,
                [inst]: data.connected,
              }));
            }
          } catch {
            // não sobrescreve status conectado se der timeout pontual
          }
        }),
      );
    }
    checarWa();
    const timer = setInterval(checarWa, 12000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, instanciasAfiliados]);

  useEffect(() => {
    if (!user || !config.autoAtivo) return undefined;
    async function ping() {
      try {
        const res = await fetch("/api/afiliados/auto", { method: "POST", cache: "no-store" });
        const data = await res.json();
        if (data.pulou === "sem-admin") {
          setAutoPing("Falta FIREBASE_SERVICE_ACCOUNT_JSON na Vercel para o automático funcionar.");
        } else if (data.pulou === "sem-evolution") {
          setAutoPing("Evolution desligada. O automático não consegue postar.");
        } else {
          setAutoPing("");
        }
      } catch {
        // o próximo ciclo tenta de novo
      }
    }
    ping();
    const timer = setInterval(ping, 3 * 60 * 1000);
    return () => clearInterval(timer);
  }, [user, config.autoAtivo]);

  useEffect(() => {
    if (user && pronto) rodarRobo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pronto]);

  async function buscarOfertas(q, { robo = false } = {}) {
    const query = String(q ?? termo).trim() || "oferta do dia";
    setBuscando(true);
    setErro("");
    setModoRobo(robo);
    try {
      const params = new URLSearchParams({
        q: query,
        origem: robo ? "mercadolivre" : origem,
        promo: soPromo || robo ? "1" : "0",
        meli: config.meliAffiliateId || "",
        meliWord: config.meliAffiliateWord || "",
        shopee: config.shopeeAffiliateId || "",
      });
      if (robo) params.set("robo", "1");
      const res = await fetch(`/api/afiliados/produtos?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha na busca");
      setProdutos(Array.isArray(data.produtos) ? data.produtos : []);
      setAvisos(Array.isArray(data.avisos) ? data.avisos : []);
      setTermo(query);
    } catch (error) {
      setErro(error.message || "Não foi possível buscar ofertas");
    } finally {
      setBuscando(false);
    }
  }

  async function rodarRobo() {
    setOrigem("mercadolivre");
    setSoPromo(true);
    await buscarOfertas("preço bom", { robo: true });
  }

  function toggleProduto(id) {
    setSelecionados((atual) => ({ ...atual, [id]: !atual[id] }));
  }

  async function colarLink(event) {
    event.preventDefault();
    if (!urlOferta.trim() || importando) return;
    setImportando(true);
    setErro("");
    try {
      const res = await fetch("/api/afiliados/produtos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: urlOferta,
          meli: config.meliAffiliateId || "",
          meliWord: config.meliAffiliateWord || "",
          shopee: config.shopeeAffiliateId || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.meli?.tool || data.meli?.word) {
          setConfig((atual) => ({
            ...atual,
            meliAffiliateId: data.meli.tool || atual.meliAffiliateId,
            meliAffiliateWord: data.meli.word || atual.meliAffiliateWord,
          }));
          setMenu("config");
        }
        throw new Error(data.error || "Não foi possível ler o link");
      }
      const item = data.produto;
      setProdutos((lista) => [item, ...lista.filter((p) => p.id !== item.id)]);
      setSelecionados((atual) => ({ ...atual, [item.id]: true }));
      setUrlOferta("");
      setMenu("ofertas");
    } catch (error) {
      setErro(error.message || "Falha ao importar o link");
    } finally {
      setImportando(false);
    }
  }

  async function importarGruposWa() {
    setSyncGrupos(true);
    setErro("");
    try {
      const res = await fetch(`/api/afiliados/grupos?conta=${encodeURIComponent(instanciaAtiva)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao ler grupos");
      const existentes = new Set(grupos.map((g) => g.jid).filter(Boolean));
      let novos = 0;
      for (const item of data.grupos || []) {
        if (!item.jid || existentes.has(item.jid)) continue;
        await criarGrupoAfiliado({
          nome: item.nome,
          tipo: "whatsapp",
          jid: item.jid,
        });
        existentes.add(item.jid);
        novos += 1;
      }
      setProgresso(novos ? `${novos} grupo(s) importado(s) do WhatsApp.` : "Nenhum grupo novo.");
    } catch (error) {
      setErro(error.message || "Falha ao importar grupos");
    } finally {
      setSyncGrupos(false);
    }
  }

  async function salvarLista(event) {
    event.preventDefault();
    setErro("");
    try {
      const pessoas = String(novoGrupo.pessoas || "")
        .split(/[\n,;]+/)
        .map((n) => validarWhatsapp(n))
        .filter(Boolean);
      await criarGrupoAfiliado({
        nome: novoGrupo.nome,
        tipo: novoGrupo.tipo,
        jid: novoGrupo.jid,
        pessoas,
      });
      setNovoGrupo({ nome: "", tipo: "whatsapp", jid: "", pessoas: "" });
    } catch (error) {
      setErro(error.message || "Não foi possível salvar o grupo");
    }
  }

  async function dispararAchadinhos(lista) {
    if (disparando) return;
    const ofertas = (lista || escolhidos).slice(0, 3);
    const fila = grupoDestinoId === "todos"
      ? gruposAtivos
      : grupos.filter((g) => g.id === grupoDestinoId);
    if (!fila.length) {
      setErro("Nenhum grupo ativo selecionado. Importe ou selecione os grupos em Grupos.");
      setMenu("grupos");
      return;
    }
    if (!ofertas.length && !textoExtra.trim()) {
      setErro("Escolha um achadinho ou escreva um texto.");
      return;
    }
    if (!waConectado) {
      setErro(`WhatsApp (${instanciaAtiva}) desconectado. Vá em Conexão e leia o QR.`);
      setMenu("conexao");
      return;
    }
    const qtd = Math.max(ofertas.length, textoExtra.trim() ? 1 : 0);
    const alvoMsg = grupoDestinoId === "todos"
      ? `em todos os ${fila.length} grupo(s) ativos`
      : `no grupo "${fila[0]?.nome || "selecionado"}"`;
    if (!window.confirm(`Postar ${qtd} achadinho(s) ${alvoMsg}? Um por vez, com intervalo de ~8–15s.`)) {
      return;
    }

    pararRef.current = false;
    setDisparando(true);
    setErro("");
    let ok = 0;
    let falhas = 0;
    const rodada = ofertas.length ? ofertas : [null];

    for (let p = 0; p < rodada.length; p += 1) {
      const produto = rodada[p];
      for (let i = 0; i < fila.length; i += 1) {
        if (pararRef.current) break;
        const grupo = fila[i];
        const nomeOferta = produto?.titulo ? String(produto.titulo).slice(0, 40) : "texto";
        setProgresso(`Postando ${p + 1}/${rodada.length} · grupo ${i + 1}/${fila.length}: ${grupo.nome} · ${nomeOferta}`);
        try {
          const res = await fetch("/api/afiliados/disparar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              conta: instanciaAtiva,
              grupo,
              produtos: produto ? [produto] : [],
              texto: textoExtra,
              cupom: cupomManual,
            }),
          });
          const data = await res.json();
          if (!res.ok || (data.falhas > 0 && Number(data.enviados || 0) === 0)) {
            throw new Error(data.error || (data.erros && data.erros.join(", ")) || "Falha no envio");
          }
          ok += Number(data.enviados || 0);
          falhas += Number(data.falhas || 0);
        } catch (error) {
          falhas += 1;
          setErro(error.message || "Falha no envio");
        }
        if (!pararRef.current && (p < rodada.length - 1 || i < fila.length - 1)) {
          await sleep(delayGrupoMs());
        }
      }
      if (pararRef.current) break;
    }

    try {
      await registrarDisparoAfiliado({
        texto: textoExtra,
        grupos: fila.map((g) => g.nome),
        ok,
        falhas,
      });
    } catch {
      // histórico opcional
    }
    setProgresso(pararRef.current
      ? `Parou. Enviados ${ok}, falhas ${falhas}.`
      : `Pronto. Enviados ${ok}, falhas ${falhas}.`);
    setDisparando(false);
  }

  function postarCard(item) {
    setSelecionados({ [item.id]: true });
    setMenu("disparo");
    dispararAchadinhos([item]);
  }

  async function alternarPilotoAutomatico() {
    if (pilotoAutomatico) {
      pilotoRef.current = false;
      setPilotoAutomatico(false);
      setStatusPiloto("Piloto automático pausado.");
      return;
    }

    if (!waConectado) {
      setErro(`WhatsApp (${instanciaAtiva}) desconectado. Vá em Conexão e conecte o QR.`);
      setMenu("conexao");
      return;
    }

    const fila = grupoDestinoId === "todos"
      ? gruposAtivos
      : grupos.filter((g) => g.id === grupoDestinoId);
    if (!fila.length) {
      setErro("Nenhum grupo ativo selecionado. Importe ou selecione os grupos em Grupos.");
      setMenu("grupos");
      return;
    }

    pilotoRef.current = true;
    setPilotoAutomatico(true);
    setErro("");
    setStatusPiloto("Iniciando Piloto Automático contínuo (dia inteiro · produtos diferentes sem repetir)...");

    const CHAVE_HIST = "afiliados_historico_postados";
    const QUATRO_HORAS = 4 * 60 * 60 * 1000;
    const VINTE_QUATRO_HORAS = 24 * 60 * 60 * 1000;

    function lerHistorico() {
      try {
        const bruto = JSON.parse(window.localStorage.getItem(CHAVE_HIST) || "{}");
        const agora = Date.now();
        const limpo = {};
        for (const [k, v] of Object.entries(bruto || {})) {
          if (v && agora - Number(v.ts || 0) < 48 * 60 * 60 * 1000) {
            limpo[k] = v;
          }
        }
        return limpo;
      } catch {
        return {};
      }
    }

    function gravarHistorico(hist) {
      try {
        const entradas = Object.entries(hist)
          .sort((a, b) => Number(b[1]?.ts || 0) - Number(a[1]?.ts || 0))
          .slice(0, 500);
        window.localStorage.setItem(CHAVE_HIST, JSON.stringify(Object.fromEntries(entradas)));
      } catch {
        // storage opcional
      }
    }

    const historico = lerHistorico();
    let loteAtual = Math.floor(Math.random() * 4);
    let totalLotes = 4;
    let totalEnviadosSessao = 0;

    (async () => {
      while (pilotoRef.current) {
        try {
          let itemParaPostar = null;
          let ehRepostOfertaBoa = false;
          let melhorRepost = null;
          const agora = Date.now();

          // Percorre os lotes rotativos de vitrines reais (28 vitrines / 287+ produtos diferentes)
          for (let tent = 0; tent < totalLotes && pilotoRef.current; tent += 1) {
            const loteBusca = (loteAtual + tent) % totalLotes;
            setStatusPiloto(
              `🔍 Buscando produtos novos no lote ${loteBusca + 1}/${totalLotes} · Postados nesta sessão: ${totalEnviadosSessao}...`,
            );

            const params = new URLSearchParams({
              q: "oferta do dia",
              origem: "mercadolivre",
              promo: "1",
              robo: "1",
              lote: String(loteBusca),
              meli: config.meliAffiliateId || "65131013",
              meliWord: config.meliAffiliateWord || "fernandoribeirosilva2010",
              shopee: config.shopeeAffiliateId || "",
            });
            const resBusca = await fetch(`/api/afiliados/produtos?${params}`, { cache: "no-store" });
            const dataBusca = await resBusca.json();
            if (Number(dataBusca?.totalLotes) > 0) totalLotes = Number(dataBusca.totalLotes);
            const itens = Array.isArray(dataBusca?.produtos) ? dataBusca.produtos : [];

            // 1ª prioridade: produto INÉDITO (não postado nas últimas 24h)
            const ineditos = itens.filter((p) => {
              if (!p.link || !p.imagem) return false;
              const reg = historico[p.id];
              return !reg || agora - Number(reg.ts || 0) >= VINTE_QUATRO_HORAS;
            });

            if (ineditos.length) {
              // Mistura entre os top 5 inéditos do lote para variar bastante as categorias
              const pool = ineditos.slice(0, Math.min(5, ineditos.length));
              itemParaPostar = pool[Math.floor(Math.random() * pool.length)];
              loteAtual = (loteBusca + 1) % totalLotes;
              break;
            }

            // 2ª prioridade (apenas se TODOS os lotes já tiverem sido postados):
            // só aceita repostar se passou >= 4h E for oferta realmente boa (>= 35% OFF ou preço caiu >= 10%)
            if (!melhorRepost) {
              melhorRepost = itens.find((p) => {
                if (!p.link || !p.imagem) return false;
                const reg = historico[p.id];
                if (!reg || agora - Number(reg.ts || 0) < QUATRO_HORAS) return false;
                const caiuPreco = p.preco > 0 && reg.preco > 0 && p.preco <= reg.preco * 0.9;
                const ofertaBoa = Number(p.desconto || 0) >= 35 || caiuPreco;
                return ofertaBoa;
              }) || null;
            }
          }

          if (!itemParaPostar && melhorRepost) {
            itemParaPostar = melhorRepost;
            ehRepostOfertaBoa = true;
            loteAtual = (loteAtual + 1) % totalLotes;
          }

          if (!itemParaPostar) {
            for (let s = 120; s > 0 && pilotoRef.current; s -= 1) {
              setStatusPiloto(
                `Todos os produtos atuais já foram postados (sem repetir ofertas comuns). Buscando novidades em ${s}s...`,
              );
              await sleep(1000);
            }
            continue;
          }

          setProdutos((prev) => [itemParaPostar, ...prev.filter((p) => p.id !== itemParaPostar.id)]);
          setSelecionados({ [itemParaPostar.id]: true });

          const destinos = grupoDestinoId === "todos"
            ? gruposAtivos
            : grupos.filter((g) => g.id === grupoDestinoId);

          let enviouAlgum = false;
          for (let g = 0; g < destinos.length && pilotoRef.current; g += 1) {
            const grupoAlvo = destinos[g];
            const tagTipo = ehRepostOfertaBoa ? "🔥 Repost oferta boa" : "🆕 Novo produto";
            setStatusPiloto(
              `${tagTipo}: "${itemParaPostar.titulo.slice(0, 32)}..." em ${grupoAlvo.nome} (${g + 1}/${destinos.length})`,
            );

            try {
              const resEnvio = await fetch("/api/afiliados/disparar", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  conta: instanciaAtiva,
                  grupo: grupoAlvo,
                  produtos: [itemParaPostar],
                  texto: textoExtra || "🔥 ACHADINHO",
                  cupom: cupomManual,
                }),
              });
              const resJson = await resEnvio.json();
              if (resEnvio.ok && Number(resJson.enviados || 0) > 0) {
                enviouAlgum = true;
              } else {
                console.warn("[Piloto] Erro no envio:", resJson);
              }
            } catch (errEnvio) {
              console.warn("[Piloto] Falha:", errEnvio?.message);
            }

            if (g < destinos.length - 1 && pilotoRef.current) {
              await sleep(delayGrupoMs());
            }
          }

          // Grava no histórico persistente (não repete este produto por 24h, salvo oferta boa após 4h)
          historico[itemParaPostar.id] = {
            preco: Number(itemParaPostar.preco || 0),
            desconto: Number(itemParaPostar.desconto || 0),
            ts: Date.now(),
          };
          gravarHistorico(historico);
          if (enviouAlgum) totalEnviadosSessao += 1;

          // Pausa anti-ban segura (2,5 a 4 min) rodando continuamente o dia inteiro sem parar
          const esperaSegundos = 150 + Math.floor(Math.random() * 90);
          for (let s = esperaSegundos; s > 0 && pilotoRef.current; s -= 1) {
            setStatusPiloto(
              `✅ Postado (${totalEnviadosSessao} diferente(s) hoje)! Próximo produto inédito em ${s}s (dia inteiro · anti-ban)...`,
            );
            await sleep(1000);
          }
        } catch (errLoop) {
          console.error("[Piloto] Erro no ciclo:", errLoop);
          setStatusPiloto(`Aviso: ${errLoop?.message || "tentando novamente em 30s..."}`);
          for (let s = 30; s > 0 && pilotoRef.current; s -= 1) {
            await sleep(1000);
          }
        }
      }
      setStatusPiloto("Piloto automático desligado.");
      setPilotoAutomatico(false);
    })();
  }

  async function alternarModoNuvem() {
    const ligar = !config.autoAtivo;
    if (ligar) {
      const fila = grupoDestinoId === "todos"
        ? gruposAtivos
        : grupos.filter((g) => g.id === grupoDestinoId);
      if (!fila.length) {
        setErro("Nenhum grupo ativo selecionado. Importe os grupos em Grupos primeiro.");
        setMenu("grupos");
        return;
      }
      // Para o piloto local na aba se estiver rodando, para não duplicar envios
      if (pilotoAutomatico) {
        pilotoRef.current = false;
        setPilotoAutomatico(false);
      }
      await salvarAuto({
        autoAtivo: true,
        autoConta: instanciaAtiva,
        autoGrupoId: grupoDestinoId,
        autoGancho: textoExtra || "🔥 ACHADINHO",
        autoCupom: cupomManual || "",
        autoRitmo: "volume",
        autoMaxDia: 200,
        autoHoraIni: 7,
        autoHoraFim: 23,
        autoFila: [],
        autoProduto: null,
      }, { forcarPrimeiro: true });
    } else {
      await salvarAuto({ autoAtivo: false });
    }
  }

  async function salvarAuto(patch, { forcarPrimeiro = false } = {}) {
    const proximo = { ...config, ...patch, autoConta: patch.autoConta || instanciaAtiva };
    setConfig(proximo);
    try {
      await salvarConfigAfiliados(proximo);
      if (patch.autoAtivo) {
        setProgresso("☁️ Robô na Nuvem LIGADO! Enviando a 1ª oferta agora — depois você pode fechar esta aba.");
        const urlAuto = forcarPrimeiro ? "/api/afiliados/auto?forcar=1" : "/api/afiliados/auto";
        fetch(urlAuto, { method: "POST", cache: "no-store" })
          .then((r) => r.json())
          .then((data) => {
            if (data?.pulou === "sem-admin") {
              setAutoPing("Falta FIREBASE_SERVICE_ACCOUNT_JSON na Vercel para rodar na nuvem.");
            } else if (data?.enviou) {
              setProgresso(`☁️ 1ª oferta enviada (${data.produto?.slice(0, 45) || "oferta"})! Robô segue rodando na nuvem mesmo com a aba fechada.`);
            }
          })
          .catch(() => { });
      } else if (patch.autoAtivo === false) {
        setProgresso("☁️ Robô na Nuvem desligado.");
      }
    } catch (error) {
      setErro(error.message || "Não foi possível salvar o automático");
    }
  }

  if (loading || !user) {
    return (
      <main className="crm-shell crm-loading">
        <p>Carregando CRM de afiliados…</p>
      </main>
    );
  }

  return (
    <div className="crm-shell is-afiliados">
      <aside className="crm-nav">
        <div className="crm-brand">
          <span className="crm-mark">A</span>
          <div>
            <strong>CRM Afiliados</strong>
            <small>
              {config.autoAtivo ? "Auto on · " : ""}
              {instanciaAtiva} {waConectado ? "● ON" : "○ OFF"}
            </small>
          </div>
        </div>
        <nav className="crm-menu">
          {MENUS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={menu === item.id ? "is-on" : ""}
              onClick={() => setMenu(item.id)}
            >
              <span className="crm-menu-label">
                <span className="crm-menu-ico" aria-hidden="true">{item.icon}</span>
                {item.label}
              </span>
              {item.id === "grupos" ? <em className="crm-nav-count">{grupos.length}</em> : null}
              {item.id === "disparo" && escolhidos.length ? (
                <em className="crm-nav-badge">{escolhidos.length}</em>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="crm-nav-foot">
          <a href="/curriculo" style={{ fontWeight: "bold", color: "#38bdf8" }}>Currículo</a>
          <a href="/painel">CRM Honda</a>
          <a href="/agencia">CRM Agência</a>
          <button type="button" onClick={() => logout()}>Sair</button>
        </div>
      </aside>

      <main className="crm-main">
        {erro ? <p className="crm-erro-banner">{erro}</p> : null}

        {menu === "ofertas" ? (
          <section className="crm-pane">
            <div className="crm-pane-top">
              <h1>Robô de ofertas</h1>
              <p>Busca sozinho itens com preço bom no Mercado Livre e já cola o seu link de afiliado.</p>
            </div>
            <div className="aff-robo-bar">
              <button type="button" className="btn-robo" onClick={rodarRobo} disabled={buscando}>
                {buscando && modoRobo ? "Robô vasculhando…" : "Robô: preço bom no Mercado Livre"}
              </button>
              <span>Varre ofertas do dia, promoção e liquidação. Prioriza maior desconto e menor preço.</span>
            </div>
            <form
              className="aff-busca"
              onSubmit={(e) => {
                e.preventDefault();
                buscarOfertas(termo);
              }}
            >
              <input
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder="Ex: air fryer, fone bluetooth, TV 50"
                maxLength={80}
              />
              <select value={origem} onChange={(e) => setOrigem(e.target.value)}>
                <option value="todos">ML + Shopee</option>
                <option value="mercadolivre">Mercado Livre</option>
                <option value="shopee">Shopee</option>
              </select>
              <label className="aff-check">
                <input type="checkbox" checked={soPromo} onChange={(e) => setSoPromo(e.target.checked)} />
                Só promoção
              </label>
              <button type="submit" className="btn-primary" disabled={buscando}>
                {buscando && !modoRobo ? "Buscando…" : "Buscar"}
              </button>
            </form>
            <form className="aff-colar" onSubmit={colarLink}>
              <input
                value={urlOferta}
                onChange={(e) => setUrlOferta(e.target.value)}
                placeholder="Ou cole o link da oferta do Mercado Livre / Shopee"
                maxLength={500}
              />
              <button type="submit" className="btn-chamar" disabled={importando || !urlOferta.trim()}>
                {importando ? "Lendo…" : "Adicionar com meu link"}
              </button>
            </form>
            {avisos.length ? <p className="aff-aviso">{avisos.join(" · ")}</p> : null}
            <div className="aff-grid">
              {produtos.map((item) => (
                <article key={item.id} className={`aff-card ${selecionados[item.id] ? "is-on" : ""}`}>
                  <button type="button" className="aff-card-hit" onClick={() => toggleProduto(item.id)}>
                    {item.imagem ? <img src={item.imagem} alt="" /> : <div className="aff-noimg" />}
                    <span className={`aff-loja is-${item.origem}`}>
                      {item.origem === "shopee" ? "Shopee" : "Mercado Livre"}
                    </span>
                    {item.desconto ? <em className="aff-off">-{item.desconto}%</em> : null}
                    <h3>{item.titulo}</h3>
                    <p>
                      {item.precoDeTxt ? <s>{item.precoDeTxt}</s> : null}
                      <strong>{item.precoTxt}</strong>
                    </p>
                  </button>
                  <a href={item.link} target="_blank" rel="noreferrer">Abrir link</a>
                  <button
                    type="button"
                    className="btn-achadinho"
                    disabled={disparando || !waConectado}
                    onClick={() => postarCard(item)}
                  >
                    Postar nos grupos
                  </button>
                </article>
              ))}
            </div>
            {!buscando && !produtos.length ? (
              <p className="aff-vazio">Nenhuma oferta agora. Clique no robô amarelo ou cole o link do produto.</p>
            ) : null}
          </section>
        ) : null}

        {menu === "grupos" ? (
          <section className="crm-pane">
            <div className="crm-pane-top-row" style={{ flexWrap: "wrap", gap: "12px" }}>
              <div>
                <h1>Grupos de achadinhos</h1>
                <p>Escolha o número do WhatsApp conectado abaixo e clique para importar os grupos dele.</p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <select
                  value={instanciaAtiva}
                  onChange={(e) => selecionarInstancia(e.target.value)}
                  aria-label="Escolher número do WhatsApp para importar grupos"
                  style={{
                    background: "#1e293b",
                    color: "#f8fafc",
                    border: "1px solid #00a884",
                    borderRadius: "8px",
                    padding: "9px 14px",
                    fontSize: "14px",
                    fontWeight: "bold",
                    cursor: "pointer",
                    outline: "none",
                  }}
                >
                  {instanciasAfiliados.map((inst, idx) => {
                    const isOnline = Boolean(waStatusPorInstancia[inst]);
                    const rotulo = rotuloInstancia(inst, idx);
                    return (
                      <option key={inst} value={inst}>
                        {isOnline ? "🟢 Conectado" : "⚪ Desconectado"} - {rotulo}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => checarUmaInstancia(instanciaAtiva)}
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    border: "1px solid rgba(255,255,255,0.18)",
                    color: "#e2e8f0",
                    borderRadius: "8px",
                    padding: "9px 12px",
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  🔄 Atualizar
                </button>
                <button
                  type="button"
                  className="btn-chamar"
                  onClick={importarGruposWa}
                  disabled={syncGrupos}
                  title={!waStatusPorInstancia[instanciaAtiva] ? "Aviso: esse número parece desconectado, mas você pode tentar importar mesmo assim" : ""}
                >
                  {syncGrupos ? "Importando…" : "Importar grupos deste WhatsApp"}
                </button>
              </div>
            </div>
            {progresso ? <p className="disparo-box">{progresso}</p> : null}
            <ol className="aff-passos">
              <li>Entre nos grupos de achadinhos / promoções com o <strong>11 92900-9134</strong> (ou crie os seus).</li>
              <li>Conecte o WhatsApp em <strong>Conexão</strong>.</li>
              <li>Clique em <strong>Importar grupos do WhatsApp</strong> e deixe ativos só os que vão receber oferta.</li>
              <li>No Robô, escolha 1 produto e clique em <strong>Postar nos grupos</strong>.</li>
            </ol>
            <form className="aff-novo-grupo" onSubmit={salvarLista}>
              <input
                required
                maxLength={80}
                placeholder="Nome do grupo"
                value={novoGrupo.nome}
                onChange={(e) => setNovoGrupo({ ...novoGrupo, nome: e.target.value })}
              />
              <select
                value={novoGrupo.tipo}
                onChange={(e) => setNovoGrupo({ ...novoGrupo, tipo: e.target.value })}
              >
                <option value="whatsapp">Grupo WhatsApp</option>
                <option value="lista">Lista de pessoas</option>
              </select>
              {novoGrupo.tipo === "whatsapp" ? (
                <input
                  required
                  placeholder="ID do grupo (…@g.us)"
                  value={novoGrupo.jid}
                  onChange={(e) => setNovoGrupo({ ...novoGrupo, jid: e.target.value })}
                />
              ) : (
                <textarea
                  required
                  rows={3}
                  placeholder="WhatsApps, um por linha"
                  value={novoGrupo.pessoas}
                  onChange={(e) => setNovoGrupo({ ...novoGrupo, pessoas: e.target.value })}
                />
              )}
              <button type="submit" className="btn-primary">Salvar grupo</button>
            </form>
            <ul className="aff-grupos">
              {grupos.map((grupo) => (
                <li key={grupo.id}>
                  <div>
                    <strong>{grupo.nome}</strong>
                    <small>
                      {grupo.tipo === "lista"
                        ? `${(grupo.pessoas || []).length} pessoas`
                        : grupo.jid}
                    </small>
                  </div>
                  <label>
                    <input
                      type="checkbox"
                      checked={grupo.ativo !== false}
                      onChange={(e) => atualizarGrupoAfiliado(grupo.id, { ativo: e.target.checked })}
                    />
                    Ativo no disparo
                  </label>
                  <button type="button" onClick={() => excluirGrupoAfiliado(grupo.id)}>Apagar</button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {menu === "disparo" ? (
          <section className="crm-pane">
            <div className="crm-pane-top">
              <h1>Postar nos grupos</h1>
              <p>Igual os grupos de achadinhos: uma foto + de/por + seu link de afiliado, um produto por vez, em todos os grupos ativos.</p>
            </div>

            <div style={{
              background: "rgba(255, 255, 255, 0.05)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: "10px",
              padding: "14px 16px",
              marginBottom: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px"
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "14px", fontWeight: "600", color: "#e2e8f0" }}>Disparar usando o WhatsApp:</span>
                  <select
                    value={instanciaAtiva}
                    onChange={(e) => selecionarInstancia(e.target.value)}
                    style={{
                      background: "#1e293b",
                      color: "#f8fafc",
                      border: "1px solid #00a884",
                      borderRadius: "8px",
                      padding: "8px 14px",
                      fontSize: "14px",
                      fontWeight: "bold",
                      cursor: "pointer",
                      outline: "none"
                    }}
                  >
                    {instanciasAfiliados.map((inst, idx) => {
                      const isOnline = Boolean(waStatusPorInstancia[inst]);
                      const rotulo = rotuloInstancia(inst, idx);
                      return (
                        <option key={inst} value={inst}>
                          {isOnline ? "🟢 Conectado" : "⚪ Desconectado"} - {rotulo}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div style={{ fontSize: "13px", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  {waStatusPorInstancia[instanciaAtiva] ? (
                    <span style={{ color: "#34d399", fontWeight: "bold" }}>● WhatsApp Pronto para Disparo</span>
                  ) : (
                    <span style={{ color: "#f87171", fontWeight: "bold" }}>
                      ● WhatsApp selecionado está desconectado (<a href="#conexao" onClick={(e) => { e.preventDefault(); setMenu("conexao"); }} style={{ color: "#38bdf8", textDecoration: "underline" }}>Conectar QR</a>)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => checarUmaInstancia(instanciaAtiva)}
                    style={{
                      background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.18)",
                      color: "#e2e8f0",
                      borderRadius: "6px",
                      padding: "4px 10px",
                      fontSize: "12px",
                      cursor: "pointer",
                    }}
                  >
                    🔄 Atualizar status
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "10px", borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: "12px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "14px", fontWeight: "600", color: "#e2e8f0" }}>Enviar para qual grupo:</span>
                <select
                  value={grupoDestinoId}
                  onChange={(e) => setGrupoDestinoId(e.target.value)}
                  style={{
                    background: "#0f172a",
                    color: "#f8fafc",
                    border: "1px solid rgba(56, 189, 248, 0.6)",
                    borderRadius: "8px",
                    padding: "8px 14px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                    outline: "none",
                    minWidth: "260px"
                  }}
                >
                  <option value="todos">📢 Todos os grupos ativos ({gruposAtivos.length})</option>
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.ativo === false ? "🚫 (Inativo) " : "👥 "} {g.nome}
                    </option>
                  ))}
                </select>
                {grupos.length === 0 ? (
                  <span style={{ fontSize: "12px", color: "#f59e0b" }}>
                    Nenhum grupo importado ainda. (<a href="#grupos" onClick={(e) => { e.preventDefault(); setMenu("grupos"); }} style={{ color: "#38bdf8", textDecoration: "underline" }}>Ir em Grupos</a>)
                  </span>
                ) : null}
              </div>
            </div>

            <p className="aff-resumo">
              {escolhidos.length} achadinho(s) · {grupoDestinoId === "todos" ? `${gruposAtivos.length} grupo(s) ativo(s)` : `Grupo selecionado: ${grupos.find((g) => g.id === grupoDestinoId)?.nome || "1 grupo"}`}
              {" · "}
              <strong style={{ color: "#34d399" }}>
                Afiliado ML: {config.meliAffiliateId || "65131013"} ({config.meliAffiliateWord || "fernandoribeirosilva2010"})
              </strong>
            </p>
            <textarea
              className="aff-texto"
              rows={2}
              maxLength={120}
              value={textoExtra}
              onChange={(e) => setTextoExtra(e.target.value)}
              placeholder="🔥 ACHADINHO IMPERDÍVEL!"
            />
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px", flexWrap: "wrap" }}>
              <label style={{ fontSize: "13px", fontWeight: "600", color: "#e2e8f0" }}>
                🎟️ Código promocional / Cupom (opcional):
              </label>
              <input
                type="text"
                maxLength={60}
                value={cupomManual}
                onChange={(e) => setCupomManual(e.target.value)}
                placeholder="Ex: MELI10, DESCONTO20 (deixe vazio para usar só o do ML)"
                style={{
                  flex: "1",
                  minWidth: "240px",
                  background: "#0f172a",
                  color: "#f8fafc",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  fontSize: "13px",
                }}
              />
            </div>
            {preview ? (
              <pre className="aff-preview">{preview}</pre>
            ) : (
              <p className="aff-vazio">Selecione um produto no Robô para ver o preview.</p>
            )}
            <div className="crm-pane-actions" style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                className="btn-chamar"
                onClick={() => dispararAchadinhos()}
                disabled={disparando || pilotoAutomatico || !waConectado}
              >
                {disparando
                  ? "Postando…"
                  : grupoDestinoId === "todos"
                    ? "Postar ofertas selecionadas"
                    : `Postar no grupo selecionado`}
              </button>

              <button
                type="button"
                onClick={alternarModoNuvem}
                disabled={disparando}
                style={{
                  background: config.autoAtivo ? "#dc2626" : "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)",
                  color: "#ffffff",
                  border: "none",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  fontWeight: "bold",
                  fontSize: "14px",
                  cursor: disparando ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  boxShadow: config.autoAtivo ? "0 0 15px rgba(220, 38, 38, 0.4)" : "0 0 15px rgba(99, 102, 241, 0.45)"
                }}
              >
                <span>
                  {config.autoAtivo
                    ? "⏹ Desligar Automático na Nuvem"
                    : "☁️ Rodar 24h na Nuvem (pode fechar a aba)"}
                </span>
              </button>

              <button
                type="button"
                onClick={alternarPilotoAutomatico}
                disabled={!waConectado || disparando || config.autoAtivo}
                style={{
                  background: pilotoAutomatico ? "#dc2626" : "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                  color: "#ffffff",
                  border: "none",
                  padding: "10px 18px",
                  borderRadius: "8px",
                  fontWeight: "bold",
                  fontSize: "13px",
                  cursor: !waConectado || disparando || config.autoAtivo ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  opacity: config.autoAtivo ? 0.5 : 1,
                }}
              >
                <span>{pilotoAutomatico ? "⏹ Parar Piloto na Aba" : "⚡ Piloto na Aba (mantendo aberta)"}</span>
              </button>

              {disparando ? (
                <button type="button" onClick={() => { pararRef.current = true; }}>Parar</button>
              ) : null}
            </div>

            {config.autoAtivo ? (
              <div style={{
                marginTop: "12px",
                padding: "12px 14px",
                background: "rgba(37, 99, 235, 0.16)",
                borderLeft: "4px solid #60a5fa",
                borderRadius: "8px",
                fontSize: "13px",
                color: "#e0f2fe",
              }}>
                <div style={{ fontWeight: "bold", marginBottom: "4px" }}>
                  ☁️ Robô na Nuvem ATIVO — você já pode fechar esta aba!
                </div>
                <div style={{ opacity: 0.9 }}>
                  {config.autoStatus || "Buscando e postando produtos diferentes automaticamente..."} · Hoje: <strong>{config.autoMsgsDia || 0}/{config.autoMaxDia || 200}</strong> posts
                  {config.autoLastTitulo ? ` · Última: ${config.autoLastTitulo.slice(0, 50)}` : ""}
                </div>
                <div style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", fontSize: "12px", opacity: 0.9 }}>
                  <span>Para garantir disparo a cada 5 min com PC desligado, cole no <strong>cron-job.org</strong> (grátis, 1 vez):</span>
                  <button
                    type="button"
                    onClick={() => {
                      const u = `${window.location.origin}/api/afiliados/auto?trigger=cloud`;
                      navigator.clipboard?.writeText(u).then(() => setProgresso(`URL copiada: ${u}`)).catch(() => {});
                    }}
                    style={{
                      background: "rgba(255,255,255,0.14)",
                      border: "1px solid rgba(255,255,255,0.25)",
                      color: "#fff",
                      borderRadius: "6px",
                      padding: "4px 10px",
                      cursor: "pointer",
                      fontSize: "12px",
                      fontWeight: "bold",
                    }}
                  >
                    📋 Copiar URL do Cron 24h
                  </button>
                </div>
              </div>
            ) : null}

            {statusPiloto ? (
              <div style={{
                marginTop: "12px",
                padding: "10px 14px",
                background: pilotoAutomatico ? "rgba(16, 185, 129, 0.15)" : "rgba(255, 255, 255, 0.05)",
                borderLeft: pilotoAutomatico ? "4px solid #10b981" : "4px solid rgba(255, 255, 255, 0.2)",
                borderRadius: "6px",
                fontSize: "13px",
                color: pilotoAutomatico ? "#34d399" : "#cbd5e1",
                fontWeight: "500"
              }}>
                {statusPiloto}
              </div>
            ) : null}
            {progresso ? <p className="disparo-box">{progresso}</p> : null}
            <ul className="aff-escolhidos">
              {escolhidos.map((item) => (
                <li key={item.id}>
                  <span>{item.titulo}</span>
                  <button type="button" onClick={() => toggleProduto(item.id)}>tirar</button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {menu === "auto" ? (
          <section className="crm-pane">
            <div className="crm-pane-top">
              <h1>Robô automático</h1>
              <p>Os grupos grandes mandam uns 100 achadinhos por dia. O ritmo Volume 100 faz o mesmo: um post a cada ~7 minutos, o dia inteiro, sem rajada.</p>
            </div>
            <div className="aff-auto-card">
              <label className="aff-auto-liga">
                <input
                  type="checkbox"
                  checked={Boolean(config.autoAtivo)}
                  onChange={(e) => salvarAuto({ autoAtivo: e.target.checked })}
                />
                <strong>{config.autoAtivo ? "Ligado" : "Desligado"}</strong>
                <span>{config.autoAtivo ? "Procurando e postando sozinho" : "Nada é enviado até você ligar"}</span>
              </label>
              <p className="aff-auto-status">{config.autoStatus || "Ainda não rodou."}</p>
              <p className="aff-resumo">
                Hoje: {config.autoMsgsDia || 0}/{config.autoMaxDia || 100} posts
                {" · "}
                {config.autoProdutosDia || 0} produtos
                {config.autoLastGrupo ? ` · último: ${config.autoLastGrupo}` : ""}
              </p>
              {config.autoLastTitulo ? <p className="aff-aviso">Última oferta: {config.autoLastTitulo}</p> : null}
            </div>
            <div className="aff-ritmos">
              {Object.values(RITMOS_AUTO).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={config.autoRitmo === item.id ? "is-on" : ""}
                  onClick={() => salvarAuto({
                    autoRitmo: item.id,
                    autoMaxDia: item.id === "volume" ? 100 : item.maxMsgs,
                    autoIntervaloMin: item.intervaloProdutoMin,
                  })}
                >
                  <strong>{item.label}</strong>
                  <span>{item.detalhe}</span>
                </button>
              ))}
            </div>
            <form
              className="aff-config"
              onSubmit={async (e) => {
                e.preventDefault();
                await salvarAuto({
                  autoRitmo: config.autoRitmo,
                  autoIntervaloMin: config.autoIntervaloMin,
                  autoMaxDia: config.autoMaxDia,
                  autoHoraIni: config.autoHoraIni,
                  autoHoraFim: config.autoHoraFim,
                  autoGancho: config.autoGancho || textoExtra,
                });
                setProgresso("Ajustes do automático salvos.");
              }}
            >
              <label>
                Começa às
                <select
                  value={config.autoHoraIni}
                  onChange={(e) => setConfig({ ...config, autoHoraIni: Number(e.target.value) })}
                >
                  <option value={8}>08:00</option>
                  <option value={9}>09:00</option>
                  <option value={10}>10:00</option>
                </select>
              </label>
              <label>
                Para às
                <select
                  value={config.autoHoraFim}
                  onChange={(e) => setConfig({ ...config, autoHoraFim: Number(e.target.value) })}
                >
                  <option value={20}>20:00</option>
                  <option value={21}>21:00</option>
                  <option value={22}>22:00</option>
                </select>
              </label>
              <label>
                Texto de abertura
                <input
                  value={config.autoGancho || ""}
                  onChange={(e) => setConfig({ ...config, autoGancho: e.target.value })}
                  maxLength={80}
                  placeholder="🔥 ACHADINHO"
                />
              </label>
              <button type="submit" className="btn-primary">Salvar horário</button>
            </form>
            <ol className="aff-passos">
              <li>No Volume 100 ele manda cerca de <strong>100 posts por dia</strong> (1 a cada ~7 min, das 8h às 22h).</li>
              <li>Continua <strong>um grupo por vez</strong>. Não dispara 100 de uma vez — é isso que bane.</li>
              <li>Aceita até 40 grupos ativos. Com 5 grupos, são ~20 ofertas × 5 = 100 posts.</li>
              <li>Deixe esta aba aberta no plano gratuito da Vercel.</li>
              <li>Precisa do Firebase Admin: <code>FIREBASE_SERVICE_ACCOUNT_JSON</code>.</li>
            </ol>
            {autoPing ? <p className="crm-erro-banner">{autoPing}</p> : null}
            {gruposAtivos.length > ritmoAuto(config.autoRitmo).maxGrupos ? (
              <p className="crm-erro-banner">
                Você tem {gruposAtivos.length} grupos ativos. Neste ritmo o automático usa só os {ritmoAuto(config.autoRitmo).maxGrupos} primeiros.
              </p>
            ) : null}
            {!waConectado ? (
              <p className="crm-erro-banner">WhatsApp desconectado. O automático não posta até ler o QR em Conexão.</p>
            ) : null}
          </section>
        ) : null}

        {menu === "conexao" ? (
          <section className="crm-pane">
            <div className="crm-pane-top">
              <h1>Conexões WhatsApp Afiliados</h1>
              <p>Conecte quantos números quiser para rodar no CRM de afiliados. Alterne entre as conexões para importar grupos e disparar.</p>
            </div>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px", alignItems: "center" }}>
              {instanciasAfiliados.map((inst, idx) => {
                const isOnline = Boolean(waStatusPorInstancia[inst]);
                const isAtiva = inst === instanciaAtiva;
                return (
                  <div
                    key={inst}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      background: isAtiva ? "rgba(0, 168, 132, 0.2)" : "rgba(255, 255, 255, 0.05)",
                      border: isAtiva ? "2px solid #00a884" : "1px solid rgba(255, 255, 255, 0.15)",
                      padding: "8px 12px",
                      borderRadius: "10px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => selecionarInstancia(inst)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "inherit",
                        cursor: "pointer",
                        fontWeight: isAtiva ? "bold" : "normal",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span>{isOnline ? "🟢" : "⚪"}</span>
                      <span>{rotuloInstancia(inst, idx)}</span>
                      {isAtiva ? <small style={{ color: "#00a884" }}>[Ativa para envio]</small> : null}
                    </button>
                    {inst !== "afiliados" && (
                      <button
                        type="button"
                        onClick={() => removerInstancia(inst)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "#f87171",
                          cursor: "pointer",
                          padding: "2px 6px",
                          fontSize: "12px",
                        }}
                        title="Remover conexão"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={adicionarInstancia} style={{ display: "flex", gap: "10px", marginBottom: "20px", maxWidth: "420px" }}>
              <input
                type="text"
                placeholder="Ex: chip-2 ou 3"
                value={novaInstanciaNome}
                onChange={(e) => setNovaInstanciaNome(e.target.value)}
                style={{ flex: 1, padding: "8px 12px", borderRadius: "8px", border: "1px solid #333", background: "#1f2937", color: "#fff" }}
              />
              <button type="submit" className="btn-chamar">
                + Adicionar WhatsApp
              </button>
            </form>

            <div key={instanciaAtiva}>
              <div style={{ marginBottom: "12px", padding: "10px 14px", background: "rgba(0, 168, 132, 0.1)", borderRadius: "8px", borderLeft: "4px solid #00a884" }}>
                <strong>Exibindo QR e status de: {instanciaAtiva}</strong>
                <p style={{ margin: "4px 0 0", fontSize: "13px", opacity: 0.85 }}>
                  Escaneie com o celular correspondente a esta conexão. Todos os disparos e importação de grupos usarão a conexão ativa.
                </p>
              </div>
              <WhatsappStatus
                conta={instanciaAtiva}
                onConnected={(conectou) => {
                  setWaStatusPorInstancia((prev) => ({ ...prev, [instanciaAtiva]: conectou }));
                }}
              />
            </div>
          </section>
        ) : null}

        {menu === "config" ? (
          <section className="crm-pane">
            <div className="crm-pane-top">
              <h1>Seus links de afiliado</h1>
              <p>Os IDs entram em cada oferta encontrada automaticamente.</p>
            </div>
            <form
              className="aff-config"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await salvarConfigAfiliados(config);
                  setProgresso("IDs de afiliado salvos.");
                } catch (error) {
                  setErro(error.message || "Falha ao salvar");
                }
              }}
            >
              <label>
                Cole o link de afiliado do Mercado Livre
                <input
                  value={config.meliAffiliateId}
                  onChange={(e) => {
                    const valor = e.target.value;
                    try {
                      const url = new URL(valor);
                      setConfig({
                        ...config,
                        meliAffiliateId: url.searchParams.get("matt_tool") || valor,
                        meliAffiliateWord: url.searchParams.get("matt_word") || config.meliAffiliateWord,
                      });
                    } catch {
                      setConfig({ ...config, meliAffiliateId: valor });
                    }
                  }}
                  placeholder="65131013 ou cole o link inteiro do ML"
                />
              </label>
              <label>
                Mercado Livre (matt_word)
                <input
                  value={config.meliAffiliateWord}
                  onChange={(e) => setConfig({ ...config, meliAffiliateWord: e.target.value })}
                  placeholder="fernandoribeirosilva2010"
                />
              </label>
              <label>
                Shopee (uls_trackid)
                <input
                  value={config.shopeeAffiliateId}
                  onChange={(e) => setConfig({ ...config, shopeeAffiliateId: e.target.value })}
                  placeholder="ID / sub_id do afiliado Shopee"
                />
              </label>
              <button type="submit" className="btn-primary">Salvar IDs</button>
            </form>
            <p className="aff-aviso">
              <strong>Shopee (obrigatório para busca automática):</strong> entre em
              {" "}<a href="https://affiliate.shopee.com.br" target="_blank" rel="noreferrer">affiliate.shopee.com.br</a>,
              abra Open API / ferramentas de desenvolvedor, copie App ID e Secret e cole na Vercel:
              SHOPEE_APP_ID e SHOPEE_SECRET. Depois faça redeploy. Enquanto isso, cole o link do produto na tela Ofertas.
            </p>
          </section>
        ) : null}
      </main>
    </div>
  );
}
