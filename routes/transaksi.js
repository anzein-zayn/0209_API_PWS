const express = require("express");
const router = express.Router();
const transaksiController = require("../controller/transaksiController");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");

// Semua butuh token. Hapus transaksi: admin saja.
router.use(authMiddleware);
router.get("/", transaksiController.getAll);
router.post("/", transaksiController.create);
router.get("/:id", transaksiController.getById);
router.get("/:id/struk", transaksiController.struk);
router.put("/:id", transaksiController.update);
router.delete("/:id", requireRole("admin"), transaksiController.remove);
router.patch("/:id/status", transaksiController.updateStatus);

module.exports = router;
