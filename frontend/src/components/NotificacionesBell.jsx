import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/useAuth";
import EliAvatar from "./EliAvatar";
import { notificarEli } from "../utils/notificarEli";

export default function NotificacionesBell() {

    const { usuario } = useAuth();
    const [notificaciones, setNotificaciones] = useState([]);
    const [abierto, setAbierto] = useState(false);
    const idsConocidosRef = useRef(null);

    const noLeidas = notificaciones.filter((n) => !n.leida).length;

    async function cargarNotificaciones() {
        try {
            const { data } = await api.get("/notificaciones");
            const lista = Array.isArray(data?.notificaciones) ? data.notificaciones : [];
            const idsConocidos = idsConocidosRef.current;
            if (idsConocidos) {
                const nuevas = lista.filter((notificacion) => !notificacion.leida && !idsConocidos.has(String(notificacion.id)));
                if (nuevas.length > 0) {
                    const primeraNueva = nuevas[0];
                    notificarEli({
                        tipo: "aviso",
                        titulo: nuevas.length === 1 ? (primeraNueva.titulo || "Nueva notificación") : "Nuevas notificaciones",
                        mensaje: nuevas.length === 1
                            ? (primeraNueva.mensaje || "Tienes una notificación nueva.")
                            : `Tienes ${nuevas.length} notificaciones nuevas. Abre la campana para verlas.`
                    });
                }
            }
            idsConocidosRef.current = new Set(lista.map((notificacion) => String(notificacion.id)));
            setNotificaciones(lista);
        } catch (error) {
            console.error("Error cargando notificaciones:", error);
        }
    }

    useEffect(() => {
        if (!usuario?.asesor_id) return;

        const cargaInicial = setTimeout(cargarNotificaciones, 0);

        const intervalo = setInterval(cargarNotificaciones, 5000);

        return () => {
            clearTimeout(cargaInicial);
            clearInterval(intervalo);
        };
    }, [usuario]);

    async function marcarLeida(id) {
        try {
            await api.patch(`/notificaciones/${id}/leer`);
            await cargarNotificaciones();
        } catch (error) {
            console.error("Error marcando notificación como leída:", error);
        }
    }

    async function marcarTodasLeidas() {
        try {
            await api.patch("/notificaciones/leer-todas");
            await cargarNotificaciones();
        } catch (error) {
            console.error("Error marcando todas como leídas:", error);
        }
    }

    if (!usuario?.asesor_id) return null;

    return (
        <div className="eli-notificaciones-wrap" style={{ position: "relative", display: "inline-block", marginTop: "15px", marginLeft: "10px" }}>

            <button
                onClick={() => setAbierto(!abierto)}
                style={{
                    background: "#0d6efd",
                    color: "#fff",
                    border: "none",
                    borderRadius: "50%",
                    width: "42px",
                    height: "42px",
                    fontSize: "18px",
                    cursor: "pointer",
                    position: "relative"
                }}
            >
                🔔
                {noLeidas > 0 && (
                    <span
                        style={{
                            position: "absolute",
                            top: "-4px",
                            right: "-4px",
                            background: "#dc3545",
                            color: "#fff",
                            borderRadius: "50%",
                            fontSize: "11px",
                            fontWeight: "bold",
                            width: "20px",
                            height: "20px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center"
                        }}
                    >
                        {noLeidas > 9 ? "9+" : noLeidas}
                    </span>
                )}
            </button>

            {abierto && (
                <div className="eli-notificaciones-panel"
                    style={{
                        position: "absolute",
                        top: "50px",
                        right: 0,
                        width: "300px",
                        maxHeight: "350px",
                        overflowY: "auto",
                        background: "#fff",
                        border: "1px solid #ddd",
                        borderRadius: "10px",
                        boxShadow: "0 4px 12px rgba(0,0,0,.15)",
                        zIndex: 100,
                        textAlign: "left"
                    }}
                >
                    <div className="eli-notificaciones-heading" style={{ padding: "10px 14px", borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="eli-notificaciones-brand"><EliAvatar mood="aviso" /><span><strong>Eli te informa</strong><small>Notificaciones</small></span></span>
                        {noLeidas > 0 && (
                            <button
                                onClick={marcarTodasLeidas}
                                style={{ background: "none", border: "none", color: "#0d6efd", fontSize: "12px", cursor: "pointer" }}
                            >
                                Marcar todas
                            </button>
                        )}
                    </div>

                    {notificaciones.length === 0 && (
                        <div style={{ padding: "16px", fontSize: "13px", color: "#888", textAlign: "center" }}>
                            No tienes notificaciones.
                        </div>
                    )}

                    {notificaciones.map((n) => (
                            <div
                            key={n.id}
                            className={`eli-notification-row${n.leida ? " is-read" : " is-unread"}`}
                            onClick={() => !n.leida && marcarLeida(n.id)}
                            style={{
                                padding: "10px 14px",
                                borderBottom: "1px solid #f2f2f2",
                                cursor: n.leida ? "default" : "pointer",
                                background: n.leida ? "#fff" : "#eef5ff"
                            }}
                        >
                            <EliAvatar className="eli-notification-row__avatar" mood={n.leida ? "feliz" : "aviso"} />
                            <span className="eli-notification-row__copy"><strong>{n.titulo}</strong><span>{n.mensaje}</span></span>
                        </div>
                    ))}
                </div>
            )}

        </div>
    );
}
