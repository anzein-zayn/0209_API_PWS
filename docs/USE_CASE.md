# Use Case Diagram — SewaTenda PWS

Sumber diagram untuk diunggah ke G-Docs pada pengumpulan. Aktor mengikuti
matriks role di API: **Admin** (akses penuh) dan **Staf** (operasional,
terbatas). Keduanya adalah pengguna aplikasi Mobile yang sama-sama login
melalui API ini; `pelanggan` adalah data yang dikelola operator, bukan akun.

```mermaid
flowchart LR
    ADMIN([Admin])
    STAF([Staf])

    subgraph SISTEM["API SewaTenda /v1"]
        UC1["Register & Login\n(JWT access + refresh)"]
        UC2["Kelola Kategori"]
        UC3["Kelola Unit Alat\n(+ upload gambar)"]
        UC4["Kelola Pelanggan"]
        UC5["Catat & Ubah Transaksi\n(stok otomatis)"]
        UC6["Proses Pengembalian\n& hitung denda"]
        UC7["Ubah Status Transaksi /\nStatus Denda / Stok"]
        UC8["Lihat Dashboard,\nLaporan & Struk PDF"]
        UC9["Hapus Data\n(master/transaksi/pengembalian)"]
    end

    ADMIN --> UC1
    STAF --> UC1
    ADMIN --> UC2
    ADMIN --> UC3
    ADMIN --> UC4
    STAF --> UC4
    ADMIN --> UC5
    STAF --> UC5
    ADMIN --> UC6
    STAF --> UC6
    ADMIN --> UC7
    STAF --> UC7
    ADMIN --> UC8
    STAF --> UC8
    ADMIN --> UC9
```

## Keterangan use case

| Use case | Admin | Staf | Endpoint utama |
|---|---|---|---|
| Register & Login | ✔ | ✔ | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Kelola kategori | ✔ | lihat saja | `GET/POST /kategori`, `GET/PUT/DELETE /kategori/{id}` |
| Kelola unit alat + gambar | ✔ | lihat saja (+PATCH stok) | `GET/POST/PUT/DELETE /unit-alat`, `PATCH /unit-alat/{id}/stok` |
| Kelola pelanggan | ✔ | ✔ | `GET/POST/PUT /pelanggan`, `DELETE` khusus admin |
| Transaksi & stok otomatis | ✔ | ✔ | `POST/PUT /transaksi`, `PATCH /transaksi/{id}/status` |
| Pengembalian & denda | ✔ | ✔ | `POST/PUT /pengembalian`, `PATCH /pengembalian/{id}/denda` |
| Dashboard, laporan, struk | ✔ | ✔ | `GET /dashboard/summary`, `GET /laporan/{jenis}`, `GET /transaksi/{id}/struk` |
| Hapus data | ✔ | ✖ (403) | Semua `DELETE` khusus admin |
