const express = require("express");
const verificarToken = require("../middleware/authMiddleware");
const eliController = require("../controllers/eliController");

const router = express.Router();
router.use(verificarToken);
router.get("/status", eliController.estado);
router.post("/chat", eliController.chat);

module.exports = router;
