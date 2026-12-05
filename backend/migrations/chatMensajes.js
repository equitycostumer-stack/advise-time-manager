const db = require("../config/db");

let migracionChatEnCurso;

function asegurarTablaChatMensajes() {
    if (!migracionChatEnCurso) {
        migracionChatEnCurso = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS public.chat_mensajes (
                    id BIGSERIAL PRIMARY KEY,
                    usuario_id BIGINT NOT NULL,
                    asesor_id BIGINT,
                    remitente_nombre VARCHAR(120) NOT NULL,
                    remitente_rol VARCHAR(32) NOT NULL,
                    mensaje VARCHAR(1000) NOT NULL,
                    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `);
            await db.query(`
                CREATE INDEX IF NOT EXISTS chat_mensajes_fecha_id_idx
                ON public.chat_mensajes (fecha_hora DESC, id DESC)
            `);
            await db.query("ALTER TABLE public.chat_mensajes ENABLE ROW LEVEL SECURITY");
        })().catch((error) => {
            migracionChatEnCurso = null;
            throw error;
        });
    }
    return migracionChatEnCurso;
}

module.exports = { asegurarTablaChatMensajes };
