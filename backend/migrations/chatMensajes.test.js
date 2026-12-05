jest.mock("../config/db", () => ({ query: jest.fn() }));

const db = require("../config/db");
const { asegurarTablaChatMensajes } = require("./chatMensajes");

test("crea tabla, índice y RLS una sola vez por proceso", async () => {
    db.query.mockResolvedValue({ rows: [] });

    await asegurarTablaChatMensajes();
    await asegurarTablaChatMensajes();

    expect(db.query).toHaveBeenCalledTimes(3);
    expect(db.query.mock.calls[0][0]).toContain("CREATE TABLE IF NOT EXISTS public.chat_mensajes");
    expect(db.query.mock.calls[1][0]).toContain("CREATE INDEX IF NOT EXISTS chat_mensajes_fecha_id_idx");
    expect(db.query.mock.calls[2][0]).toContain("ENABLE ROW LEVEL SECURITY");
});
