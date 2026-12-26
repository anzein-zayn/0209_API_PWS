require("dotenv").config();

// Development: utamakan POSTGRES_URL (Supabase), fallback ke DB_* per-host.
// Dialek sqlite hanya untuk pengujian lokal cepat (lihat README).
const development = process.env.POSTGRES_URL
  ? {
      use_env_variable: "POSTGRES_URL",
      dialect: "postgres",
      dialectOptions: {
        ssl: { require: true, rejectUnauthorized: false },
      },
      logging: false,
    }
  : {
      username: process.env.DB_USER || "postgres",
      password: process.env.DB_PASS || "",
      database: process.env.DB_DATABASE || "sewatenda",
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 5432,
      dialect: process.env.DB_DIALECT || "postgres",
      ...(process.env.DB_DIALECT === "sqlite"
        ? { storage: process.env.DB_STORAGE || "dev.sqlite", logging: false }
        : {}),
    };

const production = {
  use_env_variable: "POSTGRES_URL",
  dialect: "postgres",
  dialectOptions: {
    ssl: { require: true, rejectUnauthorized: false },
  },
  logging: false,
};

// Test: sqlite in-memory agar suite jalan tanpa PostgreSQL lokal.
const test = {
  dialect: "sqlite",
  storage: ":memory:",
  logging: false,
};

module.exports = { development, production, test };
