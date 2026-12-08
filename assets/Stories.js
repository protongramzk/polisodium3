/* ==========================================================================
   assets/Stories.js
   Polisodium 3 — Story Database (6 April – 8 Desember 2004)
   - Cuma MC yang menjelajahi dungeon.
   - Epen & Irwan berinteraksi di dunia normal (Semangat Dalam, Alalak).
   - Progresi Floor mengikuti kalender PlayerSystem.js (Apr F1 -> Des F9).
   ========================================================================== */

export const STORIES_DB = [

  /* ========================================================================
     PROLOG & BAB I — KEDATANGAN (6 APRIL 2004)
     Fokus: Perkenalan MC, Epen, Irwan + First Dungeon Encounter (Floor 1)
     ======================================================================== */
  {
    id: "story_2004_04_06_prolog",
    date: "2004-04-06",
    title: "PROLOG: KEDATANGAN",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "6 April 2004. Siang hari di Semangat Dalam, Alalak."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Akhirnya sampai juga kita di Barito Kuala. Jauh bener dari Kalteng!"
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Lumayan pegal di jalan. Tapi suasana pinggir rawa di sini adem juga."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Yang penting kita udah dapat tempat tinggal tetap dulu di sini."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Besok aku mau mulai cek lahan kosong. Rencanaku mau bertani di sini."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Mantap. Kalau aku besok mulai angkut barang di pelabuhan pagi-pagi."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Sorenya baru lanjut kuliah Manajemen. Harus pinter bagi waktu nih."
      },
      {
        type: "SYSTEM",
        text: "Mereka membereskan barang hingga malam tiba..."
      },
      {
        type: "NEXT_TIME",
        hours: 15,
        minutes: 0
      },
      {
        type: "SYSTEM",
        text: "Pukul 22:00. Epen dan Irwan sudah terlelap."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Hhh... capek banget hari ini. Waktunya tidur."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kemari... ke arah rawa..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Hah? Suara siapa tuh? Perasaanku aja kali ya?"
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...masuklah... batasnya sudah terbuka..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Jelas banget suaranya! Epen sama Irwan nggak kebangun sama sekali..."
      },
      {
        type: "SYSTEM",
        text: "Kamu mengantongi kartu dasar dan mengikuti bisikan menuju ujung rawa."
      },
      {
        type: "GIVE_CARD",
        cardId: "card_gunting",
        name: "Gunting",
        qty: 1
      },
      {
        type: "GIVE_CARD",
        cardId: "card_palu",
        name: "Palu",
        qty: 1
      },
      {
        type: "GIVE_IDC",
        amount: 150
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Celah gelap di balik kabut ini... aku harus cek sendirian!"
      },
      {
        type: "OPEN_DUNGEON",
        floor: 1
      }
    ]
  },

  /* ========================================================================
     BAB I — BISIKAN KEMBALI TERDENGAR (14 APRIL 2004)
     ======================================================================== */
  {
    id: "story_2004_04_14_whisper",
    date: "2004-04-14",
    title: "BISIKAN DI BALIK KABUT",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Seminggu lewat, kupikir tempat aneh kemarin cuma mimpi."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kau sudah kembali... lantai pertama masih menunggumu..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Lagi?! Kenapa cuma aku yang bisa dengar suara ini?"
      },
      {
        type: "CHOICE",
        prompt: "Respons terhadap bisikan:",
        options: [
          { text: "FOKUS DENGARKAN", target: "APR14_LISTEN" },
          { text: "SIAPKAN KARTU", target: "APR14_PREP" }
        ]
      },
      {
        type: "LABEL",
        id: "APR14_LISTEN"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Suaranya kayak beresonansi dari air rawa tiap malam."
      },
      {
        type: "GIVE_IDC",
        amount: 80
      },
      {
        type: "LABEL",
        id: "APR14_PREP"
      },
      {
        type: "SYSTEM",
        text: "Kamu mengamankan bekal tambahan untuk masuk ke celah rawa."
      },
      {
        type: "GIVE_ITEM",
        itemId: "medkit",
        name: "MEDKIT",
        qty: 1
      }
    ]
  },

  /* ========================================================================
     BAB I — KEHIDUPAN NORMAL (22 APRIL 2004)
     ======================================================================== */
  {
    id: "story_2004_04_22_normal_life",
    date: "2004-04-22",
    title: "OBROLAN SORE DI ALALAK",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Bibit sayuran di lahan belakang udah mulai tumbuh nih!"
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Keren, Pen. Kalau aku masih adaptasi sama jadwal bongkar muat kapal."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Kamu gimana? Kok belakangan sering kelihatan kurang tidur?"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Haha, aman kok. Cuma susah tidur aja gara-gara suara jangkrik rawa."
      },
      {
        type: "SYSTEM",
        text: "Kamu memilih menyimpan rahasia dungeon dari mereka untuk sementara."
      }
    ]
  },

  /* ========================================================================
     BAB II — DUA KEHIDUPAN (12 MEI 2004)
     ======================================================================== */
  {
    id: "story_2004_05_12_two_lives",
    date: "2004-05-12",
    title: "DUA KEHIDUPAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Bro, aku perhatiin kamu sering keluar tengah malam. Ada masalah?"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Eh, kelihatan banget ya? Cuma lagi nyari angin segar aja, Wan."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Jangan dipendam sendiri kalau ada apa-apa. Kita di perantauan bareng."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Iya, makasih Wan. Nanti kalau udah jelas pasti kuceritain."
      }
    ]
  },

  /* ========================================================================
     BAB II — PETUNJUK BARU DI FLOOR 2 (30 MEI 2004)
     (Mei membuka Floor 2 sesuai aturan PlayerSystem.js)
     ======================================================================== */
  {
    id: "story_2004_05_30_clue",
    date: "2004-05-30",
    title: "JEJAK DI LANTAI DUA",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "Malam hari. Kabut rawa terasa lebih pekat dari bulan lalu."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Akses lantai satu terkunci... tapi tangga ke lantai dua terbuka!"
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kau mulai terbiasa... temukan simbol di kedalaman kedua..."
      },
      {
        type: "GIVE_CARD",
        cardId: "iron_pipe",
        name: "Iron Pipe",
        qty: 1
      },
      {
        type: "OPEN_DUNGEON",
        floor: 2
      }
    ]
  },

  /* ========================================================================
     BAB III — PENYELIDIKAN & KEPERCAYAAN (3 JUNI 2004)
     ======================================================================== */
  {
    id: "story_2004_06_03_confession",
    date: "2004-06-03",
    title: "KEPERCAYAAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Wan, soal yang kamu tanyain bulan lalu... sebenarnya aku nemu tempat aneh."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Tempat aneh gimana maksudmu? Di sekitar rawa Semangat Dalam?"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Iya. Tiap malam ada ruang labirin luas dengan monster yang cuma bisa kumasuki."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Agak susah dipercaya sih... tapi aku tahu kamu bukan tipe tukang ngarang."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Aku nggak bisa ikut masuk, tapi aku bantu catat pola waktu dan logistikmu."
      }
    ]
  },

  /* ========================================================================
     BAB III — PERCOBAAN MEMAHAMI DUNGEON (18 JUNI 2004)
     ======================================================================== */
  {
    id: "story_2004_06_18_experiment",
    date: "2004-06-18",
    title: "CATATAN INVESTIGASI",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Dari catatanmu, celah itu cuma aktif lewat jam 19:00 malam."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Benar. Dan kartu-kartu di tasku cuma bereaksi pas aku di dalam sana."
      },
      {
        type: "GIVE_ITEM",
        itemId: "medkit",
        name: "MEDKIT",
        qty: 2
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Simpan persediaan ini. Jangan nekat kalau kondisi badan lagi drop."
      }
    ]
  },

  /* ========================================================================
     BAB III — MISTERI FLOOR (27 JUNI 2004)
     ======================================================================== */
  {
    id: "story_2004_06_27_floor_mystery",
    date: "2004-06-27",
    title: "STRUKTUR FLOOR",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...setiap bulan menggeser lapisan... floor demi floor..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Jadi lantai dungeon ini berubah mengikuti siklus waktu di dunia luar?!"
      },
      {
        type: "OPEN_DUNGEON",
        floor: 3
      }
    ]
  },

  /* ========================================================================
     BAB IV — PENDALAMAN: AKSES BARU (16 JULI 2004)
     ======================================================================== */
  {
    id: "story_2004_07_16_new_access",
    date: "2004-07-16",
    title: "LORONG LEBIH DALAM",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Arus udara di rawa malam ini narik ke arah selatan jembatan."
      },
      {
        type: "SYSTEM",
        text: "Akses menuju Floor 4 kini telah terbuka."
      },
      {
        type: "OPEN_DUNGEON",
        floor: 4
      }
    ]
  },

  /* ========================================================================
     BAB IV — PERTEMUAN DENGAN PENGHUNI DUNGEON (24 JULI 2004)
     ======================================================================== */
  {
    id: "story_2004_07_24_dweller",
    date: "2004-07-24",
    title: "PENGHUNI KEDALAMAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Tunggu... sosok di ujung koridor itu bukan monster biasa."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kami adalah sisa gema yang terjebak sebelum batas ini tertutup..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Kalian bisa bicara?! Siapa yang bikin tempat ini sebenarnya?"
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kau belum cukup kuat untuk menahan kebenarannya..."
      }
    ]
  },

  /* ========================================================================
     BAB IV — KONSEKUENSI KEKALAHAN (29 JULI 2004)
     ======================================================================== */
  {
    id: "story_2004_07_29_consequence",
    date: "2004-07-29",
    title: "KONSEKUENSI",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "Pagi hari. Tubuhmu terasa remuk setelah terpental keluar dari dungeon."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Ugh... kalau tumbang di dalam, rasa sakitnya kebawa sampai pagi."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Muka kamu pucat banget! Istirahat dulu, jangan maksa masuk malam ini."
      },
      {
        type: "GIVE_ITEM",
        itemId: "medkit",
        name: "MEDKIT",
        qty: 1
      }
    ]
  },

  /* ========================================================================
     BAB V — MEKANISME KARTU (11 AGUSTUS 2004)
     ======================================================================== */
  {
    id: "story_2004_08_11_card_mech",
    date: "2004-08-11",
    title: "RESONANSI KARTU",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Aku baru sadar... kartu-kartu ini menyerap energi dari tiap pertarungan."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Kalau digabung dengan pola yang pas, kekuatannya bisa berlipat!"
      },
      {
        type: "SYSTEM",
        text: "Pemahaman tentang Card Skill & Fusion semakin tajam."
      },
      {
        type: "GIVE_IDC",
        amount: 200
      }
    ]
  },

  /* ========================================================================
     BAB V — ULANG TAHUN EPEN (18 AGUSTUS 2004)
     (Murni kehidupan normal, persahabatan, tanpa unsur supernatural)
     ======================================================================== */
  {
    id: "story_2004_08_18_epen_birthday",
    date: "2004-08-18",
    title: "ULANG TAHUN EPEN",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "18 Agustus 2004. Sore hari yang cerah di teras rumah."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Selamat ulang tahun, Pen! Nih aku bawain martabak manis dari depan jalan."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Wah, repot-repot segala! Makasih banyak, Wan! Kamu juga!"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Semoga panen tahun ini lancar jaya, Pen. Biar dapur kita makin ngebul."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Amin! Senang rasanya merantau jauh tapi tetap punya saudara kayak kalian."
      },
      {
        type: "SYSTEM",
        text: "Mereka bertiga mengobrol dan tertawa santai hingga malam tanpa gangguan apa pun."
      }
    ]
  },

  /* ========================================================================
     BAB V — KEKALAHAN BESAR PERTAMA MC (27 AGUSTUS 2004)
     ======================================================================== */
  {
    id: "story_2004_08_27_major_defeat",
    date: "2004-08-27",
    title: "BATAS KEMAMPUAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Sial... tekanan di lantai lima jauh di luar perkiraanku."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Kalau cuma ngandelin nekat, aku nggak bakal bisa sampai ke dasar."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Mulai besok aku harus lebih rapi ngatur strategi dan koleksi kartu."
      }
    ]
  },

  /* ========================================================================
     SEPTEMBER 2004 — BULAN TENANG
     (Tidak ada main story — dibiarkan bebas untuk eksplorasi & aktivitas normal)
     ======================================================================== */

  /* ========================================================================
     BAB VI — ANOMALI BARU MUNCUL (8 OKTOBER 2004)
     ======================================================================== */
  {
    id: "story_2004_10_08_anomaly",
    date: "2004-10-08",
    title: "ANOMALI OKTOBER",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "Setelah September yang tenang, getaran aneh kembali terasa di udara."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Air sungai pasang nggak wajar malam ini. Aura dungeon terasa berubah..."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...segelnya mulai retak... waktumu tidak banyak..."
      }
    ]
  },

  /* ========================================================================
     BAB VI — AKSES MENUJU AREA LEBIH DALAM (24 OKTOBER 2004)
     ======================================================================== */
  {
    id: "story_2004_10_24_deeper_access",
    date: "2004-10-24",
    title: "GERBANG KEDALAMAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Retakan di ujung lantai enam membuka jalan turun yang baru."
      },
      {
        type: "OPEN_DUNGEON",
        floor: 7
      }
    ]
  },

  /* ========================================================================
     BAB VII — EPEN MENEMUKAN PETUNJUK DI RAWA (11 NOVEMBER 2004)
     ======================================================================== */
  {
    id: "story_2004_11_11_epen_clue",
    date: "2004-11-11",
    title: "TEMUAN DI LAHAN RAWA",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Eh, pas aku gali saluran irigasi dekat rawa tadi, aku nemu batu berukir."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Batu berukir? Simbolnya persis sama kayak sketsa yang pernah kamu gambar!"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Ini... lambang yang ada di gerbang dungeon! Jadi tempat itu terhubung sama tanah ini."
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Aku nggak ngerti urusan mistis kalian, tapi hati-hati kalau ke area rawa sana."
      }
    ]
  },

  /* ========================================================================
     BAB VII — HUBUNGAN BISIKAN DENGAN DUNGEON (23 NOVEMBER 2004)
     ======================================================================== */
  {
    id: "story_2004_11_23_whisper_truth",
    date: "2004-11-23",
    title: "ASAL BISIKAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...aku bukan musuhmu... aku penjaga inti yang memanggil pewaris resonansi..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Jadi selama ini kamu manggil aku supaya dungeon ini nggak meluap ke kota?"
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...benar... hanya kau yang selaras dengan frekuensi rawa ini..."
      },
      {
        type: "OPEN_DUNGEON",
        floor: 8
      }
    ]
  },

  /* ========================================================================
     BAB VIII — ANOMALI BESAR TERJADI (6 DESEMBER 2004)
     ======================================================================== */
  {
    id: "story_2004_12_06_major_anomaly",
    date: "2004-12-06",
    title: "ANOMALI PUNCAK",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "6 Desember 2004. Kabut tebal menyelimuti seluruh Semangat Dalam."
      },
      {
        type: "DIALOG",
        speaker: "IRWAN",
        text: "Lampu pelabuhan sampai padam semua! Ini anomali yang kamu maksud?!"
      },
      {
        type: "DIALOG",
        speaker: "EPEN",
        text: "Air rawa naik cepat banget! Kamu harus ke sana sekarang?"
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Iya. Kalian jaga rumah dan warga sekitar. Aku yang beresin di dalam!"
      }
    ]
  },

  /* ========================================================================
     BAB VIII — LOKASI BARU: FLOOR 9 TERBUKA (7 DESEMBER 2004)
     (Tepat sesuai PlayerSystem.js: date >= 7 Des -> maxFloor = 9)
     ======================================================================== */
  {
    id: "story_2004_12_07_new_location",
    date: "2004-12-07",
    title: "INTI KEDALAMAN",
    once: true,

    steps: [
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Gerbang terdalam akhirnya terbuka. Floor 9... titik pusat semuanya."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...selangkah lagi menuju kebenaran di balik kedatanganmu ke tanah ini..."
      },
      {
        type: "OPEN_DUNGEON",
        floor: 9
      }
    ]
  },

  /* ========================================================================
     BAB VIII — REVELATION (8 DESEMBER 2004)
     ======================================================================== */
  {
    id: "story_2004_12_08_revelation",
    date: "2004-12-08",
    title: "REVELATION",
    once: true,

    steps: [
      {
        type: "SYSTEM",
        text: "8 Desember 2004. Di ruang inti terdalam dungeon."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...kau mengira kepindahanmu ke Semangat Dalam hanyalah kebetulan..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Maksudmu... kepindahanku dari Kalimantan Tengah udah diatur dari awal?!"
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...dungeon ini lahir dari ingatan yang terikat pada garis darahmu..."
      },
      {
        type: "DIALOG",
        speaker: "SUARA_ASING",
        text: "...tanpamu, batas antara dunia ini dan dunia normal akan runtuh..."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Jadi tempat ini bukan penjara... tapi sesuatu yang harus kujaga."
      },
      {
        type: "DIALOG",
        speaker: "MC",
        text: "Apa pun yang menunggu setelah ini, aku siap menghadapinya."
      },
      {
        type: "SYSTEM",
        text: "Babak pertama misteri Polisodium 3 telah terungkap."
      }
    ]
  }
];
