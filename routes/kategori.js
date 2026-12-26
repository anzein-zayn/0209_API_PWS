const express = require("express");
const router = express.Router();
const kategoriController = require("../controller/kategoriController");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");

// Semua butuh token. Buat/ubah/hapus master kategori: admin saja.
router.use(authMiddleware);
router.get("/", kategoriController.getAll);
router.post("/", requireRole("admin"), kategoriController.create);
router.get("/:id", kategoriController.getById);
router.put("/:id", requireRole("admin"), kategoriController.update);
router.delete("/:id", requireRole("admin"), kategoriController.remove);

module.exports = router;
