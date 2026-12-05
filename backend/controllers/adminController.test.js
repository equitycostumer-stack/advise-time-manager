jest.mock("../repositories/adminRepository", () => ({
    corregirResumen: jest.fn()
}));
jest.mock("../services/movimientosService", () => ({}));
jest.mock("../services/resumenJornadaService", () => ({
    calcularRetraso: jest.fn()
}));

const adminRepository = require("../repositories/adminRepository");
const resumenJornadaService = require("../services/resumenJornadaService");
const { corregirResumen } = require("./adminController");

function crearRespuesta() {
    return {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
    };
}

describe("adminController.corregirResumen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("recalcula la puntualidad según la hora corregida y guarda esos valores en el resumen auditado", async () => {
        const req = {
            params: { id: "42" },
            body: {
                hora_entrada: "2026-08-25 08:00:00",
                motivo: "Se corrige la hora de entrada"
            },
            usuario: { id: 7 }
        };
        const res = crearRespuesta();
        resumenJornadaService.calcularRetraso.mockResolvedValue({
            llego_tarde: 0,
            minutos_retraso: 0
        });
        adminRepository.corregirResumen.mockResolvedValue({
            id: 42,
            hora_entrada: req.body.hora_entrada,
            llego_tarde: false,
            minutos_retraso: 0
        });

        await corregirResumen(req, res);

        expect(resumenJornadaService.calcularRetraso).toHaveBeenCalledWith(
            req.body.hora_entrada,
            { soloHoy: false }
        );
        expect(adminRepository.corregirResumen).toHaveBeenCalledWith(
            42,
            expect.objectContaining({
                hora_entrada: req.body.hora_entrada,
                llego_tarde: 0,
                minutos_retraso: 0
            }),
            7
        );
        expect(res.json).toHaveBeenCalledWith({
            ok: true,
            data: expect.objectContaining({ llego_tarde: false, minutos_retraso: 0 })
        });
    });

    it("no altera la puntualidad si la corrección no incluye una hora de entrada", async () => {
        const req = {
            params: { id: "43" },
            body: { hora_salida: "2026-08-25 17:00:00", motivo: "Se corrige la salida" },
            usuario: { id: 8 }
        };
        const res = crearRespuesta();
        adminRepository.corregirResumen.mockResolvedValue({ id: 43 });

        await corregirResumen(req, res);

        expect(resumenJornadaService.calcularRetraso).not.toHaveBeenCalled();
        expect(adminRepository.corregirResumen).toHaveBeenCalledWith(43, req.body, 8);
        expect(res.json).toHaveBeenCalledWith({ ok: true, data: { id: 43 } });
    });
});
