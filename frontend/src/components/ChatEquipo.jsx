import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

const MAX_CARACTERES = 1000;
const INTERVALO_ACTUALIZACION_MS = 5000;

function formatearFechaHora(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Bogota"
  }).format(fecha);
}

function obtenerIniciales(nombre) {
  const partes = String(nombre || "").trim().split(/\s+/).filter(Boolean);
  return partes.slice(0, 2).map((parte) => parte.charAt(0)).join("").toLocaleUpperCase("es-CO") || "A";
}

export default function ChatEquipo({ asesores = [] }) {
  const { usuario } = useAuth();
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const contenedorMensajes = useRef(null);
  const seguirAlFinal = useRef(true);
  const asesoresPorId = useMemo(
    () => new Map(asesores.map((asesor) => [String(asesor.id), asesor])),
    [asesores]
  );

  const cargarMensajes = useCallback(async ({ silencioso = false } = {}) => {
    try {
      const respuesta = await api.get("/chat/mensajes");
      const lista = Array.isArray(respuesta.data?.data) ? respuesta.data.data : [];
      setMensajes((actuales) => {
        const sinCambios = actuales.length === lista.length
          && actuales.every((mensaje, indice) => String(mensaje.id) === String(lista[indice]?.id));
        return sinCambios ? actuales : lista;
      });
      setError("");
    } catch (errorCarga) {
      if (!silencioso) {
        setError(errorCarga.response?.data?.mensaje || "No fue posible cargar el chat. Intenta nuevamente.");
      }
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => {
    const cargaInicial = window.setTimeout(() => { void cargarMensajes(); }, 0);
    const intervalo = window.setInterval(
      () => cargarMensajes({ silencioso: true }),
      INTERVALO_ACTUALIZACION_MS
    );
    return () => {
      window.clearTimeout(cargaInicial);
      window.clearInterval(intervalo);
    };
  }, [cargarMensajes]);

  useEffect(() => {
    const contenedor = contenedorMensajes.current;
    if (contenedor && seguirAlFinal.current) {
      contenedor.scrollTop = contenedor.scrollHeight;
    }
  }, [mensajes]);

  function actualizarSeguimiento() {
    const contenedor = contenedorMensajes.current;
    if (!contenedor) return;
    seguirAlFinal.current = contenedor.scrollHeight - contenedor.scrollTop - contenedor.clientHeight < 90;
  }

  async function enviarMensaje(evento) {
    evento.preventDefault();
    const mensaje = texto.trim();
    if (!mensaje || enviando) return;

    setEnviando(true);
    setError("");
    try {
      const respuesta = await api.post("/chat/mensajes", { mensaje });
      const creado = respuesta.data?.data;
      setTexto("");
      seguirAlFinal.current = true;
      if (creado) {
        setMensajes((actuales) => {
          if (actuales.some((item) => String(item.id) === String(creado.id))) return actuales;
          return [...actuales, creado].slice(-100);
        });
      } else {
        await cargarMensajes({ silencioso: true });
      }
    } catch (errorEnvio) {
      setError(errorEnvio.response?.data?.mensaje || "No fue posible enviar el mensaje. Intenta nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  function enviarConEnter(evento) {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      evento.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <section className="team-chat" aria-label="Chat general del equipo">
      <header className="team-chat__header">
        <div>
          <span className="team-chat__eyebrow">COMUNICACIÓN INTERNA</span>
          <h2>💬 Chat del equipo</h2>
          <p>Un espacio general para conversar entre asesores y administración.</p>
        </div>
        <span className="team-chat__status"><span aria-hidden="true" /> Grupo general</span>
      </header>

      <div className="team-chat__panel">
        <div className="team-chat__notice">
          <span aria-hidden="true">🌐</span>
          <span>Todos los mensajes son visibles para el equipo. Se actualiza automáticamente.</span>
        </div>

        <div
          className="team-chat__messages"
          ref={contenedorMensajes}
          onScroll={actualizarSeguimiento}
          aria-label="Mensajes del grupo general"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {cargando ? (
            <p className="team-chat__placeholder">Cargando la conversación…</p>
          ) : mensajes.length === 0 ? (
            <div className="team-chat__empty">
              <span aria-hidden="true">👋</span>
              <strong>¡Inicia la conversación!</strong>
              <p>Comparte una idea, un logro o un mensaje de ánimo con todo el equipo.</p>
            </div>
          ) : mensajes.map((mensaje) => {
            const esPropio = String(mensaje.usuario_id) === String(usuario?.id);
            const asesor = mensaje.asesor_id == null
              ? null
              : asesoresPorId.get(String(mensaje.asesor_id));
            const nombre = asesor?.nombre || mensaje.remitente_nombre || (esPropio ? "Tú" : "Equipo");
            const fotoAsesor = asesor?.foto_data || null;
            const esAdministrador = String(mensaje.remitente_rol || "").toUpperCase() === "ADMINISTRADOR";
            return (
              <article
                className={`team-chat__message${esPropio ? " team-chat__message--own" : ""}`}
                key={mensaje.id}
              >
                <span className="team-chat__avatar" aria-hidden="true">
                  <span className="team-chat__avatar-initials">{obtenerIniciales(nombre)}</span>
                  {fotoAsesor && (
                    <img
                      className="team-chat__avatar-photo"
                      src={fotoAsesor}
                      alt=""
                      onError={(evento) => { evento.currentTarget.style.display = "none"; }}
                    />
                  )}
                </span>
                <div className="team-chat__bubble">
                  <div className="team-chat__meta">
                    <strong>{nombre}</strong>
                    {esPropio && <span className="team-chat__self">Tú</span>}
                    {esAdministrador && <span className="team-chat__role">Administración</span>}
                    <time dateTime={mensaje.fecha_hora}>{formatearFechaHora(mensaje.fecha_hora)}</time>
                  </div>
                  <p>{mensaje.mensaje}</p>
                </div>
              </article>
            );
          })}
        </div>

        {error && (
          <div className="team-chat__error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => { setCargando(true); void cargarMensajes(); }}>Reintentar</button>
          </div>
        )}

        <form className="team-chat__form" onSubmit={enviarMensaje}>
          <label className="team-chat__sr-only" htmlFor="team-chat-message">Escribe un mensaje para el equipo</label>
          <textarea
            id="team-chat-message"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value.slice(0, MAX_CARACTERES))}
            onKeyDown={enviarConEnter}
            maxLength={MAX_CARACTERES}
            rows={2}
            placeholder="Escribe un mensaje para todo el equipo…"
            disabled={enviando}
          />
          <div className="team-chat__form-footer">
            <small>Enter para enviar · Shift+Enter para nueva línea · {texto.length}/{MAX_CARACTERES}</small>
            <button type="submit" disabled={!texto.trim() || enviando}>
              {enviando ? "Enviando…" : "Enviar mensaje"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
