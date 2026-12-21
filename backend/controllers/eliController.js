const { prepararMensajes, extraerRespuesta } = require("../services/eliAiService");

const MODELO = "@cf/google/gemma-4-26b-a4b-it";
const MAX_SOLICITUDES_DIARIAS = 10;
const MAX_SOLICITUDES_POR_MINUTO_USUARIO = 3;
const VENTANA_MINUTOS_MS = 60 * 1000;

function describirNodo(valor) {
    if (valor === null) return { tipo: "null" };
    if (Array.isArray(valor)) return { tipo: "array", longitud: valor.length };
    if (typeof valor === "object") return { tipo: "objeto", claves: Object.keys(valor).slice(0, 12) };
    return { tipo: typeof valor };
}

function describirEstructuraRespuesta(datos) {
    const resultado = datos?.result;
    const elecciones = resultado?.choices ?? datos?.choices;
    const primeraEleccion = Array.isArray(elecciones) ? elecciones[0] : undefined;
    const mensaje = primeraEleccion?.message;
    const uso = resultado?.usage ?? datos?.usage ?? {};
    return {
        raiz: describirNodo(datos),
        result: describirNodo(resultado),
        response: describirNodo(resultado?.response),
        choices: describirNodo(elecciones),
        primeraEleccion: describirNodo(primeraEleccion),
        message: describirNodo(mensaje),
        content: describirNodo(mensaje?.content),
        finishReason: primeraEleccion?.finish_reason ?? null,
        contentLength: typeof mensaje?.content === "string" ? mensaje.content.length : null,
        reasoningContentLength: typeof mensaje?.reasoning_content === "string" ? mensaje.reasoning_content.length : null,
        usage: {
            promptTokens: Number.isFinite(uso.prompt_tokens) ? uso.prompt_tokens : null,
            completionTokens: Number.isFinite(uso.completion_tokens) ? uso.completion_tokens : null,
            reasoningTokens: Number.isFinite(uso.completion_tokens_details?.reasoning_tokens)
                ? uso.completion_tokens_details.reasoning_tokens
                : null
        }
    };
}

let usoDiario = { fecha: "", cantidad: 0 };
const solicitudesPorUsuario = new Map();

function estado(req, res) {
    const configurada = Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
    return res.status(200).json({
        ok: true,
        data: {
            configurada,
            proveedor: "Cloudflare Workers AI"
        }
    });
}

function reservarSolicitud(usuarioId, ahora = Date.now()) {
    const fechaUtc = new Date(ahora).toISOString().slice(0, 10);
    if (usoDiario.fecha !== fechaUtc) usoDiario = { fecha: fechaUtc, cantidad: 0 };

    const solicitudesRecientes = (solicitudesPorUsuario.get(usuarioId) || [])
        .filter((marcaTiempo) => ahora - marcaTiempo < VENTANA_MINUTOS_MS);
    if (solicitudesRecientes.length >= MAX_SOLICITUDES_POR_MINUTO_USUARIO) {
        solicitudesPorUsuario.set(usuarioId, solicitudesRecientes);
        return { ok: false, motivo: "minuto" };
    }
    if (usoDiario.cantidad >= MAX_SOLICITUDES_DIARIAS) {
        solicitudesPorUsuario.set(usuarioId, solicitudesRecientes);
        return { ok: false, motivo: "dia" };
    }

    usoDiario.cantidad += 1;
    solicitudesRecientes.push(ahora);
    solicitudesPorUsuario.set(usuarioId, solicitudesRecientes);
    return { ok: true };
}

async function chat(req, res) {
    const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
    const apiToken = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();
    if (!accountId || !apiToken) {
        return res.status(503).json({ ok: false, mensaje: "La conexión de prueba gratuita de Eli todavía no está configurada." });
    }

    const usuarioId = String(req.usuario?.id || "").trim();
    if (!usuarioId) {
        return res.status(401).json({ ok: false, mensaje: "Inicia sesión nuevamente para hablar con Eli." });
    }

    const conversacion = prepararMensajes(req.body?.messages);
    if (conversacion.error) {
        return res.status(400).json({ ok: false, mensaje: conversacion.error });
    }

    const reserva = reservarSolicitud(usuarioId);
    if (!reserva.ok) {
        const mensaje = reserva.motivo === "dia"
            ? "Eli alcanzó el límite gratuito de prueba de hoy. Podrás volver a usarla mañana."
            : "Espera un momento antes de enviar otra pregunta a Eli.";
        return res.status(429).json({ ok: false, mensaje });
    }

    try {
        const respuestaProveedor = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${MODELO}`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${apiToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    messages: conversacion.mensajes,
                    max_completion_tokens: 512,
                    chat_template_kwargs: { enable_thinking: false },
                    temperature: 0.35,
                    stream: false
                }),
                signal: AbortSignal.timeout(25000)
            }
        );

        const datos = await respuestaProveedor.json().catch(() => null);
        const codigosError = Array.isArray(datos?.errors)
            ? datos.errors.map((error) => Number(error?.code)).filter(Number.isFinite).slice(0, 3)
            : [];
        if (!respuestaProveedor.ok || datos?.success === false) {
            if (respuestaProveedor.status === 401 || respuestaProveedor.status === 403) {
                console.warn("Cloudflare Workers AI rechazó la autenticación:", respuestaProveedor.status, "códigos:", codigosError);
                return res.status(503).json({ ok: false, mensaje: "Eli no pudo conectarse con el proveedor. Inténtalo más tarde." });
            }
            if ([402, 429].includes(respuestaProveedor.status)) {
                return res.status(429).json({ ok: false, mensaje: "La cuota gratuita de IA está agotada por hoy. Prueba de nuevo mañana." });
            }
            console.warn("Cloudflare Workers AI respondió con estado", respuestaProveedor.status, "códigos:", codigosError);
            if (respuestaProveedor.status === 404) {
                return res.status(503).json({ ok: false, mensaje: "Eli no encontró el modelo de IA disponible. Inténtalo de nuevo en unos minutos." });
            }
            return res.status(502).json({ ok: false, mensaje: "No fue posible generar una respuesta. Inténtalo nuevamente." });
        }

        const respuesta = extraerRespuesta(datos);
        if (!respuesta) {
            console.warn(
                "Cloudflare Workers AI respondió sin texto extraíble:",
                respuestaProveedor.status,
                "estructura:",
                JSON.stringify(describirEstructuraRespuesta(datos))
            );
            return res.status(502).json({ ok: false, mensaje: "Eli no recibió una respuesta utilizable. Inténtalo nuevamente." });
        }

        return res.status(200).json({ ok: true, data: { respuesta } });
    } catch (error) {
        console.warn("Fallo de conexión con Cloudflare Workers AI:", error.name || "Error");
        return res.status(502).json({ ok: false, mensaje: "No fue posible conectar con Eli. Comprueba tu conexión e inténtalo nuevamente." });
    }
}

module.exports = { estado, chat };
