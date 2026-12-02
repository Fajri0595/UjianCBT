/**
 * ============================================================
 * CBT BAHASA — Layanan Bersama & Mesin Konversi Skor Resmi
 * Mendukung Tabel Konversi ETS TOEFL ITP, Mode Per-Seksi Tunggal, & CEFR
 * ============================================================
 */

const crypto = require('crypto');
const { query } = require('../db');
const { getApiSecret } = require('../auth');

const APP_BUILD_VERSION = 'v5.3-pro-scoring-cert-live';

// Tabel Konversi Baku ETS TOEFL ITP (Level 1)
// Section 1: Listening Comprehension (0–50 benar -> 24–68)
const TOEFL_LISTENING_TABLE = [
  24, 25, 26, 27, 28, 29, 30, 31, 32, 32,
  33, 35, 37, 37, 38, 41, 41, 42, 43, 44,
  45, 45, 46, 47, 47, 48, 48, 49, 49, 50,
  51, 51, 52, 52, 53, 54, 54, 55, 56, 57,
  57, 58, 59, 60, 61, 62, 63, 65, 66, 67,
  68
];

// Section 2: Structure & Written Expression (0–40 benar -> 20–68)
const TOEFL_STRUCTURE_TABLE = [
  20, 20, 21, 22, 23, 25, 26, 27, 29, 31,
  33, 35, 36, 37, 38, 40, 40, 41, 42, 43,
  44, 45, 46, 47, 48, 49, 50, 51, 52, 53,
  54, 55, 56, 57, 58, 60, 61, 63, 65, 67,
  68
];

// Section 3: Reading Comprehension (0–50 benar -> 21–67)
const TOEFL_READING_TABLE = [
  21, 22, 23, 23, 24, 25, 26, 27, 28, 28,
  29, 30, 31, 32, 34, 35, 36, 37, 38, 39,
  40, 41, 42, 43, 43, 44, 45, 46, 46, 47,
  48, 48, 49, 50, 51, 52, 52, 53, 54, 54,
  55, 56, 57, 58, 59, 60, 61, 63, 65, 66,
  67
];

function createResponse(success, data, message) {
  return { success: Boolean(success), data: data !== undefined ? data : null, message: message || '' };
}

async function logActivity(peran, namaUser, aksi, detail) {
  try {
    await query(
      `INSERT INTO log_aktivitas ("Timestamp", "Peran", "Nama_User", "Aksi", "Detail")
       VALUES (NOW(), $1, $2, $3, $4)`,
      [peran || 'Sistem', namaUser || '', aksi || '', detail || '']
    );
  } catch (e) {
    console.warn('[LogActivity Failed]', e.message);
  }
}

/**
 * Konversi skor mentah seksi ke skala ETS TOEFL ITP menggunakan tabel konversi baku.
 * Apabila jumlah soal pada paket ujian bukan 50/40/50, dipetakan secara proporsional ke tabel ETS.
 * Mengembalikan 0 bila seksi tidak memiliki soal (maxScore <= 0).
 */
function calculateToeflSectionScaled(rawScore, maxScore, section) {
  const max = Number(maxScore) || 0;
  if (max <= 0) return 0;

  const raw = Math.min(max, Math.max(0, Number(rawScore) || 0));
  const table =
    section === 'Reading'
      ? TOEFL_READING_TABLE
      : section === 'Grammar' || section === 'Structure' || section === 'Grammar-Structure'
      ? TOEFL_STRUCTURE_TABLE
      : TOEFL_LISTENING_TABLE;

  const stdMax = table.length - 1;
  const scaledIndex = Math.round((raw / max) * stdMax);
  const clampedIdx = Math.min(stdMax, Math.max(0, scaledIndex));
  return table[clampedIdx];
}

/**
 * Pemetaan level kemahiran CEFR (Standar ETS TOEFL ITP & Persentase)
 */
function getCefrLevel(score, mode) {
  const val = Number(score) || 0;
  if (mode === 'single_section_100') {
    if (val >= 90) return 'C1';
    if (val >= 75) return 'B2';
    if (val >= 60) return 'B1';
    if (val >= 45) return 'A2';
    return 'A1';
  }
  const toeflEq = mode === 'single_section_toefl' ? val * 10 : val;
  if (toeflEq >= 627) return 'C1';
  if (toeflEq >= 543) return 'B2';
  if (toeflEq >= 460) return 'B1';
  if (toeflEq >= 337) return 'A2';
  return 'A1';
}

/**
 * Mesin Penilaian Terpadu (TOEFL ITP Resmi, Mode Per-Seksi Tunggal 0-100 / 20-68, & Linear)
 */
