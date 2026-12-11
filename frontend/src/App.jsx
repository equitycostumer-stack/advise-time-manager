import { lazy, Suspense, useEffect, useState, useMemo, useCallback, useRef } from "react";
import Login from "./pages/Login";
import LogoScoreAnimado from "./components/LogoScoreAnimado";
import CambiarPassword from "./components/CambiarPassword";
import { useAuth } from "./context/useAuth";
import "./styles/app.css";

import Dashboard from "./components/Dashboard";
import api from "./services/api";

import Header from "./components/Header";
import AdvisorSelect from "./components/AdvisorSelect";
import Buttons from "./components/Buttons";
import RegistrarVenta from "./components/RegistrarVenta";
import VentasDashboard from "./components/VentasDashboard";
import MessageCard from "./components/MessageCard";
import Footer from "./components/Footer";
import BreakTimer from "./components/BreakTimer";
import ResumenJornada from "./components/ResumenJornada";
import HistoricoDashboard from "./components/HistoricoDashboard";
import ConfiguracionHorarios from "./components/ConfiguracionHorarios";
import PanelControlAdmin from "./components/PanelControlAdmin";
import AuditoriaAdministrativa from "./components/AuditoriaAdministrativa";
import ValidarVentas from "./components/ValidarVentas";
import RegistrosDiarios from "./components/RegistrosDiarios";
import ChatEquipo from "./components/ChatEquipo";
import ReconocimientoGlobal from "./components/ReconocimientoToast";
import LogrosRecientes from "./components/LogrosRecientes";
import ReconocimientoQuincenal from "./components/ReconocimientoQuincenal";
import Usuarios from "./pages/Usuarios";
import PanelMiDia from "./components/PanelMiDia";
import { calcularPeriodoQuincenaAnterior, etiquetarPeriodoQuincenal, obtenerFechaActualColombia, obtenerEtiquetaMejorAsesor } from "./utils/periodosVentas";
import { obtenerFechaHoyBogota } from "./utils/versiculoDelDia";
import { obtenerMensajeMotivacionalDelDia } from "./utils/mensajeMotivacionalDelDia";
import EliAvatar from "./components/EliAvatar";

const AsistenteFlotante = lazy(() => import("./components/AsistenteFlotante"));

// ======================================================
// CONVERSIÓN ÚNICA DE FECHAS MYSQL -> COLOMBIA
// ======================================================
function convertirFechaColombia(fecha) {
  if (!fecha) return null;
  if (fecha instanceof Date) return fecha;

  const valor = String(fecha).trim();
  if (!valor) return null;

  // Ya viene con zona horaria (UTC o offset)
  if (valor.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(valor)) {
    const fechaConvertida = new Date(valor);
    return Number.isNaN(fechaConvertida.getTime()) ? null : fechaConvertida;
  }

  // MySQL: 2026-08-11 15:14:20 -> explícitamente Colombia (-05:00)
  const mysqlColombia = valor.replace(" ", "T") + "-05:00";
  const fechaConvertida = new Date(mysqlColombia);

  return Number.isNaN(fechaConvertida.getTime()) ? null : fechaConvertida;
}



function formatearDuracion(segundos = 0) {
  const total = Math.max(0, Number(segundos) || 0);
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundosRestantes = total % 60;
  return [horas, minutos, segundosRestantes].map((valor) => String(valor).padStart(2, "0")).join(":");
}

function normalizarEstado(estado) {
  return String(estado || "Disponible")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .trim()
    .toUpperCase();
}

function claseEstado(estado) {
  const valor = normalizarEstado(estado);
  if (valor.includes("TRABAJANDO")) return "working";
  if (valor.includes("SALIDA") || valor.includes("FINALIZ")) return "offline";
  if (["BREAK", "ALMUERZO", "BANO", "CAPACITACION", "REUNION", "PAUSA"].some((tipo) => valor.includes(tipo))) return "pause";
  return "available";
}

function iconoEstado(estado) {
  return { available: "🟢", working: "⚡", pause: "☕", offline: "🔴" }[claseEstado(estado)];
}

