const express = require("express");
const router = express.Router();
const pengembalianController = require("../controller/pengembalianController");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");

// Semua butuh token. Hapus pengembalian: admin saja.
router.use(authMiddleware);
router.get("/", pengembalianController.getAll);
router.post("/", pengembalianController.create);
router.get("/:id", pengembalianController.getById);
router.put("/:id", pengembalianController.update);
router.delete("/:id", requireRole("admin"), pengembalianController.remove);
router.patch("/:id/denda", pengembalianController.updateDenda);

module.exports = router;
