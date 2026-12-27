# ORA Avatar Portrait V1

Empat PNG persegi transparan 256 x 256, diambil dari kepala dan bahu sprite idle asli ORA_Character_Animation_V2. Tidak ada desain wajah baru atau perubahan pada Character Evolution.

- Novice Adventurer
- Adventure Runner
- Crimson Guardian
- Orathian Champion

## Integrasi
- Cocokkan evolution ID dalam manifest.json dengan ID yang digunakan oleh sistem Evolution aktif. Audit mapping lokal sebelum integrasi.
- Gunakan portrait sesuai evolution karakter yang sedang ditampilkan; fallback ke Novice apabila data atau aset tidak tersedia.
- Jangan hardcode level unlock; baca resolver Evolution existing.
- Render avatar pada Home dan You Profile menggunakan komponen Player Identity HUD yang sama.
- Avatar statis; karakter full-body tetap memakai animasi existing.
- Pertahankan aspect ratio 1:1. Gunakan background dan border default dari UI, bukan dari file PNG.
- Avatar Frame dan Wings tetap Upcoming. Tidak ada sistem equip avatar/frame pada V1.
- Audit dengan aset current di repository saat integrasi; paket sumber adalah Character Animation V2 yang tersimpan di Library.
- preview.png adalah contoh galeri pada latar gelap, bukan aset avatar.
