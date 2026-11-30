# EMBERFALL — Bertahan 3 Malam

[![make.fun bounty](https://img.shields.io/badge/bounty-make.fun-orange)](https://make.fun/c/best-survival-game-20261130-2200)
[![survival game](https://img.shields.io/badge/genre-survival-brightgreen)](https://make.fun/c/best-survival-game-20261130-2200)
[![no build step](https://img.shields.io/badge/run-static%20files-blue)](https://make.fun/c/best-survival-game-20261130-2200)

Kamu terdampar di pulau kecil. Bertahanlah **3 malam**: kumpulkan kayu, batu,
dan berry di siang hari, bangun api unggun dan perangkap duri di senja, lalu
tetap di dalam cahaya api saat serigala datang di malam hari. Lapar menguras
terus — dan lebih cepat saat malam. Api membakar 90 detik bahan bakar; isi
ulang dengan kayu. Menang setelah melewati malam ketiga; kalah saat nyawamu 0.

- **Kumpul:** klik pohon → kayu, batu → batu, semak → berry (tumbuh lagi 40 dtk)
- **Bangun:** `1` api unggun (5 kayu + 3 batu), `2` perangkap duri (4 kayu),
  `3` masak daging mentah di dekat api menyala, `4` perban (2 berry)
- **Makan:** `E` (berry dulu, lalu daging matang, lalu daging mentah)
- **Serigala:** muncul tiap malam, mengitari cahaya api, menggigit 12 damage.
  Mereka tidak masuk ke cahaya. Duri melukai mereka; kapakmu juga.
- **Kontrol:** WASD/panah gerak, klik ayun kapak, `1–4` craft, `E` makan,
  `Q` pakai perban, `P` jeda, `M` bisu, Spasi mulai/main lagi
- **Suara:** semua SFX disintesis WebAudio — tanpa file audio

Siklus hari: siang 75 dtk → senja 10 dtk → malam 60 dtk → fajar 10 dtk.
Dunia deterministik dari `?seed=`; `?shot=day|night|build|win` menampilkan
satu adegan siap-screenshot.

## Run it

Buka `game/index.html` langsung di browser desktop, atau sajikan foldernya:

```sh
python3 -m http.server 8000
# buka http://localhost:8000/game/index.html
```

Tidak ada build step, tidak ada dependensi, tidak ada request jaringan.
`main.ts` (Node 22+) menyalin `game/` + `screenshots/` ke `/output` dan
menulis `dossier.json`:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Dibuat untuk kompetisi make.fun
[best-survival-game-20261130-2200](https://make.fun/c/best-survival-game-20261130-2200)
— masuk lewat referral: https://make.fun/r/55pbbzg1
