jest.mock("../repositories/chatRepository", () => ({
    listarMensajesRecientes: jest.fn(),
    crearMensaje: jest.fn()
}));

const chatRepository = require("../repositories/chatRepository");
const chatController = require("./chatController");

function crearRespuesta() {
    const respuesta = { status: jest.fn(), json: jest.fn() };
    respuesta.status.mockReturnValue(respuesta);
    respuesta.json.mockReturnValue(respuesta);
    return respuesta;
}

beforeEach(() => jest.clearAllMocks());

test("lista los mensajes del grupo en una respuesta exitosa", async () => {
    const mensajes = [{ id: "1", mensaje: "Hola equipo" }];
    chatRepository.listarMensajesRecientes.mockResolvedValue(mensajes);
    const respuesta = crearRespuesta();

    await chatController.listarMensajes({}, respuesta);

    expect(respuesta.status).toHaveBeenCalledWith(200);
    expect(respuesta.json).toHaveBeenCalledWith({ ok: true, data: mensajes });
});

test("rechaza mensajes vacíos y demasiado largos", async () => {
    const respuestaVacia = crearRespuesta();
    await chatController.crearMensaje({ body: { mensaje: "  " }, usuario: { id: 7 } }, respuestaVacia);
    expect(respuestaVacia.status).toHaveBeenCalledWith(400);

    const respuestaLarga = crearRespuesta();
    await chatController.crearMensaje({ body: { mensaje: "x".repeat(1001) }, usuario: { id: 7 } }, respuestaLarga);
    expect(respuestaLarga.status).toHaveBeenCalledWith(400);
    expect(chatRepository.crearMensaje).not.toHaveBeenCalled();
});

test("usa la identidad del token y guarda el mensaje recortado", async () => {
    const creado = { id: "12", mensaje: "Hola equipo" };
    chatRepository.crearMensaje.mockResolvedValue(creado);
    const respuesta = crearRespuesta();

    await chatController.crearMensaje({
        body: { mensaje: "  Hola equipo  ", usuario_id: 999, remitente_nombre: "Falso" },
        usuario: { id: 7, asesor_id: 4, usuario: "winifer", rol: "ASESOR" }
    }, respuesta);

    expect(chatRepository.crearMensaje).toHaveBeenCalledWith({
        usuarioId: 7,
        asesorId: 4,
        nombre: "winifer",
        rol: "ASESOR",
        mensaje: "Hola equipo"
    });
    expect(respuesta.status).toHaveBeenCalledWith(201);
    expect(respuesta.json).toHaveBeenCalledWith({ ok: true, data: creado });
});
