# BLIN9 — Blueprint Mobile Feed, Unified Creator & Status Pekerjaan

Tanggal: 13 Desember 2026  
Repository: `HobbiGo/blink`  
Branch pemeriksaan: `feature/blin9-social-only-preview-20261213`  
Status dokumen: spesifikasi dan audit inventaris awal; **bukan bukti fitur sudah diimplementasikan**.

## 1. Tujuan

Merapikan pengalaman BLIN9 di HP agar konten menjadi fokus, navigasi mudah dijangkau, dan alat kreator tidak memenuhi layar. Mempertahankan branding BLIN9, akun, autentikasi, database, dan mesin media yang sudah ada. Semua pekerjaan implementasi harus dilakukan di branch Preview. Jangan merge atau deploy ke `main` tanpa persetujuan.

## 2. Desain Mobile Feed

### Header
- Logo resmi BLIN9 di kiri.
- Search dan Inbox/Notifikasi berupa ikon ringkas di kanan.
- Pencarian panjang, bahasa, dan logout berada di halaman/menu yang sesuai, bukan memenuhi header.
- Header sticky dengan latar gelap dan garis pemisah tipis.

### Tab Feed
- Tab horizontal: For You, Following, Live, Clips.
- Dapat digeser pada layar kecil.
- Tab harus mengubah query/konten yang ditampilkan, bukan sekadar dekorasi.
- Hilangkan label berulang dan subjudul yang tidak menambah fungsi.

### Live strip
- Baris horizontal avatar kreator yang sedang live.
- Badge LIVE jelas; nama kreator singkat.
- Hanya tampilkan room aktif dari backend. Jangan membuat avatar, penonton, atau siaran contoh sebagai data nyata.
- Klik kartu membuka room yang sesuai.

### Feed post
- Header: avatar, nama kreator, waktu/konteks, menu.
- Media menjadi fokus dan mempertahankan rasio/aspect ratio sumber. Foto/video tidak diperkecil hanya untuk memberi ruang pada panel.
- Post teks memiliki gaya tipografi yang nyaman dibaca.
- Caption ringkas (sekitar dua baris) dengan aksi selengkapnya.
- Action bar: Like, Komentar, Gift (jika sudah didukung), Share.
- Semua jumlah dan status berasal dari data backend; jangan hardcode angka demo.
- Gunakan pagination/infinite loading yang sudah ada atau implementasikan dengan API Feed yang tersedia.

### Bottom navigation
Lima item: Feed, Discover, Create (+), Clips, Profile.
- Posisi fixed di bawah, memperhitungkan safe area perangkat.
- Ikon dan label kecil, target sentuh tetap nyaman.
- Tombol Create berada di tengah dan membuka Unified Creator.
- Pada mobile, sidebar desktop disembunyikan; desktop tetap mempertahankan navigasi/layout yang sudah ada.

## 3. Unified Creator

Satu pintu Create dengan mode:
1. Text: tulisan, judul, paragraf, quote, caption dan opsional lampiran gambar.
2. Image: satu atau beberapa foto, urutan/preview, caption.
3. Video: upload video, preview, thumbnail/metadata bila pipeline mendukung, caption.

Ketentuan:
- Gunakan endpoint Creator/Media yang telah ada setelah diaudit.
- Upload file ke Cloudflare R2 melalui alur upload yang benar (presigned URL/complete flow bila memang digunakan aplikasi).
- Simpan metadata dan relasi post/media melalui API dan database yang sudah ada.
- Setelah publish sukses, post tampil di Feed dari respons/API backend; jangan hanya menambahkan kartu lokal yang hilang saat refresh.
- Tampilkan progres upload, validasi tipe/ukuran, error yang bisa dipahami, retry yang aman, dan status publish.
- Jangan mengklaim video berhasil diproses sebelum processor menyelesaikan pekerjaannya.

## 4. Live Studio mobile

- Preview video menjadi area terbesar.
- Mode Auto, 2 sisi, 1 sisi jika didukung kamera/layout yang ada.
- Toolbar kontrol kecil di bawah/tepi area video; jangan mengambil porsi utama layar.
- Komentar dan reaksi tidak menutupi konten.
- Start/End harus memanggil lifecycle Live backend yang sesungguhnya.
- Daftar Live Feed hanya menampilkan room aktif/valid.
- Jangan membuat simulasi siaran atau status LIVE palsu.

## 5. Inventaris repository yang teridentifikasi

Dari tree branch `feature/blin9-social-only-preview-20261213`, file/area berikut memang ada:

### Route UI
- `src/app/feed/page.tsx`
- `src/app/following-feed/page.tsx`
- `src/app/following/page.tsx`
- `src/app/clips/page.tsx`
- `src/app/live/page.tsx`
- `src/app/creator-studio/page.tsx`
- `src/app/creator-studio/CreatorProjectsPanel.tsx`
- `src/app/layout.tsx`
- `src/app/globals.css`

### API
- `src/app/api/feed/route.ts`
- `src/app/api/feed/engagement/route.ts`
- `src/app/api/creator/projects/route.ts`
- `src/app/api/creator/projects/[projectId]/route.ts`
- `src/app/api/creator/projects/[projectId]/media/route.ts`
- `src/app/api/creator/projects/[projectId]/publish/route.ts`
- `src/app/api/creator/projects/[projectId]/auto-cut/route.ts`
- `src/app/api/creator/summary/route.ts`
- `src/app/api/live/route.ts`
- `src/app/api/media/upload/route.ts`
- `src/app/api/media/complete/route.ts`
- `src/app/api/media/[mediaId]/route.ts`

