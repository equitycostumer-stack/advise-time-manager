const chatRepository = require("../repositories/chatRepository");

async function listarMensajes(req, res) {
    try {
        const mensajes = await chatRepository.listarMensajesRecientes();
        return res.status(200).json({ ok: true, data: mensajes });
    } catch (error) {
        console.error("Error consultando el chat del equipo:", error.code || error.message);
        return res.status(500).json({ ok: false, mensaje: "No fue posible cargar el chat del equipo." });
    }
}

async function crearMensaje(req, res) {
    const texto = req.body?.mensaje;
    if (typeof texto !== "string" || !texto.trim()) {
        return res.status(400).json({ ok: false, mensaje: "Escribe un mensaje antes de enviarlo." });
    }

    const mensaje = texto.trim();
    if (mensaje.length > 1000) {
        return res.status(400).json({ ok: false, mensaje: "El mensaje no puede superar los 1000 caracteres." });
    }

    const usuarioId = Number(req.usuario?.id);
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
        return res.status(401).json({ ok: false, mensaje: "La sesión no identifica a un usuario válido." });
    }

    const asesorIdRecibido = Number(req.usuario?.asesor_id);
    const asesorId = Number.isSafeInteger(asesorIdRecibido) && asesorIdRecibido > 0
        ? asesorIdRecibido
        : null;
    const nombre = String(req.usuario?.usuario || `Usuario ${usuarioId}`).trim().slice(0, 120);
    const rol = String(req.usuario?.rol || "ASESOR").trim().toUpperCase().slice(0, 32) || "ASESOR";

    try {
        const nuevoMensaje = await chatRepository.crearMensaje({
            usuarioId,
            asesorId,
            nombre,
            rol,
            mensaje
        });
        if (!nuevoMensaje) {
            return res.status(500).json({ ok: false, mensaje: "No fue posible guardar el mensaje." });
        }
        return res.status(201).json({ ok: true, data: nuevoMensaje });
    } catch (error) {
        console.error("Error guardando mensaje del chat:", error.code || error.message);
        return res.status(500).json({ ok: false, mensaje: "No fue posible enviar el mensaje." });
    }
}

module.exports = { listarMensajes, crearMensaje };
