jest.mock("../repositories/chatRepository", () => ({
    listarMensajesRecientes: jest.fn(),
    crearMensaje: jest.fn(),
    obtenerAdjunto: jest.fn(),
    eliminarMensaje: jest.fn(),
    eliminarTodosMensajes: jest.fn()
}));

const chatRepository = require("../repositories/chatRepository");
const chatController = require("./chatController");

function crearRespuesta() {
    const respuesta = {
        status: jest.fn(),
        json: jest.fn(),
        set: jest.fn(),
        send: jest.fn()
    };
    respuesta.status.mockReturnValue(respuesta);
    respuesta.json.mockReturnValue(respuesta);
    respuesta.send.mockReturnValue(respuesta);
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
        mensaje: "Hola equipo",
        adjunto: null
    });
    expect(respuesta.status).toHaveBeenCalledWith(201);
    expect(respuesta.json).toHaveBeenCalledWith({ ok: true, data: creado });
});

test("permite enviar un documento PDF sin texto y valida el adjunto en el servidor", async () => {
    const base64 = Buffer.from("%PDF-1.7 test").toString("base64");
    const creado = { id: "13", mensaje: "", adjunto_nombre: "guia.pdf", tiene_adjunto: true };
    chatRepository.crearMensaje.mockResolvedValue(creado);
    const respuesta = crearRespuesta();

    await chatController.crearMensaje({
        body: { adjunto: { nombre: "guia.pdf", tipo: "application/pdf", base64 } },
        usuario: { id: 7, asesor_id: 4, usuario: "winifer", rol: "ASESOR" }
    }, respuesta);

    expect(chatRepository.crearMensaje).toHaveBeenCalledWith(expect.objectContaining({
        mensaje: "",
        adjunto: expect.objectContaining({
            nombre: "guia.pdf",
            mime: "application/pdf",
            contenido: Buffer.from("%PDF-1.7 test"),
            tamano: Buffer.byteLength("%PDF-1.7 test")
        })
    }));
    expect(respuesta.status).toHaveBeenCalledWith(201);
    expect(respuesta.json).toHaveBeenCalledWith({ ok: true, data: creado });
});

test("rechaza formatos que no son documentos permitidos", async () => {
    const respuesta = crearRespuesta();
    await chatController.crearMensaje({
        body: { mensaje: "Archivo", adjunto: { nombre: "script.exe", base64: Buffer.from("x").toString("base64") } },
        usuario: { id: 7 }
    }, respuesta);

    expect(respuesta.status).toHaveBeenCalledWith(400);
    expect(respuesta.json).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
    expect(chatRepository.crearMensaje).not.toHaveBeenCalled();
});

test("acepta un CSV cuyo navegador informa el tipo MIME alternativo de Excel", async () => {
    const contenido = Buffer.from("asesor,ventas\nWinifer,4");
    chatRepository.crearMensaje.mockResolvedValue({ id: "14", mensaje: "", tiene_adjunto: true });
    const respuesta = crearRespuesta();

    await chatController.crearMensaje({
        body: { adjunto: { nombre: "reporte.csv", tipo: "application/vnd.ms-excel", base64: contenido.toString("base64") } },
        usuario: { id: 7, usuario: "winifer", rol: "ASESOR" }
    }, respuesta);

    expect(chatRepository.crearMensaje).toHaveBeenCalledWith(expect.objectContaining({
        adjunto: expect.objectContaining({ nombre: "reporte.csv", mime: "text/csv", contenido })
    }));
    expect(respuesta.status).toHaveBeenCalledWith(201);
});

test("descarga documentos adjuntos solo como archivo autenticado", async () => {
    const contenido = Buffer.from("contenido PDF");
    chatRepository.obtenerAdjunto.mockResolvedValue({
        adjunto_nombre: "guia.pdf",
        adjunto_mime: "application/pdf",
        adjunto_datos: contenido
    });
    const respuesta = crearRespuesta();

    await chatController.descargarAdjunto({ params: { id: "13" } }, respuesta);

    expect(chatRepository.obtenerAdjunto).toHaveBeenCalledWith(13);
    expect(respuesta.set).toHaveBeenCalledWith("Content-Type", "application/pdf");
    expect(respuesta.set).toHaveBeenCalledWith("Content-Disposition", expect.stringContaining("filename=\"guia.pdf\""));
    expect(respuesta.status).toHaveBeenCalledWith(200);
    expect(respuesta.send).toHaveBeenCalledWith(contenido);
});

test("rechaza vaciar el chat a usuarios que no son administradores", async () => {
    const respuesta = crearRespuesta();
    await chatController.eliminarTodosMensajes({ usuario: { rol: "ASESOR" } }, respuesta);

    expect(respuesta.status).toHaveBeenCalledWith(403);
    expect(chatRepository.eliminarTodosMensajes).not.toHaveBeenCalled();
});

test("permite al administrador vaciar el chat completo", async () => {
    chatRepository.eliminarTodosMensajes.mockResolvedValue(8);
    const respuesta = crearRespuesta();
    await chatController.eliminarTodosMensajes({ usuario: { rol: "ADMINISTRADOR" } }, respuesta);

    expect(chatRepository.eliminarTodosMensajes).toHaveBeenCalledTimes(1);
    expect(respuesta.status).toHaveBeenCalledWith(200);
    expect(respuesta.json).toHaveBeenCalledWith({
        ok: true,
        eliminados: 8,
        mensaje: "Se eliminaron 8 mensajes del chat."
    });
});

test("permite a una asesora eliminar su propio mensaje para todos", async () => {
    chatRepository.eliminarMensaje.mockResolvedValue({ id: "31", usuario_id: 7 });
    const respuesta = crearRespuesta();

    await chatController.eliminarMensaje({ params: { id: "31" }, usuario: { id: 7, rol: "ASESOR" } }, respuesta);

    expect(chatRepository.eliminarMensaje).toHaveBeenCalledWith(31, 7, false);
    expect(respuesta.status).toHaveBeenCalledWith(200);
    expect(respuesta.json).toHaveBeenCalledWith({ ok: true, id: "31", mensaje: "Mensaje eliminado para todos." });
});

test("permite a administración eliminar el mensaje de otro usuario", async () => {
    chatRepository.eliminarMensaje.mockResolvedValue({ id: "32", usuario_id: 7 });
    const respuesta = crearRespuesta();

    await chatController.eliminarMensaje({ params: { id: "32" }, usuario: { id: 1, rol: "ADMINISTRADOR" } }, respuesta);

    expect(chatRepository.eliminarMensaje).toHaveBeenCalledWith(32, 1, true);
    expect(respuesta.status).toHaveBeenCalledWith(200);
});

test("no permite a una asesora borrar el mensaje de otra", async () => {
    chatRepository.eliminarMensaje.mockResolvedValue(null);
    const respuesta = crearRespuesta();

    await chatController.eliminarMensaje({ params: { id: "33" }, usuario: { id: 8, rol: "ASESOR" } }, respuesta);

    expect(chatRepository.eliminarMensaje).toHaveBeenCalledWith(33, 8, false);
    expect(respuesta.status).toHaveBeenCalledWith(404);
    expect(respuesta.json).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
});

test("rechaza un identificador inválido para borrar un mensaje", async () => {
    const respuesta = crearRespuesta();

    await chatController.eliminarMensaje({ params: { id: "no-es-numero" }, usuario: { id: 7, rol: "ASESOR" } }, respuesta);

    expect(respuesta.status).toHaveBeenCalledWith(400);
    expect(chatRepository.eliminarMensaje).not.toHaveBeenCalled();
});
