const express = require("express");
const router = express.Router();
const unitAlatController = require("../controller/unitAlatController");
const { authMiddleware, requireRole } = require("../middleware/authMiddleware");
const { uploadUnitImage } = require("../middleware/uploadMiddleware");

// Semua butuh token. Master unit + upload gambar: admin saja.
// PATCH stok bersifat operasional: admin & staf.
router.use(authMiddleware);
router.get("/", unitAlatController.getAll);
router.post("/", requireRole("admin"), uploadUnitImage, unitAlatController.create);
router.get("/:id", unitAlatController.getById);
router.put("/:id", requireRole("admin"), uploadUnitImage, unitAlatController.update);
router.delete("/:id", requireRole("admin"), unitAlatController.remove);
router.patch("/:id/stok", unitAlatController.updateStok);

module.exports = router;
