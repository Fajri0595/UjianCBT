/**
 * ============================================================
 * CBT BAHASA — Layanan Ujian & Soal (Exam & Question Services)
 * ============================================================
 */

const { query, queryOne } = require('../db');
const {
  getAuthContext,
  generateId,
  getDeterministicOptionPermutation,
  deterministicShuffle
} = require('../auth');
const {
  createResponse,
  logActivity,
  calculateExamScore,
  generateCertificateCode
} = require('./common');

async function assertExamOwnership(idUjian) {
  if (!idUjian) return { ujian: null, error: 'ID_Ujian wajib disertakan.' };
  const ujian = await queryOne('SELECT * FROM ujian WHERE "ID_Ujian" = $1', [idUjian]);
  if (!ujian) return { ujian: null, error: 'Ujian tidak ditemukan.' };

  const auth = getAuthContext();
  if (auth && auth.role === 'dosen' && ujian.ID_Dosen_Pembuat !== auth.userId) {
    return {
      ujian: null,
      error: 'Akses ditolak: Anda hanya berwenang mengakses atau mengubah paket ujian milik Anda sendiri.'
    };
  }
  return { ujian, error: null };
}

async function getAvailableExamsForParticipant(idUjianTarget) {
  const auth = getAuthContext();
  if (!auth || auth.role !== 'peserta') {
    return createResponse(false, null, 'Sesi peserta tidak valid. Silakan masukkan kode akses kembali.');
  }

  const peserta = await queryOne('SELECT "ID_Ujian_Target", "Status_Kode" FROM peserta WHERE "ID_Peserta" = $1', [auth.userId]);
  if (!peserta) return createResponse(false, null, 'Data peserta tidak ditemukan.');
  const targetId = peserta.ID_Ujian_Target || idUjianTarget || '';

  let sql = 'SELECT * FROM ujian';
  const params = [];

  if (targetId && String(targetId).trim() !== '') {
    sql += ' WHERE "ID_Ujian" = $1';
    params.push(targetId);
  } else {
    sql += ' WHERE "Status" = $1';
    params.push('Aktif');
  }

  const { rows } = await query(sql, params);
  const now = new Date();

  const exams = rows.map((u) => {
    const buka = u.Tanggal_Buka ? new Date(u.Tanggal_Buka) : null;
    const tutup = u.Tanggal_Tutup ? new Date(u.Tanggal_Tutup) : null;
    let displayStatus = u.Status;

    if (u.Status === 'Aktif') {
      if (buka && now < buka) displayStatus = 'Upcoming';
      else if (tutup && now > tutup) displayStatus = 'Closed';
      else displayStatus = 'Open';
    }

    return { ...u, displayStatus };
  });

  return createResponse(true, exams, 'OK');
}

