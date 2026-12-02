/**
 * ============================================================
 * CBT BAHASA — Layanan Laporan & Pengaturan (Reports & Settings Services)
 * ============================================================
 */

const { query, queryOne, ensureSchema, getPool } = require('../db');
const { getAuthContext, DEFAULT_GOOGLE_CLIENT_ID, generateDeviceTrustToken } = require('../auth');
const { createResponse, logActivity, generateCertificateCode } = require('./common');

async function runDiagnostics() {
  const report = {
    timestamp: new Date().toISOString(),
    databaseConnected: false,
    databaseType: 'PostgreSQL (Vercel / Supabase / Neon)',
    tables: [],
    ujianPreview: [],
    errors: []
  };

  try {
    await ensureSchema();
    report.databaseConnected = true;

    const tables = ['peserta', 'dosen', 'admin', 'ujian', 'soal', 'bank_soal', 'hasil_ujian', 'log_aktivitas', 'pengaturan_sistem'];
    for (const t of tables) {
      try {
        const res = await query(`SELECT count(*) FROM "${t}"`);
        report.tables.push({ name: t, exists: true, rowCount: parseInt(res.rows[0].count, 10) });
      } catch (errTable) {
        report.tables.push({ name: t, exists: false, rowCount: 0 });
        report.errors.push(`Tabel "${t}" gagal dibaca: ` + errTable.message);
      }
    }

    report.sheets = report.tables;
    const preview = await query('SELECT "ID_Ujian", "Nama_Ujian", "ID_Dosen_Pembuat", "Status", "Tanggal_Buka", "Tanggal_Tutup" FROM ujian LIMIT 5');
    report.ujianPreview = preview.rows;
  } catch (err) {
    report.errors.push('Koneksi database gagal: ' + err.message);
  }

  report.ok = report.databaseConnected && report.errors.length === 0;
  return createResponse(true, report, 'Diagnostik database berhasil dijalankan.');
}


async function getAllExamsAdmin() {
  const examsRes = await query('SELECT * FROM ujian ORDER BY "Tanggal_Buka" DESC NULLS LAST');
  const dosenRes = await query('SELECT "ID_Dosen", "Nama" FROM dosen');
  const pesertaRes = await query('SELECT "ID_Ujian_Target" FROM peserta');
  const hasilRes = await query(`SELECT "ID_Ujian" FROM hasil_ujian WHERE "Status" = 'Selesai'`);
  const soalRes = await query('SELECT "ID_Ujian", "Sesi" FROM soal');

  const dosenMap = {};
  dosenRes.rows.forEach((d) => (dosenMap[d.ID_Dosen] = d.Nama));

  const enriched = examsRes.rows.map((u) => {
    const namaDosen = dosenMap[u.ID_Dosen_Pembuat] || (u.ID_Dosen_Pembuat === 'ADMIN' ? 'Admin (Dikelola Langsung)' : u.ID_Dosen_Pembuat);
    const totalPeserta = pesertaRes.rows.filter((p) => p.ID_Ujian_Target === u.ID_Ujian).length;
    const selesai = hasilRes.rows.filter((h) => h.ID_Ujian === u.ID_Ujian).length;
    const soalUjian = soalRes.rows.filter((s) => s.ID_Ujian === u.ID_Ujian);
    const sesiSet = new Set(soalUjian.map((s) => s.Sesi));

    return {
      ...u,
      namaDosen,
      totalPeserta,
      pesertaSelesai: selesai,
      jumlahSoal: soalUjian.length,
      jumlahSesi: sesiSet.size
    };
  });

  return createResponse(true, enriched, 'OK');
}

async function reassignExamLecturer(idUjian, idDosenBaru) {
  const finalVal = idDosenBaru && idDosenBaru.trim() !== '' ? idDosenBaru : 'ADMIN';
  await query(`UPDATE ujian SET "ID_Dosen_Pembuat" = $1 WHERE "ID_Ujian" = $2`, [finalVal, idUjian]);
  await logActivity('Administrator', 'Admin', 'Ubah Dosen Pengampu', `${idUjian} → ${finalVal}`);
  return createResponse(true, { ID_Dosen_Pembuat: finalVal }, 'Penugasan dosen berhasil diperbarui.');
}

