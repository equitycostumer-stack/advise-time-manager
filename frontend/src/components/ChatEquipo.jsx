import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import ReconocimientoGlobal from "./ReconocimientoToast";

const MAX_CARACTERES = 1000;
const MAX_TAMANO_ADJUNTO = 5 * 1024 * 1024;
const INTERVALO_ACTUALIZACION_MS = 5000;
const EXTENSIONES_DOCUMENTO = new Set(["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "ppt", "pptx", "odt", "ods", "rtf"]);
const ACEPTAR_DOCUMENTOS = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.ppt,.pptx,.odt,.ods,.rtf";
const EMOJIS_CHAT = ["😀", "😃", "😊", "😉", "😍", "🥰", "😂", "🤣", "😅", "🤗", "😎", "🥳", "🙏", "👏", "🙌", "💪", "🔥", "✨", "⭐", "🌟", "🏆", "💚", "❤️", "💰", "💵", "📞", "🤝", "✅", "🎉", "🚀", "🌈", "💯"];

function limitarTexto(texto) {
  const limitado = String(texto || "").slice(0, MAX_CARACTERES);
  const ultimoCodigo = limitado.charCodeAt(limitado.length - 1);
  return ultimoCodigo >= 0xd800 && ultimoCodigo <= 0xdbff ? limitado.slice(0, -1) : limitado;
}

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

function formatearTamano(bytes) {
  const cantidad = Number(bytes || 0);
  if (cantidad < 1024) return `${cantidad} B`;
  if (cantidad < 1024 * 1024) return `${(cantidad / 1024).toFixed(0)} KB`;
  return `${(cantidad / (1024 * 1024)).toFixed(1)} MB`;
}

function obtenerIniciales(nombre) {
  const partes = String(nombre || "").trim().split(/\s+/).filter(Boolean);
  return partes.slice(0, 2).map((parte) => parte.charAt(0)).join("").toLocaleUpperCase("es-CO") || "A";
}

function renderizarTextoConEnlaces(texto) {
  const partes = String(texto || "").split(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi);
  return partes.map((parte, indice) => {
    if (!/^(https?:\/\/|www\.)/i.test(parte)) {
      return <Fragment key={`texto-${indice}`}>{parte}</Fragment>;
    }

    const puntuacion = parte.match(/[),.!?;:]+$/)?.[0] || "";
    const enlace = puntuacion ? parte.slice(0, -puntuacion.length) : parte;
    const href = enlace.toLowerCase().startsWith("www.") ? `https://${enlace}` : enlace;
    try {
      const url = new URL(href);
      if (!["http:", "https:"].includes(url.protocol)) {
        return <Fragment key={`texto-${indice}`}>{parte}</Fragment>;
      }
    } catch {
      return <Fragment key={`texto-${indice}`}>{parte}</Fragment>;
    }

    return (
      <Fragment key={`enlace-${indice}`}>
        <a href={href} target="_blank" rel="noopener noreferrer" className="team-chat__link">{enlace}</a>{puntuacion}
      </Fragment>
    );
  });
}

function leerArchivoBase64(archivo) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error("No fue posible leer el documento."));
    lector.onload = () => {
      const resultado = String(lector.result || "");
      const separador = resultado.indexOf(",");
      if (separador < 0) {
        reject(new Error("El documento no se pudo preparar para el envío."));
        return;
      }
      resolve(resultado.slice(separador + 1));
    };
    lector.readAsDataURL(archivo);
  });
}

