# Entity Relationship Diagram (ERD) — SewaTenda PWS

Sumber diagram untuk diunggah ke G-Docs pada pengumpulan. Terjemahan dari
`sql/schema.sql` versi PHP ke model Sequelize (`models/`).

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "memiliki"
    kategori ||--o{ unit_alat : "memiliki"
    pelanggan ||--o{ transaksi : "melakukan"
    unit_alat ||--o{ transaksi : "disewa dalam"
    transaksi ||--o| pengembalian : "menghasilkan"

    users {
        int id PK
        string nama
        string email UK
        string password
        enum role "admin | staf"
        int aktif "1=aktif, 0=logout"
        datetime created_at
    }
    refresh_tokens {
        int id PK
        int id_user FK
        string token_hash UK "SHA-256 refresh token"
        int revoked "0/1"
        datetime expires_at
        datetime created_at
    }
    kategori {
        int id_kategori PK
        string nama
        text deskripsi
        string ikon
        int aktif
        datetime created_at
        datetime updated_at
    }
    unit_alat {
        int id_unit PK
        int id_kategori FK
        string nama_unit
        int stok
        enum kondisi "baik | rusak_ringan | rusak_berat"
        decimal harga_per_hari
        text gambar_url "Supabase Storage"
        datetime created_at
        datetime updated_at
    }
    pelanggan {
        int id_pelanggan PK
        string nama
        string no_telepon
        text alamat
        text catatan
        datetime created_at
        datetime updated_at
    }
    transaksi {
        int id_transaksi PK
        int id_pelanggan FK
        int id_unit FK
        int jumlah
        date tanggal_sewa
        date tanggal_kembali_rencana
        decimal total_biaya
        enum status "disewa | dikembalikan | terlambat"
        datetime created_at
        datetime updated_at
    }
    pengembalian {
        int id_pengembalian PK
        int id_transaksi FK "UNIQUE"
        date tanggal_aktual
        int terlambat_hari
        decimal denda
        enum status_denda "belum_bayar | lunas"
        text catatan
        datetime created_at
        datetime updated_at
    }
```

## Keterangan relasi

| Relasi | Kardinalitas | Kunci |
|---|---|---|
| users → refresh_tokens | 1 ke banyak, cascade delete | `refresh_tokens.id_user` |
| kategori → unit_alat | 1 ke banyak, restrict delete | `unit_alat.id_kategori` |
| pelanggan → transaksi | 1 ke banyak, restrict delete | `transaksi.id_pelanggan` |
| unit_alat → transaksi | 1 ke banyak, restrict delete | `transaksi.id_unit` |
| transaksi → pengembalian | 1 ke maksimum 1, unik | `pengembalian.id_transaksi` UNIQUE |

Lima entitas utama: `kategori`, `unit_alat`, `pelanggan`, `transaksi`,
`pengembalian`. Tabel `users` dan `refresh_tokens` adalah entitas pendukung
autentikasi (bukan fitur CRUDS), dan tidak ada tabel penghubung many-to-many.