async function getAdminDashboardData() {
  const pCount = await query('SELECT count(*) FROM peserta');
  const uCount = await query(`SELECT count(*) FROM ujian WHERE "Status" = 'Aktif'`);
  const hasilRes = await query(`SELECT "Skor_Total", "Status_Lulus" FROM hasil_ujian WHERE "Status" = 'Selesai'`);
  const logRes = await query('SELECT * FROM log_aktivitas ORDER BY "Timestamp" DESC LIMIT 8');

  const totalPeserta = parseInt(pCount.rows[0].count, 10);
  const ujianAktif = parseInt(uCount.rows[0].count, 10);
  const hasil = hasilRes.rows;

  const skorList = hasil.map((h) => Number(h.Skor_Total)).filter((n) => !isNaN(n));
  const rataRata = skorList.length ? Math.round(skorList.reduce((a, b) => a + b, 0) / skorList.length) : 0;
  const lulus = hasil.filter((h) => h.Status_Lulus === 'Lulus').length;
  const tingkatKelulusan = hasil.length ? ((lulus / hasil.length) * 100).toFixed(1) : '0.0';

  const bucketLabels = ['<420', '420-460', '461-500', '501-550', '551-600', '>600'];
  const bucketCounts = { '<420': 0, '420-460': 0, '461-500': 0, '501-550': 0, '551-600': 0, '>600': 0 };
  skorList.forEach((s) => {
    if (s < 420) bucketCounts['<420']++;
    else if (s <= 460) bucketCounts['420-460']++;
    else if (s <= 500) bucketCounts['461-500']++;
    else if (s <= 550) bucketCounts['501-550']++;
    else if (s <= 600) bucketCounts['551-600']++;
    else bucketCounts['>600']++;
  });
  const distribusi = bucketLabels.map((label) => ({ label, count: bucketCounts[label] }));

  // Metrik Live Penggunaan Database & Kuota Free Tier (PostgreSQL / Neon / Vercel)
  const dbUsage = {
    usedBytes: 0,
    usedMB: '0.00',
    maxMB: 512, // Standar Free Tier Neon / Vercel Postgres
    percentUsed: 0,
    statusText: 'Aman (<70%)',
    tableStats: []
  };

  try {
    const sizeRes = await query(`SELECT pg_database_size(current_database()) AS db_bytes`);
    if (sizeRes.rows.length) {
      const bytes = parseInt(sizeRes.rows[0].db_bytes, 10) || 0;
      const mb = bytes / (1024 * 1024);
      dbUsage.usedBytes = bytes;
      dbUsage.usedMB = mb.toFixed(2);
      dbUsage.percentUsed = parseFloat(((mb / 512) * 100).toFixed(2));
      dbUsage.statusText = mb > 450 ? 'Kritis (>90%)' : mb > 350 ? 'Peringatan (>70%)' : 'Optimal (<70%)';
    }

    const tStats = await query(`
      SELECT 
        c.relname AS table_name,
        c.reltuples::bigint AS row_estimate,
        pg_total_relation_size(c.oid) AS total_bytes
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY total_bytes DESC LIMIT 6
    `);
    dbUsage.tableStats = tStats.rows.map((r) => ({
      name: r.table_name,
      rows: Math.max(0, parseInt(r.row_estimate, 10) || 0),
      sizeKB: (parseInt(r.total_bytes, 10) / 1024).toFixed(1)
    }));
  } catch (errDbSize) {
    console.warn('[DB Usage Query Non-Fatal]', errDbSize.message);
  }

  return createResponse(
    true,
    {
      totalPeserta,
      ujianAktif,
      rataRata,
      tingkatKelulusan,
      totalHasilSelesai: hasil.length,
      lulus,
      tidakLulus: hasil.length - lulus,
      distribusi,
      recentLogs: logRes.rows,
      dbUsage
    },
    'OK'
  );
}

