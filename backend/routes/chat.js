const express = require("express");
const router = express.Router();
const verificarToken = require("../middleware/authMiddleware");
const chatController = require("../controllers/chatController");

router.use(verificarToken);
router.get("/mensajes", chatController.listarMensajes);
router.post("/mensajes", chatController.crearMensaje);

module.exports = router;
