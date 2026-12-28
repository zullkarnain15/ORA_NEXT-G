# ORA Title Nameplate V1

Paket aset statis untuk ORA_NEXT-G. Berisi 9 frame PNG RGBA transparan, 3 family, metadata, preset Text Title, dan preview. Tidak ada animasi, sprite sequence, GIF, atau particle system.

## Koleksi
- Classic: Bronze, Silver, Gold
- Royal: Emerald, Imperial Gold, Amethyst
- Elemental: Inferno, Frost, Thunder

## Integrasi
- Gunakan `manifest.json` sebagai katalog aset awal. Path relatif terhadap folder paket. ID aset stabil; label dapat dikonfigurasi.
- Semua PNG menggunakan kanvas 768 × 160 piksel. Pertahankan aspect ratio 4.8:1; jangan stretch. Semua frame kosong dari tulisan.
- Tempatkan teks secara dinamis di tengah `textSafeArea` (x, y, width, height dalam koordinat kanvas). Pada render responsif, kalikan semua koordinat dengan skala gambar. Pastikan area teks cukup lebar, tidak menimpa ornamen, tidak terpotong, dan tetap nyaman dibaca di layar HP. Area aman adalah rekomendasi awal dari visual, bukan batas font absolut.
- Pilih font RPG/pixel yang sudah tersedia dan terbaca baik. Gunakan ukuran yang nyaman; pada judul panjang, perluas nameplate dalam batas layout atau tampilkan ellipsis dengan akses nama lengkap. Jangan memaksa font jadi sangat kecil.
- Untuk display type TEXT, tidak ada frame atau background. Gunakan preset warna solid/gradient statis serta outline dan glow opsional dari `text-title-presets.json`. Ornamen kecil dapat diaktifkan bila sesuai; tidak ada efek bergerak.
- Rarity, family, display type, warna teks, dan pilihan frame independen satu sama lain. Jangan menjadikan preset kosmetik sebagai aturan unlock.
- Admin Center mengatur katalog, unlock rules, dan preview. Satu Title aktif per pemain; ownership permanen. Aset bukan implementasi backend ataupun frontend.
- Gunakan PNG lokal dan jangan mengambil URL eksternal untuk render. Preview memakai contoh teks yang tidak tertanam ke file PNG aset.
- Uji tampilan portrait mobile dan nama pendek/panjang pada ORA sebelum merge/deploy.

## File
- `nameplates/<family>/<variant>.png`: 9 aset produksi statis
- `manifest.json`: metadata katalog
- `text-title-presets.json`: 9 preset warna dan 6 warna rarity default
- `preview.png`: galeri tanpa teks
- `preview-with-text.png`: contoh teks dinamis (sekadar mockup)