async function startExamSession(idPeserta, idUjian, clientToken) {
  const auth = getAuthContext();
  if (!auth || auth.role !== 'peserta') {
    return createResponse(false, null, 'Sesi peserta tidak valid. Silakan login kembali.');
  }
  const verifiedPesertaId = auth.userId;
  if (idPeserta && idPeserta !== verifiedPesertaId) {
    return createResponse(false, null, 'Akses ditolak: Identitas sesi peserta tidak cocok.');
  }
  idPeserta = verifiedPesertaId;

  const peserta = await queryOne('SELECT * FROM peserta WHERE "ID_Peserta" = $1', [idPeserta]);
  if (!peserta) return createResponse(false, null, 'Data peserta tidak valid.');

  const pStatus = String(peserta.Status_Kode || '').toLowerCase();
  if (pStatus === 'expired' || pStatus === 'used') {
    return createResponse(false, null, 'Kode akses Anda sudah tidak aktif atau telah digunakan.');
  }
  if (peserta.ID_Ujian_Target && String(peserta.ID_Ujian_Target).trim() !== '' && peserta.ID_Ujian_Target !== idUjian) {
    return createResponse(false, null, 'Kode akses Anda tidak terdaftar untuk paket ujian ini.');
  }

  // ── PROTEKSI 1: Validasi Ketat Kunci Sesi Perangkat Tunggal ──
  const activeClientToken = auth.rawToken || clientToken || '';
  if (peserta.Active_Token && peserta.Active_Token !== activeClientToken) {
    return createResponse(
      false,
      null,
      '⚠️ AKSES DITOLAK: Sesi ujian ini terdaftar aktif pada perangkat/browser lain. Hubungi Pengawas Ujian untuk mereset sesi perangkat jika perangkat Anda mengalami kendala.'
    );
  }

  const ujian = await queryOne('SELECT * FROM ujian WHERE "ID_Ujian" = $1', [idUjian]);
  if (!ujian) return createResponse(false, null, 'Ujian tidak ditemukan.');

  const now = new Date();
  if (ujian.Tanggal_Buka && now < new Date(ujian.Tanggal_Buka)) return createResponse(false, null, 'Ujian belum dibuka.');
  if (ujian.Tanggal_Tutup && now > new Date(ujian.Tanggal_Tutup)) return createResponse(false, null, 'Ujian sudah ditutup.');

  const existingFinal = await queryOne(
    `SELECT * FROM hasil_ujian WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Selesai'`,
    [idPeserta, idUjian]
  );
  if (existingFinal) return createResponse(false, null, 'Anda sudah menyelesaikan ujian ini sebelumnya.');

  const soalRes = await query('SELECT * FROM soal WHERE "ID_Ujian" = $1 ORDER BY "Nomor" ASC', [idUjian]);
  const isShuffleOption = ujian.Acak_Jawaban === true || ujian.Acak_Jawaban === 'true' || ujian.Acak_Jawaban === 1;
  const isShuffleQuestion = ujian.Acak_Soal === true || ujian.Acak_Soal === 'true' || ujian.Acak_Soal === 1 || ujian.Acak_Soal === undefined;

  let soalUntukPeserta = soalRes.rows.map((s) => {
    const clone = { ...s };
    delete clone.Jawaban_Benar;
    if (isShuffleOption) {
      const perm = getDeterministicOptionPermutation(idPeserta + '_' + s.ID_Soal);
      clone.Pilihan_A = s['Pilihan_' + perm[0]] || '';
      clone.Pilihan_B = s['Pilihan_' + perm[1]] || '';
      clone.Pilihan_C = s['Pilihan_' + perm[2]] || '';
      clone.Pilihan_D = s['Pilihan_' + perm[3]] || '';
    }
    return clone;
  });

  // ── PROTEKSI 2: Deterministic Question Shuffling with Passage & Section Cohesion ──
  if (isShuffleQuestion && soalUntukPeserta.length > 1) {
    const sections = {};
    for (const q of soalUntukPeserta) {
      const s = q.Sesi || 'Umum';
      if (!sections[s]) sections[s] = [];
      sections[s].push(q);
    }

    // Seksi canonical TOEFL: Listening -> Grammar/Structure -> Reading
    const sectionCanonicalOrder = [
      'Listening',
      'Listening Comprehension',
      'Grammar',
      'Structure',
      'Grammar-Structure',
      'Structure & Written Expression',
      'Reading',
      'Reading Comprehension'
    ];

    const sortedSectionKeys = Object.keys(sections).sort((a, b) => {
      const ia = sectionCanonicalOrder.indexOf(a);
      const ib = sectionCanonicalOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const orderedAndShuffled = [];
    for (const sKey of sortedSectionKeys) {
      const list = sections[sKey];
      const clusters = [];
      let currentMediaCluster = null;

      for (const q of list) {
        const pText = (q.Passage_Teks || '').trim();
        const aLink = (q.Link_Audio || '').trim();
        // Pertahankan kohesi soal berbagi Teks Bacaan (Reading) maupun Audio Percakapan/Talk (Listening Part B/C)
        const groupKey = pText ? `P:${pText}` : (aLink ? `A:${aLink}` : '');

        if (groupKey) {
          if (currentMediaCluster && currentMediaCluster.key === groupKey) {
            currentMediaCluster.items.push(q);
          } else {
            currentMediaCluster = { key: groupKey, items: [q] };
            clusters.push(currentMediaCluster);
          }
        } else {
          currentMediaCluster = null;
          clusters.push({ key: q.ID_Soal, items: [q] });
        }
      }

      // Pengacakan cluster secara deterministik per peserta dan per seksi
      const shuffledClusters = deterministicShuffle(clusters, `${idPeserta}_${idUjian}_${sKey}`);
      shuffledClusters.forEach((c) => {
        c.items.forEach((item) => orderedAndShuffled.push(item));
      });
    }

    // Re-assign nomor urut 1..N agar bersih bagi peserta di layar
    soalUntukPeserta = orderedAndShuffled.map((item, idx) => ({
      ...item,
      Nomor: idx + 1
    }));
  }

  const existingInProgress = await queryOne(
    `SELECT * FROM hasil_ujian WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Sedang Berjalan'`,
    [idPeserta, idUjian]
  );

  let sessionStartISO;
  let isResumed = false;
  let draftAnswers = {};
  let stateMeta = {};
  let cheatViolations = 0;

  if (existingInProgress && existingInProgress.Waktu_Mulai) {
    sessionStartISO = new Date(existingInProgress.Waktu_Mulai).toISOString();
    isResumed = true;
    try {
      draftAnswers = typeof existingInProgress.Jawaban_JSON === 'string'
        ? JSON.parse(existingInProgress.Jawaban_JSON || '{}')
        : (existingInProgress.Jawaban_JSON || {});
    } catch (e) { draftAnswers = {}; }
    try {
      stateMeta = typeof existingInProgress.State_Meta_JSON === 'string'
        ? JSON.parse(existingInProgress.State_Meta_JSON || '{}')
        : (existingInProgress.State_Meta_JSON || {});
    } catch (e) { stateMeta = {}; }
    cheatViolations = Number(existingInProgress.Jumlah_Pelanggaran) || 0;
  } else {
    sessionStartISO = now.toISOString();
    const idHasilTemp = generateId('HSL');
    await query(
      `INSERT INTO hasil_ujian ("ID_Hasil", "ID_Peserta", "Nama_Peserta", "ID_Ujian", "Jawaban_JSON", "State_Meta_JSON", "Jumlah_Pelanggaran", "Terakhir_Sinkron", "Skor_Listening", "Skor_Grammar", "Skor_Reading", "Skor_Total", "Status_Lulus", "Waktu_Mulai", "Status")
       VALUES ($1, $2, $3, $4, '{}', '{}', 0, NOW(), 0, 0, 0, 0, 'Sedang Berjalan', $5, 'Sedang Berjalan')`,
      [idHasilTemp, idPeserta, peserta.Nama || '', idUjian, sessionStartISO]
    );
  }

  await logActivity('Peserta', peserta.Nama || idPeserta, isResumed ? 'Lanjutkan Ujian (Resume)' : 'Mulai Ujian', idUjian);
  return createResponse(
    true,
    {
      ujian,
      soal: soalUntukPeserta,
      waktuMulaiServer: sessionStartISO,
      isResumed,
      draftAnswers,
      stateMeta,
      cheatViolations
    },
    'OK'
  );
}

/**
 * Cloud Auto-Save Progres Jawaban & Status Sesi Peserta ke PostgreSQL
 * Menjamin jawaban tetap utuh walau perangkat peserta mati/pindah komputer.
 */
async function syncExamProgress(idUjian, jawabanObj, stateMetaObj) {
  const auth = getAuthContext();
  if (!auth || auth.role !== 'peserta') {
    return createResponse(false, null, 'Sesi peserta tidak valid.');
  }
  const idPeserta = auth.userId;
  if (!idUjian) return createResponse(false, null, 'ID_Ujian wajib disertakan.');

  const pesertaRow = await queryOne('SELECT "Active_Token" FROM peserta WHERE "ID_Peserta" = $1', [idPeserta]);
  if (!pesertaRow) return createResponse(false, null, 'Data peserta tidak ditemukan.');
  if (pesertaRow.Active_Token && pesertaRow.Active_Token !== auth.rawToken) {
    return createResponse(false, { sessionReplaced: true }, 'Sesi perangkat ini sudah tidak aktif.');
  }

  const inProgress = await queryOne(
    `SELECT "ID_Hasil", "State_Meta_JSON", "Jumlah_Pelanggaran"
     FROM hasil_ujian
     WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Sedang Berjalan'`,
    [idPeserta, idUjian]
  );
  if (!inProgress) {
    return createResponse(false, null, 'Sesi pengerjaan aktif tidak ditemukan atau ujian telah selesai.');
  }

  const safeAnswers = (jawabanObj && typeof jawabanObj === 'object') ? jawabanObj : {};
  let prevMeta = {};
  try {
    prevMeta = typeof inProgress.State_Meta_JSON === 'string'
      ? JSON.parse(inProgress.State_Meta_JSON || '{}')
      : (inProgress.State_Meta_JSON || {});
  } catch (e) { prevMeta = {}; }

  const incomingMeta = (stateMetaObj && typeof stateMetaObj === 'object') ? stateMetaObj : {};
  // Proteksi kuota putar audio agar tidak bisa diturunkan (monotonic max)
  const mergedAudioPlays = { ...(prevMeta.audioPlayCounts || {}) };
  if (incomingMeta.audioPlayCounts && typeof incomingMeta.audioPlayCounts === 'object') {
    for (const [k, v] of Object.entries(incomingMeta.audioPlayCounts)) {
      mergedAudioPlays[k] = Math.max(Number(mergedAudioPlays[k]) || 0, Number(v) || 0);
    }
  }

  const finalMeta = {
    flaggedQuestions: incomingMeta.flaggedQuestions || prevMeta.flaggedQuestions || {},
    audioPlayCounts: mergedAudioPlays,
    currentQuestionIndex: Number(incomingMeta.currentQuestionIndex) || 0
  };

  await query(
    `UPDATE hasil_ujian
     SET "Jawaban_JSON" = $1, "State_Meta_JSON" = $2, "Terakhir_Sinkron" = NOW()
     WHERE "ID_Hasil" = $3`,
    [JSON.stringify(safeAnswers), JSON.stringify(finalMeta), inProgress.ID_Hasil]
  );

  return createResponse(
    true,
    {
      syncedAt: new Date().toISOString(),
      answeredCount: Object.keys(safeAnswers).length
    },
    'Progres tersimpan ke server.'
  );
}

/**
 * Pencatatan Pelanggaran Anti-Curang Real-Time ke Server & Audit Log Pengawas
 */
async function recordExamViolation(idUjian, reason, clientCount) {
  const auth = getAuthContext();
  if (!auth || auth.role !== 'peserta') {
    return createResponse(false, null, 'Sesi peserta tidak valid.');
  }
  const idPeserta = auth.userId;
  const cleanReason = String(reason || 'Aktivitas mencurigakan terdeteksi').substring(0, 220);

  const inProgress = await queryOne(
    `SELECT "ID_Hasil", "Jumlah_Pelanggaran", "Nama_Peserta"
     FROM hasil_ujian
     WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Sedang Berjalan'`,
    [idPeserta, idUjian]
  );

  let updatedCount = Math.max(1, Number(clientCount) || 1);
  let namaPeserta = auth.name || idPeserta;

  if (inProgress) {
    namaPeserta = inProgress.Nama_Peserta || namaPeserta;
    updatedCount = Math.max((Number(inProgress.Jumlah_Pelanggaran) || 0) + 1, updatedCount);
    await query(
      `UPDATE hasil_ujian
       SET "Jumlah_Pelanggaran" = $1, "Terakhir_Sinkron" = NOW()
       WHERE "ID_Hasil" = $2`,
      [updatedCount, inProgress.ID_Hasil]
    );
  }

  await logActivity(
    'Pengawas Otomatis',
    namaPeserta,
    'Pelanggaran Integritas Ujian',
    `[${idUjian}] Pelanggaran ke-${updatedCount}: ${cleanReason}`
  );

  return createResponse(true, { cheatViolations: updatedCount }, 'Pelanggaran tercatat di server.');
}

/**
 * Helper Penilaian Terpusat — dipakai oleh Submit Final Peserta maupun Force Submit Pengawas
 */
async function gradeAnswersForExam(idPeserta, ujian, jawabanObj) {
  const soalRes = await query('SELECT * FROM soal WHERE "ID_Ujian" = $1', [ujian.ID_Ujian]);
  const isShuffleOption = ujian.Acak_Jawaban === true || ujian.Acak_Jawaban === 'true' || ujian.Acak_Jawaban === 1;

  const skorSesi = { Listening: 0, Grammar: 0, Reading: 0 };
  const maxSesi = { Listening: 0, Grammar: 0, Reading: 0 };

  soalRes.rows.forEach((s) => {
    const poin = Number(s.Poin) || 1;
    const sesiRaw = String(s.Sesi || '').trim();
    const sesiKey = ['Grammar-Structure', 'Grammar', 'Structure'].includes(sesiRaw)
      ? 'Grammar'
      : sesiRaw === 'Reading'
      ? 'Reading'
      : 'Listening';
    maxSesi[sesiKey] += poin;

    let jwb = jawabanObj ? jawabanObj[s.ID_Soal] : null;
    if (jwb && isShuffleOption) {
      const perm = getDeterministicOptionPermutation(idPeserta + '_' + s.ID_Soal);
      const chosenIdx = ['A', 'B', 'C', 'D'].indexOf(String(jwb).toUpperCase());
      if (chosenIdx > -1) {
        jwb = perm[chosenIdx];
      }
    }

    if (jwb && String(jwb).toUpperCase() === String(s.Jawaban_Benar).toUpperCase()) {
      skorSesi[sesiKey] += poin;
    }
  });

  const settingsRows = await query('SELECT * FROM pengaturan_sistem');
  const settingsMap = {};
  settingsRows.rows.forEach((r) => (settingsMap[r.Key] = r.Value));

  const examScheme = ujian.Skema_Skor && ujian.Skema_Skor !== 'default'
    ? ujian.Skema_Skor
    : (settingsMap.scoringMode || 'toefl_itp');

  const scoreInfo = calculateExamScore(skorSesi, maxSesi, examScheme, settingsMap);
  const passingScore = Number(ujian.Passing_Score) || (scoreInfo.effectiveMode === 'single_section_100' ? 70 : scoreInfo.effectiveMode === 'single_section_toefl' ? 50 : 500);
  const statusLulus = scoreInfo.skorTotal >= passingScore ? 'Lulus' : 'Tidak Lulus';

  return {
    skorSesi,
    maxSesi,
    scoreInfo,
    passingScore,
    statusLulus,
    settingsMap
  };
}

async function submitExamAnswers(idPeserta, namaPeserta, idUjian, jawabanObj, waktuMulaiISO) {
  const auth = getAuthContext();
  if (!auth || auth.role !== 'peserta') {
    return createResponse(false, null, 'Sesi peserta tidak valid. Jawaban tidak dapat dikirim tanpa otorisasi sesi.');
  }
  if (idPeserta && idPeserta !== auth.userId) {
    return createResponse(false, null, 'Akses ditolak: Identitas sesi peserta tidak sesuai.');
  }
  idPeserta = auth.userId;

  const pesertaRow = await queryOne('SELECT "Nama", "Active_Token" FROM peserta WHERE "ID_Peserta" = $1', [idPeserta]);
  if (!pesertaRow) return createResponse(false, null, 'Data peserta tidak ditemukan.');
  if (pesertaRow.Active_Token && pesertaRow.Active_Token !== auth.rawToken) {
    return createResponse(
      false,
      null,
      '⚠️ Pengiriman ditolak: Sesi perangkat ini sudah digantikan oleh perangkat lain.'
    );
  }
  namaPeserta = pesertaRow.Nama || namaPeserta || auth.name || '';

  const existingFinal = await queryOne(
    `SELECT * FROM hasil_ujian WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Selesai'`,
    [idPeserta, idUjian]
  );
  if (existingFinal) return createResponse(false, null, 'Ujian ini sudah pernah dikirim sebelumnya.');

  const ujian = await queryOne('SELECT * FROM ujian WHERE "ID_Ujian" = $1', [idUjian]);
  if (!ujian) return createResponse(false, null, 'Ujian tidak ditemukan.');

  const inProgress = await queryOne(
    `SELECT * FROM hasil_ujian WHERE "ID_Peserta" = $1 AND "ID_Ujian" = $2 AND "Status" = 'Sedang Berjalan'`,
    [idPeserta, idUjian]
  );

  const waktuMulaiOtentik = inProgress?.Waktu_Mulai ? inProgress.Waktu_Mulai : (waktuMulaiISO || new Date());
  const now = new Date();
  const durasiMenit = Number(ujian.Durasi_Menit) || 60;
  const durasiMs = durasiMenit * 60 * 1000;
  const bufferMs = 3 * 60 * 1000; // Toleransi latensi jaringan 3 menit
  const elapsedMs = now.getTime() - new Date(waktuMulaiOtentik).getTime();
  const melebihiBatasToleransi = elapsedMs > durasiMs + bufferMs;

  // ── PROTEKSI 3: Strict Server-Side Hard Cutoff ──
  if (melebihiBatasToleransi) {
    const elapsedMenit = Math.round(elapsedMs / 60000);
    if (inProgress) {
      await query(
        `UPDATE hasil_ujian
         SET "Nama_Peserta" = $1, "Jawaban_JSON" = $2, "Skor_Listening" = 0, "Skor_Grammar" = 0, "Skor_Reading" = 0,
             "Scaled_Listening" = 0, "Scaled_Grammar" = 0, "Scaled_Reading" = 0,
             "Skor_Total" = 0, "Status_Lulus" = 'Didiskualifikasi (Waktu Kedaluwarsa)', "Waktu_Selesai" = NOW(), "Status" = 'Selesai'
         WHERE "ID_Hasil" = $3`,
        [namaPeserta, JSON.stringify(jawabanObj || {}), inProgress.ID_Hasil]
      );
    } else {
      const idHasilDis = generateId('HSL');
      await query(
        `INSERT INTO hasil_ujian ("ID_Hasil", "ID_Peserta", "Nama_Peserta", "ID_Ujian", "Jawaban_JSON", "Skor_Listening", "Skor_Grammar", "Skor_Reading", "Skor_Total", "Status_Lulus", "Waktu_Mulai", "Waktu_Selesai", "Status")
         VALUES ($1, $2, $3, $4, $5, 0, 0, 0, 0, 'Didiskualifikasi (Waktu Kedaluwarsa)', $6, NOW(), 'Selesai')`,
        [idHasilDis, idPeserta, namaPeserta, idUjian, JSON.stringify(jawabanObj || {}), waktuMulaiOtentik]
      );
    }

    await query(`UPDATE peserta SET "Status_Kode" = 'Used', "Active_Token" = NULL WHERE "ID_Peserta" = $1`, [idPeserta]);

    await logActivity(
      'Sistem',
      namaPeserta,
      'Didiskualifikasi (Waktu Kedaluwarsa)',
      `Ujian: ${idUjian} — Pengerjaan melampaui batas: ${elapsedMenit} menit dari alokasi ${durasiMenit} menit`
    );

    return createResponse(
      false,
      {
        disqualified: true,
        durasiMenit,
        elapsedMenit,
        statusLulus: 'Didiskualifikasi (Waktu Kedaluwarsa)'
      },
      `⚠️ Batas waktu pengerjaan telah berakhir dan melampaui toleransi server (${elapsedMenit} menit dari alokasi ${durasiMenit} menit). Ujian otomatis didiskualifikasi.`
    );
  }

  const { skorSesi, maxSesi, scoreInfo, passingScore, statusLulus, settingsMap } = await gradeAnswersForExam(
    idPeserta,
    ujian,
    jawabanObj
  );
  const {
    skorTotal,
    skalaMax,
    scaledListening,
    scaledGrammar,
    scaledReading,
    effectiveMode,
    modeLabel,
    cefrLevel
  } = scoreInfo;

  let finalIdHasil;
  const waktuSelesaiISO = now.toISOString();

  if (inProgress) {
    finalIdHasil = inProgress.ID_Hasil;
    await query(
      `UPDATE hasil_ujian
       SET "Nama_Peserta" = $1, "Jawaban_JSON" = $2,
           "Skor_Listening" = $3, "Skor_Grammar" = $4, "Skor_Reading" = $5,
           "Scaled_Listening" = $6, "Scaled_Grammar" = $7, "Scaled_Reading" = $8,
           "Skor_Total" = $9, "Skema_Skor" = $10, "Level_CEFR" = $11,
           "Status_Lulus" = $12, "Waktu_Selesai" = NOW(), "Status" = 'Selesai'
       WHERE "ID_Hasil" = $13`,
      [
        namaPeserta,
        JSON.stringify(jawabanObj || {}),
        skorSesi.Listening,
        skorSesi.Grammar,
        skorSesi.Reading,
        scaledListening,
        scaledGrammar,
        scaledReading,
        skorTotal,
        effectiveMode,
        cefrLevel,
        statusLulus,
        inProgress.ID_Hasil
      ]
    );
  } else {
    finalIdHasil = generateId('HSL');
    await query(
      `INSERT INTO hasil_ujian ("ID_Hasil", "ID_Peserta", "Nama_Peserta", "ID_Ujian", "Jawaban_JSON", "Skor_Listening", "Skor_Grammar", "Skor_Reading", "Scaled_Listening", "Scaled_Grammar", "Scaled_Reading", "Skor_Total", "Skema_Skor", "Level_CEFR", "Status_Lulus", "Waktu_Mulai", "Waktu_Selesai", "Status")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), 'Selesai')`,
      [
        finalIdHasil,
        idPeserta,
        namaPeserta,
        idUjian,
        JSON.stringify(jawabanObj || {}),
        skorSesi.Listening,
        skorSesi.Grammar,
        skorSesi.Reading,
        scaledListening,
        scaledGrammar,
        scaledReading,
        skorTotal,
        effectiveMode,
        cefrLevel,
        statusLulus,
        waktuMulaiOtentik
      ]
    );
  }

  await query(`UPDATE peserta SET "Status_Kode" = 'Used', "Active_Token" = NULL WHERE "ID_Peserta" = $1`, [idPeserta]);

  await logActivity(
    'Peserta',
    namaPeserta,
    'Submit Final',
    `${idUjian} [${effectiveMode}] — Skor Total: ${skorTotal}/${skalaMax} (${cefrLevel}) (L:${scaledListening}, S:${scaledGrammar}, R:${scaledReading})${
      elapsedMs > durasiMs ? ' — (Diterima dalam grace period toleransi)' : ''
    }`
  );

  // Penegakan Kebijakan Privasi Skor langsung di Sisi Server
  const isScoreHeld = String(settingsMap.releaseScore || 'instant') === 'held';
  const isBreakdownHidden = String(settingsMap.showSectionBreakdown || '1') === '0';
  const verifyCode = generateCertificateCode(finalIdHasil, idPeserta, skorTotal);

  if (isScoreHeld) {
    return createResponse(
      true,
      {
        scoreHeld: true,
        statusLulus: 'Menunggu Verifikasi Penguji'
      },
      'Ujian berhasil dikirim. Nilai akhir ditahan sesuai kebijakan institusi.'
    );
  }

  if (isBreakdownHidden) {
    return createResponse(
      true,
      {
        scoreHeld: false,
        sectionHidden: true,
        idHasil: finalIdHasil,
        verifyCode,
        namaPeserta,
        namaUjian: ujian.Nama_Ujian || idUjian,
        waktuSelesai: waktuSelesaiISO,
        skorTotal,
        statusLulus,
        skemaSkor: effectiveMode,
        modeLabel,
        cefrLevel,
        passingScore,
        skalaMax
      },
      'Ujian berhasil dikirim.'
    );
  }

  return createResponse(
    true,
    {
      scoreHeld: false,
      sectionHidden: false,
      idHasil: finalIdHasil,
      verifyCode,
      namaPeserta,
      namaUjian: ujian.Nama_Ujian || idUjian,
      waktuSelesai: waktuSelesaiISO,
      skorTotal,
      statusLulus,
      skemaSkor: effectiveMode,
      modeLabel,
      cefrLevel,
      skorListening: skorSesi.Listening,
      skorGrammar: skorSesi.Grammar,
      skorReading: skorSesi.Reading,
      scaledListening,
      scaledGrammar,
      scaledReading,
      maxListening: maxSesi.Listening,
      maxGrammar: maxSesi.Grammar,
      maxReading: maxSesi.Reading,
      passingScore,
      skalaMax
    },
    'Ujian berhasil dikirim.'
  );
}

// ────────────────────────────────────────────────────────────
// 4. DOSEN — UJIAN & BANK SOAL (DENGAN VALIDASI KEPEMILIKAN ANTI-IDOR)
// ────────────────────────────────────────────────────────────
async function getExamsByLecturer(idDosen) {
  const auth = getAuthContext();
  if (auth && auth.role === 'dosen') {
    idDosen = auth.userId;
  }

  let sql = 'SELECT * FROM ujian';
  const params = [];
  if (idDosen && idDosen !== 'ADMIN') {
    sql += ' WHERE "ID_Dosen_Pembuat" = $1';
    params.push(idDosen);
  } else if (idDosen === 'ADMIN') {
    sql += ' WHERE "ID_Dosen_Pembuat" = $1';
    params.push('ADMIN');
  }
  sql += ' ORDER BY "Tanggal_Buka" DESC NULLS LAST';

  const examsRes = await query(sql, params);
  const soalRes = await query('SELECT "ID_Ujian", "Sesi" FROM soal');
  const hasilRes = await query(`SELECT "ID_Ujian" FROM hasil_ujian WHERE "Status" = 'Selesai'`);

  const enriched = examsRes.rows.map((u) => {
    const soalUjian = soalRes.rows.filter((s) => s.ID_Ujian === u.ID_Ujian);
    const sesiSet = new Set(soalUjian.map((s) => s.Sesi));
    const selesai = hasilRes.rows.filter((h) => h.ID_Ujian === u.ID_Ujian).length;
    return {
      ...u,
      jumlahSoal: soalUjian.length,
      jumlahSesi: sesiSet.size,
      pesertaSelesai: selesai
    };
  });

  return createResponse(true, enriched, 'OK');
}

async function createExam(examObj) {
  const auth = getAuthContext();
  if (auth && auth.role === 'dosen') {
    examObj.ID_Dosen_Pembuat = auth.userId;
  }

  examObj.ID_Ujian = generateId('UJN');
  examObj.Kode_Ujian = examObj.ID_Ujian;
  examObj.Status = examObj.Status || 'Draft';
  examObj.Skema_Skor = examObj.Skema_Skor || 'default';

  await query(
    `INSERT INTO ujian ("ID_Ujian", "Kode_Ujian", "Nama_Ujian", "Deskripsi", "ID_Dosen_Pembuat", "Durasi_Menit", "Passing_Score", "Tanggal_Buka", "Tanggal_Tutup", "Status", "Acak_Jawaban", "Kunci_Setelah_Submit", "Acak_Soal", "Skema_Skor")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      examObj.ID_Ujian,
      examObj.Kode_Ujian,
      examObj.Nama_Ujian,
      examObj.Deskripsi || '',
      examObj.ID_Dosen_Pembuat || 'ADMIN',
      Number(examObj.Durasi_Menit) || 115,
      Number(examObj.Passing_Score) || 500,
      examObj.Tanggal_Buka || null,
      examObj.Tanggal_Tutup || null,
      examObj.Status,
      Boolean(examObj.Acak_Jawaban),
      examObj.Kunci_Setelah_Submit !== undefined ? Boolean(examObj.Kunci_Setelah_Submit) : true,
      examObj.Acak_Soal !== undefined ? Boolean(examObj.Acak_Soal) : true,
      examObj.Skema_Skor
    ]
  );

  await logActivity('Dosen Penguji', auth?.name || examObj.ID_Dosen_Pembuat || 'ADMIN', 'Buat Ujian Baru', examObj.Nama_Ujian);
  return createResponse(true, examObj, 'Ujian berhasil dibuat.');
}

async function updateExam(examObj) {
  if (!examObj || !examObj.ID_Ujian) return createResponse(false, null, 'ID_Ujian wajib disertakan.');
  const { error: ownErr } = await assertExamOwnership(examObj.ID_Ujian);
  if (ownErr) return createResponse(false, null, ownErr);

  const auth = getAuthContext();
  const canReassign = auth && auth.role === 'admin' && examObj.ID_Dosen_Pembuat;

  await query(
    `UPDATE ujian
     SET "Nama_Ujian" = COALESCE($1, "Nama_Ujian"),
         "Deskripsi" = COALESCE($2, "Deskripsi"),
         "Durasi_Menit" = COALESCE($3, "Durasi_Menit"),
         "Passing_Score" = COALESCE($4, "Passing_Score"),
         "Tanggal_Buka" = COALESCE($5, "Tanggal_Buka"),
         "Tanggal_Tutup" = COALESCE($6, "Tanggal_Tutup"),
         "Status" = COALESCE($7, "Status"),
         "Acak_Jawaban" = COALESCE($8, "Acak_Jawaban"),
         "Kunci_Setelah_Submit" = COALESCE($9, "Kunci_Setelah_Submit"),
         "Acak_Soal" = COALESCE($10, "Acak_Soal"),
         "ID_Dosen_Pembuat" = COALESCE($11, "ID_Dosen_Pembuat"),
         "Skema_Skor" = COALESCE($12, "Skema_Skor")
     WHERE "ID_Ujian" = $13`,
    [
      examObj.Nama_Ujian,
      examObj.Deskripsi,
      examObj.Durasi_Menit !== undefined ? Number(examObj.Durasi_Menit) : null,
      examObj.Passing_Score !== undefined ? Number(examObj.Passing_Score) : null,
      examObj.Tanggal_Buka,
      examObj.Tanggal_Tutup,
      examObj.Status,
      examObj.Acak_Jawaban !== undefined ? Boolean(examObj.Acak_Jawaban) : null,
      examObj.Kunci_Setelah_Submit !== undefined ? Boolean(examObj.Kunci_Setelah_Submit) : null,
      examObj.Acak_Soal !== undefined ? Boolean(examObj.Acak_Soal) : null,
      canReassign ? examObj.ID_Dosen_Pembuat : null,
      examObj.Skema_Skor || null,
      examObj.ID_Ujian
    ]
  );

  return createResponse(true, examObj, 'Ujian berhasil diperbarui.');
}

async function deleteExam(idUjian) {
  const { ujian, error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, null, ownErr);

  const auth = getAuthContext();
  const completedRes = await queryOne(
    `SELECT COUNT(*)::int AS total FROM hasil_ujian WHERE "ID_Ujian" = $1 AND "Status" = 'Selesai'`,
    [idUjian]
  );
  const completedCount = completedRes ? completedRes.total : 0;

  if (completedCount > 0 && (!auth || auth.role !== 'admin')) {
    return createResponse(
      false,
      null,
      `Paket ujian ini sudah memiliki ${completedCount} hasil nilai peserta. Demi integritas arsip akademik, hanya Administrator yang dapat menghapus permanen ujian yang telah dikerjakan.`
    );
  }

  await query('DELETE FROM soal WHERE "ID_Ujian" = $1', [idUjian]);
  await query(`DELETE FROM hasil_ujian WHERE "ID_Ujian" = $1 AND "Status" = 'Sedang Berjalan'`, [idUjian]);
  await query('DELETE FROM ujian WHERE "ID_Ujian" = $1', [idUjian]);

  await logActivity(
    auth?.role === 'admin' ? 'Administrator' : 'Dosen Penguji',
    auth?.name || 'Staf',
    'Hapus Paket Ujian',
    `${ujian.Nama_Ujian} (${idUjian})`
  );
  return createResponse(true, null, `Paket ujian "${ujian.Nama_Ujian}" beserta seluruh butir soalnya berhasil dihapus.`);
}

async function importQuestionsBatch(idUjian, questionsArray) {
  const { error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, { success: 0, errors: [] }, ownErr);

  const results = { success: 0, errors: [] };
  if (!Array.isArray(questionsArray)) return createResponse(false, results, 'Data soal tidak valid.');

  const existingRes = await query('SELECT "Nomor" FROM soal WHERE "ID_Ujian" = $1', [idUjian]);
  const existingNumbers = existingRes.rows.map((r) => Number(r.Nomor) || 0);
  let nextNomor = existingNumbers.length ? Math.max(...existingNumbers) + 1 : 1;

  for (let idx = 0; idx < questionsArray.length; idx++) {
    const q = questionsArray[idx];
    const rowNum = idx + 1;
    if (!q.Sesi || !q.Pertanyaan || !q.Jawaban_Benar) {
      results.errors.push({ row: rowNum, message: 'Kolom Sesi/Pertanyaan/Jawaban_Benar wajib diisi.' });
      continue;
    }
    const answerKey = String(q.Jawaban_Benar).toUpperCase().trim();
    if (!['A', 'B', 'C', 'D'].includes(answerKey)) {
      results.errors.push({ row: rowNum, message: 'Jawaban_Benar harus A, B, C, atau D.' });
      continue;
    }

    const idSoal = generateId('SOL');
    await query(
      `INSERT INTO soal ("ID_Soal", "ID_Ujian", "Sesi", "Nomor", "Pertanyaan", "Passage_Teks", "Link_Audio", "Pilihan_A", "Pilihan_B", "Pilihan_C", "Pilihan_D", "Jawaban_Benar", "Poin")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        idSoal,
        idUjian,
        q.Sesi,
        q.Nomor !== undefined ? Number(q.Nomor) : nextNomor++,
        q.Pertanyaan,
        q.Passage_Teks || '',
        q.Link_Audio || '',
        q.Pilihan_A || '',
        q.Pilihan_B || '',
        q.Pilihan_C || '',
        q.Pilihan_D || '',
        answerKey,
        Number(q.Poin) || 1
      ]
    );
    results.success++;
  }

  await logActivity('Dosen Penguji', idUjian, 'Import Soal CSV', `${results.success} soal berhasil, ${results.errors.length} error`);
  return createResponse(true, results, 'Import selesai.');
}

