"use strict";

// Migrasi awal: menerjemahkan sql/schema.sql (MySQL) ke PostgreSQL/Supabase.
module.exports = {
  async up(queryInterface, Sequelize) {
    const isPostgres = queryInterface.sequelize.getDialect() === "postgres";

    if (isPostgres) {
      await queryInterface.createEnum("enum_users_role", ["admin", "staf"]);
      await queryInterface.createEnum("enum_unit_alat_kondisi", [
        "baik",
        "rusak_ringan",
        "rusak_berat",
      ]);
      await queryInterface.createEnum("enum_transaksi_status", [
        "disewa",
        "dikembalikan",
        "terlambat",
      ]);
      await queryInterface.createEnum("enum_pengembalian_status_denda", [
        "belum_bayar",
        "lunas",
      ]);
    }
    const ENUM = (name, values) =>
      isPostgres ? Sequelize.ENUM(...values) : Sequelize.STRING;

    await queryInterface.createTable("users", {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: Sequelize.STRING(100), allowNull: false },
      email: { type: Sequelize.STRING(150), allowNull: false, unique: true },
      password: { type: Sequelize.STRING, allowNull: false },
      role: {
        type: ENUM("enum_users_role", ["admin", "staf"]),
        allowNull: false,
        defaultValue: "staf",
      },
      aktif: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("kategori", {
      id_kategori: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: Sequelize.STRING(100), allowNull: false },
      deskripsi: { type: Sequelize.TEXT, allowNull: true },
      ikon: { type: Sequelize.STRING(100), allowNull: true },
      aktif: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("unit_alat", {
      id_unit: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      id_kategori: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "kategori", key: "id_kategori" },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      nama_unit: { type: Sequelize.STRING(150), allowNull: false },
      stok: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      kondisi: {
        type: ENUM("enum_unit_alat_kondisi", ["baik", "rusak_ringan", "rusak_berat"]),
        allowNull: false,
        defaultValue: "baik",
      },
      harga_per_hari: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      gambar_url: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("pelanggan", {
      id_pelanggan: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      nama: { type: Sequelize.STRING(150), allowNull: false },
      no_telepon: { type: Sequelize.STRING(30), allowNull: false },
      alamat: { type: Sequelize.TEXT, allowNull: true },
      catatan: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("transaksi", {
      id_transaksi: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      id_pelanggan: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "pelanggan", key: "id_pelanggan" },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      id_unit: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "unit_alat", key: "id_unit" },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      jumlah: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      tanggal_sewa: { type: Sequelize.DATEONLY, allowNull: false },
      tanggal_kembali_rencana: { type: Sequelize.DATEONLY, allowNull: false },
      total_biaya: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      status: {
        type: ENUM("enum_transaksi_status", ["disewa", "dikembalikan", "terlambat"]),
        allowNull: false,
        defaultValue: "disewa",
      },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("pengembalian", {
      id_pengembalian: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      id_transaksi: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: "transaksi", key: "id_transaksi" },
        onDelete: "RESTRICT",
        onUpdate: "CASCADE",
      },
      tanggal_aktual: { type: Sequelize.DATEONLY, allowNull: false },
      terlambat_hari: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      denda: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      status_denda: {
        type: ENUM("enum_pengembalian_status_denda", ["belum_bayar", "lunas"]),
        allowNull: false,
        defaultValue: "belum_bayar",
      },
      catatan: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.createTable("refresh_tokens", {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      id_user: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      token_hash: { type: Sequelize.STRING(128), allowNull: false, unique: true },
      revoked: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      expires_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("refresh_tokens");
    await queryInterface.dropTable("pengembalian");
    await queryInterface.dropTable("transaksi");
    await queryInterface.dropTable("pelanggan");
    await queryInterface.dropTable("unit_alat");
    await queryInterface.dropTable("kategori");
    await queryInterface.dropTable("users");
    if (queryInterface.sequelize.getDialect() === "postgres") {
      await queryInterface.dropEnum("enum_pengembalian_status_denda");
      await queryInterface.dropEnum("enum_transaksi_status");
      await queryInterface.dropEnum("enum_unit_alat_kondisi");
      await queryInterface.dropEnum("enum_users_role");
    }
  },
};