function calculateExamScore(skorSesi, maxSesi, rawMode, settingsMap = {}) {
  const mode = String(rawMode || settingsMap.scoringMode || 'toefl_itp').trim();
  const sL = Number(skorSesi.Listening) || 0;
  const sG = Number(skorSesi.Grammar) || 0;
  const sR = Number(skorSesi.Reading) || 0;
  const mL = Number(maxSesi.Listening) || 0;
  const mG = Number(maxSesi.Grammar) || 0;
  const mR = Number(maxSesi.Reading) || 0;

  const totalRaw = sL + sG + sR;
  const totalMax = mL + mG + mR;
  const activeSections = [];
  if (mL > 0) activeSections.push('Listening');
  if (mG > 0) activeSections.push('Structure');
  if (mR > 0) activeSections.push('Reading');

  // 1. Mode Per-Seksi Tunggal (Skala 0–100 Persentase)
  if (mode === 'single_section_100') {
    const scaledListening = mL > 0 ? Math.round((sL / mL) * 100) : 0;
    const scaledGrammar = mG > 0 ? Math.round((sG / mG) * 100) : 0;
    const scaledReading = mR > 0 ? Math.round((sR / mR) * 100) : 0;
    const skorTotal = totalMax > 0 ? Math.round((totalRaw / totalMax) * 100) : 0;
    return {
      skorTotal,
      skalaMax: 100,
      scaledListening,
      scaledGrammar,
      scaledReading,
      activeSections,
      effectiveMode: 'single_section_100',
      modeLabel: 'Per-Seksi Tunggal (Skala 0–100)',
      cefrLevel: getCefrLevel(skorTotal, 'single_section_100')
    };
  }

  // 2. Mode Per-Seksi Tunggal (Skala Konversi ETS TOEFL 20–68)
  if (mode === 'single_section_toefl') {
    const scaledListening = calculateToeflSectionScaled(sL, mL, 'Listening');
    const scaledGrammar = calculateToeflSectionScaled(sG, mG, 'Grammar');
    const scaledReading = calculateToeflSectionScaled(sR, mR, 'Reading');
    const activeVals = [
      mL > 0 ? scaledListening : null,
      mG > 0 ? scaledGrammar : null,
      mR > 0 ? scaledReading : null
    ].filter((v) => v !== null);
    const skorTotal = activeVals.length
      ? Math.round(activeVals.reduce((a, b) => a + b, 0) / activeVals.length)
      : 0;
    return {
      skorTotal,
      skalaMax: 68,
      scaledListening,
      scaledGrammar,
      scaledReading,
      activeSections,
      effectiveMode: 'single_section_toefl',
      modeLabel: 'Per-Seksi Tunggal (Skala TOEFL 20–68)',
      cefrLevel: getCefrLevel(skorTotal, 'single_section_toefl')
    };
  }

  // 3. Mode Skala Linear Fleksibel (Min–Max dari Pengaturan Sistem)
  if (mode === 'linear') {
    const skalaMin = Number(settingsMap.skalaMin) || 0;
    const skalaMax = Number(settingsMap.skalaMax) || 100;
    const ratio = totalMax > 0 ? Math.min(1, Math.max(0, totalRaw / totalMax)) : 0;
    const skorTotal = Math.round(skalaMin + ratio * (skalaMax - skalaMin));
    const scaledListening = mL > 0 ? Math.round((sL / mL) * 100) : 0;
    const scaledGrammar = mG > 0 ? Math.round((sG / mG) * 100) : 0;
    const scaledReading = mR > 0 ? Math.round((sR / mR) * 100) : 0;
    return {
      skorTotal,
      skalaMax,
      scaledListening,
      scaledGrammar,
      scaledReading,
      activeSections,
      effectiveMode: 'linear',
      modeLabel: `Skala Linear (${skalaMin}–${skalaMax})`,
      cefrLevel: getCefrLevel(skalaMax <= 100 ? skorTotal : skorTotal, skalaMax <= 100 ? 'single_section_100' : 'toefl_itp')
    };
  }

  // 4. Default & Standar Resmi: Konversi Baku ETS TOEFL ITP (310–677)
  const scaledListening = calculateToeflSectionScaled(sL, mL, 'Listening');
  const scaledGrammar = calculateToeflSectionScaled(sG, mG, 'Grammar');
  const scaledReading = calculateToeflSectionScaled(sR, mR, 'Reading');
  const activeVals = [
    mL > 0 ? scaledListening : null,
    mG > 0 ? scaledGrammar : null,
    mR > 0 ? scaledReading : null
  ].filter((v) => v !== null);

  // Jika 3 seksi lengkap: ((L + S + R) * 10) / 3. Jika hanya 1–2 seksi terisi: rata-rata seksi aktif * 10 agar tidak terdistorsi.
  let skorTotal = activeVals.length
    ? Math.round((activeVals.reduce((a, b) => a + b, 0) * 10) / activeVals.length)
    : 310;
  skorTotal = Math.min(677, Math.max(310, skorTotal));

  return {
    skorTotal,
    skalaMax: 677,
    scaledListening,
    scaledGrammar,
    scaledReading,
    activeSections,
    effectiveMode: 'toefl_itp',
    modeLabel: 'Konversi Resmi TOEFL ITP (310–677)',
    cefrLevel: getCefrLevel(skorTotal, 'toefl_itp')
  };
}

/**
 * Kode verifikasi otentisitas E-Sertifikat / Transkrip Nilai berbasis HMAC-SHA256
 */
function generateCertificateCode(idHasil, idPeserta, skorTotal) {
  const base = `${idHasil || ''}|${idPeserta || ''}|${skorTotal || 0}`;
  const digest = crypto.createHmac('sha256', getApiSecret() + ':cert_v1').update(base).digest('hex').toUpperCase();
  return `CBT-${digest.slice(0, 4)}-${digest.slice(4, 8)}`;
}

async function getAppVersion() {
  return createResponse(true, { version: APP_BUILD_VERSION, serverTime: new Date().toISOString() }, 'OK');
}

module.exports = {
  APP_BUILD_VERSION,
  TOEFL_LISTENING_TABLE,
  TOEFL_STRUCTURE_TABLE,
  TOEFL_READING_TABLE,
  createResponse,
  logActivity,
  calculateToeflSectionScaled,
  getCefrLevel,
  calculateExamScore,
  generateCertificateCode,
  getAppVersion
};