async function getGlobalReport(filterUjian) {
  let sql = `
    SELECT h."ID_Hasil", h."ID_Peserta", h."Nama_Peserta", h."ID_Ujian",
           h."Skor_Listening", h."Skor_Grammar", h."Skor_Reading",
           h."Scaled_Listening", h."Scaled_Grammar", h."Scaled_Reading",
           h."Skor_Total", h."Skema_Skor", h."Level_CEFR", h."Jumlah_Pelanggaran",
           h."Status_Lulus", h."Waktu_Mulai", h."Waktu_Selesai", h."Status",
           u."Nama_Ujian", u."Passing_Score"
    FROM hasil_ujian h
    LEFT JOIN ujian u ON u."ID_Ujian" = h."ID_Ujian"
    WHERE h."Status" = 'Selesai'`;
  const params = [];
  if (filterUjian) {
    sql += ' AND h."ID_Ujian" = $1';
    params.push(filterUjian);
  }
  sql += ' ORDER BY h."Skor_Total" DESC';

  const { rows } = await query(sql, params);
  const enriched = rows.map((r) => ({
    ...r,
    verifyCode: generateCertificateCode(r.ID_Hasil, r.ID_Peserta, r.Skor_Total)
  }));
  return createResponse(true, enriched, 'OK');
}

async function getRombelComparison(idUjian) {
  const pRes = await query('SELECT "ID_Peserta", "Rombel" FROM peserta');
  const pesertaMap = {};
  pRes.rows.forEach((p) => (pesertaMap[p.ID_Peserta] = p.Rombel || 'Umum'));

  let sql = `SELECT * FROM hasil_ujian WHERE "Status" = 'Selesai'`;
  const params = [];
  if (idUjian) {
    sql += ' AND "ID_Ujian" = $1';
    params.push(idUjian);
  }

  const { rows: hasil } = await query(sql, params);
  const groups = {};

  hasil.forEach((h) => {
    const rombel = pesertaMap[h.ID_Peserta] || 'Umum';
    if (!groups[rombel]) groups[rombel] = [];
    groups[rombel].push(h);
  });

  const comparison = Object.keys(groups).map((rombel) => {
    const list = groups[rombel];
    const total = list.length;
    const skorList = list.map((h) => Number(h.Skor_Total) || 0);
    const rataRata = total ? Math.round(skorList.reduce((a, b) => a + b, 0) / total) : 0;
    const lulus = list.filter((h) => h.Status_Lulus === 'Lulus').length;
    const tingkatKelulusan = total ? Math.round((lulus / total) * 100) : 0;
    const tertinggi = total ? Math.max(...skorList) : 0;
    const terendah = total ? Math.min(...skorList) : 0;

    return {
      rombel,
      totalPeserta: total,
      rataRata,
      lulus,
      tidakLulus: total - lulus,
      tingkatKelulusan,
      tertinggi,
      terendah
    };
  });

  comparison.sort((a, b) => b.rataRata - a.rataRata);
  return createResponse(true, comparison, 'OK');
}

async function getActivityLog(limit) {
  const lim = Number(limit) || 50;
  const { rows } = await query('SELECT * FROM log_aktivitas ORDER BY "Timestamp" DESC LIMIT $1', [lim]);
  return createResponse(true, rows, 'OK');
}

// ────────────────────────────────────────────────────────────
// 9. PENGATURAN SISTEM & UPLOAD MEDIA
// ────────────────────────────────────────────────────────────
async function getSystemSettings() {
  const { rows } = await query('SELECT * FROM pengaturan_sistem');
  const config = {};
  rows.forEach((r) => (config[r.Key] = r.Value));

  if (!config.googleClientId) {
    config.googleClientId = (process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID || '').trim();
  }
  config.hasEnvGoogleClientId = Boolean((process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID.trim()) || DEFAULT_GOOGLE_CLIENT_ID);
  if (!config.googleAuthMode) {
    config.googleAuthMode = 'google_direct';
  }

  const auth = getAuthContext();
  if (!auth) {
    // Hanya kembalikan kunci konfigurasi antarmuka publik sebelum login
    return createResponse(
      true,
      {
        appName: config.appName || 'CBT Bahasa',
        institutionName: config.institutionName || '',
        loginBgUrl: config.loginBgUrl || '',
        googleClientId: config.googleClientId || '',
        googleAuthMode: config.googleAuthMode || 'google_direct',
        scoringMode: config.scoringMode || 'toefl_itp',
        skalaMin: config.skalaMin || '310',
        skalaMax: config.skalaMax || '677'
      },
      'OK'
    );
  }

  if (auth && (auth.role === 'admin' || auth.role === 'dosen')) {
    const staffTable = auth.role === 'admin' ? 'admin' : 'dosen';
    const staffIdCol = auth.role === 'admin' ? 'ID_Admin' : 'ID_Dosen';
    const staffRow = await queryOne(`SELECT "Email", "Nama" FROM "${staffTable}" WHERE "${staffIdCol}" = $1`, [auth.userId]);
    if (staffRow && staffRow.Email) {
      config.rememberedStaff = {
        email: String(staffRow.Email).trim().toLowerCase(),
        nama: staffRow.Nama || auth.name || '',
        role: auth.role,
        deviceTrustToken: generateDeviceTrustToken(auth.userId, auth.role, staffRow.Email)
      };
    }
  }

  return createResponse(true, config, 'OK');
}

