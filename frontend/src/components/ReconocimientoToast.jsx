import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { calcularPeriodoQuincenaAnterior, etiquetarPeriodoQuincenal, obtenerEtiquetaMejorAsesor } from "../utils/periodosVentas";
import EliAvatar from "./EliAvatar";
import { notificarEli } from "../utils/notificarEli";

function fechaBogota() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date()).reduce((acc, parte) => ({ ...acc, [parte.type]: parte.value }), {});
  return { year: Number(partes.year), month: Number(partes.month), day: Number(partes.day) };
}

function periodoAnterior() {
  const periodo = calcularPeriodoQuincenaAnterior(fechaBogota());
  return {
    inicio: periodo.desde,
    fin: periodo.hasta,
    periodoLabel: etiquetarPeriodoQuincenal(periodo)
  };
}

function formatearPeriodo(ganadora) {
  const [year, month, diaInicio] = String(ganadora?.inicio || "").split("-").map(Number);
  const diaFin = Number(String(ganadora?.fin || "").slice(-2));
  if (![year, month, diaInicio, diaFin].every(Number.isInteger) || month < 1 || month > 12) {
    return "Última quincena completa";
  }
  const mesAnio = new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC",
    month: "long",
    year: "numeric"
  }).format(new Date(Date.UTC(year, month - 1, 15, 12)));
  return `Del ${diaInicio} al ${diaFin} de ${mesAnio}`;
}

function formatearMoneda(valor) {
  return `$${Number(valor || 0).toLocaleString("es-CO", { maximumFractionDigits: 0 })}`;
}

export function FelicitacionToast({ nombre, mensaje, visible, onClose }) {
  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(() => onClose?.(), 3000);
    return () => window.clearTimeout(timer);
  }, [visible, onClose]);

  if (!visible) return null;

  return (
    <div role="status" aria-live="polite" style={{
      position: "fixed", top: 22, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, minWidth: 300, maxWidth: "min(560px, calc(100vw - 32px))",
      padding: "16px 22px", borderRadius: 16, color: "#fff", textAlign: "center",
      background: "linear-gradient(135deg, #0a4f87, #0a8fbd 55%, #b8941f)",
      boxShadow: "0 12px 35px rgba(10,79,135,.35)", animation: "recognition-pop .25s ease-out"
    }}>
      <div className="felicitacion-toast__hero"><EliAvatar mood="felicitacion" /><span aria-hidden="true">🏆 ✨</span></div>
      <small className="felicitacion-toast__byline">Eli celebra contigo</small>
      <strong style={{ display: "block", fontSize: 18, marginTop: 7 }}>¡Excelente trabajo, {nombre}!</strong>
      <span style={{ display: "block", marginTop: 4, fontSize: 14 }}>{mensaje}</span>
    </div>
  );
}

export default function ReconocimientoGlobal({ asesores = [] }) {
  const [ganadora, setGanadora] = useState(null);
  const ultimaFelicitacionRef = useRef("");
  const fotoGanadora = asesores.find((asesor) => Number(asesor.id) === Number(ganadora?.asesor_id))?.foto_data || null;

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const periodo = periodoAnterior();
        const respuesta = await api.get(`/ventas/resumen/asesores/periodo/mejor?fecha_desde=${periodo.inicio}&fecha_hasta=${periodo.fin}`);
        const primera = respuesta.data?.data;
        if (activo) {
          const reconocimiento = primera && Number(primera.cantidad_ventas || 0) > 0 ? { ...primera, ...periodo } : null;
          if (reconocimiento) {
            const clave = `${periodo.inicio}:${periodo.fin}:${reconocimiento.asesor_id}`;
            if (ultimaFelicitacionRef.current !== clave) {
              ultimaFelicitacionRef.current = clave;
              notificarEli({
                tipo: "felicitacion",
                titulo: "¡Reconocimiento quincenal!",
                mensaje: `¡Felicidades, ${reconocimiento.asesor_nombre || "equipo"}! Lideraste la quincena con ${Number(reconocimiento.cantidad_ventas || 0)} ventas.`
              });
            }
          }
          setGanadora(reconocimiento);
        }
      } catch (error) {
        console.warn("No fue posible cargar el reconocimiento quincenal:", error.message);
      }
    };
    cargar();
    const intervalo = window.setInterval(cargar, 60000);
    return () => { activo = false; window.clearInterval(intervalo); };
  }, []);

  if (!ganadora) return null;

  return (
    <div className="previous-fortnight-notice previous-fortnight-notice--inline" aria-label={`Reconocimiento de la quincena anterior para ${ganadora.asesor_nombre}`}>
      <span className="previous-fortnight-notice__avatar" aria-hidden="true">
        {fotoGanadora ? <img src={fotoGanadora} alt="" /> : (
          <svg viewBox="0 0 24 24" focusable="false">
            <circle cx="12" cy="8" r="4" fill="currentColor" />
            <path d="M4 21c.4-4.2 3.6-7 8-7s7.6 2.8 8 7H4Z" fill="currentColor" />
          </svg>
        )}
      </span>
      <div className="previous-fortnight-notice__content">
        <strong>🏆 {obtenerEtiquetaMejorAsesor(ganadora.genero)} de la quincena anterior: {ganadora.asesor_nombre}</strong>
        <span className="previous-fortnight-notice__message">Reconocemos su compromiso y sus resultados. ¡Sigamos creciendo como equipo!</span>
        <span className="previous-fortnight-notice__eli-byline"><EliAvatar mood="felicitacion" /> Eli celebra este logro</span>
        <div className="previous-fortnight-notice__details" aria-label="Resultados de la quincena anterior">
          <span className="previous-fortnight-notice__metric">{ganadora.periodoLabel || formatearPeriodo(ganadora)}</span>
          <span className="previous-fortnight-notice__metric">{Number(ganadora.cantidad_ventas || 0)} ventas</span>
          <span className="previous-fortnight-notice__metric">Vendido: {formatearMoneda(ganadora.total_vendido)}</span>
          <span className="previous-fortnight-notice__metric">Recaudo: {formatearMoneda(ganadora.total_recaudo)}</span>
        </div>
        <small className="previous-fortnight-notice__criteria">Criterio: más ventas; empate por recaudo y después total vendido.</small>
      </div>
    </div>
  );
}