async function getQuestionsByExam(idUjian) {
  const { error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, null, ownErr);

  const { rows } = await query('SELECT * FROM soal WHERE "ID_Ujian" = $1 ORDER BY "Nomor" ASC', [idUjian]);
  return createResponse(true, rows, 'OK');
}

async function deleteQuestion(idSoal) {
  const soalRow = await queryOne('SELECT "ID_Ujian" FROM soal WHERE "ID_Soal" = $1', [idSoal]);
  if (!soalRow) return createResponse(false, null, 'Butir soal tidak ditemukan.');
  const { error: ownErr } = await assertExamOwnership(soalRow.ID_Ujian);
  if (ownErr) return createResponse(false, null, ownErr);

  await query('DELETE FROM soal WHERE "ID_Soal" = $1', [idSoal]);
  return createResponse(true, null, 'Soal berhasil dihapus.');
}

async function updateQuestion(soalObj) {
  if (!soalObj || !soalObj.ID_Soal) return createResponse(false, null, 'ID_Soal wajib disertakan.');
  const soalRow = await queryOne('SELECT "ID_Ujian" FROM soal WHERE "ID_Soal" = $1', [soalObj.ID_Soal]);
  if (!soalRow) return createResponse(false, null, 'Butir soal tidak ditemukan.');
  const { error: ownErr } = await assertExamOwnership(soalRow.ID_Ujian);
  if (ownErr) return createResponse(false, null, ownErr);

  const answerKey = String(soalObj.Jawaban_Benar || '').toUpperCase().trim();
  if (!['A', 'B', 'C', 'D'].includes(answerKey)) {
    return createResponse(false, null, 'Jawaban_Benar harus A, B, C, atau D.');
  }

  await query(
    `UPDATE soal
     SET "Sesi" = $1, "Pertanyaan" = $2, "Passage_Teks" = $3, "Link_Audio" = $4,
         "Pilihan_A" = $5, "Pilihan_B" = $6, "Pilihan_C" = $7, "Pilihan_D" = $8,
         "Jawaban_Benar" = $9, "Poin" = $10
     WHERE "ID_Soal" = $11`,
    [
      soalObj.Sesi,
      soalObj.Pertanyaan,
      soalObj.Passage_Teks || '',
      soalObj.Link_Audio || '',
      soalObj.Pilihan_A || '',
      soalObj.Pilihan_B || '',
      soalObj.Pilihan_C || '',
      soalObj.Pilihan_D || '',
      answerKey,
      Number(soalObj.Poin) || 1,
      soalObj.ID_Soal
    ]
  );

  return createResponse(true, soalObj, 'Soal berhasil diperbarui.');
}