async function saveSystemSettings(settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') {
    return createResponse(false, null, 'Data pengaturan tidak valid.');
  }

  for (const [key, val] of Object.entries(settingsObj)) {
    await query(
      `INSERT INTO pengaturan_sistem ("Key", "Value")
       VALUES ($1, $2)
       ON CONFLICT ("Key") DO UPDATE SET "Value" = EXCLUDED."Value"`,
      [key, String(val)]
    );
  }

  await logActivity('Administrator', 'Admin', 'Ubah Pengaturan Sistem', JSON.stringify(settingsObj));
  return createResponse(true, null, 'Pengaturan berhasil disimpan.');
}

/**
 * Muat Paket Uji Coba (Dummy) — 1x Klik (Idempotent):
 * - Paket 1: TOEFL ITP Inggris (16 soal + 4 audio dialog/kuliah asli)
 * - Paket 2: TOAFL Bahasa Arab RTL (10 soal, Mode Per-Seksi 0–100)
 * - 3 Kode Akses Peserta Uji Coba (DEMO-EN01, DEMO-EN02, DEMO-AR01)
 */
async function seedDummyDemoData() {
  const now = new Date();
  const buka = new Date(now.getTime() - 3600 * 1000).toISOString();
  const tutup = new Date(now.getTime() + 30 * 86400 * 1000).toISOString();

  // 1. Paket Ujian Dummy 1: TOEFL ITP Bahasa Inggris (Lengkap Audio & Reading)
  await query(
    `INSERT INTO ujian ("ID_Ujian", "Kode_Ujian", "Nama_Ujian", "Deskripsi", "ID_Dosen_Pembuat", "Durasi_Menit", "Passing_Score", "Tanggal_Buka", "Tanggal_Tutup", "Status", "Acak_Jawaban", "Kunci_Setelah_Submit", "Acak_Soal", "Skema_Skor")
     VALUES ($1, $1, $2, $3, 'ADMIN', 45, 500, $4, $5, 'Aktif', TRUE, TRUE, TRUE, 'toefl_itp')
     ON CONFLICT ("ID_Ujian") DO UPDATE
       SET "Status" = 'Aktif', "Tanggal_Buka" = EXCLUDED."Tanggal_Buka", "Tanggal_Tutup" = EXCLUDED."Tanggal_Tutup"`,
    [
      'UJN-DEMO-EN',
      'Uji Coba TOEFL ITP (Inggris + Audio & Bacaan)',
      'Paket simulasi lengkap 3 seksi: Listening (audio dialog & kuliah asli), Structure, dan Reading Comprehension (skala resmi ETS 310–677).',
      buka,
      tutup
    ]
  );

  // 2. Paket Ujian Dummy 2: TOAFL Bahasa Arab (RTL + Mode Per-Seksi 0-100)
  await query(
    `INSERT INTO ujian ("ID_Ujian", "Kode_Ujian", "Nama_Ujian", "Deskripsi", "ID_Dosen_Pembuat", "Durasi_Menit", "Passing_Score", "Tanggal_Buka", "Tanggal_Tutup", "Status", "Acak_Jawaban", "Kunci_Setelah_Submit", "Acak_Soal", "Skema_Skor")
     VALUES ($1, $1, $2, $3, 'ADMIN', 30, 70, $4, $5, 'Aktif', TRUE, TRUE, TRUE, 'single_section_100')
     ON CONFLICT ("ID_Ujian") DO UPDATE
       SET "Status" = 'Aktif', "Tanggal_Buka" = EXCLUDED."Tanggal_Buka", "Tanggal_Tutup" = EXCLUDED."Tanggal_Tutup"`,
    [
      'UJN-DEMO-AR',
      'Uji Coba TOAFL Bahasa Arab (RTL — Skala 0–100)',
      'Paket simulasi Bahasa Arab (Qawa\'id & Fahmul Maqru\') dengan dukungan tata letak rata kanan (RTL) dan skema penilaian persentase 0–100.',
      buka,
      tutup
    ]
  );

  const enPassage1 = '<p><b>The Evolution of Academic Libraries</b></p><p>Over the past two decades, university libraries have undergone a profound transformation. Traditionally viewed as quiet repositories of printed volumes, modern academic libraries now function as collaborative learning hubs. While physical book collections remain valuable, institutions increasingly invest in digital databases, open-access repositories, and multimedia production studios.</p><p>In addition to technological upgrades, librarians have expanded their roles from catalog managers to information literacy educators. They actively guide students in evaluating credible sources, managing bibliographic citations, and navigating peer-reviewed journals in an era of rapid information growth.</p>';
  const enPassage2 = '<p><b>Cognitive Benefits of Bilingualism</b></p><p>Psycholinguistic studies consistently demonstrate that regularly using two or more languages strengthens executive control functions in the human brain. Bilingual individuals constantly select the appropriate language while inhibiting interference from the other, a mental workout that enhances attention switching and problem-solving skills.</p><p>Furthermore, longitudinal research indicates that lifelong bilingualism may contribute to cognitive reserve, helping maintain mental agility well into older adulthood.</p>';

  const enQuestions = [
    ['SOL-DEMO-EN01', 'Listening', 1, 'What does the woman mean regarding the overdue textbook?', '', '/audio/dummy/toefl_partA_q1.wav', 'The man must pay double the late fee.', 'The man will not be charged a late fee this week.', 'The library will remain closed until next week.', 'The textbook cannot be returned today.', 'B'],
    ['SOL-DEMO-EN02', 'Listening', 2, 'What will the man probably do tonight?', '', '/audio/dummy/toefl_partA_q2.wav', 'Collect new microscope samples in the lab.', 'Ask Professor Miller for an extension.', 'Finish formatting the charts for his lab report.', 'Attend an evening biology seminar.', 'C'],
    ['SOL-DEMO-EN03', 'Listening', 3, '[Long Conversation — Question 1] Why does Sarah want to join the Academic Writing Workshop?', '', '/audio/dummy/toefl_partB_conv.wav', 'She wants to improve her thesis citations.', 'She is required to teach a writing class.', 'She wants to apply for a job at the Language Center.', 'She needs extra credit for her afternoon lecture.', 'A'],
    ['SOL-DEMO-EN04', 'Listening', 4, '[Long Conversation — Question 2] What is mentioned about the workshop registration?', '', '/audio/dummy/toefl_partB_conv.wav', 'Students must pay a thirty-dollar registration fee.', 'It is held every Friday morning in Room 204.', 'It is free for students, but limited to thirty seats.', 'Registration is only available in person at the library.', 'C'],
    ['SOL-DEMO-EN05', 'Listening', 5, '[Academic Lecture — Question 1] According to the lecture, how do mangrove roots protect coastal villages?', '', '/audio/dummy/toefl_partC_talk.wav', 'By filtering drinking water for local residents.', 'By absorbing wave energy to reduce storm damage and erosion.', 'By blocking saltwater from entering nearby rivers.', 'By attracting fish species away from deep oceans.', 'B'],
    ['SOL-DEMO-EN06', 'Listening', 6, '[Academic Lecture — Question 2] Why are mangrove forests considered essential in slowing climate change?', '', '/audio/dummy/toefl_partC_talk.wav', 'They grow faster than any other plant on Earth.', 'They reflect sunlight back into the atmosphere.', 'They store up to four times more carbon per hectare than terrestrial rainforests.', 'They require very little water to survive dry seasons.', 'C'],
    ['SOL-DEMO-EN07', 'Structure', 7, 'The new digital library system, along with several study lounges, ___ scheduled to open next Monday.', '', '', 'are', 'is', 'were', 'have been', 'B'],
    ['SOL-DEMO-EN08', 'Structure', 8, 'Not only ___ the scholarship requirements, but she also published an article in an international journal.', '', '', 'she met', 'did she meet', 'she did meet', 'met she', 'B'],
    ['SOL-DEMO-EN09', 'Structure', 9, 'Had the researchers analyzed the water samples earlier, they ___ the source of contamination much sooner.', '', '', 'would identify', 'will have identified', 'would have identified', 'identified', 'C'],
    ['SOL-DEMO-EN10', 'Structure', 10, 'The professor recommended that every graduate student ___ the research ethics seminar before collecting field data.', '', '', 'attends', 'attended', 'attend', 'attending', 'C'],
    ['SOL-DEMO-EN11', 'Structure', 11, 'Despite ___ heavy rainfall throughout the morning, the outdoor cultural exhibition attracted hundreds of visitors.', '', '', 'of the', 'the', 'it was', 'that there was', 'B'],
    ['SOL-DEMO-EN12', 'Reading', 12, 'What is the main topic of the passage?', enPassage1, '', 'The decline in university enrollment worldwide.', 'How modern academic libraries have evolved in function and services.', 'The cost of printing traditional textbooks.', 'Why physical books have been completely replaced by e-books.', 'B'],
    ['SOL-DEMO-EN13', 'Reading', 13, 'According to the passage, how has the role of librarians expanded?', enPassage1, '', 'They now serve as information literacy educators guiding source evaluation.', 'They exclusively repair damaged printed manuscripts.', 'They focus solely on building maintenance and acoustics.', 'They write peer-reviewed articles for graduate students.', 'A'],
    ['SOL-DEMO-EN14', 'Reading', 14, "The word 'repositories' in paragraph 1 is closest in meaning to ___.", enPassage1, '', 'laboratories', 'storage places', 'bookstores', 'auditoriums', 'B'],
    ['SOL-DEMO-EN15', 'Reading', 15, 'According to the passage, what is one major advantage of bilingualism?', enPassage2, '', 'It eliminates the need to study formal grammar.', 'It strengthens executive control, attention switching, and problem-solving skills.', 'It guarantees fluency in all global languages automatically.', 'It reduces the amount of sleep required by adult learners.', 'B'],
    ['SOL-DEMO-EN16', 'Reading', 16, 'What does longitudinal research suggest about lifelong bilingualism?', enPassage2, '', 'It only benefits children under the age of ten.', "It slows down reading comprehension in a person's native language.", 'It contributes to cognitive reserve and mental agility in older adulthood.', 'It has no measurable effect on brain function.', 'C']
  ];

  for (const q of enQuestions) {
    await query(
      `INSERT INTO soal ("ID_Soal", "ID_Ujian", "Sesi", "Nomor", "Pertanyaan", "Passage_Teks", "Link_Audio", "Pilihan_A", "Pilihan_B", "Pilihan_C", "Pilihan_D", "Jawaban_Benar", "Poin")
       VALUES ($1, 'UJN-DEMO-EN', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)
       ON CONFLICT ("ID_Soal") DO NOTHING`,
      q
    );
  }

  const arPassage = '<p dir="rtl"><b>أَهَمِّيَّةُ تَعَلُّمِ اللُّغَةِ الْعَرَبِيَّةِ فِي الْعَصْرِ الْحَدِيثِ</b></p><p dir="rtl">تُعَدُّ اللُّغَةُ الْعَرَبِيَّةُ مِنْ أَهَمِّ اللُّغَاتِ الْعَالَمِيَّةِ وَأَكْثَرِهَا انْتِشَارًا، وَهِيَ إِحْدَى اللُّغَاتِ الرَّسْمِيَّةِ فِي مُنَظَّمَةِ الْأُمَمِ الْمُتَّحِدَةِ. يَسْعَى كَثِيرٌ مِنَ الطُّلَّابِ فِي الْجَامِعَاتِ الْإِسْلَامِيَّةِ إِلَى إِتْقَانِ مَهَارَاتِ اللُّغَةِ الْعَرَبِيَّةِ الْأَرْبَعِ: الِاسْتِمَاعِ، وَالْكَلَامِ، وَالْقِرَاءَةِ، وَالْكِتَابَةِ.</p><p dir="rtl">وَمَعَ تَطَوُّرِ التِّكْنُولُوجْيَا الرَّقْمِيَّةِ، أَصْبَحَ تَعَلُّمُ اللُّغَةِ الْعَرَبِيَّةِ وَتَقْيِيمُهَا أَكْثَرَ سُهُولَةً عَبْرَ الْمِنَصَّاتِ التَّعْلِيمِيَّةِ وَالِاخْتِبَارَاتِ الْإِلِكْتُرُونِيَّةِ الْحَدِيثَةِ.</p>';

  const arQuestions = [
    ['SOL-DEMO-AR01', 'Structure', 1, 'اِخْتَرِ الْجُمْلَةَ الصَّحِيحَةَ نَحْوِيًّا: «ذَهَبَ ___ إِلَى الْمَكْتَبَةِ الْجَامِعِيَّةِ صَبَاحًا.»', '', '', 'الطَّالِبَ', 'الطَّالِبُ', 'الطَّالِبِ', 'طَالِبًا', 'B'],
    ['SOL-DEMO-AR02', 'Structure', 2, 'أَكْمِلِ الْفَرَاغَ بِالْكَلِمَةِ الْمُنَاسِبَةِ: «قَرَأَتْ فَاطِمَةُ ___ جَدِيدًا فِي اللُّغَةِ الْعَرَبِيَّةِ.»', '', '', 'كِتَابٌ', 'كِتَابٍ', 'كِتَابًا', 'الْكِتَابُ', 'C'],
    ['SOL-DEMO-AR03', 'Structure', 3, '«الْمُعَلِّمُونَ ___ الدَّرْسَ بِوُضُوحٍ أَمَامَ الطُّلَّابِ.»', '', '', 'يَشْرَحُ', 'يَشْرَحُونَ', 'تَشْرَحُ', 'يَشْرَحْنَ', 'B'],
    ['SOL-DEMO-AR04', 'Structure', 4, 'مَا هُوَ الْجَمْعُ الصَّحِيحُ لِكَلِمَةِ «مَكْتَبَةٌ»؟', '', '', 'مَكَاتِبُ', 'مَكْتَبَاتٌ', 'كُتُبٌ', 'مَكْتُوبَاتٌ', 'B'],
    ['SOL-DEMO-AR05', 'Structure', 5, '«إِنَّ ___ مُجْتَهِدٌ فِي طَلَبِ الْعِلْمِ.»', '', '', 'الطَّالِبُ', 'الطَّالِبِ', 'الطَّالِبَ', 'طَالِبٌ', 'C'],
    ['SOL-DEMO-AR06', 'Reading', 6, 'مَا هِيَ الْفِكْرَةُ الرَّئِيسِيَّةُ فِي النَّصِّ السَّابِقِ؟', arPassage, '', 'تَارِيخُ بِنَاءِ الْجَامِعَاتِ الْقَدِيمَةِ', 'أَهَمِّيَّةُ اللُّغَةِ الْعَرَبِيَّةِ وَتَعَلُّمِهَا بِالْوَسَائِلِ الْحَدِيثَةِ', 'طُرُقُ السَّفَرِ إِلَى الدُّوَلِ الْعَرَبِيَّةِ', 'أَنْوَاعُ الْخُطُوطِ الْعَرَبِيَّةِ التَّقْلِيدِيَّةِ', 'B'],
    ['SOL-DEMO-AR07', 'Reading', 7, 'كَمْ عَدَدُ الْمَهَارَاتِ اللُّغَوِيَّةِ الَّتِي ذُكِرَتْ فِي النَّصِّ؟', arPassage, '', 'مَهَارَتَانِ', 'ثَلَاثُ مَهَارَاتٍ', 'أَرْبَعُ مَهَارَاتٍ', 'خَمْسُ مَهَارَاتٍ', 'C'],
    ['SOL-DEMO-AR08', 'Reading', 8, 'كَيْفَ سَاعَدَتِ التِّكْنُولُوجْيَا الرَّقْمِيَّةُ فِي مَجَالِ اللُّغَةِ الْعَرَبِيَّةِ وَفْقًا لِلنَّصِّ؟', arPassage, '', 'أَلْغَتِ الْحَاجَةَ إِلَى الْمُعَلِّمِينَ', 'جَعَلَتْ تَعَلُّمَ اللُّغَةِ وَتَقْيِيمَهَا أَكْثَرَ سُهُولَةً', 'قَلَّلَتْ مِنْ عَدَدِ الطُّلَّابِ فِي الْجَامِعَاتِ', 'مَنَعَتِ اسْتِخْدَامَ الْكُتُبِ الْمَطْبُوعَةِ', 'B'],
    ['SOL-DEMO-AR09', 'Reading', 9, 'مَا مَعْنَى كَلِمَةِ «إِتْقَان» فِي النَّصِّ؟', arPassage, '', 'التَّرْكُ وَالْإِهْمَالُ', 'الْإِجَادَةُ وَالْإِحْكَامُ', 'التَّأْجِيلُ وَالتَّأْخِيرُ', 'النِّسْيَانُ', 'B'],
    ['SOL-DEMO-AR10', 'Reading', 10, 'أَيْنَ تَظْهَرُ مَكَانَةُ اللُّغَةِ الْعَرَبِيَّةِ الدَّوْلِيَّةُ حَسَبَ النَّصِّ؟', arPassage, '', 'هِيَ إِحْدَى اللُّغَاتِ الرَّسْمِيَّةِ فِي الْأُمَمِ الْمُتَّحِدَةِ', 'هِيَ لُغَةٌ مَحَلِّيَّةٌ فَقَطْ', 'لَا تُدَرَّسُ فِي الْجَامِعَاتِ', 'لَا تُسْتَخْدَمُ فِي الِاخْتِبَارَاتِ الرَّقْمِيَّةِ', 'A']
  ];

  for (const q of arQuestions) {
    await query(
      `INSERT INTO soal ("ID_Soal", "ID_Ujian", "Sesi", "Nomor", "Pertanyaan", "Passage_Teks", "Link_Audio", "Pilihan_A", "Pilihan_B", "Pilihan_C", "Pilihan_D", "Jawaban_Benar", "Poin")
       VALUES ($1, 'UJN-DEMO-AR', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1)
       ON CONFLICT ("ID_Soal") DO NOTHING`,
      q
    );
  }

  // 3. Peserta & Kode Akses Uji Coba Siap Pakai
  const demoParticipants = [
    ['PST-DEMO-EN01', 'Ahmad Fauzi (Uji Coba)', 'ahmad.fauzi@student.ac.id', 'DEMO-EN01', 'UJN-DEMO-EN', 'Rombel Uji Coba'],
    ['PST-DEMO-EN02', 'Siti Aminah (Uji Coba)', 'siti.aminah@student.ac.id', 'DEMO-EN02', 'UJN-DEMO-EN', 'Rombel Uji Coba'],
    ['PST-DEMO-AR01', 'Budi Pratama (Uji Coba)', 'budi.pratama@student.ac.id', 'DEMO-AR01', 'UJN-DEMO-AR', 'Rombel Uji Coba Arab']
  ];

  for (const p of demoParticipants) {
    await query(
      `INSERT INTO peserta ("ID_Peserta", "Nama", "Kontak", "Kode_Akses", "ID_Ujian_Target", "Status_Kode", "Rombel")
       VALUES ($1, $2, $3, $4, $5, 'Aktif', $6)
       ON CONFLICT ("Kode_Akses") DO UPDATE SET "Status_Kode" = 'Aktif', "Active_Token" = NULL`,
      p
    );
  }

  await logActivity('Administrator', 'Admin', 'Muat Paket Uji Coba (Dummy)', 'UJN-DEMO-EN (16 soal + 4 audio) & UJN-DEMO-AR (10 soal Arab RTL)');
  return createResponse(
    true,
    {
      exams: ['UJN-DEMO-EN', 'UJN-DEMO-AR'],
      codes: ['DEMO-EN01', 'DEMO-EN02', 'DEMO-AR01']
    },
    'Paket uji coba berhasil dimuat! Gunakan kode DEMO-EN01 / DEMO-EN02 (TOEFL Inggris + Audio) atau DEMO-AR01 (TOAFL Arab RTL).'
  );
}

module.exports = {
  runDiagnostics,
  getAllExamsAdmin,
  reassignExamLecturer,
  getAdminDashboardData,
  getGlobalReport,
  getRombelComparison,
  getActivityLog,
  getSystemSettings,
  saveSystemSettings,
  seedDummyDemoData
};
