jest.mock("../config/db", () => ({ query: jest.fn() }));
jest.mock("../migrations/chatMensajes", () => ({ asegurarTablaChatMensajes: jest.fn() }));

const db = require("../config/db");
const { asegurarTablaChatMensajes } = require("../migrations/chatMensajes");
const chatRepository = require("./chatRepository");

beforeEach(() => {
    jest.clearAllMocks();
    asegurarTablaChatMensajes.mockResolvedValue(undefined);
});

test("el borrado individual limita el DELETE al mensaje propio salvo que sea administración", async () => {
    db.query.mockResolvedValue({ rows: [{ id: "41", usuario_id: 9 }] });

    const eliminado = await chatRepository.eliminarMensaje(41, 9, false);

    expect(asegurarTablaChatMensajes).toHaveBeenCalledTimes(1);
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining("DELETE FROM public.chat_mensajes"), [41, 9, false]);
    expect(db.query.mock.calls[0][0]).toContain("$3::boolean OR usuario_id = $2");
    expect(db.query.mock.calls[0][0]).toContain("RETURNING id, usuario_id");
    expect(eliminado).toEqual({ id: "41", usuario_id: 9 });
});

test("el repositorio propaga null cuando el id no existe o el autor no coincide", async () => {
    db.query.mockResolvedValue({ rows: [] });

    await expect(chatRepository.eliminarMensaje(42, 10, false)).resolves.toBeNull();
    expect(db.query).toHaveBeenCalledWith(expect.any(String), [42, 10, false]);
});
