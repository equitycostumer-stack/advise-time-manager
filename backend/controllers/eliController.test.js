const eliController = require("./eliController");

function crearRespuesta() {
    const respuesta = {
        status: jest.fn(),
        json: jest.fn()
    };
    respuesta.status.mockReturnValue(respuesta);
    respuesta.json.mockReturnValue(respuesta);
    return respuesta;
}

describe("eliController", () => {
    const cuentaOriginal = process.env.CLOUDFLARE_ACCOUNT_ID;
    const tokenOriginal = process.env.CLOUDFLARE_API_TOKEN;
    const fetchOriginal = global.fetch;

    beforeEach(() => {
        process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
        process.env.CLOUDFLARE_API_TOKEN = "test-token";
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue({
                success: true,
                result: { choices: [{ message: { content: "Hola, estoy bien." } }] }
            })
        });
    });

    afterEach(() => {
        if (cuentaOriginal === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
        else process.env.CLOUDFLARE_ACCOUNT_ID = cuentaOriginal;
        if (tokenOriginal === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
        else process.env.CLOUDFLARE_API_TOKEN = tokenOriginal;
        global.fetch = fetchOriginal;
    });

    test("desactiva el razonamiento interno y reserva tokens para la respuesta final", async () => {
        const respuesta = crearRespuesta();
        await eliController.chat({
            usuario: { id: `eli-test-${Math.random()}` },
            body: { messages: [{ role: "user", content: "Hola, ¿cómo estás?" }] }
        }, respuesta);

        const opciones = global.fetch.mock.calls[0][1];
        const cuerpo = JSON.parse(opciones.body);
        expect(cuerpo).toEqual(expect.objectContaining({
            max_completion_tokens: 512,
            chat_template_kwargs: { enable_thinking: false }
        }));
        expect(cuerpo.max_tokens).toBeUndefined();
        expect(respuesta.status).toHaveBeenCalledWith(200);
        expect(respuesta.json).toHaveBeenCalledWith({ ok: true, data: { respuesta: "Hola, estoy bien." } });
    });
});
