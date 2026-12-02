/**
 * ============================================================
 * CBT BAHASA — Database Connection & Pool Management (PostgreSQL)
 * Kompatibel dengan Vercel Postgres, Neon.tech, Supabase, & PostgreSQL Standar
 * ============================================================
 */

const { Pool } = require('pg');
const { hashPin, DEFAULT_GOOGLE_CLIENT_ID } = require('./auth');

let pool = null;

function getConnectionString() {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.NEON_DATABASE_URL) return process.env.NEON_DATABASE_URL;
  if (process.env.POSTGRES_PRISMA_URL) return process.env.POSTGRES_PRISMA_URL;
  if (process.env.POSTGRES_URL_NON_POOLING) return process.env.POSTGRES_URL_NON_POOLING;
  if (process.env.DATABASE_URL_UNPOOLED) return process.env.DATABASE_URL_UNPOOLED;

  // Variabel individual PG
  if (process.env.PGHOST && process.env.PGDATABASE) {
    const user = encodeURIComponent(process.env.PGUSER || 'postgres');
    const pass = process.env.PGPASSWORD ? `:${encodeURIComponent(process.env.PGPASSWORD)}` : '';
    const host = process.env.PGHOST;
    const port = process.env.PGPORT || 5432;
    const db = process.env.PGDATABASE;
    return `postgres://${user}${pass}@${host}:${port}/${db}?sslmode=require`;
  }

  // Jika running lokal di komputer tanpa env
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    return 'postgres://postgres:postgres@localhost:5432/cbt_bahasa';
  }

  return null;
}

function getPool() {
  if (pool) return pool;

  const connectionString = getConnectionString();

  if (!connectionString) {
    throw new Error(
      'Koneksi database belum disetel di Vercel. Buka Vercel > Storage > pilih database Neon Anda > tab Project Connections > hubungkan ke "UjianCBT", lalu lakukan REDEPLOY.'
    );
  }

  const isLocalhost = connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  pool = new Pool({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });

  pool.on('error', (err) => {
    console.error('[DB Pool Error]', err.message);
  });

  return pool;
}

/**
 * Eksekusi query dengan parameter sanitasi SQL injection
 */
async function query(text, params = []) {
  const p = getPool();
  const start = Date.now();
  try {
    const res = await p.query(text, params);
    return res;
  } catch (err) {
    console.error(`[DB Query Error] Query: "${text}"`, err.message);
    throw err;
  }
}

/**
 * Ambil satu baris (atau null)
 */
async function queryOne(text, params = []) {
  const res = await query(text, params);
  return res.rows.length ? res.rows[0] : null;
}

/**
 * Helper Auto-Init: Membuat skema tabel dan data awal jika belum ada.
 * Dipanggil secara otomatis saat serverless cold-start atau dari halaman diagnostik.
 */
let schemaEnsured = false;