async function addSingleQuestion(idUjian, soalObj) {
  const { error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, null, ownErr);

  if (!soalObj.Sesi || !soalObj.Pertanyaan || !soalObj.Jawaban_Benar) {
    return createResponse(false, null, 'Kolom Sesi, Pertanyaan, dan Jawaban_Benar wajib diisi.');
  }
  const answerKey = String(soalObj.Jawaban_Benar).toUpperCase().trim();
  if (!['A', 'B', 'C', 'D'].includes(answerKey)) {
    return createResponse(false, null, 'Jawaban_Benar harus A, B, C, atau D.');
  }

  const existingRes = await query('SELECT "Nomor" FROM soal WHERE "ID_Ujian" = $1', [idUjian]);
  const existingNumbers = existingRes.rows.map((r) => Number(r.Nomor) || 0);
  const nextNomor = existingNumbers.length ? Math.max(...existingNumbers) + 1 : 1;

  const idSoal = generateId('SOL');
  const record = {
    ID_Soal: idSoal,
    ID_Ujian: idUjian,
    Sesi: soalObj.Sesi,
    Nomor: nextNomor,
    Pertanyaan: soalObj.Pertanyaan,
    Passage_Teks: soalObj.Passage_Teks || '',
    Link_Audio: soalObj.Link_Audio || '',
    Pilihan_A: soalObj.Pilihan_A || '',
    Pilihan_B: soalObj.Pilihan_B || '',
    Pilihan_C: soalObj.Pilihan_C || '',
    Pilihan_D: soalObj.Pilihan_D || '',
    Jawaban_Benar: answerKey,
    Poin: Number(soalObj.Poin) || 1
  };

  await query(
    `INSERT INTO soal ("ID_Soal", "ID_Ujian", "Sesi", "Nomor", "Pertanyaan", "Passage_Teks", "Link_Audio", "Pilihan_A", "Pilihan_B", "Pilihan_C", "Pilihan_D", "Jawaban_Benar", "Poin")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [record.ID_Soal, record.ID_Ujian, record.Sesi, record.Nomor, record.Pertanyaan, record.Passage_Teks, record.Link_Audio, record.Pilihan_A, record.Pilihan_B, record.Pilihan_C, record.Pilihan_D, record.Jawaban_Benar, record.Poin]
  );

  await logActivity('Dosen Penguji', idUjian, 'Tambah Soal Manual', idSoal);
  return createResponse(true, record, 'Soal berhasil ditambahkan.');
}

async function getExamResultsForLecturer(idUjian) {
  const { error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, null, ownErr);

  const { rows } = await query(
    `SELECT h."ID_Hasil", h."ID_Peserta", h."Nama_Peserta", h."ID_Ujian",
            h."Skor_Listening", h."Skor_Grammar", h."Skor_Reading",
            h."Scaled_Listening", h."Scaled_Grammar", h."Scaled_Reading",
            h."Skor_Total", h."Skema_Skor", h."Level_CEFR", h."Jumlah_Pelanggaran",
            h."Status_Lulus", h."Waktu_Mulai", h."Waktu_Selesai", h."Status",
            u."Nama_Ujian", u."Passing_Score"
     FROM hasil_ujian h
     LEFT JOIN ujian u ON u."ID_Ujian" = h."ID_Ujian"
     WHERE h."ID_Ujian" = $1 AND h."Status" = 'Selesai'
     ORDER BY h."Skor_Total" DESC`,
    [idUjian]
  );
  const enriched = rows.map((r) => ({
    ...r,
    verifyCode: generateCertificateCode(r.ID_Hasil, r.ID_Peserta, r.Skor_Total)
  }));
  return createResponse(true, enriched, 'OK');
}

/**
 * Live Proctoring Monitor: Pantau sesi peserta yang sedang aktif mengerjakan secara real-time
 */
async function getLiveProctoringSessions(filterExamId) {
  const auth = getAuthContext();
  const isDosen = auth && auth.role === 'dosen';

  let sql = `
    SELECT h."ID_Hasil", h."ID_Peserta", h."Nama_Peserta", h."ID_Ujian",
           h."Jawaban_JSON", h."Jumlah_Pelanggaran", h."Waktu_Mulai", h."Terakhir_Sinkron",
           p."Kode_Akses", p."Rombel", p."Active_Token", p."Device_Info",
           u."Nama_Ujian", u."Durasi_Menit", u."ID_Dosen_Pembuat"
    FROM hasil_ujian h
    LEFT JOIN peserta p ON p."ID_Peserta" = h."ID_Peserta"
    LEFT JOIN ujian u ON u."ID_Ujian" = h."ID_Ujian"
    WHERE h."Status" = 'Sedang Berjalan'`;
  const params = [];

  if (isDosen) {
    params.push(auth.userId);
    sql += ` AND u."ID_Dosen_Pembuat" = $${params.length}`;
  }
  if (filterExamId) {
    params.push(filterExamId);
    sql += ` AND h."ID_Ujian" = $${params.length}`;
  }
  sql += ` ORDER BY h."Jumlah_Pelanggaran" DESC, h."Waktu_Mulai" DESC`;

  const { rows } = await query(sql, params);
  const soalCountsRes = await query(`SELECT "ID_Ujian", COUNT(*)::int AS total FROM soal GROUP BY "ID_Ujian"`);
  const soalCountMap = {};
  soalCountsRes.rows.forEach((r) => (soalCountMap[r.ID_Ujian] = r.total));

  const nowMs = Date.now();
  const sessions = rows.map((r) => {
    let answeredCount = 0;
    try {
      const parsed = typeof r.Jawaban_JSON === 'string' ? JSON.parse(r.Jawaban_JSON || '{}') : (r.Jawaban_JSON || {});
      answeredCount = Object.keys(parsed).length;
    } catch (e) {}

    const totalQuestions = soalCountMap[r.ID_Ujian] || 0;
    const durasiMs = (Number(r.Durasi_Menit) || 60) * 60 * 1000;
    const startMs = r.Waktu_Mulai ? new Date(r.Waktu_Mulai).getTime() : nowMs;
    const remainingSec = Math.floor((durasiMs - (nowMs - startMs)) / 1000);
    const lastSyncMs = r.Terakhir_Sinkron ? new Date(r.Terakhir_Sinkron).getTime() : startMs;
    const isOnline = nowMs - lastSyncMs < 150000; // sinkron dalam 2.5 menit terakhir

    return {
      ID_Hasil: r.ID_Hasil,
      ID_Peserta: r.ID_Peserta,
      Nama_Peserta: r.Nama_Peserta || 'Peserta',
      Kode_Akses: r.Kode_Akses || '-',
      Rombel: r.Rombel || 'Umum',
      ID_Ujian: r.ID_Ujian,
      Nama_Ujian: r.Nama_Ujian || r.ID_Ujian,
      answeredCount,
      totalQuestions,
      remainingSeconds: remainingSec,
      isOvertime: remainingSec < 0,
      cheatViolations: Number(r.Jumlah_Pelanggaran) || 0,
      waktuMulai: r.Waktu_Mulai,
      lastSyncISO: r.Terakhir_Sinkron || r.Waktu_Mulai,
      isOnline,
      isDeviceLocked: Boolean(r.Active_Token),
      deviceInfo: r.Device_Info || ''
    };
  });

  return createResponse(true, sessions, 'OK');
}

/**
 * Force Submit oleh Pengawas/Admin — menyelesaikan sesi peserta langsung dari Cloud Auto-Save terakhir
 */
async function forceSubmitExamSession(idHasil) {
  if (!idHasil) return createResponse(false, null, 'ID_Hasil wajib disertakan.');
  const sessionRow = await queryOne(
    `SELECT * FROM hasil_ujian WHERE "ID_Hasil" = $1 AND "Status" = 'Sedang Berjalan'`,
    [idHasil]
  );
  if (!sessionRow) {
    return createResponse(false, null, 'Sesi ujian aktif tidak ditemukan atau sudah diselesaikan sebelumnya.');
  }

  const { ujian, error: ownErr } = await assertExamOwnership(sessionRow.ID_Ujian);
  if (ownErr) return createResponse(false, null, ownErr);

  let jawabanObj = {};
  try {
    jawabanObj = typeof sessionRow.Jawaban_JSON === 'string'
      ? JSON.parse(sessionRow.Jawaban_JSON || '{}')
      : (sessionRow.Jawaban_JSON || {});
  } catch (e) { jawabanObj = {}; }

  const { skorSesi, scoreInfo, statusLulus } = await gradeAnswersForExam(
    sessionRow.ID_Peserta,
    ujian,
    jawabanObj
  );

  await query(
    `UPDATE hasil_ujian
     SET "Skor_Listening" = $1, "Skor_Grammar" = $2, "Skor_Reading" = $3,
         "Scaled_Listening" = $4, "Scaled_Grammar" = $5, "Scaled_Reading" = $6,
         "Skor_Total" = $7, "Skema_Skor" = $8, "Level_CEFR" = $9,
         "Status_Lulus" = $10, "Waktu_Selesai" = NOW(), "Status" = 'Selesai'
     WHERE "ID_Hasil" = $11`,
    [
      skorSesi.Listening,
      skorSesi.Grammar,
      skorSesi.Reading,
      scoreInfo.scaledListening,
      scoreInfo.scaledGrammar,
      scoreInfo.scaledReading,
      scoreInfo.skorTotal,
      scoreInfo.effectiveMode,
      scoreInfo.cefrLevel,
      statusLulus,
      idHasil
    ]
  );

  await query(
    `UPDATE peserta SET "Status_Kode" = 'Used', "Active_Token" = NULL WHERE "ID_Peserta" = $1`,
    [sessionRow.ID_Peserta]
  );

  const auth = getAuthContext();
  await logActivity(
    auth?.role === 'admin' ? 'Administrator' : 'Pengawas/Dosen',
    auth?.name || 'Pengawas',
    'Force Submit Ujian Peserta',
    `${sessionRow.Nama_Peserta} (${sessionRow.ID_Ujian}) — Skor: ${scoreInfo.skorTotal}/${scoreInfo.skalaMax} (${statusLulus})`
  );

  return createResponse(
    true,
    {
      ID_Hasil: idHasil,
      skorTotal: scoreInfo.skorTotal,
      skalaMax: scoreInfo.skalaMax,
      statusLulus
    },
    `Sesi ujian "${sessionRow.Nama_Peserta}" berhasil diselesaikan paksa (Skor: ${scoreInfo.skorTotal}/${scoreInfo.skalaMax} — ${statusLulus}).`
  );
}

async function getItemAnalysis(idUjian) {
  const { error: ownErr } = await assertExamOwnership(idUjian);
  if (ownErr) return createResponse(false, null, ownErr);
  const soalRes = await query('SELECT * FROM soal WHERE "ID_Ujian" = $1 ORDER BY "Nomor" ASC', [idUjian]);
  const hasilRes = await query(`SELECT * FROM hasil_ujian WHERE "ID_Ujian" = $1 AND "Status" = 'Selesai' ORDER BY "Skor_Total" DESC`, [idUjian]);
  const hasilSelesai = hasilRes.rows;

  if (!hasilSelesai.length) {
    return createResponse(true, { totalPeserta: 0, items: [] }, 'Belum ada peserta yang menyelesaikan ujian ini.');
  }

  const nTotal = hasilSelesai.length;
  const nGroup = Math.max(1, Math.round(nTotal * 0.27));
  const upperGroup = hasilSelesai.slice(0, nGroup);
  const lowerGroup = hasilSelesai.slice(-nGroup);

  const parseAnswers = (list) =>
    list.map((h) => {
      try {
        return typeof h.Jawaban_JSON === 'string' ? JSON.parse(h.Jawaban_JSON || '{}') : h.Jawaban_JSON || {};
      } catch (e) {
        return {};
      }
    });

  const upperAnswers = parseAnswers(upperGroup);
  const lowerAnswers = parseAnswers(lowerGroup);
  const allAnswers = parseAnswers(hasilSelesai);

  const ujian = await queryOne('SELECT * FROM ujian WHERE "ID_Ujian" = $1', [idUjian]);
  const isShuffleOption = ujian && (ujian.Acak_Jawaban === true || ujian.Acak_Jawaban === 'true' || ujian.Acak_Jawaban === 1);

  const items = soalRes.rows.map((s) => {
    const distribusi = { A: 0, B: 0, C: 0, D: 0, Kosong: 0 };
    let jumlahBenar = 0;
    let upperBenar = 0;
    let lowerBenar = 0;

    allAnswers.forEach((jwbMap, idx) => {
      let jwb = jwbMap[s.ID_Soal];
      if (!jwb) {
        distribusi.Kosong++;
        return;
      }
      if (isShuffleOption) {
        const perm = getDeterministicOptionPermutation(hasilSelesai[idx].ID_Peserta + '_' + s.ID_Soal);
        const chosenIdx = ['A', 'B', 'C', 'D'].indexOf(String(jwb).toUpperCase());
        if (chosenIdx > -1) jwb = perm[chosenIdx];
      }
      const letter = String(jwb).toUpperCase();
      if (distribusi[letter] !== undefined) distribusi[letter]++;
      if (letter === String(s.Jawaban_Benar).toUpperCase()) jumlahBenar++;
    });

    upperAnswers.forEach((jwbMap, idx) => {
      let jwb = jwbMap[s.ID_Soal];
      if (!jwb) return;
      if (isShuffleOption) {
        const perm = getDeterministicOptionPermutation(upperGroup[idx].ID_Peserta + '_' + s.ID_Soal);
        const cIdx = ['A', 'B', 'C', 'D'].indexOf(String(jwb).toUpperCase());
        if (cIdx > -1) jwb = perm[cIdx];
      }
      if (String(jwb).toUpperCase() === String(s.Jawaban_Benar).toUpperCase()) upperBenar++;
    });

    lowerAnswers.forEach((jwbMap, idx) => {
      let jwb = jwbMap[s.ID_Soal];
      if (!jwb) return;
      if (isShuffleOption) {
        const perm = getDeterministicOptionPermutation(lowerGroup[idx].ID_Peserta + '_' + s.ID_Soal);
        const cIdx = ['A', 'B', 'C', 'D'].indexOf(String(jwb).toUpperCase());
        if (cIdx > -1) jwb = perm[cIdx];
      }
      if (String(jwb).toUpperCase() === String(s.Jawaban_Benar).toUpperCase()) lowerBenar++;
    });

    const persentaseBenar = nTotal > 0 ? Math.round((jumlahBenar / nTotal) * 100) : 0;
    let tingkatKesulitan = 'Sedang';
    if (persentaseBenar >= 80) tingkatKesulitan = 'Mudah';
    else if (persentaseBenar < 40) tingkatKesulitan = 'Sulit';

    const dayaPembedaVal = nGroup > 0 ? Number(((upperBenar - lowerBenar) / nGroup).toFixed(2)) : 0;
    let dayaPembedaKategori = 'Cukup';
    if (dayaPembedaVal >= 0.4) dayaPembedaKategori = 'Sangat Baik';
    else if (dayaPembedaVal >= 0.3) dayaPembedaKategori = 'Baik';
    else if (dayaPembedaVal < 0.2) dayaPembedaKategori = 'Jelek (Revisi/Dibuang)';

    return {
      ID_Soal: s.ID_Soal,
      Nomor: s.Nomor,
      Sesi: s.Sesi,
      Pertanyaan: s.Pertanyaan,
      Jawaban_Benar: s.Jawaban_Benar,
      jumlahBenar,
      totalJawab: nTotal,
      persentaseBenar,
      tingkatKesulitan,
      dayaPembedaVal,
      dayaPembedaKategori,
      distribusi
    };
  });

  return createResponse(true, { totalPeserta: nTotal, items }, 'OK');
}
module.exports = {
  getAvailableExamsForParticipant,
  startExamSession,
  syncExamProgress,
  recordExamViolation,
  submitExamAnswers,
  getExamsByLecturer,
  createExam,
  updateExam,
  deleteExam,
  importQuestionsBatch,
  getQuestionsByExam,
  deleteQuestion,
  updateQuestion,
  addSingleQuestion,
  getExamResultsForLecturer,
  getLiveProctoringSessions,
  forceSubmitExamSession,
  getItemAnalysis
};
