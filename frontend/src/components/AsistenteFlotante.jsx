import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import EliAvatar from "./EliAvatar";
import { escucharNotificacionesEli } from "../utils/notificarEli";
import "./AsistenteFlotante.css";

const MAX_CARACTERES_ENTRADA = 500;
const MAX_CARACTERES_GUARDADO = 1200;
const MAX_MENSAJES = 40;
const TIPOS_NOTIFICACION = new Set(["aviso", "alerta", "apoyo", "felicitacion", "celebracion", "atenta", "feliz"]);

function leerMensajes(clave) {
  try {
    const guardados = JSON.parse(window.localStorage.getItem(clave) || "[]");
    if (!Array.isArray(guardados)) return [];
    return guardados
      .filter((mensaje) => mensaje && ["usuario", "asistente"].includes(mensaje.tipo) && typeof mensaje.texto === "string")
      .map((mensaje) => ({
        id: String(mensaje.id || ""),
        tipo: mensaje.tipo,
        texto: mensaje.texto.slice(0, MAX_CARACTERES_GUARDADO),
        fecha: String(mensaje.fecha || "")
      }))
      .slice(-MAX_MENSAJES);
  } catch {
    return [];
  }
}

function crearId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatearHora(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Bogota"
  }).format(fecha);
}

export default function AsistenteFlotante({ usuario, mostrarReconocimiento = false, etiquetaReconocimiento = "Mejor asesor/a", onAbrirReconocimiento }) {
  const identificador = String(usuario?.id ?? usuario?.usuario ?? "sesion");
  const claveAlmacenamiento = `equity-line-asistente-v1:${identificador}`;
  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState("");
  const [mensajes, setMensajes] = useState(() => leerMensajes(claveAlmacenamiento));
  const [estadoIA, setEstadoIA] = useState("cargando");
  const [cargandoIA, setCargandoIA] = useState(false);
  const [errorIA, setErrorIA] = useState("");
  const [avisosEli, setAvisosEli] = useState([]);
  const listaMensajes = useRef(null);
  const entradaMensaje = useRef(null);
  const temporizadoresAvisos = useRef(new Map());

  useEffect(() => {
    try {
      window.localStorage.setItem(claveAlmacenamiento, JSON.stringify(mensajes));
    } catch {
      // El chat sigue utilizable mientras la pestaña permanezca abierta.
    }
  }, [claveAlmacenamiento, mensajes]);

  useEffect(() => {
    let vigente = true;
    api.get("/eli/status")
      .then((respuesta) => {
        if (vigente) setEstadoIA(respuesta.data?.data?.configurada ? "lista" : "pendiente");
      })
      .catch(() => {
        if (vigente) setEstadoIA("error");
      });
    return () => { vigente = false; };
  }, []);

  useEffect(() => {
    if (abierto && listaMensajes.current) {
      listaMensajes.current.scrollTop = listaMensajes.current.scrollHeight;
    }
  }, [abierto, mensajes, cargandoIA]);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrarConEscape = (evento) => {
      if (evento.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", cerrarConEscape);
    return () => window.removeEventListener("keydown", cerrarConEscape);
  }, [abierto]);

  useEffect(() => {
    const temporizadores = temporizadoresAvisos.current;
    const recibirAviso = (aviso) => {
      if (!aviso || typeof aviso.mensaje !== "string" || !aviso.mensaje.trim()) return;
      const id = String(aviso.id || crearId());
      const tipo = TIPOS_NOTIFICACION.has(aviso.tipo) ? aviso.tipo : "aviso";
      const nuevoAviso = {
        id,
        tipo,
        titulo: String(aviso.titulo || "Eli te avisa").slice(0, 90),
        mensaje: aviso.mensaje.slice(0, 240)
      };

      setAvisosEli((actuales) => [...actuales, nuevoAviso].slice(-3));
      const duracion = Math.max(2500, Math.min(Number(aviso.duracion) || 6500, 15000));
      const temporizador = window.setTimeout(() => cerrarAviso(id), duracion);
      temporizadoresAvisos.current.set(id, temporizador);
    };

    const dejarDeEscuchar = escucharNotificacionesEli(recibirAviso);
    return () => {
      dejarDeEscuchar();
      temporizadores.forEach((temporizador) => window.clearTimeout(temporizador));
      temporizadores.clear();
    };
  }, []);

  function cerrarAviso(id) {
    const temporizador = temporizadoresAvisos.current.get(id);
    if (temporizador) window.clearTimeout(temporizador);
    temporizadoresAvisos.current.delete(id);
    setAvisosEli((actuales) => actuales.filter((aviso) => aviso.id !== id));
  }

  async function enviarMensaje(evento) {
    evento.preventDefault();
    const texto = borrador.trim();
    if (!texto || cargandoIA || estadoIA !== "lista") return;

    const fecha = new Date().toISOString();
    const historial = mensajes
      .filter((mensaje) => mensaje.tipo === "usuario" || (mensaje.tipo === "asistente" && !mensaje.texto.startsWith("Mensaje de prueba guardado solo en este navegador.")))
      .slice(-7)
      .map((mensaje) => ({ role: mensaje.tipo === "usuario" ? "user" : "assistant", content: mensaje.texto }));
    const mensajeUsuario = { id: crearId(), tipo: "usuario", texto, fecha };
    setMensajes((actuales) => [...actuales, mensajeUsuario].slice(-MAX_MENSAJES));
    setBorrador("");
    setErrorIA("");
    setCargandoIA(true);
    try {
      const respuesta = await api.post("/eli/chat", {
        messages: [...historial, { role: "user", content: texto }]
      });
      const textoRespuesta = String(respuesta.data?.data?.respuesta || "").trim();
      if (!textoRespuesta) throw new Error("Eli no recibió una respuesta válida.");
      setMensajes((actuales) => [
        ...actuales,
        { id: crearId(), tipo: "asistente", texto: textoRespuesta.slice(0, MAX_CARACTERES_GUARDADO), fecha: new Date().toISOString() }
      ].slice(-MAX_MENSAJES));
    } catch (error) {
      setErrorIA(error.response?.data?.mensaje || error.message || "No fue posible conectar con Eli. Inténtalo nuevamente.");
    } finally {
      setCargandoIA(false);
      window.requestAnimationFrame(() => entradaMensaje.current?.focus());
    }
  }

  function limpiarConversacion() {
    setMensajes([]);
    setBorrador("");
    entradaMensaje.current?.focus();
  }

  return (
    <div className="equity-chat-widget">
      {avisosEli.length > 0 && (
        <div className="equity-eli-notifications" aria-live="polite" aria-relevant="additions text">
          {avisosEli.map((aviso) => (
            <article className={`equity-eli-notification equity-eli-notification--${aviso.tipo}`} role="status" key={aviso.id}>
              <EliAvatar className="equity-eli-notification__avatar" mood={aviso.tipo} />
              <div className="equity-eli-notification__copy">
                <small>Eli te informa</small>
                <strong>{aviso.titulo}</strong>
                <p>{aviso.mensaje}</p>
              </div>
              <button type="button" onClick={() => cerrarAviso(aviso.id)} aria-label="Cerrar aviso de Eli">×</button>
            </article>
          ))}
        </div>
      )}

      {abierto && (
        <section id="equity-chat-panel" className="equity-chat-panel equity-chat-panel--eli" role="dialog" aria-labelledby="equity-chat-title" aria-describedby="equity-chat-disclaimer">
          <header className="equity-chat-header">
            <span className="equity-chat-mascot"><EliAvatar mood="atenta" /></span>
            <div className="equity-chat-header-copy">
              <strong id="equity-chat-title">Eli <span>•</span> Equity Line</strong>
              <small>Tu guía digital</small>
            </div>
            <span className={`equity-chat-status${estadoIA === "lista" ? " equity-chat-status--ready" : ""}`}>
              {estadoIA === "lista" ? "IA gratuita" : estadoIA === "cargando" ? "Conectando…" : "Sin conexión"}
            </span>
            <button
              type="button"
              className="equity-chat-icon-button"
              onClick={limpiarConversacion}
              disabled={mensajes.length === 0 || cargandoIA}
              aria-label="Borrar historial local"
              title="Borrar historial local"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 12H6.8L6 7m4 3v6m4-6v6" /></svg>
            </button>
            <button
              type="button"
              className="equity-chat-icon-button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar chat"
              title="Cerrar chat"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </header>

          <div className="equity-chat-disclaimer" id="equity-chat-disclaimer" role="note">
            <span aria-hidden="true">ⓘ</span>
            <p>Prueba gratuita con límite diario. Tus mensajes se envían a Cloudflare Workers AI para responder; no incluyas datos personales de clientes ni información sensible. Verifica la información importante antes de usarla.</p>
          </div>

          <div className="equity-chat-messages" ref={listaMensajes} role="log" aria-live="polite" aria-label="Conversación local con Eli">
            {mensajes.length === 0 ? (
              <div className="equity-chat-welcome">
                <span className="equity-chat-welcome-mascot"><EliAvatar mood="feliz" /></span>
                <strong>¡Hola{usuario?.usuario ? `, ${usuario.usuario}` : ""}! Soy Eli.</strong>
                <p>{estadoIA === "lista" ? "Pregúntame sobre educación crediticia, disputas responsables o formas de apoyar al equipo." : "La conexión gratuita de Eli se está preparando. Vuelve a intentarlo en un momento."}</p>
              </div>
            ) : mensajes.map((mensaje) => (
              <article className={`equity-chat-message equity-chat-message--${mensaje.tipo}`} key={mensaje.id}>
                {mensaje.tipo === "asistente" && <span className="equity-chat-message-avatar"><EliAvatar mood="apoyo" /></span>}
                <div className="equity-chat-bubble">
                  {mensaje.tipo === "asistente" && <small>Eli · Equity Line</small>}
                  <p dir="auto">{mensaje.texto}</p>
                  <time dateTime={mensaje.fecha}>{formatearHora(mensaje.fecha)}</time>
                </div>
              </article>
            ))}
            {cargandoIA && <div className="equity-chat-thinking" role="status"><EliAvatar mood="atenta" /><span>Eli está preparando una respuesta…</span></div>}
          </div>
          {errorIA && <div className="equity-chat-error" role="alert">{errorIA}</div>}

          <form className="equity-chat-compose" onSubmit={enviarMensaje}>
            <label className="equity-chat-sr-only" htmlFor="equity-chat-input">Escribe una pregunta para Eli</label>
            <textarea
              ref={entradaMensaje}
              id="equity-chat-input"
              value={borrador}
              onChange={(evento) => setBorrador(evento.target.value.slice(0, MAX_CARACTERES_ENTRADA))}
              onKeyDown={(evento) => {
                if (evento.key === "Enter" && !evento.shiftKey) {
                  evento.preventDefault();
                  evento.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={MAX_CARACTERES_ENTRADA}
              rows={1}
              placeholder={estadoIA === "lista" ? "Escribe tu pregunta para Eli…" : "La conexión se está preparando…"}
              disabled={estadoIA !== "lista" || cargandoIA}
              aria-describedby="equity-chat-character-count"
            />
            <button type="submit" disabled={!borrador.trim() || cargandoIA || estadoIA !== "lista"} aria-label="Enviar mensaje a Eli" title="Enviar mensaje a Eli">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7.2 18-3.9-7.9L2 9.2 21 3Z" /><path d="M9.9 13.1 21 3" /></svg>
            </button>
            <small className="equity-chat-character-count" id="equity-chat-character-count">{borrador.length}/{MAX_CARACTERES_ENTRADA} · Enter para enviar</small>
          </form>
        </section>
      )}

      <div className="equity-chat-launcher-cluster">
        <button
          type="button"
          className={`equity-chat-launcher${abierto ? " is-open" : ""}`}
          onClick={() => setAbierto((actual) => !actual)}
          aria-expanded={abierto}
          aria-controls="equity-chat-panel"
          aria-label={abierto ? "Cerrar chat de Eli" : "Abrir chat de Eli"}
          title={abierto ? "Cerrar chat de Eli" : "Abrir chat de Eli"}
        >
          <span className="equity-chat-launcher-hologram" aria-hidden="true" />
          <img
            className={`equity-chat-launcher-image${abierto ? " is-open" : ""}`}
            src="/assets/equity_asistente_fullbody_transparent.png"
            alt=""
            draggable="false"
            decoding="async"
          />
        </button>
        {mostrarReconocimiento && (
          <button
            type="button"
            className="equity-chat-recognition-pin"
            onClick={onAbrirReconocimiento}
            aria-label={`Ver ${etiquetaReconocimiento} de la quincena anterior`}
            title={`Ver ${etiquetaReconocimiento} de la quincena anterior`}
            data-label={etiquetaReconocimiento}
          >
            <span aria-hidden="true">🏆</span>
          </button>
        )}
      </div>
    </div>
  );
}