function nombreEstado(estado) {
  return String(estado || "Disponible").replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

function sonarNotificacionChat(contexto) {
  if (!contexto || contexto.state === "closed") return;
  const reproducir = () => {
    const inicio = contexto.currentTime;
    [880, 1174.66].forEach((frecuencia, indice) => {
      const oscilador = contexto.createOscillator();
      const volumen = contexto.createGain();
      const tiempo = inicio + indice * 0.12;
      oscilador.type = "sine";
      oscilador.frequency.setValueAtTime(frecuencia, tiempo);
      volumen.gain.setValueAtTime(0.0001, tiempo);
      volumen.gain.exponentialRampToValueAtTime(0.11, tiempo + 0.025);
      volumen.gain.exponentialRampToValueAtTime(0.0001, tiempo + 0.16);
      oscilador.connect(volumen);
      volumen.connect(contexto.destination);
      oscilador.start(tiempo);
      oscilador.stop(tiempo + 0.17);
    });
  };
  if (contexto.state === "suspended") {
    void contexto.resume().then(reproducir).catch(() => {});
  } else {
    reproducir();
  }
}

function sonarInteraccionBoton(contexto) {
  if (!contexto || contexto.state === "closed") return;
  const reproducir = () => {
    const ahora = contexto.currentTime;
    const oscilador = contexto.createOscillator();
    const volumen = contexto.createGain();
    oscilador.type = "sine";
    oscilador.frequency.setValueAtTime(659.25, ahora);
    oscilador.frequency.exponentialRampToValueAtTime(783.99, ahora + 0.045);
    volumen.gain.setValueAtTime(0.0001, ahora);
    volumen.gain.exponentialRampToValueAtTime(0.026, ahora + 0.012);
    volumen.gain.exponentialRampToValueAtTime(0.0001, ahora + 0.12);
    oscilador.connect(volumen);
    volumen.connect(contexto.destination);
    oscilador.start(ahora);
    oscilador.stop(ahora + 0.13);
  };
  if (contexto.state === "suspended") void contexto.resume().then(reproducir).catch(() => {});
  else reproducir();
}

// ======================================================
// APP
// ======================================================
function App() {
  const { usuario } = useAuth();

  // Declaración de todos los hooks al inicio (evita rupturas del ciclo de vida de React)
  const [asesores, setAsesores] = useState([]);
  const [asesor, setAsesor] = useState("");
  const [estado, setEstado] = useState("Disponible");
  const [inicioEstado, setInicioEstado] = useState(null);
  const [inicioJornada, setInicioJornada] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(() => Boolean(localStorage.getItem("token")));
  const [vista, setVista] = useState(() => new URLSearchParams(window.location.search).get("vista") || "principal");
  const [tema, setTema] = useState(() => {
    try {
      return localStorage.getItem("equity-line-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [relojEnVivo, setRelojEnVivo] = useState(0);
  const [fechaMensajeDiario, setFechaMensajeDiario] = useState(obtenerFechaHoyBogota);
  const [reconocimientoQuincenalAnterior, setReconocimientoQuincenalAnterior] = useState({ ganadora: null, cargando: true, error: "", periodoLabel: "", visible: false });
  const [notificacionChat, setNotificacionChat] = useState(null);
  const audioChatRef = useRef(null);
  const [sonidosBotonesActivos, setSonidosBotonesActivos] = useState(() => {
    try { return localStorage.getItem("equity-line-button-sounds") !== "off"; }
    catch { return true; }
  });
  const sonidosBotonesActivosRef = useRef(sonidosBotonesActivos);

  useEffect(() => {
    const habilitarAudio = () => {
      const ContextoAudio = window.AudioContext || window.webkitAudioContext;
      if (!ContextoAudio) return;
      if (!audioChatRef.current || audioChatRef.current.state === "closed") {
        audioChatRef.current = new ContextoAudio();
      }
      if (audioChatRef.current.state === "suspended") {
        void audioChatRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", habilitarAudio);
    window.addEventListener("keydown", habilitarAudio);
    return () => {
      window.removeEventListener("pointerdown", habilitarAudio);
      window.removeEventListener("keydown", habilitarAudio);
      if (audioChatRef.current?.state !== "closed") void audioChatRef.current?.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const sonarAlPresionar = (evento) => {
      if (!evento.isTrusted || !sonidosBotonesActivosRef.current) return;
      const boton = evento.target instanceof Element ? evento.target.closest("button") : null;
      if (!boton || boton.disabled || boton.dataset.sound === "off") return;
      sonarInteraccionBoton(audioChatRef.current);
    };
    document.addEventListener("click", sonarAlPresionar, true);
    return () => document.removeEventListener("click", sonarAlPresionar, true);
  }, []);

  useEffect(() => {
    sonidosBotonesActivosRef.current = sonidosBotonesActivos;
    try { localStorage.setItem("equity-line-button-sounds", sonidosBotonesActivos ? "on" : "off"); }
    catch { /* La preferencia sigue funcionando aunque el navegador bloquee el almacenamiento. */ }
  }, [sonidosBotonesActivos]);

  const cargarReconocimientoQuincenalAnterior = useCallback(async () => {
    if (!usuario) return;
    const periodo = calcularPeriodoQuincenaAnterior(obtenerFechaActualColombia());
    const periodoLabel = etiquetarPeriodoQuincenal(periodo);
    setReconocimientoQuincenalAnterior((actual) => ({ ...actual, cargando: true, error: "", periodoLabel }));
    try {
      const [respuestaVentas, respuestaConfig] = await Promise.all([
        api.get(`/ventas/resumen/asesores/periodo/mejor?fecha_desde=${periodo.desde}&fecha_hasta=${periodo.hasta}`),
        api.get("/configuracion-ventas").catch(() => null)
      ]);
      const config = respuestaConfig?.data?.data;
      const estaHabilitado = (valor) => valor !== undefined && valor !== null && ![false, 0, "0", "false", "no"].includes(typeof valor === "string" ? valor.toLowerCase() : valor);
      const esVisible = usuario?.rol === "ADMINISTRADOR" || (Boolean(config) && estaHabilitado(config.ranking_activo) && estaHabilitado(config.ranking_visible_asesores));
      setReconocimientoQuincenalAnterior({ ganadora: respuestaVentas.data?.data || null, cargando: false, error: "", periodoLabel, visible: esVisible });
    } catch (error) {
      console.error("No fue posible cargar el reconocimiento quincenal:", error);
      setReconocimientoQuincenalAnterior((actual) => ({ ...actual, cargando: false, error: "No fue posible cargar el reconocimiento." }));
    }
  }, [usuario]);

  useEffect(() => {
    if (!usuario) return undefined;
    const actualizarReconocimiento = () => { void cargarReconocimientoQuincenalAnterior(); };
    actualizarReconocimiento();
    window.addEventListener("venta-registrada", actualizarReconocimiento);
    window.addEventListener("genero-asesor-actualizado", actualizarReconocimiento);
    return () => {
      window.removeEventListener("venta-registrada", actualizarReconocimiento);
      window.removeEventListener("genero-asesor-actualizado", actualizarReconocimiento);
    };
  }, [usuario, cargarReconocimientoQuincenalAnterior]);

  useEffect(() => {
    if (!usuario?.id) return undefined;

    let activo = true;
    let inicializado = false;
    let consultando = false;
    let ultimoId = null;
    const revisarMensajes = async () => {
      if (consultando) return;
      consultando = true;
      try {
        const respuesta = await api.get("/chat/mensajes");
        const mensajes = Array.isArray(respuesta.data?.data) ? respuesta.data.data : [];
        if (!activo) return;
        if (!inicializado) {
          inicializado = true;
          ultimoId = mensajes.at(-1)?.id ?? null;
          return;
        }

        const nuevos = mensajes.filter((mensaje) => {
          if (ultimoId == null) return true;
          try { return BigInt(mensaje.id) > BigInt(ultimoId); }
          catch { return String(mensaje.id) !== String(ultimoId); }
        });
        const idMasReciente = mensajes.at(-1)?.id ?? null;
        if (idMasReciente != null) ultimoId = idMasReciente;
        const recibido = nuevos.filter((mensaje) => String(mensaje.usuario_id) !== String(usuario.id)).at(-1);
        if (recibido) {
          setNotificacionChat({ ...recibido, destinatario_id: String(usuario.id) });
          sonarNotificacionChat(audioChatRef.current);
        }
      } catch (errorChat) {
        if (activo) console.warn("No fue posible revisar mensajes nuevos del chat:", errorChat.response?.status || errorChat.message);
      } finally {
        consultando = false;
      }
    };

    void revisarMensajes();
    const intervalo = window.setInterval(() => { void revisarMensajes(); }, 5000);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [usuario?.id]);

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
    try {
      localStorage.setItem("equity-line-theme", tema);
    } catch {
      // La app sigue funcionando aunque el navegador no permita guardar preferencias.
    }
  }, [tema]);

  useEffect(() => {
    const actualizarFechaMensaje = () => {
      const hoy = obtenerFechaHoyBogota();
      setFechaMensajeDiario((actual) => actual === hoy ? actual : hoy);
    };
    const intervalo = window.setInterval(actualizarFechaMensaje, 60000);
    return () => window.clearInterval(intervalo);
  }, []);

  const inicioJornadaEnVivo = useMemo(() => {
    if (!inicioJornada || String(estado).toUpperCase().includes("SALIDA")) return null;
    return convertirFechaColombia(inicioJornada);
  }, [inicioJornada, estado]);

  const tiempoJornadaEnVivo = inicioJornadaEnVivo
    ? Math.max(0, Math.floor((relojEnVivo - inicioJornadaEnVivo.getTime()) / 1000))
    : 0;

  useEffect(() => {
    if (!inicioJornadaEnVivo) return undefined;
    const intervalo = setInterval(() => setRelojEnVivo(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, [inicioJornadaEnVivo]);

  // El mismo mensaje se muestra todo el día y cambia al llegar la medianoche de Bogotá.
  const mensaje = useMemo(
    () => obtenerMensajeMotivacionalDelDia(fechaMensajeDiario),
    [fechaMensajeDiario]
  );

  // Memorización del objeto del asesor seleccionado
  const asesorSeleccionado = useMemo(
    () => asesores.find((a) => a.id === Number(asesor)),
    [asesores, asesor]
  );

  const fotoGanadoraQuincenalAnterior = useMemo(() => {
    const asesorId = Number(reconocimientoQuincenalAnterior.ganadora?.asesor_id);
    if (!Number.isInteger(asesorId) || asesorId <= 0) return null;
    return asesores.find((item) => Number(item.id) === asesorId)?.foto_data || null;
  }, [asesores, reconocimientoQuincenalAnterior.ganadora?.asesor_id]);

  // Funciones de API
  async function cargarAsesores(silencioso = false) {
    try {
      if (!silencioso) setCargando(true);
      const [asesoresRes, fotosRes] = await Promise.all([
        api.get("/asesores"),
        api.get("/asesores/fotos").catch((error) => {
          console.warn("No fue posible cargar las fotos de asesores:", error);
          return null;
        })
      ]);
      const lista = Array.isArray(asesoresRes.data) ? asesoresRes.data : [];
      const fotos = Array.isArray(fotosRes?.data?.data) ? fotosRes.data.data : [];
      const fotosPorId = Object.fromEntries(fotos.map((foto) => [String(foto.id), foto.foto_data]));
      setAsesores(lista.map((item) => ({ ...item, foto_data: fotosPorId[String(item.id)] || null })));
    } catch (error) {
      console.error("❌ Error cargando asesores:", error);
      if (!silencioso) setAsesores([]);
    } finally {
      if (!silencioso) setCargando(false);
    }
  }

  // Cargar asesores al montar (solo si hay sesión iniciada)
  useEffect(() => {
    const actualizarAsesores = () => {
      if (localStorage.getItem("token")) void cargarAsesores(true);
    };
    window.addEventListener("foto-asesor-actualizada", actualizarAsesores);
    const cargaInicial = localStorage.getItem("token")
      ? window.setTimeout(() => { void cargarAsesores(); }, 0)
      : null;
    return () => {
      window.removeEventListener("foto-asesor-actualizada", actualizarAsesores);
      if (cargaInicial !== null) window.clearTimeout(cargaInicial);
    };
  }, []);

  const cargarEstado = useCallback(async () => {
    try {
      const { data } = await api.get(`/movimientos/estado/${asesor}`);

      if (!data || !data.estado) {
        setEstado("Disponible");
        setInicioEstado(null);
        setInicioJornada(null);
        return;
      }

      const estadoBackend = String(data.estado).trim().toUpperCase();
      setInicioEstado(convertirFechaColombia(data.inicio_estado));
      setInicioJornada(convertirFechaColombia(data.inicio_jornada));

      const mapaEstados = {
        TRABAJANDO: "🟢 Trabajando",
        BREAK: "☕ Break",
        ALMUERZO: "🍽 Almuerzo",
        BANO: "🚻 Baño",
        BAÑO: "🚻 Baño",
        CAPACITACION: "📚 Capacitación",
        CAPACITACIÓN: "📚 Capacitación",
        REUNION: "👥 Reunión",
        REUNIÓN: "👥 Reunión",
        SALIDA: "🔴 Salida"
      };

      setEstado(mapaEstados[estadoBackend] || "Disponible");
    } catch (error) {
      console.error("Error cargando estado:", error);
      setEstado("Disponible");
      setInicioEstado(null);
      setInicioJornada(null);
    }
  }, [asesor]);

  const cargarResumen = useCallback(async () => {
    try {
      const respuesta = await api.get(`/movimientos/resumen/${asesor}`);
      const resumenRecibido = respuesta.data.data || null;

      setResumen(resumenRecibido);

      if (resumenRecibido?.jornada?.inicio_estado) {
        setInicioEstado(convertirFechaColombia(resumenRecibido.jornada.inicio_estado));
      }

      if (resumenRecibido?.jornada?.inicio_jornada) {
        setInicioJornada(convertirFechaColombia(resumenRecibido.jornada.inicio_jornada));
      }
    } catch (error) {
      console.error("Error cargando resumen:", error);
      setResumen(null);
      setInicioEstado(null);
      setInicioJornada(null);
    }
  }, [asesor]);

  const cambiarAsesor = useCallback((nuevoAsesor) => {
    setAsesor(nuevoAsesor);
    if (!nuevoAsesor) {
      setEstado("Disponible");
      setInicioEstado(null);
      setInicioJornada(null);
      setResumen(null);
    }
  }, []);

  // Actualizar estado al cambiar el asesor seleccionado.
  useEffect(() => {
    if (!asesor) return;
    (async () => {
      await cargarEstado();
      await cargarResumen();
    })();
  }, [asesor, cargarEstado, cargarResumen]);

  function irASeccion(id) {
    const desplazarse = () => {
      const elemento = document.getElementById(id);
      if (!elemento) return;
      const movimientoReducido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      elemento.scrollIntoView({ behavior: movimientoReducido ? "auto" : "smooth", block: "start" });
    };

    if (vista !== "principal") {
      setVista("principal");
      window.setTimeout(desplazarse, 80);
      return;
    }
    desplazarse();
  }

  // --- COMPROBACIONES DE AUTENTICACIÓN (Renderizado condicional) ---
  if (!localStorage.getItem("token")) {
    return <Login />;
  }

  const usuarioGuardado = (() => {
    try {
      const guardado = localStorage.getItem("usuario");
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  })();

  const debeCambiarPassword =
    usuario?.debe_cambiar_password ??
    usuarioGuardado?.debe_cambiar_password ??
    false;

  if (debeCambiarPassword) {
    return <CambiarPassword />;
  }

  if (cargando) {
    return (
      <h2 style={{ textAlign: "center", marginTop: "80px" }}>
        Cargando asesores...
      </h2>
    );
  }

  // Interfaz de usuario
  return (
    <div className="container app-shell" data-theme={tema}>
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <LogoScoreAnimado className="sidebar-logo" alt="Equity Line" />
          <div className="sidebar-brand-copy"><strong>EQUITY LINE</strong><span>Professional Services</span></div>
        </div>
        <div className="sidebar-version">SISTEMA DE CONTROL</div>
        <div className="sidebar-user"><span>BIENVENIDO</span><strong>{usuario?.usuario || "Usuario"}</strong><small>{usuario?.rol || "ASESOR"}</small></div>
        <nav className="sidebar-nav" aria-label="Navegación principal">
          <button className={vista === "principal" ? "active" : ""} onClick={() => setVista("principal")}>⌂ <span>Inicio</span></button>
          <button className={vista === "historico" ? "active" : ""} onClick={() => setVista("historico")}>▣ <span>Histórico</span></button>
          {usuario?.rol === "ADMINISTRADOR" && <button className={vista === "usuarios" ? "active" : ""} onClick={() => setVista("usuarios")}>♙ <span>Usuarios</span></button>}
          {usuario?.rol === "ADMINISTRADOR" && <button className={vista === "validar-ventas" ? "active" : ""} onClick={() => setVista("validar-ventas")}>✓ <span>Validar ventas</span></button>}
          {usuario && <button className={vista === "control" ? "active" : ""} onClick={() => setVista("control")}>◈ <span>Centro ejecutivo</span></button>}
          {usuario && <button className={vista === "registros-diarios" ? "active" : ""} onClick={() => setVista("registros-diarios")}>▤ <span>Registro diario</span></button>}
          {usuario && <button className={vista === "chat-equipo" ? "active" : ""} onClick={() => setVista("chat-equipo")}>💬 <span>Chat del equipo</span></button>}
        </nav>
        <div className="sidebar-footer">Equity Line<br /><small>Productividad y bienestar</small></div>
      </aside>
      <main className="app-main">
        <div className="card">
        <Header
          tema={tema}
          onCambiarTema={() => setTema((actual) => actual === "dark" ? "light" : "dark")}
          sonidosActivados={sonidosBotonesActivos}
          onCambiarSonido={() => setSonidosBotonesActivos((actual) => !actual)}
        />
        {notificacionChat && String(notificacionChat.destinatario_id) === String(usuario?.id) && <div className="app-chat-notification" role="status" aria-live="polite">
          <span className="app-chat-notification__icon" aria-hidden="true"><EliAvatar mood="aviso" /></span>
          <div className="app-chat-notification__copy">
            <strong>Eli te avisa · nuevo mensaje de {asesores.find((item) => String(item.id) === String(notificacionChat.asesor_id))?.nombre || notificacionChat.remitente_nombre || "el equipo"}</strong>
            <span>{notificacionChat.mensaje || `📎 ${notificacionChat.adjunto_nombre || "Documento adjunto"}`}</span>
          </div>
          <button type="button" className="app-chat-notification__open" onClick={() => { setVista("chat-equipo"); setNotificacionChat(null); }}>Abrir chat</button>
          <button type="button" className="app-chat-notification__close" onClick={() => setNotificacionChat(null)} aria-label="Cerrar aviso">×</button>
        </div>}
        <ReconocimientoGlobal asesores={asesores} />

        <div className="app-mobile-nav" style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
          <button
            onClick={() => setVista("principal")}
            style={{
              flex: 1,
              padding: "12px",
              border: "none",
              borderRadius: "8px",
              fontWeight: "bold",
              cursor: "pointer",
              background: vista === "principal" ? "#0d6efd" : "#e9ecef",
              color: vista === "principal" ? "#fff" : "#333"
            }}
          >
            🏠 Principal
          </button>

          <button
            onClick={() => setVista("historico")}
            style={{
              flex: 1,
              padding: "12px",
              border: "none",
              borderRadius: "8px",
              fontWeight: "bold",
              cursor: "pointer",
              background: vista === "historico" ? "#0d6efd" : "#e9ecef",
              color: vista === "historico" ? "#fff" : "#333"
            }}
          >
            📊 Histórico
          </button>
          {usuario?.rol === "ADMINISTRADOR" && <button
            onClick={() => setVista("usuarios")}
            style={{
              flex: 1,
              padding: "12px",
              border: "none",
              borderRadius: "8px",
              fontWeight: "bold",
              cursor: "pointer",
              background: vista === "usuarios" ? "#0d6efd" : "#e9ecef",
              color: vista === "usuarios" ? "#fff" : "#333"
            }}
          >
            👥 Usuarios
          </button>}
          {usuario && <button
            onClick={() => setVista("control")}
            style={{
              flex: 1,
              padding: "12px",
              border: "none",
              borderRadius: "8px",
              fontWeight: "bold",
              cursor: "pointer",
              background: vista === "control" ? "#6f42c1" : "#f1eafa",
              color: vista === "control" ? "#fff" : "#4f2b91"
            }}
          >
            🎯 Centro ejecutivo
          </button>}
          {usuario && <button
            onClick={() => setVista("registros-diarios")}
            style={{ flex: 1, padding: "12px", border: "none", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", background: vista === "registros-diarios" ? "#0a4f87" : "#eaf5fb", color: vista === "registros-diarios" ? "#fff" : "#0a4f87" }}
          >
            📋 Registro diario
          </button>}
          {usuario?.rol === "ADMINISTRADOR" && <button
            onClick={() => setVista("validar-ventas")}
            style={{
              flex: 1,
              padding: "12px",
              border: "none",
              borderRadius: "8px",
              fontWeight: "bold",
              cursor: "pointer",
              background: vista === "validar-ventas" ? "#245b3a" : "#e8f7ee",
              color: vista === "validar-ventas" ? "#fff" : "#245b3a"
            }}
          >
            ✅ Validar ventas
          </button>}
        </div>

        {vista === "auditoria" && usuario?.rol === "ADMINISTRADOR" ? (
          <AuditoriaAdministrativa />
        ) : vista === "historico" ? (
          <HistoricoDashboard />
        ) : vista === "usuarios" ? (
          <Usuarios />
        ) : vista === "control" ? (
          <section style={{ maxWidth: 1180, margin: "0 auto", padding: "4px 0 24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
              <div>
                <h2 style={{ margin: 0, color: "#4f2b91" }}>🎯 Centro de Control Ejecutivo</h2>
                <p style={{ margin: "4px 0 0", color: "#66756b" }}>Vista independiente para indicadores, metas y productividad.</p>
              </div>
              <button type="button" onClick={() => setVista("principal")} style={{ padding: "9px 13px", border: 0, borderRadius: 8, background: "#e9ecef", color: "#333", fontWeight: 700, cursor: "pointer" }}>← Volver a la app</button>
            </div>
            <PanelControlAdmin />
          </section>
        ) : vista === "registros-diarios" ? (
          <RegistrosDiarios asesores={asesores} asesorActual={asesorSeleccionado} esAdministrador={usuario?.rol === "ADMINISTRADOR"} />
        ) : vista === "chat-equipo" ? (
          <ChatEquipo asesores={asesores} />
        ) : vista === "validar-ventas" && usuario?.rol === "ADMINISTRADOR" ? (
          <section style={{ maxWidth: 1280, margin: "0 auto", padding: "4px 0 24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
              <div>
                <h2 style={{ margin: 0, color: "#245b3a" }}>✅ Validación administrativa de ventas</h2>
                <p style={{ margin: "4px 0 0", color: "#66756b" }}>Corrige asesor, valor y recaudo conservando la auditoría.</p>
              </div>
              <button type="button" onClick={() => setVista("principal")} style={{ padding: "9px 13px", border: 0, borderRadius: 8, background: "#e9ecef", color: "#333", fontWeight: 700, cursor: "pointer" }}>← Volver a la app</button>
            </div>
            <ValidarVentas />
          </section>
        ) : (
          <>
            <section className="welcome-panel" aria-label="Resumen principal">
              <div>
                <span className="eyebrow">INICIO</span>
                <h2>Bienvenido al CRM Equity Line</h2>
                <p>Administra registros, productividad y ventas desde un solo lugar.</p>
              </div>
              <div className="welcome-badge">{usuario?.rol || "ASESOR"}</div>
            </section>

            <section className="kpi-grid" aria-label="Indicadores de hoy">
              <article className="kpi-card kpi-user">
                <div className="kpi-icon">◉</div>
                <div><span>ASESOR ACTIVO</span><strong>{asesorSeleccionado?.nombre || "Selecciona un asesor"}</strong><small className={`status-pill status-pill--${claseEstado(estado)}`}><span aria-hidden="true">{iconoEstado(estado)}</span>{nombreEstado(estado)}</small></div>
              </article>
              <article className="kpi-card kpi-blue">
                <div className="kpi-icon">▣</div>
                <div><span>REGISTROS HOY</span><strong>{resumen?.movimientos?.length || 0}</strong><small>Movimientos registrados</small></div>
              </article>
              <article className="kpi-card kpi-cyan">
                <div className="kpi-icon">$</div>
                <div><span>VENTAS HOY</span><strong>{resumen?.ventas?.length || 0}</strong><small>Ventas registradas</small></div>
              </article>
            </section>

            <PanelMiDia
              asesorNombre={asesorSeleccionado?.nombre}
              estado={estado}
              resumen={resumen}
              tiempoJornada={tiempoJornadaEnVivo}
            />

            <section className="dashboard-top-cards" aria-label="Estado de jornada">
              <article className="person-card">
                <div className={`person-avatar${asesorSeleccionado?.foto_data ? " person-avatar--photo" : ""}`} aria-hidden="true">
                  {asesorSeleccionado?.foto_data ? <img className="person-avatar__photo" src={asesorSeleccionado.foto_data} alt="" /> : (
                    <svg viewBox="0 0 24 24" focusable="false">
                      <path fill="currentColor" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4Z" />
                    </svg>
                  )}
                </div>
                <div className="person-card-content">
                  <div className="person-card-label">Asesores</div>
                  <AdvisorSelect asesores={asesores} asesor={asesor} setAsesor={cambiarAsesor} />
                  {asesorSeleccionado?.nombre && <div className="advisor-current-name">{asesorSeleccionado.nombre}</div>}
                  <small><span className="advisor-online-dot" aria-hidden="true">●</span>En línea</small>
                </div>
              </article>
              <article className={`current-status-card current-status-card--${claseEstado(estado)}`} aria-live="polite">
                <div className="status-play" aria-hidden="true">{iconoEstado(estado)}</div>
                <div><span>Estado actual</span><strong>{nombreEstado(estado)}</strong><small className="current-status-detail">Estado de jornada actualizado</small></div>
              </article>
              <article className="time-card">
                <div className="time-icon">◷</div>
                <div><span>Tiempo trabajado</span><strong>{formatearDuracion(tiempoJornadaEnVivo)}</strong><small>El tiempo de jornada aparece en el contador.</small></div>
              </article>
            </section>

            <div className="dashboard-workspace">
              <section className="dashboard-primary" id="registro-movimiento">
                <div className="section-heading"><h2>Registra tu movimiento</h2><span>Selecciona una acción</span></div>
                <Buttons
                  asesor={asesor}
                  estado={estado}
                  inicioJornada={inicioJornada}
                  movimientos={resumen?.movimientos || []}
                  setEstado={setEstado}
                  onMovimientoRegistrado={async () => {
                    await cargarEstado();
                    await cargarResumen();
                  }}
                />
                <RegistrarVenta
                  asesor={asesor}
                  asesorNombre={asesorSeleccionado?.nombre}
                  onVentaRegistrada={async () => {}}
                />
                <BreakTimer estado={estado} inicioEstado={inicioEstado} />
              </section>

              <aside className="dashboard-secondary">
                <ResumenJornada resumen={resumen} asesor={asesorSeleccionado} />
                <MessageCard mensaje={mensaje} />
                <LogrosRecientes asesores={asesores} />
                {reconocimientoQuincenalAnterior.visible && <ReconocimientoQuincenal id="reconocimiento-quincenal-inicio" reconocimiento={reconocimientoQuincenalAnterior} fotoGanadora={fotoGanadoraQuincenalAnterior} />}
              </aside>
            </div>

            <section className="sales-dashboard-section" id="ventas-dia" aria-label="Ventas y ranking">
              <VentasDashboard
                esAdministrador={usuario?.rol === "ADMINISTRADOR"}
                movimientos={resumen?.movimientos || []}
                asesorSeleccionadoId={asesor}
                asesorSeleccionadoNombre={asesorSeleccionado?.nombre || ""}
                reconocimientoQuincenalAnterior={reconocimientoQuincenalAnterior}
                fotoGanadoraQuincenalAnterior={fotoGanadoraQuincenalAnterior}
                onRefrescarGanadoraQuincenaAnterior={cargarReconocimientoQuincenalAnterior}
              />
            </section>

            <div className="below-dashboard">
              <Dashboard />
              {usuario?.rol === "ADMINISTRADOR" && <ConfiguracionHorarios />}
            </div>
            <Footer />
          </>
        )}
      </div>
      </main>
      {reconocimientoQuincenalAnterior.visible && <button
        type="button"
        className="recognition-fab"
        onClick={() => irASeccion("reconocimiento-quincenal-inicio")}
        aria-label={`Ir al reconocimiento: ${obtenerEtiquetaMejorAsesor(reconocimientoQuincenalAnterior.ganadora?.genero)}`}
        title={`Ver el reconocimiento: ${obtenerEtiquetaMejorAsesor(reconocimientoQuincenalAnterior.ganadora?.genero)}`}
      >
        <span className="recognition-fab__icon" aria-hidden="true">🏆</span>
        <span className="recognition-fab__label">{obtenerEtiquetaMejorAsesor(reconocimientoQuincenalAnterior.ganadora?.genero)}</span>
      </button>}
      <Suspense fallback={null}>
        <AsistenteFlotante key={usuario?.id ?? usuario?.usuario ?? "equity-session"} usuario={usuario} />
      </Suspense>
    </div>
  );
}

export default App;
