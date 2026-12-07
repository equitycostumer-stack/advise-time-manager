const express = require("express");
const router = express.Router();
const verificarToken = require("../middleware/authMiddleware");
const chatController = require("../controllers/chatController");

router.use(verificarToken);
router.get("/mensajes", chatController.listarMensajes);
router.get("/mensajes/:id/adjunto", chatController.descargarAdjunto);
router.post("/mensajes", chatController.crearMensaje);
router.delete("/mensajes/:id", chatController.eliminarMensaje);
router.delete("/mensajes", chatController.eliminarTodosMensajes);

module.exports = router;
