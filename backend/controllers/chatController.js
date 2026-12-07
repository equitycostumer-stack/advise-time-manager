const chatRepository = require("../repositories/chatRepository");

const MAX_TAMANO_ADJUNTO = 5 * 1024 * 1024;
const TAMANO_BASE64_MAXIMO = Math.ceil(MAX_TAMANO_ADJUNTO / 3) * 4;
const MIME_POR_EXTENSION = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
    txt: "text/plain",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    odt: "application/vnd.oasis.opendocument.text",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    rtf: "application/rtf"
};
const MIME_ALTERNATIVOS_POR_EXTENSION = {
    csv: ["application/vnd.ms-excel", "text/comma-separated-values"],
    rtf: ["text/rtf"]
};

function validarAdjunto(adjunto) {
    if (adjunto == null) return { datos: null, error: null };
    if (typeof adjunto !== "object" || Array.isArray(adjunto)) {
        return { datos: null, error: "El documento adjunto no es válido." };
    }

    const nombreRecibido = typeof adjunto.nombre === "string" ? adjunto.nombre : "";
    const nombre = nombreRecibido
        .replace(/\\/g, "/")
        .split("/")
        .pop()
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .trim()
        .slice(0, 180);
    const extension = nombre.split(".").pop()?.toLowerCase();
    const mime = MIME_POR_EXTENSION[extension];
    if (!nombre || !mime) {
        return { datos: null, error: "Adjunta un documento PDF, Word, Excel, PowerPoint, CSV o TXT." };
    }

    const mimeRecibido = typeof adjunto.tipo === "string" ? adjunto.tipo.trim().toLowerCase() : "";
    const mimeAlternativos = MIME_ALTERNATIVOS_POR_EXTENSION[extension] || [];
    if (mimeRecibido && mimeRecibido !== mime && !mimeAlternativos.includes(mimeRecibido) && mimeRecibido !== "application/octet-stream") {
        return { datos: null, error: "El tipo de documento no coincide con su extensión." };
    }

    const base64 = typeof adjunto.base64 === "string" ? adjunto.base64.trim() : "";
    if (!base64 || base64.length > TAMANO_BASE64_MAXIMO || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
        return { datos: null, error: "El documento está vacío o no tiene un formato válido." };
    }

    const contenido = Buffer.from(base64, "base64");
    if (!contenido.length) return { datos: null, error: "El documento no puede estar vacío." };
    if (contenido.length > MAX_TAMANO_ADJUNTO) {
        return { datos: null, error: "El documento no puede superar los 5 MB." };
    }
    if (contenido.toString("base64").replace(/=+$/, "") !== base64.replace(/=+$/, "")) {
        return { datos: null, error: "El documento está codificado incorrectamente." };
    }

    return {
        error: null,
        datos: {
            nombre,
            mime,
            contenido,
            tamano: contenido.length
        }
    };
}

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
    const { datos: adjunto, error: errorAdjunto } = validarAdjunto(req.body?.adjunto);
    if (errorAdjunto) {
        return res.status(400).json({ ok: false, mensaje: errorAdjunto });
    }

    if (req.body?.mensaje !== undefined && typeof req.body.mensaje !== "string") {
        return res.status(400).json({ ok: false, mensaje: "El texto del mensaje no es válido." });
    }
    const mensaje = typeof req.body?.mensaje === "string" ? req.body.mensaje.trim() : "";
    if (!mensaje && !adjunto) {
        return res.status(400).json({ ok: false, mensaje: "Escribe un mensaje o adjunta un documento." });
    }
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
            mensaje,
            adjunto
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

async function descargarAdjunto(req, res) {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ ok: false, mensaje: "El identificador del documento no es válido." });
    }

    try {
        const adjunto = await chatRepository.obtenerAdjunto(id);
        if (!adjunto?.adjunto_datos || !Buffer.isBuffer(adjunto.adjunto_datos)) {
            return res.status(404).json({ ok: false, mensaje: "No se encontró el documento adjunto." });
        }

        const nombre = String(adjunto.adjunto_nombre || "documento").replace(/[\u0000-\u001f\u007f]/g, "");
        const nombreAscii = nombre.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_") || "documento";
        const mime = Object.values(MIME_POR_EXTENSION).includes(adjunto.adjunto_mime)
            ? adjunto.adjunto_mime
            : "application/octet-stream";
        res.set("Content-Type", mime);
        res.set("Content-Disposition", `attachment; filename="${nombreAscii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
        res.set("Content-Length", String(adjunto.adjunto_datos.length));
        res.set("Cache-Control", "private, no-store");
        res.set("X-Content-Type-Options", "nosniff");
        return res.status(200).send(adjunto.adjunto_datos);
    } catch (error) {
        console.error("Error descargando documento del chat:", error.code || error.message);
        return res.status(500).json({ ok: false, mensaje: "No fue posible descargar el documento." });
    }
}

async function eliminarTodosMensajes(req, res) {
    if (String(req.usuario?.rol || "").trim().toUpperCase() !== "ADMINISTRADOR") {
        return res.status(403).json({ ok: false, mensaje: "Solo administración puede vaciar el chat." });
    }

    try {
        const eliminados = await chatRepository.eliminarTodosMensajes();
        return res.status(200).json({
            ok: true,
            eliminados,
            mensaje: eliminados === 1 ? "Se eliminó el mensaje del chat." : `Se eliminaron ${eliminados} mensajes del chat.`
        });
    } catch (error) {
        console.error("Error vaciando el chat del equipo:", error.code || error.message);
        return res.status(500).json({ ok: false, mensaje: "No fue posible vaciar el chat." });
    }
}

module.exports = { listarMensajes, crearMensaje, descargarAdjunto, eliminarMensaje, eliminarTodosMensajes };

async function eliminarMensaje(req, res) {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ ok: false, mensaje: "El identificador del mensaje no es válido." });
    }

    const usuarioId = Number(req.usuario?.id);
    if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
        return res.status(401).json({ ok: false, mensaje: "La sesión no identifica a un usuario válido." });
    }
    const esAdministrador = String(req.usuario?.rol || "").trim().toUpperCase() === "ADMINISTRADOR";

    try {
        const eliminado = await chatRepository.eliminarMensaje(id, usuarioId, esAdministrador);
        if (!eliminado) {
            return res.status(404).json({ ok: false, mensaje: "No se encontró el mensaje o no tienes permiso para eliminarlo." });
        }
        return res.status(200).json({ ok: true, id: eliminado.id, mensaje: "Mensaje eliminado para todos." });
    } catch (error) {
        console.error("Error eliminando mensaje del chat:", error.code || error.message);
        return res.status(500).json({ ok: false, mensaje: "No fue posible eliminar el mensaje." });
    }
}
