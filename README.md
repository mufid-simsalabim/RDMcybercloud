# RDM CyberCloud Kabupaten Cianjur

Portal web modern, responsif penuh, dan *enterprise-grade* untuk **Daftar Link Akses Rapor Digital Madrasah (RDM)** di lingkungan Kementerian Agama Kabupaten Cianjur.

## Struktur Proyek

```text
RDM/
├── index.html          # Halaman utama (Beranda, Panduan, Tentang, Panel Admin, Modal & Drawer)
├── styles.css          # Styling khusus, glassmorphism, tekstur hero, animasi & transisi
├── js/
│   ├── config.js       # Daftar 32 kecamatan Kab. Cianjur, style jenjang, data awal (15 madrasah)
│   ├── dataService.js  # Layer akses data & autentikasi (localStorage, siap migrasi ke Firebase)
│   ├── ui.js           # Utilitas UI (toast, clipboard, theme toggle, XSS escape, CSV download)
│   └── app.js          # Controller utama aplikasi, filter real-time, Grid/Table & CRUD Admin
└── README.md
```

## Cara Menjalankan

Tidak memerlukan instalasi build tool atau Node.js. Anda bisa langsung:
1. Membuka file `index.html` di browser modern (Chrome, Edge, Firefox, Safari).
2. Atau menyajikannya melalui hosting statis seperti Netlify, Vercel, GitHub Pages, Cloudflare Pages, atau cPanel.

## Akses Panel Admin (Mode Demo Lokal)

Klik tombol **Login Admin** di pojok kanan atas header:
- **Username / Email:** `admin` atau `admin@rdmcianjur.go.id`
- **Password:** `cianjur2026`

## Fitur Utama

### Halaman Publik (Read-Only)
- Sticky glassmorphic header dengan badge status **Layanan Aktif**, navigasi (`Beranda`, `Panduan`, `Tentang`), toggle **Light / Dark Mode** (tersimpan di `localStorage`), dan tombol **Login Admin**.
- Pencarian real-time berdasarkan **Nama Madrasah**, **NSM**, atau **Kecamatan** (shortcut keyboard `/`).
- 4 kartu statistik dinamis (Total Madrasah, Total Kecamatan, MI, MTs/MA).
- Filter pill jenjang (`Semua`, `MI`, `MTs`, `MA`), dropdown **Kecamatan**, dan switcher tampilan **Grid / Compact Table**.
- Tombol **Buka RDM ↗** (tab baru) dan **Salin Link** (dengan toast notification *"Link berhasil disalin!"*).

### Panel Admin (Full CRUD)
- Tambah & Edit data madrasah melalui slide-over drawer dengan validasi format URL `https://`.
- Toggle cepat status server (`Aktif` ↔ `Maintenance`) langsung dari tabel.
- Hapus data dengan modal konfirmasi.
- **Export CSV**, **Download Template CSV**, dan **Import CSV** massal.
- Tombol **Reset ke Data Awal** untuk mengembalikan 15 data demo.

## Migrasi ke Firebase (Tahap Produksi)

Seluruh pemanggilan data dan autentikasi dipisahkan di `js/dataService.js` menggunakan antarmuka `Promise`/`async`. Untuk beralih ke Firebase:
1. Isi konfigurasi proyek di `RDMConfig.FIREBASE_CONFIG_TEMPLATE` (`js/config.js`).
2. Ganti implementasi method pada `dataService` (`getAll`, `create`, `update`, `toggleStatus`, `remove`, `bulkImportFromCsv`) ke **Firebase Firestore** (misalnya koleksi `madrasah`).
3. Ganti implementasi `authService` (`signIn`, `signOut`, `getSession`) ke **Firebase Authentication**.
