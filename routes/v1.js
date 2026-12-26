const express = require("express");
const router = express.Router();

router.use("/auth", require("./auth"));
router.use("/kategori", require("./kategori"));
router.use("/unit-alat", require("./unitAlat"));
router.use("/pelanggan", require("./pelanggan"));
router.use("/transaksi", require("./transaksi"));
router.use("/pengembalian", require("./pengembalian"));
router.use("/", require("./misc"));

module.exports = router;