async function ensureSchema() {
  if (schemaEnsured) return true;

  try {
    // 1. Buat Tabel-tabel
    await query(`
      CREATE TABLE IF NOT EXISTS peserta (
        "ID_Peserta" VARCHAR(60) PRIMARY KEY,
        "Nama" VARCHAR(200) NOT NULL DEFAULT '',
        "Kontak" VARCHAR(150) DEFAULT '',
        "Kode_Akses" VARCHAR(60) UNIQUE NOT NULL,
        "ID_Ujian_Target" VARCHAR(60) DEFAULT '',
        "Status_Kode" VARCHAR(30) DEFAULT 'Aktif',
        "Tanggal_Daftar" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        "Rombel" VARCHAR(100) DEFAULT 'Umum'
      );

      CREATE TABLE IF NOT EXISTS dosen (
        "ID_Dosen" VARCHAR(60) PRIMARY KEY,
        "Nama" VARCHAR(200) NOT NULL,
        "Username" VARCHAR(100) UNIQUE,
        "Email" VARCHAR(200),
        "Password_Hash" VARCHAR(255) DEFAULT '',
        "Status" VARCHAR(30) DEFAULT 'Aktif'
      );

      CREATE TABLE IF NOT EXISTS admin (
        "ID_Admin" VARCHAR(60) PRIMARY KEY,
        "Nama" VARCHAR(200) NOT NULL,
        "Username" VARCHAR(100) UNIQUE,
        "Email" VARCHAR(200),
        "Password_Hash" VARCHAR(255) DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS ujian (
        "ID_Ujian" VARCHAR(60) PRIMARY KEY,
        "Kode_Ujian" VARCHAR(60) DEFAULT '',
        "Nama_Ujian" VARCHAR(255) NOT NULL,
        "Deskripsi" TEXT DEFAULT '',
        "ID_Dosen_Pembuat" VARCHAR(60) DEFAULT 'ADMIN',
        "Durasi_Menit" INT DEFAULT 115,
        "Passing_Score" INT DEFAULT 500,
        "Tanggal_Buka" TIMESTAMPTZ,
        "Tanggal_Tutup" TIMESTAMPTZ,
        "Status" VARCHAR(30) DEFAULT 'Draft',
        "Acak_Jawaban" BOOLEAN DEFAULT FALSE,
        "Kunci_Setelah_Submit" BOOLEAN DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS soal (
        "ID_Soal" VARCHAR(60) PRIMARY KEY,
        "ID_Ujian" VARCHAR(60) NOT NULL,
        "Sesi" VARCHAR(50) NOT NULL,
        "Nomor" INT DEFAULT 1,
        "Pertanyaan" TEXT NOT NULL,
        "Passage_Teks" TEXT DEFAULT '',
        "Link_Audio" TEXT DEFAULT '',
        "Pilihan_A" TEXT DEFAULT '',
        "Pilihan_B" TEXT DEFAULT '',
        "Pilihan_C" TEXT DEFAULT '',
        "Pilihan_D" TEXT DEFAULT '',
        "Jawaban_Benar" VARCHAR(10) NOT NULL,
        "Poin" INT DEFAULT 1,
        "ID_Bank_Asal" VARCHAR(60) DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS bank_soal (
        "ID_Bank" VARCHAR(60) PRIMARY KEY,
        "Sesi" VARCHAR(50) NOT NULL,
        "Topik" VARCHAR(100) DEFAULT 'Umum',
        "Level_Kesulitan" VARCHAR(50) DEFAULT 'Sedang',
        "Pertanyaan" TEXT NOT NULL,
        "Passage_Teks" TEXT DEFAULT '',
        "Link_Audio" TEXT DEFAULT '',
        "Pilihan_A" TEXT DEFAULT '',
        "Pilihan_B" TEXT DEFAULT '',
        "Pilihan_C" TEXT DEFAULT '',
        "Pilihan_D" TEXT DEFAULT '',
        "Jawaban_Benar" VARCHAR(10) NOT NULL,
        "Poin" INT DEFAULT 1,
        "ID_Dosen_Pembuat" VARCHAR(60) DEFAULT 'ADMIN',
        "Tanggal_Dibuat" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS hasil_ujian (
        "ID_Hasil" VARCHAR(60) PRIMARY KEY,
        "ID_Peserta" VARCHAR(60) NOT NULL,
        "Nama_Peserta" VARCHAR(200) DEFAULT '',
        "ID_Ujian" VARCHAR(60) NOT NULL,
        "Jawaban_JSON" TEXT DEFAULT '{}',
        "Skor_Listening" INT DEFAULT 0,
        "Skor_Grammar" INT DEFAULT 0,
        "Skor_Reading" INT DEFAULT 0,
        "Skor_Total" INT DEFAULT 0,
        "Status_Lulus" VARCHAR(50) DEFAULT 'Sedang Berjalan',
        "Waktu_Mulai" TIMESTAMPTZ,
        "Waktu_Selesai" TIMESTAMPTZ,
        "Status" VARCHAR(50) DEFAULT 'Sedang Berjalan'
      );

      CREATE TABLE IF NOT EXISTS log_aktivitas (
        id SERIAL PRIMARY KEY,
        "Timestamp" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        "Peran" VARCHAR(100) DEFAULT 'Sistem',
        "Nama_User" VARCHAR(200) DEFAULT '',
        "Aksi" VARCHAR(200) DEFAULT '',
        "Detail" TEXT DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS pengaturan_sistem (
        "Key" VARCHAR(100) PRIMARY KEY,
        "Value" TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_peserta_kode ON peserta ("Kode_Akses");
      CREATE INDEX IF NOT EXISTS idx_soal_ujian ON soal ("ID_Ujian");
      CREATE INDEX IF NOT EXISTS idx_hasil_peserta_ujian ON hasil_ujian ("ID_Peserta", "ID_Ujian");
      CREATE INDEX IF NOT EXISTS idx_bank_soal_sesi ON bank_soal ("Sesi", "Topik");

      -- Kolom Proteksi Sesi Tunggal, Cloud Auto-Save, Anti-Curang & Skoring Profesional (Tahap 3)
      ALTER TABLE peserta ADD COLUMN IF NOT EXISTS "Active_Token" TEXT;
      ALTER TABLE peserta ADD COLUMN IF NOT EXISTS "Device_Info" TEXT;
      ALTER TABLE ujian ADD COLUMN IF NOT EXISTS "Acak_Soal" BOOLEAN DEFAULT TRUE;
      ALTER TABLE ujian ADD COLUMN IF NOT EXISTS "Skema_Skor" VARCHAR(40) DEFAULT 'default';
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "State_Meta_JSON" TEXT DEFAULT '{}';
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Jumlah_Pelanggaran" INT DEFAULT 0;
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Terakhir_Sinkron" TIMESTAMPTZ;
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Scaled_Listening" INT DEFAULT 0;
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Scaled_Grammar" INT DEFAULT 0;
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Scaled_Reading" INT DEFAULT 0;
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Skema_Skor" VARCHAR(40) DEFAULT '';
      ALTER TABLE hasil_ujian ADD COLUMN IF NOT EXISTS "Level_CEFR" VARCHAR(20) DEFAULT '';

      -- Migrasi Keamanan Login Hybrid Staf (Google OAuth + Email & PIN 6 Digit + Anti Brute-Force)
      ALTER TABLE dosen ADD COLUMN IF NOT EXISTS "Email" VARCHAR(200);
      ALTER TABLE admin ADD COLUMN IF NOT EXISTS "Email" VARCHAR(200);
      ALTER TABLE dosen ADD COLUMN IF NOT EXISTS "Failed_Attempts" INT DEFAULT 0;
      ALTER TABLE dosen ADD COLUMN IF NOT EXISTS "Locked_Until" TIMESTAMPTZ;
      ALTER TABLE dosen ADD COLUMN IF NOT EXISTS "Must_Change_Pin" BOOLEAN DEFAULT FALSE;
      ALTER TABLE admin ADD COLUMN IF NOT EXISTS "Failed_Attempts" INT DEFAULT 0;
      ALTER TABLE admin ADD COLUMN IF NOT EXISTS "Locked_Until" TIMESTAMPTZ;
      ALTER TABLE admin ADD COLUMN IF NOT EXISTS "Must_Change_Pin" BOOLEAN DEFAULT FALSE;
      ALTER TABLE dosen ALTER COLUMN "Username" DROP NOT NULL;
      ALTER TABLE dosen ALTER COLUMN "Password_Hash" DROP NOT NULL;
      ALTER TABLE admin ALTER COLUMN "Username" DROP NOT NULL;
      ALTER TABLE admin ALTER COLUMN "Password_Hash" DROP NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_dosen_email_lower ON dosen (LOWER(TRIM("Email"))) WHERE "Email" IS NOT NULL AND TRIM("Email") <> '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_email_lower ON admin (LOWER(TRIM("Email"))) WHERE "Email" IS NOT NULL AND TRIM("Email") <> '';
    `);

    const initialBootstrapPinHash = hashPin('123456');

    // 2. Injeksi Akun Admin Awal hanya jika tabel admin benar-benar kosong (atau backfill email bawaan jika kosong)
    const adminCheck = await query('SELECT count(*) FROM admin');
    if (parseInt(adminCheck.rows[0].count, 10) === 0) {
      await query(
        `INSERT INTO admin ("ID_Admin", "Nama", "Username", "Email", "Password_Hash", "Must_Change_Pin")
         VALUES ($1, $2, $3, $4, $5, TRUE)`,
        ['ADM-001', 'Super Admin CBT', 'admin.pusatbahasa', 'admin@cbtbahasa.id', initialBootstrapPinHash]
      );
    } else {
      await query(`
        UPDATE admin
        SET "Email" = 'admin@cbtbahasa.id'
        WHERE ("ID_Admin" = 'ADM-001' OR "Username" = 'admin.pusatbahasa')
          AND ("Email" IS NULL OR TRIM("Email") = '')
          AND NOT EXISTS (SELECT 1 FROM admin WHERE LOWER(TRIM("Email")) = 'admin@cbtbahasa.id')
      `);
    }

    // 3. Injeksi Akun Dosen Awal hanya jika tabel dosen benar-benar kosong (atau backfill email bawaan jika kosong)
    const dosenCheck = await query('SELECT count(*) FROM dosen');
    if (parseInt(dosenCheck.rows[0].count, 10) === 0) {
      await query(
        `INSERT INTO dosen ("ID_Dosen", "Nama", "Username", "Email", "Password_Hash", "Status", "Must_Change_Pin")
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)`,
        ['DSN-001', 'Dr. Aris Munandar, M.Hum.', 'dosen.aris', 'dosen.aris@cbtbahasa.id', initialBootstrapPinHash, 'Aktif']
      );
    } else {
      await query(`
        UPDATE dosen
        SET "Email" = 'dosen.aris@cbtbahasa.id'
        WHERE ("ID_Dosen" = 'DSN-001' OR "Username" = 'dosen.aris')
          AND ("Email" IS NULL OR TRIM("Email") = '')
          AND NOT EXISTS (SELECT 1 FROM dosen WHERE LOWER(TRIM("Email")) = 'dosen.aris@cbtbahasa.id')
      `);
    }

    // Migrasi komprehensif untuk seluruh akun staf lama (termasuk akun dengan hash SHA-256 password lama non-scrypt)
    // agar seluruh akun yang belum memiliki PIN 6-digit scrypt otomatis mendapat PIN awal '123456' + wajib ganti PIN.
    await query(
      `UPDATE admin
       SET "Password_Hash" = $1, "Must_Change_Pin" = TRUE, "Failed_Attempts" = 0, "Locked_Until" = NULL
       WHERE "Password_Hash" IS NULL OR TRIM("Password_Hash") = '' OR "Password_Hash" NOT LIKE 'scrypt$%'`,
      [initialBootstrapPinHash]
    );
    await query(
      `UPDATE dosen
       SET "Password_Hash" = $1, "Must_Change_Pin" = TRUE, "Failed_Attempts" = 0, "Locked_Until" = NULL
       WHERE "Password_Hash" IS NULL OR TRIM("Password_Hash") = '' OR "Password_Hash" NOT LIKE 'scrypt$%'`,
      [initialBootstrapPinHash]
    );

    // 4. Injeksi Peserta Contoh hanya di mode non-produksi lokal jika tabel kosong
    if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
      const pesertaCheck = await query('SELECT count(*) FROM peserta');
      if (parseInt(pesertaCheck.rows[0].count, 10) === 0) {
        await query(
          `INSERT INTO peserta ("ID_Peserta", "Nama", "Kontak", "Kode_Akses", "ID_Ujian_Target", "Status_Kode", "Rombel")
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          ['PST-DEMO', 'Contoh Peserta', 'contoh@mail.com', 'LANG-DEMO', '', 'Aktif', 'Umum']
        );
      }
    }

    // 5. Injeksi Pengaturan Sistem Default & Google OAuth Client ID
    const defaultSettings = [
      ['passingScoreDefault', '500'],
      ['durasiDefault', '115'],
      ['skalaMin', '310'],
      ['skalaMax', '677'],
      ['appName', 'CBT Bahasa'],
      ['googleAuthMode', 'google_direct'],
      ['googleClientId', DEFAULT_GOOGLE_CLIENT_ID]
    ];

    for (const [key, val] of defaultSettings) {
      await query(
        `INSERT INTO pengaturan_sistem ("Key", "Value")
         VALUES ($1, $2)
         ON CONFLICT ("Key") DO NOTHING`,
        [key, val]
      );
    }

    // Isi otomatis Google Client ID jika baris pengaturan sebelumnya masih kosong
    await query(
      `UPDATE pengaturan_sistem SET "Value" = $1 WHERE "Key" = 'googleClientId' AND TRIM("Value") = ''`,
      [DEFAULT_GOOGLE_CLIENT_ID]
    );

    // One-time unlock untuk membersihkan percobaan gagal dari transisi migrasi PIN pertama (v5.2)
    const migFlag = await queryOne(`SELECT "Value" FROM pengaturan_sistem WHERE "Key" = 'authPinMigrationVersion'`);
    if (!migFlag || migFlag.Value !== 'v5.2') {
      await query(`UPDATE admin SET "Failed_Attempts" = 0, "Locked_Until" = NULL`);
      await query(`UPDATE dosen SET "Failed_Attempts" = 0, "Locked_Until" = NULL`);
      await query(
        `INSERT INTO pengaturan_sistem ("Key", "Value")
         VALUES ('authPinMigrationVersion', 'v5.2')
         ON CONFLICT ("Key") DO UPDATE SET "Value" = 'v5.2'`
      );
    }

    schemaEnsured = true;
    return true;
  } catch (err) {
    console.error('[ensureSchema Error]', err.message);
    throw err;
  }
}

module.exports = {
  getPool,
  query,
  queryOne,
  ensureSchema
};

