const db = require("../config/db");
const { asegurarTablaChatMensajes } = require("../migrations/chatMensajes");

class ChatRepository {
    async listarMensajesRecientes() {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            SELECT id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora
            FROM (
                SELECT id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora
                FROM public.chat_mensajes
                ORDER BY fecha_hora DESC, id DESC
                LIMIT 100
            ) AS mensajes_recientes
            ORDER BY fecha_hora ASC, id ASC
        `);
        return resultado.rows || [];
    }

    async crearMensaje({ usuarioId, asesorId, nombre, rol, mensaje }) {
        await asegurarTablaChatMensajes();
        const resultado = await db.query(`
            INSERT INTO public.chat_mensajes
                (usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id, usuario_id, asesor_id, remitente_nombre, remitente_rol, mensaje, fecha_hora
        `, [usuarioId, asesorId, nombre, rol, mensaje]);
        return resultado.rows?.[0] || null;
    }
}

module.exports = new ChatRepository();
