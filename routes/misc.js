const express = require("express");
const router = express.Router();
const dashboardController = require("../controller/dashboardController");
const laporanController = require("../controller/laporanController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { ok } = require("../utils/response");

// GET /health dipasang di index.js sebelum inisialisasi DB (healthcheck server).
router.get("/dashboard", authMiddleware, dashboardController.summary);
router.get("/dashboard/summary", authMiddleware, dashboardController.summary);
router.get("/laporan/:jenis", authMiddleware, laporanController.laporan);

module.exports = router;
