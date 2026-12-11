import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import { obtenerFechaHoyBogota } from "../utils/versiculoDelDia";
import { notificarEli } from "../utils/notificarEli";

const MAX_RESULTADOS_VISIBLES = 20;
const PIEZAS_CONFETI = [
  { color: "#f4c542", x: "-18px", y: "-24px" },
  { color: "#2e9d68", x: "-6px", y: "-30px" },
  { color: "#4aa3df", x: "8px", y: "-26px" },
  { color: "#e77b50", x: "18px", y: "-14px" },
  { color: "#9b76d8", x: "-16px", y: "12px" },
  { color: "#ef8db0", x: "5px", y: "20px" },
  { color: "#f4c542", x: "20px", y: "10px" }
];

function diferenciaEnDias(desde, hasta) {
  const inicio = Date.parse(`${desde}T12:00:00Z`);
  const fin = Date.parse(`${hasta}T12:00:00Z`);
  return Number.isFinite(inicio) && Number.isFinite(fin) ? (fin - inicio) / 86400000 : Infinity;
}

function formatoFecha(fecha) {
  return String(fecha || "").slice(0, 10);
}

export default function LogrosRecientes({ asesores = [] }) {
  const { usuario } = useAuth();
  const fechaHoy = obtenerFechaHoyBogota();
  const [ventas, setVentas] = useState([]);
  const [fechaDesde, setFechaDesde] = useState(fechaHoy);
  const [fechaHasta, setFechaHasta] = useState(fechaHoy);
  const [rangoConsultado, setRangoConsultado] = useState(() => ({ desde: fechaHoy, hasta: fechaHoy }));
  const [filtroAsesorId, setFiltroAsesorId] = useState("todos");
  const [rangoDatos, setRangoDatos] = useState(null);
  const [errorConsulta, setErrorConsulta] = useState(null);
  const [errorFiltro, setErrorFiltro] = useState("");
  const [ventasDestacadasIds, setVentasDestacadasIds] = useState(() => new Set());
  const ventasAnterioresRef = useRef(null);
  const temporizadorConfetiRef = useRef(null);

  useEffect(() => {
    let activo = true;
    ventasAnterioresRef.current = null;

    const cargar = async () => {
      try {
        const params = new URLSearchParams({ desde: rangoConsultado.desde, hasta: rangoConsultado.hasta });
        const { data } = await api.get(`/reportes/ventas?${params.toString()}`);
        if (!activo) return;

        const lista = (Array.isArray(data?.data) ? data.data : [])
          .filter((venta) => venta.estado !== "ANULADA")
          .sort((a, b) => String(b.fecha_hora || "").localeCompare(String(a.fecha_hora || "")));
        const anterior = ventasAnterioresRef.current;

        if (anterior) {
          const ventasNuevas = lista
            .filter((venta) => !anterior.ids.has(String(venta.id)))
            .sort((a, b) => String(a.fecha_hora || "").localeCompare(String(b.fecha_hora || "")));
          let maximoAnterior = anterior.maximo;
          const idsDestacados = new Set();

          ventasNuevas.forEach((venta) => {
            const valor = Number(venta.valor) || 0;
            if (valor > maximoAnterior) idsDestacados.add(String(venta.id));
            maximoAnterior = Math.max(maximoAnterior, valor);
          });

          if (idsDestacados.size > 0) {
            setVentasDestacadasIds(idsDestacados);
            if (temporizadorConfetiRef.current) window.clearTimeout(temporizadorConfetiRef.current);
            temporizadorConfetiRef.current = window.setTimeout(() => setVentasDestacadasIds(new Set()), 2400);
          }
          if (ventasNuevas.length > 0) {
            const ventaReciente = ventasNuevas[ventasNuevas.length - 1];
            const esRecord = idsDestacados.has(String(ventaReciente.id));
            const nombre = ventaReciente.asesor_nombre || "Una persona del equipo";
            const valor = Number(ventaReciente.valor || 0).toLocaleString("es-CO");
            notificarEli({
              tipo: esRecord ? "felicitacion" : "celebracion",
              titulo: esRecord ? "¡Nuevo récord en el equipo!" : "¡Nueva venta registrada!",
              mensaje: `${nombre} registró una venta de $${valor}. ¡Cada avance cuenta!`
            });
          }
        }

        ventasAnterioresRef.current = {
          ids: new Set(lista.map((venta) => String(venta.id))),
          maximo: lista.reduce((maximo, venta) => Math.max(maximo, Number(venta.valor) || 0), 0)
        };
        setVentas(lista);
        setRangoDatos({ desde: rangoConsultado.desde, hasta: rangoConsultado.hasta });
        setErrorConsulta(null);
      } catch (error) {
        if (activo) setErrorConsulta({
          desde: rangoConsultado.desde,
          hasta: rangoConsultado.hasta,
          mensaje: error.response?.data?.mensaje || "No se pudieron cargar los logros para este rango."
        });
      }
    };

    void cargar();
    const intervalo = window.setInterval(cargar, 15000);
    window.addEventListener("venta-registrada", cargar);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
      window.removeEventListener("venta-registrada", cargar);
      if (temporizadorConfetiRef.current) window.clearTimeout(temporizadorConfetiRef.current);
    };
  }, [rangoConsultado]);

  const datosDelRangoActual = rangoDatos?.desde === rangoConsultado.desde && rangoDatos?.hasta === rangoConsultado.hasta;
  const errorConsultaActual = errorConsulta?.desde === rangoConsultado.desde && errorConsulta?.hasta === rangoConsultado.hasta
    ? errorConsulta.mensaje
    : "";
  const cargando = !datosDelRangoActual && !errorConsultaActual;
  const ventasDelRango = datosDelRangoActual ? ventas : [];

  function consultarRango(evento) {
    evento.preventDefault();
    if (!fechaDesde || !fechaHasta || fechaDesde > fechaHasta) {
      setErrorFiltro("La fecha inicial debe ser anterior o igual a la fecha final.");
      return;
    }
    if (diferenciaEnDias(fechaDesde, fechaHasta) > 366) {
      setErrorFiltro("El rango no puede superar 366 días.");
      return;
    }
    setErrorFiltro("");
    setVentasDestacadasIds(new Set());
    setRangoConsultado({ desde: fechaDesde, hasta: fechaHasta });
  }

  const esAdministrador = usuario?.rol === "ADMINISTRADOR";
  const ventasFiltradas = ventasDelRango.filter((venta) => filtroAsesorId === "todos" || String(venta.asesor_id) === filtroAsesorId);
  const ventasVisibles = ventasFiltradas.slice(0, MAX_RESULTADOS_VISIBLES);

  return (
    <section className="logros-recientes" aria-label={esAdministrador ? "Logros recientes del equipo" : "Tus logros recientes"}>
      <div className="logros-header">
        <div>
          <span className="logros-eyebrow">{esAdministrador ? "MOMENTUM DEL EQUIPO" : "TUS LOGROS"}</span>
          <h3>🏅 Logros recientes</h3>
        </div>
        <span className="logros-live">● EN VIVO</span>
      </div>

      <form className="logros-filtros" onSubmit={consultarRango}>
        <label>
          <span>Desde</span>
          <input type="date" value={fechaDesde} max={fechaHasta || undefined} onChange={(evento) => setFechaDesde(evento.target.value)} />
        </label>
        <label>
          <span>Hasta</span>
          <input type="date" value={fechaHasta} min={fechaDesde || undefined} onChange={(evento) => setFechaHasta(evento.target.value)} />
        </label>
        {esAdministrador && (
          <label>
            <span>Vendedor</span>
            <select value={filtroAsesorId} onChange={(evento) => setFiltroAsesorId(evento.target.value)}>
              <option value="todos">Todos</option>
              {asesores.map((asesor) => <option key={asesor.id} value={String(asesor.id)}>{asesor.nombre}</option>)}
            </select>
          </label>
        )}
        <button className="logros-consultar" type="submit">🔍 Consultar</button>
      </form>
      {errorFiltro && <p className="logros-error" role="alert">{errorFiltro}</p>}
      {errorConsultaActual && <p className="logros-error" role="status">{errorConsultaActual}</p>}
      <p className="logros-resumen-filtro" aria-live="polite">
        {cargando ? "Actualizando logros…" : `${ventasFiltradas.length} ${ventasFiltradas.length === 1 ? "venta" : "ventas"} · ${rangoConsultado.desde} a ${rangoConsultado.hasta}`}
        {ventasFiltradas.length > MAX_RESULTADOS_VISIBLES && ` · mostrando las ${MAX_RESULTADOS_VISIBLES} más recientes`}
      </p>

      {errorConsultaActual ? null : cargando ? (
        <p className="logros-empty">Cargando logros…</p>
      ) : ventasVisibles.length === 0 ? (
        <p className="logros-empty">No hay ventas para estos filtros. Los próximos logros aparecerán aquí.</p>
      ) : (
        <div className="logros-lista">
          {ventasVisibles.map((venta, indice) => {
            const asesor = venta.asesor_id == null
              ? null
              : asesores.find((item) => String(item.id) === String(venta.asesor_id));
            const foto = asesor?.foto_data;
            const destacada = ventasDestacadasIds.has(String(venta.id));
            return (
              <div className={`logro-item${destacada ? " logro-item--destacada" : ""}`} key={venta.id} style={{ animationDelay: `${Math.min(indice * 45, 270)}ms` }}>
                {foto ? (
                  <span className="logro-avatar" aria-hidden="true">
                    <img src={foto} alt="" />
                    <span className="logro-avatar__check">✓</span>
                  </span>
                ) : <div className="logro-icon" aria-hidden="true">✓</div>}
                <div className="logro-copy">
                  <strong>{venta.asesor_nombre || asesor?.nombre || "Asesora"}</strong>
                  <span>Registró una venta de ${Number(venta.valor || 0).toLocaleString("es-CO")} · {formatoFecha(venta.fecha_hora)}</span>
                  {destacada && <small className="logro-record-tag">✨ Nuevo récord del rango</small>}
                </div>
                <span className="logro-star" aria-hidden="true">★</span>
                {destacada && <span className="logro-confetti" aria-hidden="true">
                  {PIEZAS_CONFETI.map((pieza, piezaIndice) => (
                    <i key={piezaIndice} style={{ "--confetti-color": pieza.color, "--confetti-x": pieza.x, "--confetti-y": pieza.y, "--confetti-delay": `${piezaIndice * 25}ms` }} />
                  ))}
                </span>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
