const db = require("../config/db");
const { asegurarTablaChatMensajes } = require("../migrations/chatMensajes");

class ChatRepository {
    async listarMensajesRecientes() {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            SELECT id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora,
                   adjunto_nombre, adjunto_mime, adjunto_tamano,
                   (adjunto_datos IS NOT NULL) AS tiene_adjunto
            FROM (
                SELECT id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora,
                       adjunto_nombre, adjunto_mime, adjunto_tamano, adjunto_datos
                FROM public.chat_mensajes
                ORDER BY fecha_hora DESC, id DESC
                LIMIT 100
            ) AS mensajes_recientes
            ORDER BY fecha_hora ASC, id ASC
        `);
        return resultado.rows || [];
    }

    async crearMensaje({ usuarioId, asesorId, nombre, rol, mensaje, adjunto }) {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            INSERT INTO public.chat_mensajes
                (usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje,
                 adjunto_nombre, adjunto_mime, adjunto_datos, adjunto_tamano)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora,
                      adjunto_nombre, adjunto_mime, adjunto_tamano,
                      (adjunto_datos IS NOT NULL) AS tiene_adjunto
        `, [usuarioId, asesorId, nombre, rol, mensaje, adjunto?.nombre || null, adjunto?.mime || null, adjunto?.contenido || null, adjunto?.tamano || null]);
        return resultado.rows?.[0] || null;
    }

    async obtenerAdjunto(id) {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            SELECT adjunto_nombre, adjunto_mime, adjunto_datos, adjunto_tamano
            FROM public.chat_mensajes
            WHERE id = $1 AND adjunto_datos IS NOT NULL
            LIMIT 1
        `, [id]);
        return resultado.rows?.[0] || null;
    }

    async eliminarTodosMensajes() {
        await asegurarTablaChatMensajes();
        const resultado = await db.query("DELETE FROM public.chat_mensajes");
        return Number(resultado.rowCount || 0);
    }

    async eliminarMensaje(id, usuarioId, esAdministrador) {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            DELETE FROM public.chat_mensajes
            WHERE id = $1
              AND ($3::boolean OR usuario_id = $2)
            RETURNING id, usuario_id
        `, [id, usuarioId, Boolean(esAdministrador)]);
        return resultado.rows?.[0] || null;
    }
}

module.exports = new ChatRepository();
