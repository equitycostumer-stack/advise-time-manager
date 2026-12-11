const TIPOS_PERMITIDOS = new Set(["aviso", "alerta", "apoyo", "felicitacion", "celebracion", "atenta", "feliz"]);
const suscriptores = new Set();
const avisosPendientes = [];
const MAX_AVISOS_PENDIENTES = 3;

function limitarTexto(valor, longitud) {
  return String(valor ?? "").trim().slice(0, longitud);
}

export function escucharNotificacionesEli(escucha) {
  if (typeof escucha !== "function") return () => {};
  suscriptores.add(escucha);
  avisosPendientes.splice(0).forEach(escucha);
  return () => suscriptores.delete(escucha);
}

export function notificarEli({ tipo = "aviso", titulo = "Eli te avisa", mensaje, duracion = 6500 } = {}) {
  const texto = limitarTexto(mensaje, 240);
  if (!texto) return;

  const tipoSeguro = TIPOS_PERMITIDOS.has(tipo) ? tipo : "aviso";
  const duracionSegura = Math.max(2500, Math.min(Number(duracion) || 6500, 15000));
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const aviso = {
    id,
    tipo: tipoSeguro,
    titulo: limitarTexto(titulo, 90) || "Eli te avisa",
    mensaje: texto,
    duracion: duracionSegura
  };

  if (suscriptores.size > 0) {
    suscriptores.forEach((escucha) => escucha(aviso));
    return;
  }

  if (avisosPendientes.length >= MAX_AVISOS_PENDIENTES) avisosPendientes.shift();
  avisosPendientes.push(aviso);
}