export default function ChatEquipo({ asesores = [] }) {
  const { usuario } = useAuth();
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState("");
  const [selectorEmojisAbierto, setSelectorEmojisAbierto] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [limpiando, setLimpiando] = useState(false);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [descargandoId, setDescargandoId] = useState(null);
  const [error, setError] = useState("");
  const contenedorMensajes = useRef(null);
  const entradaMensaje = useRef(null);
  const entradaArchivo = useRef(null);
  const seguirAlFinal = useRef(true);
  const esAdministrador = String(usuario?.rol || "").toUpperCase() === "ADMINISTRADOR";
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

  function seleccionarArchivo(evento) {
    const seleccionado = evento.target.files?.[0] || null;
    evento.target.value = "";
    if (!seleccionado) return;
    const extension = seleccionado.name.split(".").pop()?.toLowerCase();
    if (!EXTENSIONES_DOCUMENTO.has(extension)) {
      setError("Selecciona un documento PDF, Word, Excel, PowerPoint, CSV o TXT.");
      return;
    }
    if (!seleccionado.size || seleccionado.size > MAX_TAMANO_ADJUNTO) {
      setError("El documento debe tener contenido y no superar los 5 MB.");
      return;
    }
    setError("");
    setArchivo(seleccionado);
  }

  async function enviarMensaje(evento) {
    evento.preventDefault();
    const mensaje = texto.trim();
    if ((!mensaje && !archivo) || enviando) return;

    setEnviando(true);
    setError("");
    try {
      const adjunto = archivo ? {
        nombre: archivo.name,
        tipo: archivo.type,
        base64: await leerArchivoBase64(archivo)
      } : undefined;
      const respuesta = await api.post("/chat/mensajes", { mensaje, ...(adjunto ? { adjunto } : {}) });
      const creado = respuesta.data?.data;
      setTexto("");
      setArchivo(null);
      setSelectorEmojisAbierto(false);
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
      setError(errorEnvio.response?.data?.mensaje || errorEnvio.message || "No fue posible enviar el mensaje. Intenta nuevamente.");
    } finally {
      setEnviando(false);
    }
  }

  async function descargarDocumento(mensaje) {
    if (descargandoId) return;
    setDescargandoId(String(mensaje.id));
    setError("");
    try {
      const respuesta = await api.get(`/chat/mensajes/${mensaje.id}/adjunto`, { responseType: "blob" });
      const url = URL.createObjectURL(respuesta.data);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = mensaje.adjunto_nombre || "documento";
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (errorDescarga) {
      setError(errorDescarga.response?.data?.mensaje || "No fue posible descargar el documento.");
    } finally {
      setDescargandoId(null);
    }
  }

  async function vaciarChat() {
    if (!esAdministrador || limpiando || eliminandoId) return;
    const confirmado = window.confirm("¿Vaciar el chat para todos? Se eliminarán permanentemente todos los mensajes y documentos adjuntos.");
    if (!confirmado) return;

    setLimpiando(true);
    setError("");
    try {
      const respuesta = await api.delete("/chat/mensajes");
      setMensajes([]);
      alert(respuesta.data?.mensaje || "El chat se vació para todos.");
    } catch (errorEliminacion) {
      setError(errorEliminacion.response?.data?.mensaje || "No fue posible vaciar el chat.");
    } finally {
      setLimpiando(false);
    }
  }

  async function eliminarMensaje(mensaje) {
    const esPropio = String(mensaje.usuario_id) === String(usuario?.id);
    if (limpiando || eliminandoId || (!esAdministrador && !esPropio)) return;
    const confirmado = window.confirm("¿Eliminar solo este mensaje para todos? Si tiene un documento adjunto, también se eliminará. Esta acción no se puede deshacer.");
    if (!confirmado) return;

    const id = String(mensaje.id);
    setEliminandoId(id);
    setError("");
    try {
      await api.delete(`/chat/mensajes/${id}`);
      setMensajes((actuales) => actuales.filter((item) => String(item.id) !== id));
    } catch (errorEliminacion) {
      setError(errorEliminacion.response?.data?.mensaje || "No fue posible eliminar el mensaje.");
    } finally {
      setEliminandoId(null);
    }
  }

  function enviarConEnter(evento) {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      evento.currentTarget.form?.requestSubmit();
    }
  }

  function insertarEmoji(emoji) {
    const campo = entradaMensaje.current;
    const desde = campo?.selectionStart ?? texto.length;
    const hasta = campo?.selectionEnd ?? texto.length;
    const nuevoTexto = limitarTexto(`${texto.slice(0, desde)}${emoji}${texto.slice(hasta)}`);
    setTexto(nuevoTexto);
    setSelectorEmojisAbierto(false);
    window.requestAnimationFrame(() => {
      if (!campo) return;
      campo.focus();
      const posicion = Math.min(desde + emoji.length, nuevoTexto.length);
      campo.setSelectionRange(posicion, posicion);
    });
  }

  return (
    <section className="team-chat" aria-label="Chat general del equipo">
      <header className="team-chat__header">
        <div>
          <span className="team-chat__eyebrow">COMUNICACIÓN INTERNA</span>
          <h2>💬 Chat del equipo</h2>
          <p>Un espacio general para conversar, compartir enlaces y documentos con el equipo.</p>
        </div>
        <div className="team-chat__header-actions">
          <span className="team-chat__status"><span aria-hidden="true" /> Grupo general</span>
          {esAdministrador && (
            <button type="button" className="team-chat__admin-clear" onClick={vaciarChat} disabled={limpiando || Boolean(eliminandoId) || mensajes.length === 0}>
              {limpiando ? "Vaciando…" : "🗑 Vaciar chat para todos"}
            </button>
          )}
        </div>
      </header>

      <div className="team-chat__panel">
        <div className="team-chat__notice">
          <span aria-hidden="true">🌐</span>
          <span>Los mensajes son visibles para el equipo. Puedes pegar enlaces y adjuntar documentos de hasta 5 MB.</span>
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
            const esRemitenteAdministrador = String(mensaje.remitente_rol || "").toUpperCase() === "ADMINISTRADOR";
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
                    {esRemitenteAdministrador && <span className="team-chat__role">Administración</span>}
                    <time dateTime={mensaje.fecha_hora}>{formatearFechaHora(mensaje.fecha_hora)}</time>
                    {(esAdministrador || esPropio) && (
                      <button
                        type="button"
                        className="team-chat__message-delete"
                        onClick={() => eliminarMensaje(mensaje)}
                        disabled={limpiando || Boolean(eliminandoId)}
                        aria-label={`Eliminar mensaje de ${nombre} para todos`}
                        title="Eliminar este mensaje para todos"
                      >
                        {eliminandoId === String(mensaje.id) ? "…" : "🗑"}
                      </button>
                    )}
                  </div>
                  {mensaje.mensaje && <p>{renderizarTextoConEnlaces(mensaje.mensaje)}</p>}
                  {mensaje.adjunto_nombre && (
                    <button
                      type="button"
                      className="team-chat__attachment-download"
                      onClick={() => descargarDocumento(mensaje)}
                      disabled={descargandoId === String(mensaje.id)}
                    >
                      <span aria-hidden="true">📎</span>
                      <span className="team-chat__attachment-name">{mensaje.adjunto_nombre}</span>
                      <small>{descargandoId === String(mensaje.id) ? "Descargando…" : formatearTamano(mensaje.adjunto_tamano)}</small>
                    </button>
                  )}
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
            ref={entradaMensaje}
            id="team-chat-message"
            value={texto}
            onChange={(evento) => setTexto(limitarTexto(evento.target.value))}
            onKeyDown={enviarConEnter}
            maxLength={MAX_CARACTERES}
            rows={2}
            placeholder="Escribe un mensaje o pega un enlace para el equipo…"
            disabled={enviando}
          />
          <div className="team-chat__attachment-row">
            <button
              type="button"
              className="team-chat__emoji-toggle"
              onClick={() => setSelectorEmojisAbierto((abierto) => !abierto)}
              disabled={enviando}
              aria-expanded={selectorEmojisAbierto}
              aria-controls="team-chat-emojis"
            >
              😀 Emojis
            </button>
            <label className={`team-chat__attachment-picker${enviando ? " is-disabled" : ""}`}>
              📎 Adjuntar documento
              <input
                ref={entradaArchivo}
                type="file"
                accept={ACEPTAR_DOCUMENTOS}
                onChange={seleccionarArchivo}
                disabled={enviando}
                aria-label="Adjuntar un documento"
              />
            </label>
            {archivo ? (
              <span className="team-chat__selected-file">
                <span title={archivo.name}>📄 {archivo.name} · {formatearTamano(archivo.size)}</span>
                <button type="button" onClick={() => setArchivo(null)} disabled={enviando} aria-label="Quitar documento adjunto">×</button>
              </span>
            ) : <small>PDF, Office, CSV o TXT · máximo 5 MB</small>}
          </div>
          {selectorEmojisAbierto && (
            <div id="team-chat-emojis" className="team-chat__emoji-picker" role="group" aria-label="Selecciona un emoji">
              {EMOJIS_CHAT.map((emoji) => (
                <button key={emoji} type="button" onClick={() => insertarEmoji(emoji)} aria-label={`Insertar emoji ${emoji}`} title={`Insertar ${emoji}`}>
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <div className="team-chat__form-footer">
            <small>Enter para enviar · Shift+Enter para nueva línea · {texto.length}/{MAX_CARACTERES}</small>
            <button type="submit" disabled={(!texto.trim() && !archivo) || enviando}>
              {enviando ? "Enviando…" : archivo && !texto.trim() ? "Enviar documento" : "Enviar mensaje"}
            </button>
          </div>
        </form>
      </div>
      <ReconocimientoGlobal asesores={asesores} />
    </section>
  );
}
