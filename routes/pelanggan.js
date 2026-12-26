const express = require("express");
const router = express.Router();
const pelangganController = require("../controller/pelangganController");
const transaksiController = require("../controller/transaksiController");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");

// Semua butuh token. Hapus pelanggan: admin saja.
router.use(authMiddleware);
router.get("/", pelangganController.getAll);
router.post("/", pelangganController.create);
router.get("/:id", pelangganController.getById);
router.get("/:id/transaksi", transaksiController.pelangganTransaksi);
router.put("/:id", pelangganController.update);
router.delete("/:id", requireRole("admin"), pelangganController.remove);

module.exports = router;
