require("dotenv").config();
const storageService = require("../services/storageService");

// Membuat bucket Supabase Storage (public) bila belum ada.
// Memakai SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY dari .env lokal.
async function main() {
  const result = await storageService.ensureBucket();
  console.log(
    result.created
      ? `Bucket '${result.bucket}' dibuat (public).`
      : `Bucket '${result.bucket}' sudah ada.`
  );
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Init storage gagal:", err.message);
      process.exit(1);
    });
}

module.exports = { main };
