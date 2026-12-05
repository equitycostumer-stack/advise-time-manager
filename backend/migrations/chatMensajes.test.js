jest.mock("../config/db", () => ({ query: jest.fn() }));

const db = require("../config/db");
const { asegurarTablaChatMensajes } = require("./chatMensajes");

test("crea tabla, índice, columnas de adjuntos y RLS una sola vez por proceso", async () => {
    db.query.mockResolvedValue({ rows: [] });

    await asegurarTablaChatMensajes();
    await asegurarTablaChatMensajes();

    expect(db.query).toHaveBeenCalledTimes(4);
    expect(db.query.mock.calls[0][0]).toContain("CREATE TABLE IF NOT EXISTS public.chat_mensajes");
    expect(db.query.mock.calls[1][0]).toContain("CREATE INDEX IF NOT EXISTS chat_mensajes_fecha_id_idx");
    expect(db.query.mock.calls[2][0]).toContain("ADD COLUMN IF NOT EXISTS adjunto_datos BYTEA");
    expect(db.query.mock.calls[3][0]).toContain("ENABLE ROW LEVEL SECURITY");
});