### Dokumen dan fondasi media
- `docs/BLIN9_CREATOR_WORKFLOW_IMPLEMENTATION.md`
- `docs/BLIN9_MEDIA_ENGINE_AUDIT_AND_ROADMAP.md`
- `docs/BLIN9_MEDIA_PROCESSOR_PREVIEW.md`
- `docs/BLIN9_PREVIEW_R2_CORS.md`
- `docs/cloudflare-r2-media.md`
- `workers/media-processor/`
- Migrasi database terkait feed/media/live, termasuk `20261203_create_feed_post_media.sql`, `20261203_create_media_assets.sql`, dan migrasi `20261213_*` untuk feed alignment, creator live studio, audio attachments, media engine foundation, dan metadata.

Catatan: keberadaan file/route/migrasi hanya membuktikan artefak ada di branch. Itu **tidak** membuktikan seluruh alur bekerja di browser atau Preview. Perlu membaca implementasi, menjalankan build/test, dan uji end-to-end.

## 6. Status pekerjaan pada saat dokumen dibuat

### Sudah dilakukan dalam sesi ini
- Meninjau metadata repository dan branch Preview.
- Mengidentifikasi inventaris file UI/API/media/database di atas.
- Sebelumnya memperbarui CORS bucket `blin9-preview-media` untuk domain Preview `https://blink-6ykhd7w0n-orbiss.vercel.app`, dengan origins termasuk `https://*.vercel.app`, metode GET/PUT/POST/DELETE/HEAD dan headers `*`. API Cloudflare mengembalikan success. **Upload belum diuji end-to-end**, sehingga belum boleh dianggap terverifikasi.
- Menyusun spesifikasi UI/UX dan instruksi implementasi pada dokumen ini.

### Belum dilakukan / tidak dapat saya klaim selesai
- Belum mengubah komponen Feed atau CSS mobile.
- Belum mengubah Unified Creator atau Live Studio.
- Belum menguji upload foto/video dan publish post dari browser.
- Belum menjalankan lint, TypeScript, build, atau automated tests untuk branch ini.
- Belum menguji tampilan pada perangkat HP dan desktop.
- Belum mengonfirmasi perilaku setiap tombol atau integrasi data live.
- Belum melakukan merge/deploy ke `main`.
- Belum mengubah database atau data akun.

### Catatan kehati-hatian
Pada percobaan awal, beberapa path yang ditebak di root (misalnya `app/feed/page.tsx`) tidak ditemukan. Struktur aplikasi sebenarnya berada di bawah `src/app`. Karena itu implementasi harus dimulai dari file yang benar, bukan menambahkan halaman duplikat.

## 7. Rencana implementasi yang direkomendasikan

1. Audit isi aktual `src/app/feed/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, komponen navigasi, API Feed, dan komponen media.
2. Buat daftar file yang akan disentuh dan risiko regresinya.
3. Implementasikan responsive layout mobile dengan perubahan sekecil mungkin; pertahankan desktop.
4. Sambungkan tab, Live strip, bottom nav, dan action bar ke data/route yang ada.
5. Audit Unified Creator dan gunakan upload/publish API yang ada; jangan membuat alur upload kedua.
6. Uji foto, video, teks, refresh Feed, pagination, Like, Comment, Share, dan Live.
7. Jalankan lint, typecheck, build, dan test yang tersedia.
8. Deploy hanya ke Preview; catat URL, commit, hasil test, screenshot HP/desktop, dan masalah yang belum selesai.
9. Tunggu persetujuan sebelum merge/deploy produksi.

## 8. Kriteria penerimaan

- [ ] Header ringkas, sticky, tidak menutupi konten.
- [ ] Tab For You/Following/Live/Clips benar-benar bekerja.
- [ ] Live strip horizontal hanya memuat room valid.
- [ ] Feed memuat post nyata dari API/database.
- [ ] Media ditampilkan besar dengan rasio yang tepat.
- [ ] Caption expand/collapse berfungsi.
- [ ] Like/Comment/Share bekerja; Gift hanya ditampilkan jika backend mendukung.
- [ ] Bottom nav mengarah ke route yang benar.
- [ ] Create membuka satu composer Text/Image/Video.
- [ ] Upload foto tersimpan ke R2 dan post bertahan setelah refresh.
- [ ] Upload video diproses/ditampilkan sesuai kemampuan processor, dengan status yang jujur.
- [ ] Live start/end benar-benar terhubung ke backend.
- [ ] Tidak ada data demo/fake atau tombol mati.
- [ ] Tidak ada regresi autentikasi, profil, atau desktop.
- [ ] Build dan pengujian lulus di Preview.
- [ ] Main dan database produksi tidak disentuh tanpa persetujuan.

## 9. Prompt ringkas untuk Gemini

Kerjakan blueprint ini pada repository HobbiGo/blink, branch `feature/blin9-social-only-preview-20261213` atau branch kerja Preview baru yang diturunkan darinya. Audit file aktual dahulu. Jangan menebak path. Jangan mengganti database, auth, branding, atau media engine. Jangan membuat data palsu. Implementasikan Mobile Feed dan Unified Creator secara terintegrasi dengan API yang sudah ada. Pertahankan desktop. Jalankan lint/typecheck/build dan uji end-to-end. Laporkan file yang berubah, commit, URL Preview, hasil setiap tes, dan kekurangan yang tersisa. Jangan merge atau deploy ke main.

---
**Pernyataan status:** Dokumen ini adalah blueprint + inventaris awal berbasis tree Git. Bukan laporan bahwa UI/fitur telah selesai atau lolos pengujian.
