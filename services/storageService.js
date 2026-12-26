const { createClient } = require("@supabase/supabase-js");
const { httpError } = require("../utils/errors");

// Client Supabase Storage (service role, khusus server). Nilainya dibaca dari
// .env lokal; bila belum diisi, upload menjawab 503 dengan pesan yang jelas.
function bucketName() {
  return process.env.SUPABASE_BUCKET || "unit-alat";
}

function isConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let cachedClient = null;
function getClient() {
  if (!isConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } }
    );
  }
  return cachedClient;
}

function extOf(file) {
  const byMime = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  if (byMime[file.mimetype]) return byMime[file.mimetype];
  const name = file.originalname || "";
  const ext = name.split(".").pop().toLowerCase();
  return ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
}

// Unggah satu file gambar unit -> { url, path }
async function uploadUnitImage(file) {
  const client = getClient();
  if (!client) {
    httpError(
      503,
      "Storage gambar belum dikonfigurasi (SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY)"
    );
  }
  const path = `unit/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extOf(file)}`;
  const { error } = await client.storage
    .from(bucketName())
    .upload(path, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });
  if (error) {
    throw new Error(`upload storage gagal: ${error.message}`);
  }
  const { data } = client.storage.from(bucketName()).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

// Hapus objek berdasarkan URL publiknya; kegagalan diabaikan (best effort).
async function deleteByUrl(url) {
  const client = getClient();
  if (!client || !url) return;
  const marker = `/${bucketName()}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return;
  const path = decodeURIComponent(url.slice(idx + marker.length).split("?")[0]);
  try {
    await client.storage.from(bucketName()).remove([path]);
  } catch {
    // best effort: file yatim di storage tidak memblokir operasi data
  }
}

// Buat bucket bila belum ada (dipakai scripts/initStorage.js).
async function ensureBucket() {
  const client = getClient();
  if (!client) {
    throw new Error(
      "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY belum diisi di .env"
    );
  }
  const bucket = bucketName();
  const { data, error } = await client.storage.listBuckets();
  if (error) throw error;
  if (data.some((b) => b.name === bucket)) {
    return { bucket, created: false };
  }
  const { error: createError } = await client.storage.createBucket(bucket, {
    public: true,
  });
  if (createError) throw createError;
  return { bucket, created: true };
}

module.exports = { bucketName, isConfigured, uploadUnitImage, deleteByUrl, ensureBucket };
