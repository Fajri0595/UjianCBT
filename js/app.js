// ============================================================
// CBT BAHASA — app.js (Single Page Application Client)
// Arsitektur: Frontend Modern SPA + REST API Backend (Node.js & PostgreSQL)
// ============================================================

// ════════════════════════════════════════════════════════
    // STATE GLOBAL
    // ════════════════════════════════════════════════════════
    const appState = {
      participant: null,        // { ID_Peserta, Nama, Kontak, ID_Ujian_Target }
      staff: null,               // { ID_Dosen/ID_Admin, Nama, Email, role }
      currentExam: null,         // ujian object saat sesi berjalan
      examQuestions: [],         // soal (tanpa jawaban benar)
      currentQuestionIndex: 0,
      answers: {},                // { ID_Soal: 'A' }
      flaggedQuestions: {},       // { ID_Soal: true } (soal ragu-ragu)
      audioPlayCounts: {},        // { ID_Soal: count } (frekuensi putar audio)
      audioMaxPlayLimit: 2,       // batas putar maksimal per audio (standar ujian)
      cheatViolations: 0,         // hitungan pelanggaran pindah tab / keluar fullscreen
      maxCheatViolations: 3,      // toleransi maksimal sebelum auto-submit
      cheatAuditLogs: [],         // log audit pelanggaran peserta
      fontScale: localStorage.getItem('cbt_font_scale') || 'md', // 'sm', 'md', 'lg'
      pendingExamIdForLaunch: null,
      autoSyncInterval: null,
      examStartTimeISO: null,
      timerInterval: null,
      timerSecondsLeft: 0,
      staffRole: 'admin',
      editingExamId: null,
      csvParsedQuestions: [],
      chartInstances: {},
      currentQuestionSesiForForm: null // dipakai form Kelola Soal
    };
    
    // ════════════════════════════════════════════════════════
    // I18N — KAMUS TERJEMAHAN (Indonesia / English)
    // Cakupan: label & judul utama antarmuka (chrome), bukan seluruh konten
    // dinamis (mis. isi tabel/toast) — lihat catatan di ringkasan pengembangan.
    // ════════════════════════════════════════════════════════
    const I18N = {
      id: {
        portalHeading: 'Sistem Ujian Kemahiran Kebahasaan',
        tabParticipant: 'Peserta Ujian', tabStaff: 'Dosen & Staf',
        entryTitle: 'Registrasi Sesi Ujian', entrySubtitle: 'Lengkapi identitas resmi dan masukkan kode akses dari pengawas untuk memulai sesi ujian.',
        staffLoginTitle: 'Login Dosen & Administrator', staffLoginSubtitle: 'Verifikasi identitas menggunakan Email & PIN 6 digit atau Akun Google terdaftar.',
        roleAdminTitle: 'Administrator', roleAdminSub: 'Kelola Sistem & Akses',
        roleDosenTitle: 'Dosen Penguji', roleDosenSub: 'Bank Soal & Evaluasi',
        lblParticipantContact: 'Email Institusi / Nomor WhatsApp', lblSessionToken: 'Token Sesi',
        lblStaffPin: 'PIN Keamanan (6 Digit)', orGoogleAuth: 'atau masuk menggunakan Google', btnGoogleSignIn: 'Masuk dengan Akun Google',
        trustHeadset: 'Siapkan perangkat audio/headset', trustAutosave: 'Auto-save jawaban aktif',
        hAvailableExams: 'Ujian Tersedia', hReviewAnswers: 'Tinjau Jawaban Anda', pReviewAnswers: 'Pastikan seluruh soal terisi sebelum submit final.',
        hExamCompleted: 'Ujian Selesai!', hMyExams: 'Ujian Saya', pMyExams: 'Kelola paket ujian kebahasaan yang Anda buat.',
        hAdminDashboard: 'Dashboard Admin — Pusat Layanan Bahasa', pAdminDashboard: 'Ringkasan operasional sistem CBT secara real-time.',
        hManageLecturers: 'Manajemen Staf & Akses Email', pManageLecturers: 'Kelola daftar email Administrator dan Dosen Penguji yang diizinkan masuk langsung ke sistem CBT.',
        hManageParticipants: 'Manajemen Peserta & Kode Akses', pManageParticipants: 'Kelola token peserta agar sesi ujian tetap privat per-rombel.',
        hManageExams: 'Katalog & Pengawasan Semua Ujian', pManageExams: 'Pantau seluruh ujian yang dibuat oleh semua dosen.',
        hReports: 'Laporan Hasil & Rekapitulasi Global', pReports: 'Ekspor rekapan nilai terstandar institusi.',
        hActivityLog: 'Log Aktivitas & Audit Keamanan Sistem', pActivityLog: 'Rekam jejak kronologis seluruh aktivitas sistem.',
        hSettings: 'Pengaturan Sistem & Parameter Ujian', pSettings: 'Konfigurasi ambang kelulusan standar dan durasi default.',
        hManageQuestions: 'Kelola Soal',
        lblFullName: 'Nama Lengkap Peserta', lblAccessCode: 'Kode Akses Ujian (Token Rombel)', btnContinue: 'Verifikasi & Mulai Sesi Ujian',
        lblStaffEmail: 'Email Institusi / Staf Terdaftar', btnStaffLogin: 'Masuk dengan Email & PIN',
        lblTimeLeft: 'Sisa Waktu', lblQuestionNav: 'Navigasi Soal', btnReviewAll: 'Tinjau Semua Jawaban',
        btnSubmitFinal: 'Selesaikan & Kirim Ujian (Submit Final)', lblTotalScore: 'Total Nilai Konversi (Skor TOEFL)',
        btnBackToStart: 'Kembali ke Awal', btnCreateExam: 'Buat Ujian Baru',
        navDashboard: 'Dashboard', navMyExamsAdmin: 'Ujian Saya (Admin)', navMyExams: 'My Exams', navLecturers: 'Staf & Akses Email',
        navParticipants: 'Peserta & Kode Akses', navCatalog: 'Katalog Ujian', navReports: 'Laporan & Rekap',
        navActivityLog: 'Log Aktivitas', navSettings: 'Pengaturan Sistem', navBankSoal: 'Bank Soal', navRombel: 'Perbandingan Rombel',
        navGroupMain: 'Utama & Akademik', navGroupAccess: 'Manajemen Akses', navGroupSystem: 'Analitik & Sistem',
        btnLogoutStaff: 'Akhiri Sesi (Logout)'
      },
      en: {
        portalHeading: 'Language Proficiency CBT System',
        tabParticipant: 'Exam Participant', tabStaff: 'Lecturers & Staff',
        entryTitle: 'Exam Session Registration', entrySubtitle: 'Enter your official details and the session access code provided by your proctor.',
        staffLoginTitle: 'Lecturer & Admin Sign In', staffLoginSubtitle: 'Verify your identity via registered Email & 6-digit PIN or Google Account.',
        roleAdminTitle: 'Administrator', roleAdminSub: 'System & Access Control',
        roleDosenTitle: 'Examiner Lecturer', roleDosenSub: 'Question Bank & Grading',
        lblParticipantContact: 'Institutional Email / WhatsApp Number', lblSessionToken: 'Session Token',
        lblStaffPin: 'Security PIN (6 Digits)', orGoogleAuth: 'or sign in with Google', btnGoogleSignIn: 'Sign in with Google Account',
        trustHeadset: 'Prepare headset / audio device', trustAutosave: 'Real-time answer auto-save',
        hAvailableExams: 'Available Exams', hReviewAnswers: 'Review Your Answers', pReviewAnswers: 'Make sure all questions are answered before final submit.',
        hExamCompleted: 'Exam Completed!', hMyExams: 'My Exams', pMyExams: 'Manage the language exam packages you have created.',
        hAdminDashboard: 'Admin Dashboard — Language Service Center', pAdminDashboard: 'Real-time operational summary of the CBT system.',
        hManageLecturers: 'Staff & Email Access Management', pManageLecturers: 'Manage registered Administrator and Lecturer email addresses allowed to sign in directly to the CBT system.',
        hManageParticipants: 'Participant & Access Code Management', pManageParticipants: 'Manage participant tokens to keep exam sessions private per class.',
        hManageExams: 'Exam Catalog & Oversight', pManageExams: 'Monitor all exams created by every lecturer.',
        hReports: 'Global Results Report & Recap', pReports: 'Export standardized institutional score recap.',
        hActivityLog: 'Activity Log & Security Audit', pActivityLog: 'Chronological record of all system activity.',
        hSettings: 'System Settings & Exam Parameters', pSettings: 'Configure default passing score and duration standards.',
        hManageQuestions: 'Manage Questions',
        lblFullName: 'Participant Full Name', lblAccessCode: 'Exam Access Code (Class Token)', btnContinue: 'Verify & Start Exam Session',
        lblStaffEmail: 'Registered Institutional / Staff Email', btnStaffLogin: 'Sign in with Email & PIN',
        lblTimeLeft: 'Time Remaining', lblQuestionNav: 'Question Navigator', btnReviewAll: 'Review All Answers',
        btnSubmitFinal: 'Finish & Submit Exam (Final Submit)', lblTotalScore: 'Total Converted Score (TOEFL Score)',
        btnBackToStart: 'Return to Start', btnCreateExam: 'Create New Exam',
        navDashboard: 'Dashboard', navMyExamsAdmin: 'My Exams (Admin)', navMyExams: 'My Exams', navLecturers: 'Staff & Email Access',
        navParticipants: 'Participants & Codes', navCatalog: 'Exam Catalog', navReports: 'Reports & Recap',
        navActivityLog: 'Activity Log', navSettings: 'System Settings', navBankSoal: 'Question Bank', navRombel: 'Cohort Comparison',
        navGroupMain: 'Main & Academic', navGroupAccess: 'Access Control', navGroupSystem: 'Analytics & System',
        btnLogoutStaff: 'Sign Out (Logout)'
      }
    };
    
    function getCurrentLang() { return localStorage.getItem('cbt_lang') || 'id'; }
    
    function applyLanguage(lang) {
      const dict = I18N[lang] || I18N.id;
      document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key] !== undefined) el.textContent = dict[key];
      });
      document.querySelectorAll('[id^="langToggleLabel"]').forEach(el => el.textContent = lang.toUpperCase());
      // Nav sidebar staf dirender ulang agar labelnya ikut berganti bahasa
      if (appState.staff) renderStaffSidebar(appState.staff.role);
    }
    
    function toggleLanguage() {
      const current = getCurrentLang();
      const next = current === 'id' ? 'en' : 'id';
      localStorage.setItem('cbt_lang', next);
      applyLanguage(next);
      showToast(next === 'id' ? 'Bahasa Diubah' : 'Language Changed', next === 'id' ? 'Antarmuka kini dalam Bahasa Indonesia.' : 'Interface is now in English.', 'success');
    }
    
    // ════════════════════════════════════════════════════════
    // DARK MODE
    // ════════════════════════════════════════════════════════
    function getCurrentTheme() { return localStorage.getItem('cbt_theme') || 'light'; }

    function getChartThemeColors() {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      return {
        isDark,
        textHeading: isDark ? '#F8FAFC' : '#0F172A',
        tickPrimary: isDark ? '#E2E8F0' : '#334155',
        tickSecondary: isDark ? '#94A3B8' : '#64748B',
        gridColor: isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(226, 232, 240, 0.7)',
        cardBorder: isDark ? '#101A2C' : '#ffffff',
        emptyRing: isDark ? '#1F2B3E' : '#E2E8F0'
      };
    }

    function refreshChartsTheme() {
      if (!appState || !appState.chartInstances) return;
      const tc = getChartThemeColors();

      const dist = appState.chartInstances.distribusi;
      if (dist && dist.options && dist.options.scales) {
        if (dist.options.scales.x && dist.options.scales.x.ticks) dist.options.scales.x.ticks.color = tc.tickPrimary;
        if (dist.options.scales.y) {
          if (dist.options.scales.y.grid) dist.options.scales.y.grid.color = tc.gridColor;
          if (dist.options.scales.y.ticks) dist.options.scales.y.ticks.color = tc.tickSecondary;
        }
        dist.update();
      }

      const kel = appState.chartInstances.kelulusan;
      if (kel && kel.data && kel.data.datasets && kel.data.datasets[0]) {
        const ds = kel.data.datasets[0];
        ds.borderColor = tc.cardBorder;
        if (Array.isArray(ds.data) && ds.data[0] === 0 && ds.data[1] === 1 && ds._isEmptyRing) {
          ds.backgroundColor = [tc.emptyRing, tc.emptyRing];
        }
        kel.update();
      }

      const rombel = appState.chartInstances.rombel;
      if (rombel && rombel.options && rombel.options.scales) {
        if (rombel.options.scales.x && rombel.options.scales.x.ticks) rombel.options.scales.x.ticks.color = tc.tickPrimary;
        if (rombel.options.scales.y) {
          if (rombel.options.scales.y.grid) rombel.options.scales.y.grid.color = tc.gridColor;
          if (rombel.options.scales.y.ticks) rombel.options.scales.y.ticks.color = tc.tickSecondary;
        }
        rombel.update();
      }

      const rombelLulus = appState.chartInstances.rombelLulus;
      if (rombelLulus && rombelLulus.options && rombelLulus.options.scales) {
        if (rombelLulus.options.scales.x) {
          if (rombelLulus.options.scales.x.grid) rombelLulus.options.scales.x.grid.color = tc.gridColor;
          if (rombelLulus.options.scales.x.ticks) rombelLulus.options.scales.x.ticks.color = tc.tickSecondary;
        }
        if (rombelLulus.options.scales.y && rombelLulus.options.scales.y.ticks) {
          rombelLulus.options.scales.y.ticks.color = tc.tickPrimary;
        }
        rombelLulus.update();
      }
    }
    
    function applyTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      document.querySelectorAll('[id^="themeToggleIcon"]').forEach(el => {
        el.className = theme === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars';
      });
      refreshChartsTheme();
      if (typeof initGoogleSignInButton === 'function') {
        _renderedGoogleConfigKey = null;
        initGoogleSignInButton();
      }
    }
    
    function toggleTheme() {
      const current = getCurrentTheme();
      const next = current === 'dark' ? 'light' : 'dark';
      localStorage.setItem('cbt_theme', next);
      applyTheme(next);
    }
    
    // ════════════════════════════════════════════════════════
    // INIT
    // ════════════════════════════════════════════════════════
    document.addEventListener('DOMContentLoaded', () => {
      applyTheme(getCurrentTheme());
      applyLanguage(getCurrentLang());
    
      setTimeout(() => {
        document.getElementById('loadingOverlay').classList.add('hide');
      }, 500);
    
      // Cek versi build aktif di console internal (tidak ditampilkan di UI agar bersih)
      gasRun.withSuccessHandler(res => {
        if (res && res.success) {
          console.log('[CBT Bahasa] Server Build Active:', res.data.version);
        }
      }).getAppVersion();
      
      // Muat konfigurasi pengaturan sistem & latar foto login yang tersimpan agar langsung aktif
      try {
        const savedBg = localStorage.getItem('cbt_login_bg');
        if (savedBg) applyLoginBackground(savedBg, false);
        const cachedSettings = localStorage.getItem('cbt_system_settings');
        if (cachedSettings) applyLoadedSettings(JSON.parse(cachedSettings));
      } catch(e){}

      // Sinkronkan pengaturan branding/latar login publik dari server
      gasRun.withSuccessHandler(res => {
        if (res && res.success && res.data) {
          applyLoadedSettings(res.data);
        }
      }).getSystemSettings();

      // Pulihkan sesi dari localStorage agar refresh halaman tidak memaksa logout
      // (penting terutama untuk Admin/Dosen yang sedang memantau dashboard).
      restoreSession();
    });
    
    function syncStaffIdentityUI(staff) {
      if (!staff) return;
      const isRoleAdmin = staff.role === 'admin';
      const displayName = staff.Nama || (isRoleAdmin ? 'Administrator' : 'Dosen Penguji');
      const initial = displayName.charAt(0).toUpperCase();
      const roleTitle = isRoleAdmin ? 'Administrator' : 'Dosen Penguji';
      const portalTitle = isRoleAdmin ? 'Admin Portal' : 'Dosen Portal';
      const subText = staff.Email || roleTitle;

      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
      setText('staffNameLabel', displayName);
      setText('staffRoleLabel', roleTitle);
      setText('staffAvatar', initial);
      setText('staffPortalLabel', portalTitle);
      setText('sidebarStaffAvatar', initial);
      setText('sidebarStaffName', displayName);

      const sidebarSubEl = document.getElementById('sidebarStaffEmail');
      if (sidebarSubEl) {
        sidebarSubEl.innerHTML = `<span class="online-dot"></span>${escapeHtml(subText)}`;
      }
    }

    function restoreSession() {
      try {
        const savedStaff = localStorage.getItem('cbt_staff');
        const savedParticipant = localStorage.getItem('cbt_participant');
    
        if (savedStaff) {
          appState.staff = JSON.parse(savedStaff);
          saveRememberedStaff(appState.staff);
          renderStaffSidebar(appState.staff.role);
          syncStaffIdentityUI(appState.staff);
          showView('view-staff-app');
          navigateTo(appState.staff.role === 'admin' ? 'adminDashboard' : 'dosenDashboard');
          // Pastikan deviceTrustToken tersimpan bagi sesi aktif lama
          gasRun.withSuccessHandler(r => {
            if (r && r.success && r.data && r.data.rememberedStaff) {
              saveRememberedStaff({
                Email: r.data.rememberedStaff.email,
                Nama: r.data.rememberedStaff.nama,
                role: r.data.rememberedStaff.role,
                deviceTrustToken: r.data.rememberedStaff.deviceTrustToken
              });
            }
          }).getSystemSettings();
          return;
        }
    
        if (savedParticipant) {
          appState.participant = JSON.parse(savedParticipant);
          document.getElementById('participantNameLabel').textContent = appState.participant.Nama;
          document.getElementById('participantAvatar').textContent = appState.participant.Nama.charAt(0).toUpperCase();
          showView('view-participant-app');
    
          // Jika ada ujian yang belum diselesaikan sebelum refresh/tab tertutup,
          // langsung lanjutkan otomatis (progres jawaban & sisa waktu dipulihkan).
          const activeExamId = localStorage.getItem('cbt_active_exam_id');
          if (activeExamId) {
            beginExam(activeExamId);
          } else {
            loadAvailableExams();
          }
          return;
        }
    
        showView('view-participant-entry');
      } catch (e) {
        showView('view-participant-entry');
      }
    }
    
    function showView(viewId) {
      const isAuthView = viewId === 'view-participant-entry' || viewId === 'view-staff-login';
      const authPortal = document.getElementById('view-participant-entry');
      if (authPortal) {
        authPortal.style.display = isAuthView ? '' : 'none';
      }
      if (isAuthView) {
        switchAuthTab(viewId === 'view-staff-login' ? 'staff' : 'participant', { instant: true });
      }
      ['view-participant-app', 'view-staff-app'].forEach(v => {
        const el = document.getElementById(v);
        if (el) el.style.display = (v === viewId) ? '' : 'none';
      });
    }
    
    // ════════════════════════════════════════════════════════
    // TOAST
    // ════════════════════════════════════════════════════════
    function showToast(title, msg, type) {
      const container = document.getElementById('toastContainer');
      const el = document.createElement('div');
      el.className = 'toast-cbt ' + (type || '');
      const icon = type === 'success' ? 'bi-check-circle-fill' : type === 'danger' ? 'bi-x-circle-fill' : type === 'warning' ? 'bi-exclamation-triangle-fill' : 'bi-info-circle-fill';
      el.innerHTML = `<i class="bi ${icon}" style="font-size:18px;margin-top:1px;"></i><div><div style="font-weight:700;font-size:13.5px;">${title}</div><div style="font-size:12.5px;color:var(--text-muted);">${msg}</div></div>`;
      container.appendChild(el);
      setTimeout(() => el.remove(), 4500);
    }
    
    function openModal(id) { document.getElementById(id).classList.add('show'); }
    function closeModal(id) { document.getElementById(id).classList.remove('show'); }
    
    // ════════════════════════════════════════════════════════
    // AUTH — SMOOTH FLUID TAB SWITCHING & MOTION CHOREOGRAPHY
    // ════════════════════════════════════════════════════════
    let _authSwitchTimer = null;

    function switchAuthTab(targetTab, opts) {
      const options = opts || {};
      const nextTab = targetTab === 'staff' ? 'staff' : 'participant';
      const portal = document.getElementById('view-participant-entry');
      const slider = document.getElementById('authTabsSlider');
      const viewport = document.getElementById('authPanelsViewport');
      const tabParticipant = document.getElementById('authTabParticipant');
      const tabStaff = document.getElementById('authTabStaff');
      const panelParticipant = document.getElementById('authPanelParticipant');
      const panelStaff = document.getElementById('authPanelStaff');

      if (!portal || !slider || !viewport || !panelParticipant || !panelStaff) return;

      const currentTab = slider.getAttribute('data-active-tab') || 'participant';
      if (!options.instant && currentTab === nextTab && !_authSwitchTimer) return;

      const isStaff = nextTab === 'staff';
      const incomingPanel = isStaff ? panelStaff : panelParticipant;
      const outgoingPanel = isStaff ? panelParticipant : panelStaff;

      // Update glider & tab ARIA states immediately so indicator glides at 60fps
      portal.setAttribute('data-auth-tab', nextTab);
      slider.setAttribute('data-active-tab', nextTab);
      if (tabParticipant) {
        tabParticipant.classList.toggle('active', !isStaff);
        tabParticipant.setAttribute('aria-selected', String(!isStaff));
      }
      if (tabStaff) {
        tabStaff.classList.toggle('active', isStaff);
        tabStaff.setAttribute('aria-selected', String(isStaff));
      }

      const resetPanelClasses = (el) => {
        el.classList.remove(
          'is-entering', 'is-exiting',
          'is-entering-from-right', 'is-entering-from-left',
          'is-exiting-to-left', 'is-exiting-to-right'
        );
      };

      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (options.instant || prefersReduced || currentTab === nextTab) {
        if (_authSwitchTimer) {
          clearTimeout(_authSwitchTimer);
          _authSwitchTimer = null;
        }
        viewport.classList.remove('is-animating');
        viewport.style.height = '';
        resetPanelClasses(panelParticipant);
        resetPanelClasses(panelStaff);
        outgoingPanel.classList.remove('is-active');
        outgoingPanel.setAttribute('aria-hidden', 'true');
        incomingPanel.classList.add('is-active');
        incomingPanel.removeAttribute('aria-hidden');
        if (isStaff && typeof initGoogleSignInButton === 'function') {
          requestAnimationFrame(() => initGoogleSignInButton());
        }
        return;
      }

      // Cancel any in-flight transition cleanly before starting the new glide
      if (_authSwitchTimer) {
        clearTimeout(_authSwitchTimer);
        _authSwitchTimer = null;
      }

      const startHeight = viewport.offsetHeight;
      const cs = window.getComputedStyle(viewport);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);

      resetPanelClasses(panelParticipant);
      resetPanelClasses(panelStaff);

      viewport.style.height = startHeight + 'px';
      viewport.classList.add('is-animating');

      outgoingPanel.classList.remove('is-active');
      outgoingPanel.setAttribute('aria-hidden', 'true');
      outgoingPanel.classList.add('is-exiting', isStaff ? 'is-exiting-to-left' : 'is-exiting-to-right');

      incomingPanel.removeAttribute('aria-hidden');
      incomingPanel.classList.add('is-active', 'is-entering', isStaff ? 'is-entering-from-right' : 'is-entering-from-left');

      if (isStaff && typeof initGoogleSignInButton === 'function') {
        requestAnimationFrame(() => initGoogleSignInButton());
      }

      const targetHeight = incomingPanel.offsetHeight + padY;
      // Force layout read so browser interpolates height smoothly
      void viewport.offsetHeight;
      requestAnimationFrame(() => {
        viewport.style.height = targetHeight + 'px';
      });

      _authSwitchTimer = setTimeout(() => {
        resetPanelClasses(outgoingPanel);
        resetPanelClasses(incomingPanel);
        incomingPanel.classList.add('is-active');
        viewport.classList.remove('is-animating');
        viewport.style.height = '';
        _authSwitchTimer = null;
      }, 390);
    }

    function togglePasswordVisibility(inputId, btn) {
      const input = document.getElementById(inputId);
      if (!input) return;
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      const icon = btn.querySelector('i');
      if (icon) {
        icon.className = isPass ? 'bi bi-eye-slash' : 'bi bi-eye';
      }
    }

    // AUTH — PESERTA
    // ════════════════════════════════════════════════════════
    function handleParticipantEntry(e) {
      e.preventDefault();
      const nama = document.getElementById('pNama').value.trim();
      const kontak = document.getElementById('pKontak').value.trim();
      const kode = document.getElementById('pKode').value.trim().toUpperCase();
      const errBox = document.getElementById('entryError');
      errBox.style.display = 'none';
    
      const btn = e.target.querySelector('button[type="submit"]');
      const restoreParticipantBtn = () => {
        btn.disabled = false;
        const lang = typeof getCurrentLang === 'function' ? getCurrentLang() : 'id';
        const label = (I18N[lang] && I18N[lang].btnContinue) || 'Verifikasi & Mulai Sesi Ujian';
        btn.innerHTML = `<span data-i18n="btnContinue">${label}</span> <i class="bi bi-arrow-right" aria-hidden="true"></i>`;
      };
      btn.disabled = true; btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Memverifikasi...';

      const saved = localStorage.getItem('cbt_participant');
      let existingToken = '';
      try { existingToken = saved ? JSON.parse(saved).token || '' : ''; } catch (err) {}
      const deviceInfo = `${navigator.platform || 'Device'} — ${navigator.userAgent.substring(0, 80)}`;
    
      gasRun
        .withSuccessHandler(res => {
          if (!res) { restoreParticipantBtn(); showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          restoreParticipantBtn();
          if (res.success) {
            appState.staff = null;
            localStorage.removeItem('cbt_staff');
            appState.participant = res.data;
            localStorage.setItem('cbt_participant', JSON.stringify(res.data));
            document.getElementById('participantNameLabel').textContent = res.data.Nama;
            document.getElementById('participantAvatar').textContent = (res.data.Nama || 'P').charAt(0).toUpperCase();
            showView('view-participant-app');
            loadAvailableExams();
          } else {
            errBox.innerHTML = '<i class="bi bi-exclamation-triangle-fill" style="margin-right:6px;"></i> ' + escapeHtml(res.message); errBox.style.display = 'block';
          }
        })
        .withFailureHandler(err => { restoreParticipantBtn(); showToast('Error', err.message, 'danger'); })
        .verifyParticipantAccess(nama, kontak, kode, deviceInfo, existingToken);
    }
    
    function logoutParticipant() {
      if (typeof stopAllQuestionAudio === 'function') stopAllQuestionAudio();
      if (appState.timerInterval) {
        clearInterval(appState.timerInterval);
        appState.timerInterval = null;
      }
      if (appState.autoSyncInterval) {
        clearInterval(appState.autoSyncInterval);
        appState.autoSyncInterval = null;
      }
      if (typeof _cloudSyncDebounceTimer !== 'undefined' && _cloudSyncDebounceTimer) {
        clearTimeout(_cloudSyncDebounceTimer);
        _cloudSyncDebounceTimer = null;
      }
      appState.currentExam = null;
      appState.participant = null;
      localStorage.removeItem('cbt_participant');
      disableExamProtection();
      document.getElementById('formParticipantEntry').reset();
      showView('view-participant-entry');
    }
    
    // ════════════════════════════════════════════════════════
    // AUTH — STAFF (HYBRID GOOGLE SIGN-IN OAUTH + EMAIL & PIN 6 DIGIT)
    // Mendukung Deteksi Email Tersimpan & Fast Google Auto-Login Tanpa Pilih Akun Ulang
    // ════════════════════════════════════════════════════════
    const DEFAULT_GOOGLE_CLIENT_ID = '715988750915-qpagfqfi1k90kbt6v1327ccotp1c19rp.apps.googleusercontent.com';
    const REMEMBERED_STAFF_KEY = 'cbt_remembered_staff';
    const STAFF_LOGIN_METHOD_KEY = 'cbt_staff_login_method';
    let _renderedGoogleConfigKey = null;
    let _justLoggedOutStaff = false;
    let _autoPromptTriggeredInSession = false;

    function getActiveStaffLoginMethod() {
      const saved = localStorage.getItem(STAFF_LOGIN_METHOD_KEY);
      return saved === 'pin' ? 'pin' : 'google';
    }

    function setStaffLoginMethod(method, opts) {
      const options = opts || {};
      const nextMethod = method === 'pin' ? 'pin' : 'google';
      try { localStorage.setItem(STAFF_LOGIN_METHOD_KEY, nextMethod); } catch (e) {}

      const tabs = document.getElementById('staffMethodTabs');
      const btnGoogle = document.getElementById('btnMethodGoogle');
      const btnPin = document.getElementById('btnMethodPin');
      const paneGoogle = document.getElementById('staffMethodGooglePane');
      const panePin = document.getElementById('staffMethodPinPane');
      const errBox = document.getElementById('staffLoginError');

      if (tabs) tabs.setAttribute('data-method', nextMethod);
      if (btnGoogle) {
        btnGoogle.classList.toggle('active', nextMethod === 'google');
        btnGoogle.setAttribute('aria-selected', String(nextMethod === 'google'));
      }
      if (btnPin) {
        btnPin.classList.toggle('active', nextMethod === 'pin');
        btnPin.setAttribute('aria-selected', String(nextMethod === 'pin'));
      }
      if (paneGoogle) paneGoogle.style.display = nextMethod === 'google' ? '' : 'none';
      if (panePin) panePin.style.display = nextMethod === 'pin' ? '' : 'none';
      if (errBox) errBox.style.display = 'none';

      if (nextMethod === 'google') {
        _renderedGoogleConfigKey = null;
        requestAnimationFrame(() => initGoogleSignInButton());
      } else if (!options.silent) {
        const emailInput = document.getElementById('sEmail');
        const pinInput = document.getElementById('sPin');
        if (emailInput && !emailInput.value.trim()) emailInput.focus();
        else if (pinInput) pinInput.focus();
      }
    }

    function getRememberedStaff() {
      try {
        const raw = localStorage.getItem(REMEMBERED_STAFF_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.email) return parsed;
      } catch (e) {}
      return null;
    }

    function saveRememberedStaff(staffObj) {
      if (!staffObj || !staffObj.Email) return;
      try {
        const prev = getRememberedStaff() || {};
        const record = {
          email: String(staffObj.Email).trim().toLowerCase(),
          nama: staffObj.Nama || prev.nama || '',
          role: staffObj.role || prev.role || 'admin',
          picture: staffObj.picture || prev.picture || '',
          deviceTrustToken: staffObj.deviceTrustToken || prev.deviceTrustToken || ''
        };
        localStorage.setItem(REMEMBERED_STAFF_KEY, JSON.stringify(record));
      } catch (e) {}
    }

    function syncRememberedStaffUI() {
      const remembered = getRememberedStaff();
      const chip = document.getElementById('rememberedStaffChip');
      const avatarEl = document.getElementById('rememberedStaffAvatar');
      const emailEl = document.getElementById('rememberedStaffEmail');
      const emailInput = document.getElementById('sEmail');
      const googleHint = document.getElementById('staffGoogleHint');

      if (!remembered) {
        if (chip) chip.style.display = 'none';
        if (googleHint) {
          googleHint.innerHTML = '<i class="bi bi-shield-check" aria-hidden="true"></i> Masuk langsung menggunakan akun Google terdaftar tanpa perlu PIN.';
        }
        return;
      }

      if (chip) chip.style.display = 'flex';
      if (avatarEl) avatarEl.textContent = (remembered.nama || remembered.email || 'S').charAt(0).toUpperCase();
      if (emailEl) {
        emailEl.textContent = remembered.nama
          ? `${remembered.nama} (${remembered.email})`
          : remembered.email;
      }

      if (remembered.role && appState.staffRole !== remembered.role) {
        setStaffRole(remembered.role);
      }
      if (emailInput && !emailInput.value.trim()) {
        emailInput.value = remembered.email;
      }
      if (googleHint) {
        googleHint.innerHTML = '<i class="bi bi-lightning-charge-fill" style="color:var(--primary);"></i> Email Anda tersimpan — klik tombol di atas untuk langsung masuk via Google.';
      }
    }

    function forgetRememberedStaffAccount() {
      localStorage.removeItem(REMEMBERED_STAFF_KEY);
      _justLoggedOutStaff = true;
      _autoPromptTriggeredInSession = false;
      _renderedGoogleConfigKey = null;
      if (window.google && window.google.accounts && window.google.accounts.id) {
        try { window.google.accounts.id.disableAutoSelect(); } catch (e) {}
      }
      const chip = document.getElementById('rememberedStaffChip');
      if (chip) chip.style.display = 'none';
      const emailInput = document.getElementById('sEmail');
      if (emailInput) {
        emailInput.readOnly = false;
        emailInput.value = '';
      }
      const pinInput = document.getElementById('sPin');
      if (pinInput) pinInput.value = '';
      initGoogleSignInButton();
      if (getActiveStaffLoginMethod() === 'pin' && emailInput) emailInput.focus();
      showToast('Akun Dilupakan', 'Silakan pilih akun Google lain atau masukkan email & PIN berbeda.', 'info');
    }

    function setStaffRole(role) {
      const nextRole = role === 'dosen' ? 'dosen' : 'admin';
      appState.staffRole = nextRole;
      const roleGroup = document.getElementById('staffRoleToggle');
      if (roleGroup) roleGroup.setAttribute('data-role', nextRole);
      document.getElementById('btnRoleAdmin').classList.toggle('active', nextRole === 'admin');
      document.getElementById('btnRoleDosen').classList.toggle('active', nextRole === 'dosen');
      const emailInput = document.getElementById('sEmail');
      if (emailInput) {
        emailInput.placeholder = nextRole === 'admin' ? 'admin@institusi.ac.id' : 'dosen@institusi.ac.id';
      }
      const wrapper = document.getElementById('staffEmailWrapper');
      if (wrapper) {
        wrapper.classList.remove('role-switch-pulse');
        void wrapper.offsetWidth;
        wrapper.classList.add('role-switch-pulse');
        setTimeout(() => wrapper.classList.remove('role-switch-pulse'), 280);
      }
      const errBox = document.getElementById('staffLoginError');
      if (errBox) errBox.style.display = 'none';
    }

    function clearPendingGoogleToken() {
      const remembered = getRememberedStaff();
      const emailInput = document.getElementById('sEmail');
      if (emailInput) {
        emailInput.readOnly = false;
        emailInput.value = remembered ? remembered.email : '';
      }
      const pinInput = document.getElementById('sPin');
      if (pinInput) {
        pinInput.placeholder = '••••••';
      }
      syncRememberedStaffUI();
    }

    function completeStaffLoginSuccess(staffData) {
      _justLoggedOutStaff = false;
      saveRememberedStaff(staffData);
      clearPendingGoogleToken();
      const pinField = document.getElementById('sPin');
      if (pinField) pinField.value = '';
      appState.participant = null;
      localStorage.removeItem('cbt_participant');

      appState.staff = staffData;
      appState.staffRole = staffData.role || appState.staffRole;
      localStorage.setItem('cbt_staff', JSON.stringify(staffData));
      renderStaffSidebar(staffData.role);
      syncStaffIdentityUI(staffData);
      showView('view-staff-app');
      navigateTo(staffData.role === 'admin' ? 'adminDashboard' : 'dosenDashboard');

      // Muat ulang pengaturan penuh (terautentikasi) & segarkan deviceTrustToken
      gasRun.withSuccessHandler(r => {
        if (r && r.success && r.data) {
          if (r.data.rememberedStaff) {
            saveRememberedStaff({
              Email: r.data.rememberedStaff.email,
              Nama: r.data.rememberedStaff.nama,
              role: r.data.rememberedStaff.role,
              deviceTrustToken: r.data.rememberedStaff.deviceTrustToken
            });
          }
          applyLoadedSettings(r.data);
        }
      }).getSystemSettings();

      if (staffData.mustChangePin) {
        setTimeout(() => {
          showToast('Keamanan Akun', 'Anda masih menggunakan PIN awal (123456). Silakan ganti ke PIN 6 angka pribadi Anda.', 'warning');
          openChangeOwnPinModal(true);
        }, 600);
      }
    }

    function getActiveGoogleClientId() {
      return String((appState.systemSettings && appState.systemSettings.googleClientId) || DEFAULT_GOOGLE_CLIENT_ID || '').trim();
    }

    function initGoogleSignInButton() {
      syncRememberedStaffUI();

      // Sinkronkan tampilan metode login aktif (Google OAuth vs Email & PIN)
      const activeMethod = getActiveStaffLoginMethod();
      const tabs = document.getElementById('staffMethodTabs');
      if (tabs && tabs.getAttribute('data-method') !== activeMethod) {
        setStaffLoginMethod(activeMethod, { silent: true });
      }

      const clientId = getActiveGoogleClientId();
      const mount = document.getElementById('googleSignInBtnMount');
      const fallbackBtn = document.getElementById('googleFallbackBtn');
      const staffPanel = document.getElementById('authPanelStaff');
      if (!mount || !fallbackBtn) return;

      if (!clientId) {
        mount.classList.remove('is-ready');
        mount.innerHTML = '';
        fallbackBtn.style.display = '';
        _renderedGoogleConfigKey = null;
        return;
      }

      if (!(window.google && window.google.accounts && window.google.accounts.id)) {
        fallbackBtn.style.display = '';
        return;
      }

      // Tunda render tombol iframe GIS sampai tab Dosen & Staf dan metode Google benar-benar tampil
      const isStaffPanelVisible = staffPanel && (staffPanel.classList.contains('is-active') || staffPanel.classList.contains('is-entering'));
      if (!isStaffPanelVisible || activeMethod !== 'google') {
        return;
      }

      const remembered = getRememberedStaff();
      const rememberedEmail = remembered && remembered.email ? remembered.email : '';
      const fallbackLabelEl = document.getElementById('googleFallbackBtnLabel');
      const canAutoSelect = Boolean(rememberedEmail && remembered.deviceTrustToken && !_justLoggedOutStaff);
      const configKey = `${clientId}|${getCurrentTheme()}|${rememberedEmail}|${canAutoSelect ? 'auto' : 'manual'}`;

      if (rememberedEmail) {
        mount.classList.remove('is-ready');
        mount.innerHTML = '';
        fallbackBtn.style.display = '';
        if (fallbackLabelEl) {
          fallbackLabelEl.removeAttribute('data-i18n');
          fallbackLabelEl.textContent = `Lanjutkan sebagai ${rememberedEmail}`;
        }

        try {
          window.google.accounts.id.initialize({
            client_id: clientId,
            callback: handleGoogleCredentialResponse,
            ux_mode: 'popup',
            context: 'signin',
            auto_select: canAutoSelect,
            login_hint: rememberedEmail,
            itp_support: true,
            use_fedcm_for_prompt: true,
            cancel_on_tap_outside: false
          });
          _renderedGoogleConfigKey = configKey;

          if (canAutoSelect && !_autoPromptTriggeredInSession && !appState.staff) {
            _autoPromptTriggeredInSession = true;
            window.google.accounts.id.prompt();
          }
        } catch (e) {
          console.warn('[Google Auto-Select Init]', e);
        }
        return;
      }

      if (fallbackLabelEl) {
        const lang = typeof getCurrentLang === 'function' ? getCurrentLang() : 'id';
        fallbackLabelEl.setAttribute('data-i18n', 'btnGoogleSignIn');
        fallbackLabelEl.textContent = (I18N[lang] && I18N[lang].btnGoogleSignIn) || 'Masuk dengan Akun Google';
      }

      if (_renderedGoogleConfigKey === configKey && mount.childElementCount > 0) {
        mount.classList.add('is-ready');
        fallbackBtn.style.display = 'none';
        return;
      }

      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleGoogleCredentialResponse,
          ux_mode: 'popup',
          context: 'signin',
          auto_select: false,
          itp_support: true
        });

        const wrapWidth = (mount.parentElement && mount.parentElement.clientWidth) ? mount.parentElement.clientWidth : 360;
        const targetBtnWidth = Math.min(390, Math.max(240, Math.floor(wrapWidth)));
        mount.innerHTML = '';
        window.google.accounts.id.renderButton(mount, {
          type: 'standard',
          theme: getCurrentTheme() === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: targetBtnWidth
        });
        mount.classList.add('is-ready');
        fallbackBtn.style.display = 'none';
        _renderedGoogleConfigKey = configKey;
      } catch (err) {
        console.warn('[Google OAuth Init]', err);
        mount.classList.remove('is-ready');
        fallbackBtn.style.display = '';
      }
    }
    window.initGoogleSignInButton = initGoogleSignInButton;

    function handleGoogleFallbackClick() {
      const clientId = getActiveGoogleClientId();
      if (!clientId) {
        showToast(
          'Google Client ID Belum Diisi',
          'Silakan beralih ke tab Email & PIN untuk masuk.',
          'info'
        );
        return;
      }

      const remembered = getRememberedStaff();
      const typedEmail = (document.getElementById('sEmail')?.value || '').trim().toLowerCase();
      const hintEmail = (remembered && remembered.email) || typedEmail || '';

      if (hintEmail && window.google && window.google.accounts && window.google.accounts.oauth2) {
        try {
          const tokenClient = window.google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: 'openid email profile',
            hint: hintEmail,
            prompt: '',
            callback: (tokenResp) => {
              if (tokenResp && tokenResp.access_token) {
                handleGoogleCredentialResponse({ credential: { accessToken: tokenResp.access_token } });
              } else if (tokenResp && tokenResp.error) {
                if (window.google.accounts.id) window.google.accounts.id.prompt();
              }
            }
          });
          tokenClient.requestAccessToken({ prompt: '', hint: hintEmail });
          return;
        } catch (err) {
          console.warn('[Google Hint Login Fallback]', err);
        }
      }

      if (window.google && window.google.accounts && window.google.accounts.id) {
        _justLoggedOutStaff = false;
        _renderedGoogleConfigKey = null;
        initGoogleSignInButton();
        window.google.accounts.id.prompt();
      } else {
        showToast('Memuat Layanan Google', 'Pustaka Google Sign-In sedang dimuat, periksa koneksi internet Anda atau coba klik sekali lagi.', 'warning');
      }
    }

    function handleGoogleCredentialResponse(response) {
      if (!response || !response.credential) return;
      const idToken = response.credential;
      const errBox = document.getElementById('staffLoginError');
      if (errBox) errBox.style.display = 'none';

      const remembered = getRememberedStaff();
      const deviceTrustToken = (remembered && remembered.deviceTrustToken) ? remembered.deviceTrustToken : '';
      const gBtn = document.getElementById('googleFallbackBtn');
      const gLabel = document.getElementById('googleFallbackBtnLabel');
      const prevLabelText = gLabel ? gLabel.textContent : 'Masuk dengan Akun Google';

      if (gBtn) gBtn.disabled = true;
      if (gLabel) gLabel.textContent = 'Memverifikasi akun Google...';

      const restoreGoogleBtn = () => {
        if (gBtn) gBtn.disabled = false;
        if (gLabel) gLabel.textContent = prevLabelText;
      };

      gasRun
        .withSuccessHandler(res => {
          restoreGoogleBtn();
          if (!res) {
            showToast('Koneksi Terputus', 'Gagal menghubungi server saat memverifikasi Google Sign-In.', 'danger');
            return;
          }
          if (!res.success) {
            if (errBox) {
              errBox.innerHTML = '<i class="bi bi-exclamation-triangle-fill" style="margin-right:6px;"></i> ' + escapeHtml(res.message);
              errBox.style.display = 'block';
            }
            return;
          }
          completeStaffLoginSuccess(res.data);
        })
        .withFailureHandler(err => {
          restoreGoogleBtn();
          showToast('Error Google OAuth', err.message, 'danger');
        })
        .staffLoginGoogle(appState.staffRole, idToken, '', deviceTrustToken);
    }

    function handleStaffLogin(e) {
      e.preventDefault();
      const email = document.getElementById('sEmail').value.trim().toLowerCase();
      const pin = (document.getElementById('sPin')?.value || '').replace(/\D/g, '').trim();
      const errBox = document.getElementById('staffLoginError');
      if (errBox) errBox.style.display = 'none';

      if (!/^\d{6}$/.test(pin)) {
        if (errBox) {
          errBox.innerHTML = '<i class="bi bi-exclamation-triangle-fill" style="margin-right:6px;"></i> PIN keamanan harus terdiri dari tepat 6 digit angka (0–9).';
          errBox.style.display = 'block';
        }
        return;
      }

      const btn = e.target.querySelector('button[type="submit"]');
      const restoreLoginBtn = () => {
        btn.disabled = false;
        const lang = typeof getCurrentLang === 'function' ? getCurrentLang() : 'id';
        const label = (I18N[lang] && I18N[lang].btnStaffLogin) || 'Masuk dengan Email & PIN';
        btn.innerHTML = `<i class="bi bi-box-arrow-in-right" aria-hidden="true"></i> <span data-i18n="btnStaffLogin">${label}</span>`;
      };
      btn.disabled = true;
      btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Memverifikasi Kredensial...';

      gasRun
        .withSuccessHandler(res => {
          restoreLoginBtn();
          if (!res) {
            showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda.', 'danger');
            return;
          }
          if (res.success && res.data) {
            completeStaffLoginSuccess(res.data);
          } else if (errBox) {
            errBox.innerHTML = '<i class="bi bi-exclamation-triangle-fill" style="margin-right:6px;"></i> ' + escapeHtml(res.message || 'Otorisasi gagal.');
            errBox.style.display = 'block';
          }
        })
        .withFailureHandler(err => { restoreLoginBtn(); showToast('Error', err.message, 'danger'); })
        .staffLogin(appState.staffRole, email, pin);
    }

    function openChangeOwnPinModal(showMustChangeWarning = false) {
      const warn = document.getElementById('mustChangePinAlert');
      if (warn) {
        const shouldWarn = showMustChangeWarning || Boolean(appState.staff && appState.staff.mustChangePin);
        warn.style.display = shouldWarn ? 'block' : 'none';
      }
      ['ownOldPin', 'ownNewPin', 'ownConfirmPin'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      openModal('modalChangeOwnPin');
    }

    function submitChangeOwnPin(e) {
      e.preventDefault();
      const oldPin = document.getElementById('ownOldPin').value.trim();
      const newPin = document.getElementById('ownNewPin').value.trim();
      const confirmPin = document.getElementById('ownConfirmPin').value.trim();

      if (!/^\d{6}$/.test(newPin)) {
        showToast('Format PIN', 'PIN baru harus terdiri dari tepat 6 digit angka.', 'warning');
        return;
      }
      if (newPin !== confirmPin) {
        showToast('Konfirmasi PIN', 'Konfirmasi PIN baru tidak sama.', 'warning');
        return;
      }

      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal menghubungi server.', 'danger'); return; }
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          if (appState.staff) {
            appState.staff.mustChangePin = false;
            localStorage.setItem('cbt_staff', JSON.stringify(appState.staff));
          }
          closeModal('modalChangeOwnPin');
          showToast('PIN Diperbarui', res.message, 'success');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .changeOwnStaffPin(oldPin, newPin);
    }
    
    function logoutStaff() {
      if (appState.staff && appState.staff.Email) {
        saveRememberedStaff(appState.staff);
      }
      _justLoggedOutStaff = true;
      appState.staff = null;
      localStorage.removeItem('cbt_staff');
      clearPendingGoogleToken();
      const pinField = document.getElementById('sPin');
      if (pinField) pinField.value = '';
      _renderedGoogleConfigKey = null;
      showView('view-staff-login');
    }
    
    const NAV_MENUS = {
      admin: [
        { id: 'adminDashboard', icon: 'bi-grid-1x2-fill', i18n: 'navDashboard', label: 'Dashboard', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'liveProctoring', icon: 'bi-broadcast-pin', i18n: 'navLiveProctoring', label: 'Live Monitor', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'dosenDashboard', icon: 'bi-journal-richtext', i18n: 'navMyExamsAdmin', label: 'Ujian Saya (Admin)', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'bankSoal', icon: 'bi-collection-fill', i18n: 'navBankSoal', label: 'Bank Soal', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'manageExams', icon: 'bi-bookmarks-fill', i18n: 'navCatalog', label: 'Katalog Ujian', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'manageLecturers', icon: 'bi-people-fill', i18n: 'navLecturers', label: 'Staf & Akses Email', groupI18n: 'navGroupAccess', groupLabel: 'Manajemen Akses' },
        { id: 'manageParticipants', icon: 'bi-key-fill', i18n: 'navParticipants', label: 'Peserta & Kode Akses', groupI18n: 'navGroupAccess', groupLabel: 'Manajemen Akses' },
        { id: 'reports', icon: 'bi-bar-chart-line-fill', i18n: 'navReports', label: 'Laporan & Rekap', groupI18n: 'navGroupSystem', groupLabel: 'Analitik & Sistem' },
        { id: 'rombelComparison', icon: 'bi-diagram-3-fill', i18n: 'navRombel', label: 'Perbandingan Rombel', groupI18n: 'navGroupSystem', groupLabel: 'Analitik & Sistem' },
        { id: 'activityLog', icon: 'bi-shield-check', i18n: 'navActivityLog', label: 'Log Aktivitas', groupI18n: 'navGroupSystem', groupLabel: 'Analitik & Sistem' },
        { id: 'systemSettings', icon: 'bi-sliders2', i18n: 'navSettings', label: 'Pengaturan Sistem', groupI18n: 'navGroupSystem', groupLabel: 'Analitik & Sistem' }
      ],
      dosen: [
        { id: 'dosenDashboard', icon: 'bi-journal-richtext', i18n: 'navMyExams', label: 'My Exams', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'liveProctoring', icon: 'bi-broadcast-pin', i18n: 'navLiveProctoring', label: 'Live Monitor', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' },
        { id: 'bankSoal', icon: 'bi-collection-fill', i18n: 'navBankSoal', label: 'Bank Soal', groupI18n: 'navGroupMain', groupLabel: 'Utama & Akademik' }
      ]
    };
    
    function renderStaffSidebar(role) {
      const menu = NAV_MENUS[role] || [];
      const dict = I18N[getCurrentLang()] || I18N.id;
      let lastGroup = null;
      const html = [];

      menu.forEach(m => {
        const groupTitle = dict[m.groupI18n] || m.groupLabel || '';
        if (groupTitle && groupTitle !== lastGroup) {
          html.push(`<div class="sidebar-group-label">${escapeHtml(groupTitle)}</div>`);
          lastGroup = groupTitle;
        }
        const itemLabel = dict[m.i18n] || m.label;
        html.push(
          `<a href="#" data-section="${m.id}" onclick="navigateTo('${m.id}');return false;">` +
            `<span class="nav-icon-wrap"><i class="bi ${m.icon}"></i></span>` +
            `<span class="nav-label">${escapeHtml(itemLabel)}</span>` +
          `</a>`
        );
      });

      document.getElementById('staffNavMenu').innerHTML = html.join('');
      // pertahankan status aktif menu setelah re-render (mis. saat ganti bahasa)
      const activeSection = document.querySelector('.content-section.active');
      if (activeSection) {
        const activeId = activeSection.id.replace('section-', '');
        document.querySelectorAll('#staffNavMenu a').forEach(a => a.classList.toggle('active', a.dataset.section === activeId));
      }
    }
    
    // ════════════════════════════════════════════════════════
    // SPA NAVIGATION
    // ════════════════════════════════════════════════════════
    function navigateTo(sectionId) {
      document.querySelectorAll('.content-section').forEach(s => {
        s.classList.remove('active', 'page-enter-active');
      });
      const target = document.getElementById('section-' + sectionId);
      if (target) {
        target.classList.add('active');
        void target.offsetWidth; // Restart CSS keyframe animation for dynamic motion graphics
        target.classList.add('page-enter-active');
      }

      const parentNavMap = {
        createExam: 'dosenDashboard',
        uploadCSV: 'dosenDashboard',
        manageQuestions: 'dosenDashboard',
        examResultsDosen: 'dosenDashboard',
        itemAnalysis: 'dosenDashboard'
      };
      const activeNavId = parentNavMap[sectionId] || sectionId;
      document.querySelectorAll('#staffNavMenu a').forEach(a => a.classList.toggle('active', a.dataset.section === activeNavId));
      document.getElementById('staffSidebar').classList.remove('show');
      window.scrollTo(0, 0);
    
      if (sectionId !== 'liveProctoring' && typeof stopLiveProctorAutoRefresh === 'function') {
        stopLiveProctorAutoRefresh();
      }

      const loaders = {
        dosenDashboard: loadDosenDashboard,
        adminDashboard: loadAdminDashboard,
        liveProctoring: initLiveProctoringPage,
        manageLecturers: loadLecturers,
        manageParticipants: loadParticipants,
        manageExams: loadAllExamsAdmin,
        reports: loadGlobalReport,
        activityLog: loadActivityLog,
        systemSettings: loadSystemSettings,
        createExam: prepareCreateExamForm,
        bankSoal: initBankSoalPage,
        rombelComparison: initRombelComparisonPage
      };
      if (loaders[sectionId]) loaders[sectionId]();
    }
    
    // ════════════════════════════════════════════════════════
    // PESERTA — DAFTAR UJIAN
    // ════════════════════════════════════════════════════════
    function loadAvailableExams() {
      document.getElementById('examListContainer').innerHTML = `<div class="skeleton" style="height:140px;margin-bottom:14px;"></div><div class="skeleton" style="height:140px;"></div>`;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) { showToast('Error', res.message, 'danger'); return; }
          renderExamList(res.data);
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getAvailableExamsForParticipant(appState.participant.ID_Ujian_Target);
    }
    
    function renderExamList(exams) {
      const wrap = document.getElementById('examListContainer');
      if (!exams.length) {
        wrap.innerHTML = `<div class="empty-state"><i class="bi bi-calendar-x"></i>Belum ada ujian yang tersedia untuk Anda saat ini.</div>`;
        return;
      }
      wrap.innerHTML = exams.map(u => {
        const statusMap = {
          Open: { cls: 'badge-success', label: 'Open / Berlangsung' },
          Upcoming: { cls: 'badge-warning', label: 'Upcoming' },
          Closed: { cls: 'badge-neutral', label: 'Ditutup' },
          Draft: { cls: 'badge-neutral', label: 'Belum Dirilis' }
        };
        const st = statusMap[u.displayStatus] || statusMap.Draft;
        const canStart = u.displayStatus === 'Open';
        return `
          <div class="card-cbt hoverable" style="margin-bottom:16px;border-left:4px solid ${canStart ? 'var(--primary)' : 'var(--border-color)'};">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div style="flex:1;min-width:240px;">
                <span class="badge-pill ${st.cls}" style="margin-bottom:8px;"><span class="dot"></span>${st.label}</span>
                <h3 style="margin:4px 0;">${escapeHtml(u.Nama_Ujian)}</h3>
                <p style="color:var(--text-muted);font-size:13.5px;">${escapeHtml(u.Deskripsi || '')}</p>
                <div style="display:flex;gap:16px;font-size:12.5px;color:var(--text-muted);margin-top:6px;">
                  <span><i class="bi bi-clock"></i> ${Number(u.Durasi_Menit) || 0} menit</span>
                  <span><i class="bi bi-flag"></i> Passing Score: ${Number(u.Passing_Score) || 0}</span>
                </div>
              </div>
              <div style="display:flex;align-items:center;">
                <button class="btn-cbt ${canStart ? 'btn-cbt-primary' : 'btn-cbt-ghost'}" ${canStart ? '' : 'disabled'} onclick="prepareLaunchExam('${escapeJsStr(u.ID_Ujian)}')">
                  ${canStart ? '<i class="bi bi-play-fill"></i> Mulai Ujian' : 'Belum Tersedia'}
                </button>
              </div>
            </div>
          </div>`;
      }).join('');
    }
    
    // ════════════════════════════════════════════════════════
    // PESERTA — SESI UJIAN & STANDAR KEBAHASAAN
    // ════════════════════════════════════════════════════════
    // Kunci localStorage untuk auto-save progres ujian (namespaced per ujian
    // agar tidak bentrok jika peserta pernah mengerjakan >1 ujian di browser yang sama).
    function getDraftAnswersKey(idUjian) { return `cbt_draft_answers_${idUjian}`; }
    function getQIndexKey(idUjian) { return `cbt_current_qindex_${idUjian}`; }
    function getFlaggedKey(idUjian) { return `cbt_flagged_${idUjian}`; }
    function getAudioKey(idUjian) { return `cbt_audio_plays_${idUjian}`; }
    function getCheatKey(idUjian) { return `cbt_cheat_count_${idUjian}`; }
    function getCheatLogsKey(idUjian) { return `cbt_cheat_logs_${idUjian}`; }
    
    function clearActiveExamStorage(idUjian) {
      localStorage.removeItem('cbt_active_exam_id');
      localStorage.removeItem('cbt_active_exam_data');
      if (idUjian) {
        localStorage.removeItem(getDraftAnswersKey(idUjian));
        localStorage.removeItem(getQIndexKey(idUjian));
        localStorage.removeItem(getFlaggedKey(idUjian));
        localStorage.removeItem(getAudioKey(idUjian));
        localStorage.removeItem(getCheatKey(idUjian));
        localStorage.removeItem(getCheatLogsKey(idUjian));
      }
      if (appState.autoSyncInterval) {
        clearInterval(appState.autoSyncInterval);
        appState.autoSyncInterval = null;
      }
      if (typeof _cloudSyncDebounceTimer !== 'undefined' && _cloudSyncDebounceTimer) {
        clearTimeout(_cloudSyncDebounceTimer);
        _cloudSyncDebounceTimer = null;
      }
    }
    
    // ── Sound Check (Uji Coba Headset Sebelum Ujian) ──
    let _testAudioCtx = null;
    let _testOscillator = null;
    let _testGainNode = null;
    let _isTestAudioPlaying = false;
    
    function prepareLaunchExam(idUjian) {
      appState.pendingExamIdForLaunch = idUjian;
      // Jika kebijakan institusi mewajibkan Sound Check (default: ya)
      if (appState.requireSoundCheck !== false) {
        const readyCheck = document.getElementById('checkSoundReady');
        if (readyCheck) readyCheck.checked = false;
        const startBtn = document.getElementById('btnStartConfirmedExam');
        if (startBtn) startBtn.disabled = true;
        openModal('modalSoundCheck');
      } else {
        // Lewati Sound Check sesuai pengaturan sistem institusi
        confirmAndLaunchExam();
      }
    }
    
    function toggleTestAudio() {
      if (_isTestAudioPlaying) {
        stopTestAudio();
      } else {
        startTestAudio();
      }
    }
    
    function startTestAudio() {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!_testAudioCtx) _testAudioCtx = new AudioContext();
        if (_testAudioCtx.state === 'suspended') _testAudioCtx.resume();
        
        _testOscillator = _testAudioCtx.createOscillator();
        _testGainNode = _testAudioCtx.createGain();
        
        const volSlider = document.getElementById('soundTestVolume');
        const vol = volSlider ? parseFloat(volSlider.value) : 0.8;
        _testGainNode.gain.setValueAtTime(vol * 0.15, _testAudioCtx.currentTime);
        
        // Buat nada chime lembut (440Hz / A4 ke 554.37Hz / C#5)
        _testOscillator.type = 'sine';
        _testOscillator.frequency.setValueAtTime(440, _testAudioCtx.currentTime);
        _testOscillator.frequency.exponentialRampToValueAtTime(554.37, _testAudioCtx.currentTime + 0.35);
        _testOscillator.frequency.exponentialRampToValueAtTime(659.25, _testAudioCtx.currentTime + 0.7);
        
        _testOscillator.connect(_testGainNode);
        _testGainNode.connect(_testAudioCtx.destination);
        _testOscillator.start();
        
        _isTestAudioPlaying = true;
        const btn = document.getElementById('btnTestSound');
        const icon = document.getElementById('testSoundIcon');
        const lbl = document.getElementById('testSoundBtnLabel');
        const status = document.getElementById('soundTestStatus');
        if (btn) btn.className = 'btn-cbt btn-cbt-outline';
        if (icon) icon.className = 'bi bi-stop-fill';
        if (lbl) lbl.textContent = 'Hentikan Nada Tes';
        if (status) status.innerHTML = '<span style="color:var(--success);font-weight:600;"><i class="bi bi-soundwave"></i> Nada tes sedang diputar...</span> Atur volume hingga terdengar nyaman.';
        
        _testOscillator.onended = () => stopTestAudio();
      } catch (err) {
        console.warn('Audio Context tidak diizinkan atau tidak didukung:', err);
        showToast('Info Audio', 'Pastikan speaker/headset menyala.', 'info');
      }
    }
    
    function stopTestAudio() {
      if (_testOscillator) {
        try { _testOscillator.stop(); } catch(e){}
        _testOscillator = null;
      }
      _isTestAudioPlaying = false;
      const btn = document.getElementById('btnTestSound');
      const icon = document.getElementById('testSoundIcon');
      const lbl = document.getElementById('testSoundBtnLabel');
      const status = document.getElementById('soundTestStatus');
      if (btn) btn.className = 'btn-cbt btn-cbt-teal';
      if (icon) icon.className = 'bi bi-volume-up-fill';
      if (lbl) lbl.textContent = 'Putar Nada Tes Audio';
      if (status) status.textContent = 'Klik tombol di atas untuk memastikan suara terdengar jelas.';
    }
    
    function setTestAudioVolume(val) {
      if (_testGainNode && _testAudioCtx) {
        _testGainNode.gain.setValueAtTime(parseFloat(val) * 0.15, _testAudioCtx.currentTime);
      }
    }
    
    function closeSoundCheckModal() {
      stopTestAudio();
      closeModal('modalSoundCheck');
      appState.pendingExamIdForLaunch = null;
    }
    
    function confirmAndLaunchExam() {
      stopTestAudio();
      closeModal('modalSoundCheck');
      const idUjian = appState.pendingExamIdForLaunch;
      appState.pendingExamIdForLaunch = null;
      
      // Minta masuk ke Fullscreen Mode jika diwajibkan oleh kebijakan sistem
      if (appState.enforceFullscreen !== false && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(err => {
          console.warn('[CBT Security] Fullscreen request rejected:', err);
        });
      }
      
      if (idUjian) {
        beginExam(idUjian);
      }
    }
    
    function beginExam(idUjian) {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) {
            showToast('Tidak Bisa Melanjutkan', res.message, 'danger');
            clearActiveExamStorage(idUjian);
            navigateTo('examList');
            loadAvailableExams();
            return;
          }
          appState.currentExam = res.data.ujian;
          appState.examQuestions = res.data.soal || [];
          appState.examStartTimeISO = res.data.waktuMulaiServer;

          // Pulihkan jawaban & status sesi dari Cloud Server + LocalStorage (mendukung pindah PC apabila sesi di-reset Pengawas)
          const serverDraftAnswers = (res.data.draftAnswers && typeof res.data.draftAnswers === 'object') ? res.data.draftAnswers : {};
          const serverMeta = (res.data.stateMeta && typeof res.data.stateMeta === 'object') ? res.data.stateMeta : {};

          let localAnswers = {};
          try {
            const savedAnswers = localStorage.getItem(getDraftAnswersKey(idUjian));
            if (savedAnswers) localAnswers = JSON.parse(savedAnswers) || {};
          } catch (e) { localAnswers = {}; }
          appState.answers = { ...serverDraftAnswers, ...localAnswers };

          const savedIndex = localStorage.getItem(getQIndexKey(idUjian));
          const rawIndex = savedIndex !== null ? Number(savedIndex) : Number(serverMeta.currentQuestionIndex || 0);
          const maxIdx = Math.max(0, appState.examQuestions.length - 1);
          appState.currentQuestionIndex = Number.isFinite(rawIndex) ? Math.min(Math.max(0, rawIndex), maxIdx) : 0;

          // Pulihkan status ragu-ragu, kuota putar audio (monotonic max), dan pelanggaran (monotonic max)
          let localFlagged = {};
          try {
            const savedFlagged = localStorage.getItem(getFlaggedKey(idUjian));
            if (savedFlagged) localFlagged = JSON.parse(savedFlagged) || {};
          } catch (e) { localFlagged = {}; }
          appState.flaggedQuestions = Object.keys(localFlagged).length > 0
            ? localFlagged
            : ((serverMeta.flaggedQuestions && typeof serverMeta.flaggedQuestions === 'object') ? serverMeta.flaggedQuestions : {});

          let localAudio = {};
          try {
            const savedAudio = localStorage.getItem(getAudioKey(idUjian));
            if (savedAudio) localAudio = JSON.parse(savedAudio) || {};
          } catch (e) { localAudio = {}; }
          const mergedAudio = { ...((serverMeta.audioPlayCounts && typeof serverMeta.audioPlayCounts === 'object') ? serverMeta.audioPlayCounts : {}) };
          Object.entries(localAudio).forEach(([k, v]) => {
            mergedAudio[k] = Math.max(Number(mergedAudio[k]) || 0, Number(v) || 0);
          });
          appState.audioPlayCounts = mergedAudio;

          const savedCheat = localStorage.getItem(getCheatKey(idUjian));
          const localCheat = savedCheat ? Number(savedCheat) : 0;
          appState.cheatViolations = Math.max(Number(res.data.cheatViolations) || 0, localCheat);

          try {
            const savedLogs = localStorage.getItem(getCheatLogsKey(idUjian));
            appState.cheatAuditLogs = savedLogs ? JSON.parse(savedLogs) : [];
          } catch (e) { appState.cheatAuditLogs = []; }

          saveDraftToLocal(idUjian);
          localStorage.setItem(getCheatKey(idUjian), appState.cheatViolations);

          // Sisa waktu dihitung dari waktu mulai OTORITATIF milik server
          const durasiMs = Number(res.data.ujian.Durasi_Menit) * 60 * 1000;
          const elapsedMs = Date.now() - new Date(res.data.waktuMulaiServer).getTime();
          appState.timerSecondsLeft = Math.max(0, Math.floor((durasiMs - elapsedMs) / 1000));

          localStorage.setItem('cbt_active_exam_id', idUjian);
          localStorage.setItem('cbt_active_exam_data', JSON.stringify({ ID_Ujian: idUjian }));

          document.getElementById('examSessionTitle').textContent = res.data.ujian.Nama_Ujian;
          document.getElementById('qNavGrid').innerHTML = appState.examQuestions.map((q, i) =>
            `<div class="q-nav-btn ${appState.flaggedQuestions[q.ID_Soal] ? 'flagged' : ''}" id="qnav-${i}" onclick="jumpToQuestion(${i})">${i + 1}</div>`).join('');
          document.getElementById('totalQCount').textContent = appState.examQuestions.length;
          document.getElementById('qTotalNum').textContent = appState.examQuestions.length;

          applyFontScale(appState.fontScale);
          startAutoSaveHeartbeat(idUjian);

          if (Object.keys(localAnswers).length > Object.keys(serverDraftAnswers).length) {
            scheduleCloudSync(idUjian);
          }

          if (res.data.isResumed && (Object.keys(appState.answers).length > 0 || appState.currentQuestionIndex > 0)) {
            showToast('Sesi Dipulihkan', `Progres ujian (${Object.keys(appState.answers).length} jawaban tersimpan) berhasil dipulihkan dari Cloud.`, 'success');
          }

          if (appState.timerSecondsLeft <= 0) {
            showToast('Waktu Habis', 'Waktu ujian telah berakhir. Mengirim jawaban otomatis...', 'warning');
            enableExamProtection();
            doSubmitExam();
            return;
          }

          renderQuestion(appState.currentQuestionIndex, true);
          startTimer();
          enableExamProtection();
          navigateTo('examSession');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .startExamSession(appState.participant.ID_Peserta, idUjian, (appState.participant && appState.participant.token) || '');
    }

    function startTimer() {
      clearInterval(appState.timerInterval);
      appState.timerInterval = setInterval(() => {
        appState.timerSecondsLeft--;
        if (appState.timerSecondsLeft <= 0) {
          clearInterval(appState.timerInterval);
          showToast('Waktu Habis', 'Waktu ujian telah berakhir. Sistem melakukan submit jawaban otomatis...', 'warning');
          doSubmitExam();
          return;
        }
        renderTimer();
      }, 1000);
      renderTimer();
    }

    function renderTimer() {
      const h = Math.floor(appState.timerSecondsLeft / 3600);
      const m = Math.floor((appState.timerSecondsLeft % 3600) / 60);
      const s = appState.timerSecondsLeft % 60;
      document.getElementById('timerDisplay').textContent = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
      document.getElementById('timerCard').classList.toggle('warning', appState.timerSecondsLeft < 300);
    }

    // ════════════════════════════════════════════════════════
    // CLOUD AUTO-SAVE & KETAHANAN KONEKSI (POSTGRESQL + LOCALSTORAGE)
    // ════════════════════════════════════════════════════════
    let _cloudSyncDebounceTimer = null;
    let _isCloudSyncInFlight = false;

    function saveDraftToLocal(idUjian) {
      if (!idUjian) return;
      try {
        localStorage.setItem(getDraftAnswersKey(idUjian), JSON.stringify(appState.answers || {}));
        localStorage.setItem(getFlaggedKey(idUjian), JSON.stringify(appState.flaggedQuestions || {}));
        localStorage.setItem(getAudioKey(idUjian), JSON.stringify(appState.audioPlayCounts || {}));
        localStorage.setItem(getQIndexKey(idUjian), String(appState.currentQuestionIndex || 0));
      } catch (e) {
        console.warn('[AutoSave] Gagal menyimpan ke localStorage:', e);
      }
    }

    function setAutosaveBadgeState(mode, timeLabel) {
      const indicator = document.getElementById('autosaveIndicator');
      if (!indicator) return;
      if (mode === 'syncing') {
        indicator.innerHTML = `<i class="bi bi-cloud-arrow-up" style="color:var(--primary);font-size:14px;"></i> <span>Menyinkronkan...</span>`;
      } else if (mode === 'offline') {
        indicator.innerHTML = `<i class="bi bi-hdd-fill" style="color:var(--accent);font-size:13.5px;"></i> <span>Tersimpan Lokal</span>`;
      } else {
        const t = timeLabel || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        indicator.innerHTML = `<i class="bi bi-cloud-check-fill" style="color:var(--success);font-size:14px;"></i> <span>Cloud (${t})</span>`;
      }
    }

    function flushCloudSyncNow(idUjian) {
      if (!appState.currentExam || appState.currentExam.ID_Ujian !== idUjian || window._isSubmittingExam) return;
      saveDraftToLocal(idUjian);
      if (_isCloudSyncInFlight) return;

      _isCloudSyncInFlight = true;
      const metaPayload = {
        flaggedQuestions: appState.flaggedQuestions || {},
        audioPlayCounts: appState.audioPlayCounts || {},
        currentQuestionIndex: appState.currentQuestionIndex || 0
      };

      gasRun
        .withSuccessHandler(res => {
          _isCloudSyncInFlight = false;
          if (res && res.success) {
            setAutosaveBadgeState('synced');
          } else if (res && res.data && res.data.sessionReplaced) {
            clearInterval(appState.timerInterval);
            clearActiveExamStorage(idUjian);
            disableExamProtection();
            stopAllQuestionAudio();
            showToast('Sesi Dipindahkan', res.message || 'Sesi ujian ini telah dilanjutkan pada perangkat lain.', 'warning');
            navigateTo('examList');
          } else {
            setAutosaveBadgeState('offline');
          }
        })
        .withFailureHandler(() => {
          _isCloudSyncInFlight = false;
          setAutosaveBadgeState('offline');
        })
        .syncExamProgress(idUjian, appState.answers || {}, metaPayload);
    }

    function scheduleCloudSync(idUjian) {
      const targetId = idUjian || (appState.currentExam && appState.currentExam.ID_Ujian);
      if (!targetId || window._isSubmittingExam) return;
      saveDraftToLocal(targetId);
      setAutosaveBadgeState('syncing');
      if (_cloudSyncDebounceTimer) clearTimeout(_cloudSyncDebounceTimer);
      _cloudSyncDebounceTimer = setTimeout(() => {
        _cloudSyncDebounceTimer = null;
        flushCloudSyncNow(targetId);
      }, 2400);
    }

    function startAutoSaveHeartbeat(idUjian) {
      if (appState.autoSyncInterval) clearInterval(appState.autoSyncInterval);
      setAutosaveBadgeState('synced');
      appState.autoSyncInterval = setInterval(() => {
        if (!appState.currentExam || appState.currentExam.ID_Ujian !== idUjian || window._isSubmittingExam) return;
        flushCloudSyncNow(idUjian);
      }, 25000);
    }

    // ════════════════════════════════════════════════════════
    // AKSESIBILITAS: PENGATUR UKURAN FONT (A- / A / A+)
    // ════════════════════════════════════════════════════════
    function setFontScale(scale) {
      appState.fontScale = scale;
      localStorage.setItem('cbt_font_scale', scale);
      applyFontScale(scale);
    }
    
    function applyFontScale(scale) {
      const area = document.getElementById('examMainArea');
      if (area) {
        area.classList.remove('font-scale-sm', 'font-scale-md', 'font-scale-lg');
        area.classList.add(`font-scale-${scale}`);
      }
      ['btnFontSm', 'btnFontMd', 'btnFontLg'].forEach(btnId => {
        const btn = document.getElementById(btnId);
        if (btn) btn.classList.remove('active');
      });
      const activeBtnId = scale === 'sm' ? 'btnFontSm' : scale === 'lg' ? 'btnFontLg' : 'btnFontMd';
      const activeBtn = document.getElementById(activeBtnId);
      if (activeBtn) activeBtn.classList.add('active');
    }

    // ════════════════════════════════════════════════════════
    // PROTEKSI INTEGRITAS & ANTI-CURANG (FULLSCREEN & TAB-SWITCH)
    // ════════════════════════════════════════════════════════
    let _examProtectionHandlers = null;
    let _lastViolationAt = 0;
    window._isSubmittingExam = false;
    
    function enableExamProtection() {
      if (_examProtectionHandlers) return; // sudah aktif, jangan pasang dobel
      
      const blockEvent = e => {
        e.preventDefault();
        showToast('Dinonaktifkan', 'Aksi copy/paste/klik kanan dinonaktifkan demi integritas ujian.', 'warning');
      };
      
      const blockShortcuts = e => {
        const key = (e.key || '').toLowerCase();
        const isCtrlCmd = e.ctrlKey || e.metaKey;
        if ((isCtrlCmd && ['c', 'x', 'u', 's', 'p', 'a', 'v', 'r'].includes(key)) || key === 'f12') {
          e.preventDefault();
          showToast('Dinonaktifkan', 'Pintasan keyboard ini dinonaktifkan selama ujian berlangsung.', 'warning');
        }
      };
      
      // Deteksi keluar dari Fullscreen (hanya bila kebijakan enforceFullscreen aktif)
      const handleFullscreenChange = () => {
        if (appState.enforceFullscreen !== false && !document.fullscreenElement && !window._isSubmittingExam && appState.currentExam) {
          triggerCheatViolation('Keluar dari Mode Layar Penuh (Fullscreen)');
        }
      };
      
      // Deteksi beralih tab browser atau meminimalkan window
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden' && !window._isSubmittingExam && appState.currentExam) {
          triggerCheatViolation('Pindah Tab Browser atau Meminimalkan Jendela Ujian');
        }
      };
      
      document.addEventListener('copy', blockEvent);
      document.addEventListener('cut', blockEvent);
      document.addEventListener('contextmenu', blockEvent);
      document.addEventListener('keydown', blockShortcuts);
      document.addEventListener('fullscreenchange', handleFullscreenChange);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      
      _examProtectionHandlers = { blockEvent, blockShortcuts, handleFullscreenChange, handleVisibilityChange };
    }
    
    function disableExamProtection() {
      if (!_examProtectionHandlers) return;
      document.removeEventListener('copy', _examProtectionHandlers.blockEvent);
      document.removeEventListener('cut', _examProtectionHandlers.blockEvent);
      document.removeEventListener('contextmenu', _examProtectionHandlers.blockEvent);
      document.removeEventListener('keydown', _examProtectionHandlers.blockShortcuts);
      document.removeEventListener('fullscreenchange', _examProtectionHandlers.handleFullscreenChange);
      document.removeEventListener('visibilitychange', _examProtectionHandlers.handleVisibilityChange);
      _examProtectionHandlers = null;
    }
    
    function triggerCheatViolation(reason) {
      if (!appState.currentExam || window._isSubmittingExam) return;

      // Cooldown 1.2 detik agar 1 insiden Alt+Tab tidak terhitung ganda (fullscreenchange + visibilitychange bersamaan)
      const nowTs = Date.now();
      if (nowTs - _lastViolationAt < 1200) return;
      _lastViolationAt = nowTs;

      const idUjian = appState.currentExam.ID_Ujian;
      const timeStr = new Date().toLocaleTimeString('id-ID');

      // Jika toleransi diatur 0 (Mode Audit Senyap), tetap catat ke server & log lokal tanpa modal interupsi
      if (appState.maxCheatViolations === 0) {
        const silentCount = (appState.cheatViolations || 0) + 1;
        appState.cheatViolations = silentCount;
        appState.cheatAuditLogs.push({ time: timeStr, reason, count: silentCount });
        localStorage.setItem(getCheatKey(idUjian), appState.cheatViolations);
        gasRun
          .withSuccessHandler(r => {
            if (r && r.success && r.data && r.data.cheatViolations) {
              appState.cheatViolations = Math.max(appState.cheatViolations, Number(r.data.cheatViolations));
            }
          })
          .withFailureHandler(() => {})
          .recordExamViolation(idUjian, reason, silentCount);
        return;
      }

      appState.cheatViolations = (appState.cheatViolations || 0) + 1;
      const incident = {
        time: timeStr,
        reason: reason,
        count: appState.cheatViolations
      };
      appState.cheatAuditLogs.push(incident);

      localStorage.setItem(getCheatKey(idUjian), appState.cheatViolations);
      localStorage.setItem(getCheatLogsKey(idUjian), JSON.stringify(appState.cheatAuditLogs));

      // Kirim insiden real-time ke server agar Pengawas & Admin dapat memantau langsung
      gasRun
        .withSuccessHandler(r => {
          if (r && r.success && r.data && r.data.cheatViolations) {
            appState.cheatViolations = Math.max(appState.cheatViolations, Number(r.data.cheatViolations));
            localStorage.setItem(getCheatKey(idUjian), appState.cheatViolations);
          }
        })
        .withFailureHandler(() => {})
        .recordExamViolation(idUjian, reason, appState.cheatViolations);

      const badge = document.getElementById('cheatViolationCountBadge');
      if (badge) badge.textContent = `Pelanggaran ${appState.cheatViolations} dari ${appState.maxCheatViolations}`;

      const desc = document.getElementById('cheatWarningDesc');
      if (desc) {
        desc.innerHTML = `Sistem mendeteksi aktivitas mencurigakan: <strong>${escapeHtml(reason)}</strong> pada pukul ${escapeHtml(incident.time)}. Aktivitas ini telah tercatat otomatis pada log pengawas server.`;
      }

      if (appState.cheatViolations >= appState.maxCheatViolations) {
        if (appState.cheatAction === 'warn_only') {
          openModal('modalCheatWarning');
        } else {
          forceAutoSubmitCheating();
        }
      } else {
        openModal('modalCheatWarning');
      }
    }
    
    function closeCheatWarningModal() {
      const m = document.getElementById('modalCheatGuard');
      if (m) m.style.display = 'none';
      dismissCheatWarningAndRestoreFullscreen();
    }

    function dismissCheatWarningAndRestoreFullscreen() {
      closeModal('modalCheatWarning');
      if (appState.enforceFullscreen !== false && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    }
    
    function forceAutoSubmitCheating() {
      closeModal('modalCheatWarning');
      window._isSubmittingExam = true;
      showToast('Diskualifikasi Keamanan', 'Batas maksimal toleransi pelanggaran terlampaui. Ujian diselesaikan otomatis oleh sistem.', 'danger');
      doSubmitExam();
    }

    // ════════════════════════════════════════════════════════
    // FITUR RAGU-RAGU (FLAG QUESTION)
    // ════════════════════════════════════════════════════════
    function toggleFlagCurrentQuestion() {
      const q = appState.examQuestions[appState.currentQuestionIndex];
      if (!q) return;
      
      if (appState.flaggedQuestions[q.ID_Soal]) {
        delete appState.flaggedQuestions[q.ID_Soal];
      } else {
        appState.flaggedQuestions[q.ID_Soal] = true;
      }
      
      if (appState.currentExam) {
        scheduleCloudSync(appState.currentExam.ID_Ujian);
      }
      
      updateFlagButton(q.ID_Soal);
      updateQNavGrid();
    }
    
    function updateFlagButton(idSoal) {
      const btn = document.getElementById('btnFlagCurrentQ');
      const icon = document.getElementById('flagIcon');
      const txt = document.getElementById('flagBtnText');
      if (!btn) return;
      
      const isFlagged = !!appState.flaggedQuestions[idSoal];
      if (isFlagged) {
        btn.style.background = '#F59E0B';
        btn.style.color = '#fff';
        btn.style.borderColor = '#D97706';
        if (icon) icon.className = 'bi bi-flag-fill';
        if (txt) txt.textContent = 'Ditandai Ragu';
      } else {
        btn.style.background = 'var(--warning-bg)';
        btn.style.color = 'var(--warning-text)';
        btn.style.borderColor = 'var(--accent)';
        if (icon) icon.className = 'bi bi-flag';
        if (txt) txt.textContent = 'Ragu-ragu';
      }
    }

    // ════════════════════════════════════════════════════════
    // AUDIO LISTENING — PLAY COUNT RESTRICTION & LIFECYCLE
    // ════════════════════════════════════════════════════════
    function stopAllQuestionAudio() {
      const audios = document.querySelectorAll('#examQuestionDynamicWrap audio');
      audios.forEach(a => {
        try {
          if (!a.paused) a.pause();
        } catch (e) {}
      });
    }

    function handleQuestionAudioTimeUpdate(idSoal, audioEl) {
      const bar = document.getElementById(`audio-progress-bar-${idSoal}`);
      if (bar && audioEl && audioEl.duration) {
        bar.style.width = ((audioEl.currentTime / audioEl.duration) * 100) + '%';
      }
    }

    function handleQuestionAudioEnded(idSoal) {
      const playCount = appState.audioPlayCounts[idSoal] || 0;
      const maxPlays = appState.audioMaxPlayLimit || 2;
      const icon = document.getElementById(`audio-icon-${idSoal}`);
      const btn = document.getElementById(`audio-play-btn-${idSoal}`);
      const badge = document.getElementById(`audio-badge-${idSoal}`);

      if (playCount >= maxPlays) {
        if (btn) btn.disabled = true;
        if (icon) icon.className = 'bi bi-slash-circle';
        if (badge) {
          badge.textContent = `Batas Putar Habis (${maxPlays}/${maxPlays})`;
          badge.classList.add('depleted');
        }
      } else {
        if (icon) icon.className = 'bi bi-play-fill';
      }
    }

    function toggleQuestionAudio(idSoal) {
      const audioEl = document.getElementById(`audio-elem-${idSoal}`);
      const icon = document.getElementById(`audio-icon-${idSoal}`);
      const badge = document.getElementById(`audio-badge-${idSoal}`);

      if (!audioEl) return;

      const currentPlays = appState.audioPlayCounts[idSoal] || 0;
      const maxPlays = appState.audioMaxPlayLimit || 2;

      if (audioEl.paused) {
        const isFreshPlay = audioEl.currentTime === 0 || audioEl.ended;
        if (isFreshPlay && currentPlays >= maxPlays) {
          showToast('Batas Putar Habis', `Audio listening ini telah mencapai batas putar maksimal (${maxPlays} kali) sesuai regulasi ujian.`, 'warning');
          handleQuestionAudioEnded(idSoal);
          return;
        }

        audioEl.play().then(() => {
          if (isFreshPlay) {
            appState.audioPlayCounts[idSoal] = currentPlays + 1;
            if (appState.currentExam) {
              scheduleCloudSync(appState.currentExam.ID_Ujian);
            }
          }
          const updatedCount = appState.audioPlayCounts[idSoal] || currentPlays;
          if (icon) icon.className = 'bi bi-pause-fill';
          if (badge) {
            badge.textContent = `Diputar: ${updatedCount} / ${maxPlays} kali`;
            if (updatedCount >= maxPlays) badge.classList.add('depleted');
          }
        }).catch(err => {
          console.warn('Gagal memutar audio:', err);
          showToast('Audio Error', 'Gagal memutar file audio. Periksa izin pemutaran media browser Anda.', 'danger');
        });
      } else {
        audioEl.pause();
        if (icon) icon.className = 'bi bi-play-fill';
      }
    }

    const SESI_ICON = { Listening: 'bi-headphones', 'Grammar-Structure': 'bi-pencil-square', Grammar: 'bi-pencil-square', Structure: 'bi-pencil-square', Reading: 'bi-book' };
    const SESI_LABEL = { Listening: 'Section 1: Listening', 'Grammar-Structure': 'Section 2: Structure', Grammar: 'Section 2: Structure', Structure: 'Section 2: Structure', Reading: 'Section 3: Reading' };
    
    // ── Helper: Sanitasi HTML & Atribut JS Ketat (Anti-XSS) ──
    function escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function escapeJsStr(str) {
      if (str === null || str === undefined) return '';
      return escapeHtml(
        String(str)
          .replace(/\\/g, '\\\\')
          .replace(/'/g, "\\'")
          .replace(/\r?\n/g, ' ')
      );
    }

    function sanitizeRichText(html) {
      if (!html) return '';
      const raw = String(html);
      if (!/<[a-z][\s\S]*>/i.test(raw)) {
        return escapeHtml(raw).replace(/\n/g, '<br>');
      }
      try {
        const allowedTags = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'P', 'UL', 'OL', 'LI', 'SUB', 'SUP', 'SPAN', 'BLOCKQUOTE', 'DIV']);
        const doc = new DOMParser().parseFromString(raw, 'text/html');
        const cleanNode = (node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            return escapeHtml(node.textContent || '');
          }
          if (node.nodeType !== Node.ELEMENT_NODE) return '';
          const tag = node.tagName.toUpperCase();
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'LINK', 'META'].includes(tag)) {
            return '';
          }
          const childrenHtml = Array.from(node.childNodes).map(cleanNode).join('');
          if (!allowedTags.has(tag)) return childrenHtml;
          if (tag === 'BR') return '<br>';
          const dirAttr = node.getAttribute('dir');
          const safeDir = (dirAttr === 'rtl' || dirAttr === 'ltr') ? ` dir="${dirAttr}"` : '';
          const lower = tag.toLowerCase();
          return `<${lower}${safeDir}>${childrenHtml}</${lower}>`;
        };
        return Array.from(doc.body.childNodes).map(cleanNode).join('');
      } catch (e) {
        return escapeHtml(raw).replace(/\n/g, '<br>');
      }
    }

    // Deteksi teks Arab (rentang Unicode Arabic & Arabic Supplement) agar soal
    // berbahasa Arab dapat ditampilkan rata kanan (RTL) supaya mudah dibaca.
    function isArabicText(str) {
      return /[\u0600-\u06FF\u0750-\u077F]/.test(str || '');
    }
    
    function renderQuestion(index, skipCloudSync = false) {
      const q = appState.examQuestions[index];
      if (!q) return;

      // Hentikan audio soal sebelumnya sebelum berpindah nomor soal
      stopAllQuestionAudio();

      const prevIndex = appState.currentQuestionIndex;
      appState.currentQuestionIndex = index;

      if (appState.currentExam) {
        localStorage.setItem(getQIndexKey(appState.currentExam.ID_Ujian), index);
        if (!skipCloudSync && prevIndex !== index) {
          scheduleCloudSync(appState.currentExam.ID_Ujian);
        }
      }
      document.getElementById('qCurrentNum').textContent = index + 1;
      document.getElementById('currentSectionBadge').innerHTML = `<i class="bi ${SESI_ICON[q.Sesi] || 'bi-file-text'}"></i> ${escapeHtml(SESI_LABEL[q.Sesi] || q.Sesi)}`;
      
      applyFontScale(appState.fontScale);
      updateFlagButton(q.ID_Soal);
      
      const dynamicWrap = document.getElementById('examQuestionDynamicWrap');
      const hasPassage = !!q.Passage_Teks;
      const passageRtl = isArabicText(q.Passage_Teks);
      const questionRtl = isArabicText(q.Pertanyaan);
      const selected = appState.answers[q.ID_Soal];
      const opts = ['A','B','C','D'];
      
      // Audio Player HTML dengan Batasan Putar Real-Time
      const playCount = appState.audioPlayCounts[q.ID_Soal] || 0;
      const maxPlays = appState.audioMaxPlayLimit || 2;
      const isDepleted = playCount >= maxPlays;
      const safeSoalAttr = escapeHtml(q.ID_Soal);
      const safeSoalJs = escapeJsStr(q.ID_Soal);
      const safeAudioSrc = escapeHtml(q.Link_Audio || '');
      
      const audioHtml = q.Link_Audio ? `
        <div class="audio-player-cbt">
          <div class="audio-player-row">
            <button type="button" class="audio-play-btn" id="audio-play-btn-${safeSoalAttr}" ${isDepleted ? 'disabled' : ''} onclick="toggleQuestionAudio('${safeSoalJs}')">
              <i class="bi ${isDepleted ? 'bi-slash-circle' : 'bi-play-fill'}" id="audio-icon-${safeSoalAttr}"></i>
            </button>
            <audio id="audio-elem-${safeSoalAttr}" src="${safeAudioSrc}" preload="metadata" style="display:none;"
              ontimeupdate="handleQuestionAudioTimeUpdate('${safeSoalJs}', this)"
              onended="handleQuestionAudioEnded('${safeSoalJs}')">
            </audio>
            <div style="flex:1;">
              <div class="audio-info-title">
                <span>Listening Audio Prompt</span>
                <span class="audio-play-badge ${isDepleted ? 'depleted' : ''}" id="audio-badge-${safeSoalAttr}">
                  ${isDepleted ? `Batas Putar Habis (${maxPlays}/${maxPlays})` : `Diputar: ${playCount} / ${maxPlays} kali`}
                </span>
              </div>
              <div style="font-size:11.5px;opacity:.85;margin-top:2px;">
                ${isDepleted ? 'Audio tidak dapat diputar ulang lagi sesuai regulasi ujian.' : 'Putar rekaman untuk menjawab soal berikut.'}
              </div>
            </div>
          </div>
          <div class="audio-progress-track">
            <div class="audio-progress-bar" id="audio-progress-bar-${safeSoalAttr}"></div>
          </div>
        </div>` : '';
      
      const optionsHtml = opts.map(letter => {
        const text = q['Pilihan_' + letter];
        if (!text) return '';
        const optionRtl = isArabicText(text);
        const safeText = escapeHtml(text);
        return `<div class="option-card ${selected === letter ? 'selected' : ''}" onclick="selectAnswer('${safeSoalJs}','${letter}')" ${optionRtl ? 'style="flex-direction:row-reverse;"' : ''}>
          <div class="opt-letter">${letter}</div><div ${optionRtl ? 'dir="rtl" style="text-align:right;flex:1;"' : ''}>${safeText}</div>
        </div>`;
      }).join('');
      
      const safePassage = sanitizeRichText(q.Passage_Teks);
      const safePertanyaan = sanitizeRichText(q.Pertanyaan);

      if (hasPassage) {
        // TAMPILAN SPLIT-SCREEN (Teks Bacaan di Kiri, Soal di Kanan)
        dynamicWrap.innerHTML = `
          <div class="exam-split-layout">
            <aside class="passage-split-panel">
              <div class="passage-split-header">
                <span><i class="bi bi-book-half"></i> Reading Passage / Teks Bacaan</span>
                <span style="font-size:11.5px;color:var(--text-muted);font-weight:normal;">Seksi ${escapeHtml(q.Sesi)}</span>
              </div>
              <div class="passage-split-content" ${passageRtl ? 'dir="rtl" style="text-align:right;"' : ''}>
                ${safePassage}
              </div>
            </aside>
            <div class="card-cbt">
              ${audioHtml}
              <div id="questionText" style="font-weight:600;margin-bottom:16px;" ${questionRtl ? 'dir="rtl" style="text-align:right;"' : ''}>
                ${safePertanyaan}
              </div>
              <div id="optionsWrap">${optionsHtml}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:14px;border-top:1px solid var(--border-color);">
                <span style="font-size:12.5px;color:var(--text-muted);"><i class="bi bi-info-circle"></i> Jawaban tersimpan otomatis ke Cloud.</span>
                <button class="btn-cbt btn-cbt-primary" onclick="nextQuestion()">Simpan &amp; Lanjut <i class="bi bi-arrow-right"></i></button>
              </div>
            </div>
          </div>
        `;
      } else {
        // TAMPILAN STANDAR (Single Card)
        dynamicWrap.innerHTML = `
          <div class="card-cbt" id="standardQuestionCard">
            ${audioHtml}
            <div id="questionText" style="font-weight:600;margin-bottom:16px;" ${questionRtl ? 'dir="rtl" style="text-align:right;"' : ''}>
              ${safePertanyaan}
            </div>
            <div id="optionsWrap">${optionsHtml}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:14px;border-top:1px solid var(--border-color);">
              <span style="font-size:12.5px;color:var(--text-muted);"><i class="bi bi-info-circle"></i> Jawaban tersimpan otomatis ke Cloud.</span>
              <button class="btn-cbt btn-cbt-primary" onclick="nextQuestion()">Simpan &amp; Lanjut <i class="bi bi-arrow-right"></i></button>
            </div>
          </div>
        `;
      }
      
      updateQNavGrid();
    }
    
    // Memilih opsi jawaban TIDAK me-render ulang seluruh DOM sehingga audio listening tidak terputus,
    // sekaligus menjadwalkan auto-save ke Cloud PostgreSQL.
    function selectAnswer(idSoal, letter) {
      appState.answers[idSoal] = letter;
      
      const optionCards = document.querySelectorAll('#optionsWrap .option-card');
      optionCards.forEach(card => {
        const letterEl = card.querySelector('.opt-letter');
        if (letterEl && letterEl.textContent.trim().toUpperCase() === String(letter).toUpperCase()) {
          card.classList.add('selected');
        } else {
          card.classList.remove('selected');
        }
      });

      if (appState.currentExam) {
        scheduleCloudSync(appState.currentExam.ID_Ujian);
      }
      updateQNavGrid();
    }
    
    function updateQNavGrid() {
      appState.examQuestions.forEach((q, i) => {
        const el = document.getElementById('qnav-' + i);
        if (!el) return;
        el.classList.toggle('answered', !!appState.answers[q.ID_Soal]);
        el.classList.toggle('flagged', !!appState.flaggedQuestions[q.ID_Soal]);
        el.classList.toggle('current', i === appState.currentQuestionIndex);
      });
      document.getElementById('answeredCount').textContent = Object.keys(appState.answers).length;
    }
    
    function nextQuestion() {
      if (appState.currentQuestionIndex < appState.examQuestions.length - 1) renderQuestion(appState.currentQuestionIndex + 1);
      else goToReview();
    }
    function prevQuestion() { if (appState.currentQuestionIndex > 0) renderQuestion(appState.currentQuestionIndex - 1); }
    function jumpToQuestion(i) { renderQuestion(i); navigateTo('examSession'); }
    
    function goToReview() {
      stopAllQuestionAudio();
      if (appState.currentExam) flushCloudSyncNow(appState.currentExam.ID_Ujian);

      const bySesi = {};
      appState.examQuestions.forEach((q, i) => {
        if (!bySesi[q.Sesi]) bySesi[q.Sesi] = [];
        bySesi[q.Sesi].push({ q, i });
      });
      
      const totalAnswered = Object.keys(appState.answers).length;
      const totalFlagged = Object.keys(appState.flaggedQuestions).filter(k => appState.flaggedQuestions[k]).length;
      const totalQuestions = appState.examQuestions.length;
      const totalUnanswered = totalQuestions - totalAnswered;
      
      const tabsWrap = document.getElementById('reviewTabsWrap');
      tabsWrap.innerHTML = Object.keys(bySesi).map((sesi, idx) => {
        const total = bySesi[sesi].length;
        const answered = bySesi[sesi].filter(x => appState.answers[x.q.ID_Soal]).length;
        return `<div class="tab-pill ${idx === 0 ? 'active' : ''}" onclick="renderReviewGrid('${escapeJsStr(sesi)}', this)">${escapeHtml(SESI_LABEL[sesi] || sesi)} ${answered}/${total}</div>`;
      }).join('');
      
      // Panel Ringkasan Status Jawaban (Terjawab, Ragu-ragu, Kosong)
      document.getElementById('reviewWarningBox').innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:12px;margin-bottom:16px;">
          <div class="card-cbt" style="padding:14px;border-left:4px solid var(--primary);background:var(--bg-card);">
            <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">TERJAWAB</div>
            <div style="font-size:22px;font-weight:700;color:var(--primary);margin-top:2px;">${totalAnswered} <span style="font-size:13px;color:var(--text-muted);font-weight:normal;">/ ${totalQuestions}</span></div>
          </div>
          <div class="card-cbt" style="padding:14px;border-left:4px solid #F59E0B;background:var(--bg-card);">
            <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">RAGU-RAGU</div>
            <div style="font-size:22px;font-weight:700;color:#D97706;margin-top:2px;">${totalFlagged} <span style="font-size:13px;color:var(--text-muted);font-weight:normal;">soal</span></div>
          </div>
          <div class="card-cbt" style="padding:14px;border-left:4px solid ${totalUnanswered > 0 ? 'var(--danger)' : 'var(--success)'};background:var(--bg-card);">
            <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">BELUM DIJAWAB</div>
            <div style="font-size:22px;font-weight:700;color:${totalUnanswered > 0 ? 'var(--danger)' : 'var(--success)'};margin-top:2px;">${totalUnanswered} <span style="font-size:13px;color:var(--text-muted);font-weight:normal;">soal</span></div>
          </div>
        </div>
        ${totalUnanswered > 0 ? `<div style="background:var(--warning-bg);color:var(--warning-text);padding:12px 16px;border-radius:var(--radius-input);margin-bottom:14px;font-size:13px;"><i class="bi bi-exclamation-triangle-fill"></i> Terdapat <strong>${totalUnanswered} soal kosong</strong>. Pastikan Anda memeriksa kembali sebelum menekan submit final.</div>` : ''}
      `;
    
      window._reviewBySesi = bySesi;
      const firstSesi = Object.keys(bySesi)[0];
      renderReviewGrid(firstSesi, null);
      navigateTo('examReview');
    }
    
    function renderReviewGrid(sesi, el) {
      if (el) { document.querySelectorAll('#reviewTabsWrap .tab-pill').forEach(t => t.classList.remove('active')); el.classList.add('active'); }
      const items = window._reviewBySesi[sesi] || [];
      document.getElementById('reviewGridWrap').innerHTML = `<div class="q-nav-grid" style="grid-template-columns:repeat(auto-fill, minmax(60px, 1fr));gap:8px;">` +
        items.map(x => {
          const answered = !!appState.answers[x.q.ID_Soal];
          const isFlagged = !!appState.flaggedQuestions[x.q.ID_Soal];
          let styleBg = 'border:2px solid var(--coral);color:var(--danger);background:transparent;';
          let badgeFlag = '';
          
          if (isFlagged) {
            styleBg = 'background:#F59E0B;border-color:#D97706;color:#1a1305;';
            badgeFlag = '<span style="font-size:9px;display:block;">🚩 Ragu</span>';
          } else if (answered) {
            styleBg = 'background:var(--primary);border-color:var(--primary);color:#fff;';
            badgeFlag = `<span style="font-size:9px;display:block;opacity:.85;">Pilih ${escapeHtml(appState.answers[x.q.ID_Soal])}</span>`;
          }
          
          return `
            <div class="q-nav-btn" style="width:auto;height:48px;border-radius:10px;padding:4px;flex-direction:column;font-size:13px;${styleBg}" onclick="jumpToQuestion(${x.i})">
              <span>${x.i + 1}</span>
              ${badgeFlag}
            </div>
          `;
        }).join('') + `</div>`;
    }
    
    function confirmSubmitExam() {
      const totalUnanswered = appState.examQuestions.filter(q => !appState.answers[q.ID_Soal]).length;
      document.getElementById('submitWarningDetail').innerHTML = totalUnanswered > 0
        ? `⚠️ Terdapat <strong>${totalUnanswered} soal</strong> yang belum terisi. Setelah dikonfirmasi, kode akses akan dikunci dan jawaban tidak dapat diubah lagi.`
        : `Seluruh soal telah terjawab. Setelah dikonfirmasi, kode akses akan dikunci dan jawaban tidak dapat diubah lagi.`;
      openModal('modalConfirmSubmitExam');
    }
    
    function doSubmitExam() {
      closeModal('modalConfirmSubmitExam');
      window._isSubmittingExam = true;
      stopAllQuestionAudio();
      clearInterval(appState.timerInterval);
      if (appState.autoSyncInterval) {
        clearInterval(appState.autoSyncInterval);
        appState.autoSyncInterval = null;
      }
      if (_cloudSyncDebounceTimer) {
        clearTimeout(_cloudSyncDebounceTimer);
        _cloudSyncDebounceTimer = null;
      }
      showToast('Mengirim...', 'Menyimpan jawaban ujian Anda ke server.', 'success');
      
      // Keluar dari mode layar penuh dengan mulus
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    
      gasRun
        .withSuccessHandler(res => {
          window._isSubmittingExam = false;
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) {
            if (res.data && res.data.disqualified) {
              clearActiveExamStorage(appState.currentExam.ID_Ujian);
              disableExamProtection();
              showToast('Ujian Didiskualifikasi', res.message, 'danger');
              document.getElementById('finalScoreDisplay').innerHTML = `<span style="font-size:24px;color:var(--danger);"><i class="bi bi-x-octagon-fill"></i> 0</span>`;
              document.getElementById('passStatusBadge').innerHTML = `<span class="badge-pill badge-danger"><span class="dot"></span> DIDISKUALIFIKASI (WAKTU HABIS)</span>`;
              document.getElementById('scoreListeningBox').textContent = '0';
              document.getElementById('scoreGrammarBox').textContent = '0';
              document.getElementById('scoreReadingBox').textContent = '0';
              navigateTo('scoreResult');
              return;
            }
            showToast('Gagal', res.message, 'danger');
            return;
          }
          clearActiveExamStorage(appState.currentExam.ID_Ujian);
          disableExamProtection();
          const d = res.data || {};
          const schemeLabelEl = document.getElementById('finalScoreSchemeLabel');
          const cefrBadgeEl = document.getElementById('cefrLevelBadge');
          const certBtnEl = document.getElementById('btnPrintParticipantCert');
          window._lastParticipantCertData = null;

          if (d.scoreHeld || appState.releaseScore === 'held') {
            if (schemeLabelEl) schemeLabelEl.textContent = 'Hasil Ujian Ditahan';
            document.getElementById('finalScoreDisplay').innerHTML = `<span style="font-size:24px;color:var(--text-muted);"><i class="bi bi-shield-lock"></i> Hasil Ditahan</span>`;
            document.getElementById('passStatusBadge').innerHTML = `<span class="badge-pill badge-warning"><span class="dot"></span> MENUNGGU VERIFIKASI PENGUJI</span>`;
            if (cefrBadgeEl) cefrBadgeEl.innerHTML = '';
            if (certBtnEl) certBtnEl.style.display = 'none';
            document.getElementById('scoreListeningBox').textContent = '-';
            document.getElementById('scoreGrammarBox').textContent = '-';
            document.getElementById('scoreReadingBox').textContent = '-';
          } else {
            if (schemeLabelEl) schemeLabelEl.textContent = d.modeLabel || 'Total Nilai Konversi (TOEFL Score)';
            document.getElementById('finalScoreDisplay').innerHTML = `${d.skorTotal}<span style="font-size:20px;color:var(--text-muted);"> / ${d.skalaMax || 677}</span>`;
            document.getElementById('passStatusBadge').innerHTML = d.statusLulus === 'Lulus'
              ? `<span class="badge-pill badge-success"><span class="dot"></span> PASSED (LULUS)</span>`
              : `<span class="badge-pill badge-danger"><span class="dot"></span> TIDAK LULUS</span>`;
            if (cefrBadgeEl) {
              cefrBadgeEl.innerHTML = d.cefrLevel
                ? `<span class="badge-pill badge-indigo"><i class="bi bi-award"></i> Level CEFR: ${escapeHtml(d.cefrLevel)}</span>`
                : '';
            }

            if (d.sectionHidden || appState.showSectionBreakdown === false) {
              document.getElementById('scoreListeningBox').textContent = 'Dirahasiakan';
              document.getElementById('scoreGrammarBox').textContent = 'Dirahasiakan';
              document.getElementById('scoreReadingBox').textContent = 'Dirahasiakan';
            } else {
              const fmtSec = (raw, max, scaled) => {
                if (!max || Number(max) <= 0) return '—';
                return scaled !== undefined && scaled > 0 ? `${raw}/${max} (Konversi: ${scaled})` : `${raw}/${max}`;
              };
              document.getElementById('scoreListeningBox').textContent = fmtSec(d.skorListening, d.maxListening, d.scaledListening);
              document.getElementById('scoreGrammarBox').textContent = fmtSec(d.skorGrammar, d.maxGrammar, d.scaledGrammar);
              document.getElementById('scoreReadingBox').textContent = fmtSec(d.skorReading, d.maxReading, d.scaledReading);
            }

            window._lastParticipantCertData = {
              ID_Hasil: d.idHasil || 'HSL-CBT',
              Nama_Peserta: d.namaPeserta || (appState.participant && appState.participant.Nama) || 'Peserta',
              Nama_Ujian: d.namaUjian || (appState.currentExam && appState.currentExam.Nama_Ujian) || 'Ujian Kemahiran Kebahasaan',
              Skor_Listening: d.skorListening || 0,
              Skor_Grammar: d.skorGrammar || 0,
              Skor_Reading: d.skorReading || 0,
              Scaled_Listening: d.scaledListening || 0,
              Scaled_Grammar: d.scaledGrammar || 0,
              Scaled_Reading: d.scaledReading || 0,
              Skor_Total: d.skorTotal || 0,
              Skema_Skor: d.skemaSkor || 'toefl_itp',
              Level_CEFR: d.cefrLevel || '',
              Status_Lulus: d.statusLulus || 'Selesai',
              Waktu_Selesai: d.waktuSelesai || new Date().toISOString(),
              verifyCode: d.verifyCode || ''
            };
            if (certBtnEl) certBtnEl.style.display = '';
          }
          navigateTo('scoreResult');
        })
        .withFailureHandler(err => {
          window._isSubmittingExam = false;
          showToast('Error', err.message, 'danger');
        })
        .submitExamAnswers(appState.participant.ID_Peserta, appState.participant.Nama, appState.currentExam.ID_Ujian, appState.answers, appState.examStartTimeISO);
    }
    
    // ════════════════════════════════════════════════════════
    // DOSEN — DASHBOARD (juga dipakai Admin untuk "Ujian Saya")
    // ════════════════════════════════════════════════════════
    
    // Admin memiliki ID pemilik virtual 'ADMIN' agar bisa membuat & mengelola ujian
    // sendiri layaknya Dosen, tanpa perlu menugaskan ke dosen manapun.
    function getExamOwnerId() {
      return appState.staff.role === 'admin' ? 'ADMIN' : appState.staff.ID_Dosen;
    }
    
    function loadDosenDashboard() {
      // Sesuaikan judul & tombol header agar kontekstual untuk Admin vs Dosen
      const headerTitle = document.querySelector('#section-dosenDashboard .page-header h2');
      const headerDesc = document.querySelector('#section-dosenDashboard .page-header p');
      if (appState.staff.role === 'admin') {
        headerTitle.textContent = 'Ujian Saya (Dikelola Admin)';
        headerDesc.textContent = 'Ujian yang Anda buat & kelola langsung sebagai Administrator, terpisah dari ujian milik dosen.';
      } else {
        headerTitle.textContent = 'My Exams (Ujian Saya)';
        headerDesc.textContent = 'Kelola paket ujian kebahasaan yang Anda buat.';
      }
    
      gasRun
        .withSuccessHandler(res => {
          if (!res) {
            showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger');
            document.getElementById('dosenExamTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-wifi-off" style="color:var(--danger);"></i>Tidak ada respons dari server.<br><span style="font-size:12px;">Pastikan server backend Vercel aktif dan database PostgreSQL telah terhubung.</span><br><button class="btn-cbt btn-cbt-outline" style="margin-top:10px;" onclick="loadDosenDashboard()"><i class="bi bi-arrow-clockwise"></i> Coba Lagi</button></div></td></tr>`;
            return;
          }
          if (!res.success) {
            showToast('Gagal Memuat', res.message, 'danger');
            document.getElementById('dosenExamTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal memuat data ujian dari server:<br><code style="font-size:11.5px;">${res.message}</code></div></td></tr>`;
            return;
          }
          try {
            const exams = res.data;
            const totalUjian = exams.length;
            const aktif = exams.filter(e => e.Status === 'Aktif').length;
            const selesai = exams.reduce((s, e) => s + Number(e.pesertaSelesai || 0), 0);
    
            document.getElementById('dosenStatCards').innerHTML = statCard('bi-journal-text', 'icon-bg-teal', totalUjian, 'Total Ujian Dibuat') +
              statCard('bi-broadcast', 'icon-bg-amber', aktif, 'Ujian Aktif (Open)') +
              statCard('bi-people', 'icon-bg-indigo', selesai, 'Peserta Selesai') +
              statCard('bi-award', 'icon-bg-coral', '-', 'Rata-rata Skor');
    
            document.getElementById('dosenExamTableBody').innerHTML = exams.length ? exams.map(u => `
              <tr>
                <td><strong>${escapeHtml(u.Nama_Ujian || '(Tanpa Nama)')}</strong><div style="font-size:11.5px;color:var(--text-muted);">ID: ${escapeHtml(u.ID_Ujian)}</div></td>
                <td>${Number(u.jumlahSesi) || 0} Sesi · ${Number(u.jumlahSoal) || 0} Soal</td>
                <td>${statusBadge(u.Status)}</td>
                <td>${Number(u.pesertaSelesai) || 0}</td>
                <td>${formatDate(u.Tanggal_Buka)}</td>
                <td>
                  <button class="btn-icon-sm" title="Lihat Hasil" onclick="openExamResults('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-eye"></i></button>
                  <button class="btn-icon-sm" title="Upload Soal" onclick="openUploadCsv('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-cloud-upload"></i></button>
                  <button class="btn-icon-sm" title="Kelola Soal" onclick="openManageQuestions('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-list-ul"></i></button>
                  <button class="btn-icon-sm" title="Edit Ujian" onclick="editExam('${escapeJsStr(u.ID_Ujian)}')"><i class="bi bi-pencil"></i></button>
                  <button class="btn-icon-sm" title="Hapus Paket Ujian" onclick="confirmDeleteExam('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-trash" style="color:var(--danger);"></i></button>
                </td>
              </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-journal-plus"></i>Belum ada ujian. Buat ujian pertama Anda.</div></td></tr>`;
    
            window._dosenExamsCache = exams;
          } catch (renderErr) {
            showToast('Error Tampilan', 'Gagal menampilkan daftar ujian: ' + renderErr.message, 'danger');
            document.getElementById('dosenExamTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal menampilkan daftar ujian:<br><code style="font-size:11.5px;">${renderErr.message}</code></div></td></tr>`;
          }
        })
        .withFailureHandler(err => {
          showToast('Error', err.message, 'danger');
          document.getElementById('dosenExamTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal terhubung ke server:<br><code style="font-size:11.5px;">${err.message}</code></div></td></tr>`;
        })
        .getExamsByLecturer(getExamOwnerId());
    }
    
    function statCard(icon, iconClass, value, label, subtext = '') {
      const subHtml = subtext ? `<div class="stat-sub">${subtext}</div>` : '';
      return `
        <div class="stat-card">
          <div class="stat-icon ${iconClass}"><i class="bi ${icon}"></i></div>
          <div class="stat-value">${value}</div>
          <div class="stat-label">${label}</div>
          ${subHtml}
        </div>`;
    }
    function statusBadge(status) {
      const map = { Aktif: 'badge-success', Draft: 'badge-neutral', Diarsipkan: 'badge-neutral', Archived: 'badge-neutral' };
      return `<span class="badge-pill ${map[status] || 'badge-neutral'}"><span class="dot"></span>${status}</span>`;
    }
    function formatDate(iso) {
      if (!iso) return '-';
      try { const d = new Date(iso); return d.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }) + ' ' + d.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}); } catch(e) { return iso; }
    }
    
    function openCreateExamForm() { appState.editingExamId = null; navigateTo('createExam'); }
    function prepareCreateExamForm() {
      document.getElementById('createExamTitle').textContent = appState.editingExamId ? 'Edit Ujian' : 'Buat Ujian Baru';
      if (!appState.editingExamId) {
        document.getElementById('formCreateExam').reset();
        const defDurasi = Number(appState.systemSettings && appState.systemSettings.durasiDefault) || 115;
        const defPassing = Number(appState.systemSettings && appState.systemSettings.passingScoreDefault) || 500;
        const durEl = document.getElementById('examDurasi');
        const passEl = document.getElementById('examPassing');
        const acakSoalEl = document.getElementById('examAcakSoal');
        const acakJwbEl = document.getElementById('examAcakJawaban');
        if (durEl) durEl.value = defDurasi;
        if (passEl) passEl.value = defPassing;
        if (acakSoalEl) acakSoalEl.checked = true;
        if (acakJwbEl) acakJwbEl.checked = true;
      }

      // Dropdown "Dosen Pengampu" hanya relevan & ditampilkan untuk Admin
      const wrap = document.getElementById('dosenAssignWrap');
      if (appState.staff.role === 'admin') {
        wrap.style.display = '';
        gasRun.withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) return;
          const select = document.getElementById('examDosenAssign');
          select.innerHTML = '<option value="ADMIN">Dikelola Langsung oleh Admin (Saya Sendiri)</option>' +
            res.data.filter(d => d.Status === 'Aktif').map(d => `<option value="${escapeHtml(d.ID_Dosen)}">${escapeHtml(d.Nama)}</option>`).join('');
          if (appState.editingExamId) select.value = window._editingExamDosenValue || 'ADMIN';
        }).getAllLecturers();
      } else {
        wrap.style.display = 'none';
      }
    }

    function handleExamSchemeChange(schemeVal) {
      if (appState.editingExamId) return;
      const passEl = document.getElementById('examPassing');
      if (!passEl) return;
      if (schemeVal === 'single_section_100') passEl.value = 70;
      else if (schemeVal === 'single_section_toefl') passEl.value = 50;
      else if (schemeVal === 'toefl_itp') passEl.value = 500;
      else if (schemeVal === 'default') passEl.value = Number(appState.systemSettings && appState.systemSettings.passingScoreDefault) || 500;
    }

    function editExam(idUjian) {
      const exam = (window._dosenExamsCache || []).find(e => e.ID_Ujian === idUjian) ||
                   (window._allExamsCache || []).find(e => e.ID_Ujian === idUjian);
      if (!exam) return;
      appState.editingExamId = idUjian;
      window._editingExamDosenValue = exam.ID_Dosen_Pembuat || 'ADMIN';
      document.getElementById('examIdEdit').value = idUjian;
      document.getElementById('examNama').value = exam.Nama_Ujian;
      document.getElementById('examDeskripsi').value = exam.Deskripsi || '';
      document.getElementById('examDurasi').value = exam.Durasi_Menit;
      document.getElementById('examPassing').value = exam.Passing_Score;
      document.getElementById('examBuka').value = toDatetimeLocal(exam.Tanggal_Buka);
      document.getElementById('examTutup').value = toDatetimeLocal(exam.Tanggal_Tutup);
      const skemaEl = document.getElementById('examSkemaSkor');
      if (skemaEl) skemaEl.value = exam.Skema_Skor || 'default';
      const acakSoalEl = document.getElementById('examAcakSoal');
      const acakJwbEl = document.getElementById('examAcakJawaban');
      if (acakSoalEl) acakSoalEl.checked = exam.Acak_Soal === undefined ? true : (exam.Acak_Soal === true || exam.Acak_Soal === 'true' || exam.Acak_Soal === 1);
      if (acakJwbEl) acakJwbEl.checked = (exam.Acak_Jawaban === true || exam.Acak_Jawaban === 'true' || exam.Acak_Jawaban === 1);
      navigateTo('createExam');
    }
    function toDatetimeLocal(iso) { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16); }

    function handleCreateExam(e) { e.preventDefault(); saveExam('Aktif'); }

    function saveExam(statusValue) {
      const dosenOwner = appState.staff.role === 'admin'
        ? document.getElementById('examDosenAssign').value
        : getExamOwnerId();

      const acakSoalEl = document.getElementById('examAcakSoal');
      const acakJwbEl = document.getElementById('examAcakJawaban');
      const skemaEl = document.getElementById('examSkemaSkor');

      const examObj = {
        ID_Ujian: appState.editingExamId || undefined,
        Nama_Ujian: document.getElementById('examNama').value.trim(),
        Deskripsi: document.getElementById('examDeskripsi').value.trim(),
        ID_Dosen_Pembuat: dosenOwner,
        Durasi_Menit: Number(document.getElementById('examDurasi').value),
        Passing_Score: Number(document.getElementById('examPassing').value),
        Tanggal_Buka: document.getElementById('examBuka').value,
        Tanggal_Tutup: document.getElementById('examTutup').value,
        Status: statusValue,
        Skema_Skor: skemaEl ? skemaEl.value : 'default',
        Acak_Soal: acakSoalEl ? acakSoalEl.checked : true,
        Acak_Jawaban: acakJwbEl ? acakJwbEl.checked : true,
        Kunci_Setelah_Submit: true
      };
      if (!examObj.Nama_Ujian || !examObj.Tanggal_Buka || !examObj.Tanggal_Tutup) { showToast('Peringatan', 'Lengkapi field wajib.', 'warning'); return; }

      const fn = appState.editingExamId ? 'updateExam' : 'createExam';
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', res.message, 'success');
          if (!appState.editingExamId) openUploadCsv(res.data.ID_Ujian, res.data.Nama_Ujian);
          else navigateTo('dosenDashboard');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        [fn](examObj);
    }

    function confirmDeleteExam(idUjian, namaUjian) {
      if (!idUjian) return;
      const label = namaUjian ? `"${namaUjian}" (${idUjian})` : idUjian;
      if (!confirm(`Hapus permanen paket ujian ${label} beserta seluruh butir soal di dalamnya?\n\nCatatan: Paket ujian yang sudah memiliki hasil nilai peserta hanya dapat dihapus oleh Administrator.`)) {
        return;
      }
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal menghubungi server.', 'danger'); return; }
          showToast(res.success ? 'Paket Ujian Dihapus' : 'Tidak Dapat Dihapus', res.message, res.success ? 'success' : 'warning');
          if (res.success) {
            const activeSec = document.querySelector('.content-section.active');
            if (activeSec && activeSec.id === 'section-manageExams') loadAllExamsAdmin();
            else loadDosenDashboard();
          }
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .deleteExam(idUjian);
    }
    
    // ════════════════════════════════════════════════════════
    // DOSEN — UPLOAD CSV
    // ════════════════════════════════════════════════════════
    function openUploadCsv(idUjian, namaUjian) {
      window._currentUploadExamId = idUjian;
      document.getElementById('uploadCsvExamName').textContent = namaUjian;
      document.getElementById('csvValidationResult').innerHTML = '';
      document.getElementById('csvFileName').textContent = '';
      navigateTo('uploadCSV');
    }
    
    function downloadCsvTemplate() {
      const headers = 'Sesi,Pertanyaan,Passage_Teks,Link_Audio,Pilihan_A,Pilihan_B,Pilihan_C,Pilihan_D,Jawaban_Benar,Poin';
      const example = 'Listening,"What does the man imply?","","https://example.com/audio/sample1.mp3","Option A","Option B","Option C","Option D",B,1';
      const csv = headers + '\n' + example;
      const blob = new Blob([csv], { type: 'text/csv' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'template_soal_cbt.csv';
      link.click();
    }
    
    let selectedCsvFile = null;
    function handleCsvSelected(e) {
      selectedCsvFile = e.target.files[0];
      if (selectedCsvFile) document.getElementById('csvFileName').textContent = '📄 ' + selectedCsvFile.name;
    }
    
    function validateAndPreviewCsv() {
      if (!selectedCsvFile) { showToast('Peringatan', 'Pilih file CSV terlebih dahulu.', 'warning'); return; }
      Papa.parse(selectedCsvFile, {
        header: true, skipEmptyLines: true, encoding: 'UTF-8',
        complete: function(results) {
          appState.csvParsedQuestions = results.data;
          const errors = [];
          results.data.forEach((row, i) => {
            if (!row.Sesi || !row.Pertanyaan || !row.Jawaban_Benar) errors.push({ row: i + 1, msg: 'Kolom wajib kosong.' });
            else if (!['A','B','C','D'].includes(String(row.Jawaban_Benar).toUpperCase())) errors.push({ row: i + 1, msg: 'Jawaban_Benar harus A/B/C/D.' });
          });
          const validCount = results.data.length - errors.length;
          document.getElementById('csvValidationResult').innerHTML = `
            <div class="card-cbt">
              <div style="display:flex;gap:12px;margin-bottom:14px;">
                <span class="badge-pill badge-success"><span class="dot"></span>${validCount} Baris Valid</span>
                ${errors.length ? `<span class="badge-pill badge-danger"><span class="dot"></span>${errors.length} Baris Bermasalah</span>` : ''}
              </div>
              <div class="table-wrap"><table class="table-cbt">
                <thead><tr><th>Baris</th><th>Sesi</th><th>Cuplikan Pertanyaan</th><th>Status</th></tr></thead>
                <tbody>${results.data.slice(0,10).map((row,i) => {
                  const err = errors.find(e => e.row === i+1);
                  return `<tr><td>#${i+1}</td><td>${escapeHtml(row.Sesi||'-')}</td><td>${escapeHtml((row.Pertanyaan||'').substring(0,60))}...</td>
                    <td>${err ? `<span class="badge-pill badge-danger"><span class="dot"></span>Error</span><div style="font-size:11px;color:var(--danger);">${escapeHtml(err.msg)}</div>` : `<span class="badge-pill badge-success"><span class="dot"></span>Valid</span>`}</td></tr>`;
                }).join('')}</tbody>
              </table></div>
              <div style="text-align:right;margin-top:14px;">
                <button class="btn-cbt btn-cbt-primary" ${errors.length ? 'disabled' : ''} onclick="confirmImportCsv()"><i class="bi bi-upload"></i> Konfirmasi Impor Soal (${validCount} Butir)</button>
              </div>
            </div>`;
        }
      });
    }
    
    function confirmImportCsv() {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', `${res.data.success} soal berhasil diimpor.`, 'success');
          navigateTo('dosenDashboard');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .importQuestionsBatch(window._currentUploadExamId, appState.csvParsedQuestions);
    }
    
    // ════════════════════════════════════════════════════════
    // UPLOAD AUDIO KE CLOUD STORAGE (Vercel Blob / Storage)
    // ════════════════════════════════════════════════════════
    function fileToBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }
    
    const MAX_AUDIO_UPLOAD_BYTES = Math.floor(3.2 * 1024 * 1024);

    function validateAudioFileBeforeUpload(file) {
      if (!file) return false;
      if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
        const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
        showToast(
          'Ukuran Audio Terlalu Besar',
          `File "${file.name}" berukuran ${sizeMB} MB (batas payload Vercel Serverless maksimal 3.2 MB). Kompres MP3 ke bitrate 64–96 kbps atau gunakan URL audio eksternal.`,
          'warning'
        );
        return false;
      }
      return true;
    }

    // Dipakai di halaman Upload CSV — hasil link ditampilkan untuk disalin manual ke kolom Link_Audio
    function handleAudioFileSelected(event) {
      const file = event.target.files[0];
      if (!validateAudioFileBeforeUpload(file)) { event.target.value = ''; return; }
      const box = document.getElementById('audioUploadResult');
      box.innerHTML = `<div class="skeleton" style="height:44px;"></div>`;
    
      fileToBase64(file).then(base64 => {
        gasRun
          .withSuccessHandler(res => {
            if (!res) { box.innerHTML = ''; showToast('Koneksi Terputus', 'Tidak ada respons dari server saat upload audio.', 'danger'); return; }
            if (!res.success) { box.innerHTML = ''; showToast('Gagal', res.message, 'danger'); return; }
            box.innerHTML = `
              <div style="background:var(--success-bg);color:var(--success-text);border-radius:var(--radius-input);padding:12px;font-size:12.5px;">
                <i class="bi bi-check-circle-fill"></i> Audio berhasil diupload! Salin link berikut ke kolom <code>Link_Audio</code> pada baris CSV yang sesuai:
              </div>
              <div style="display:flex;gap:8px;margin-top:8px;">
                <input type="text" class="input-cbt" value="${escapeHtml(res.data.fileUrl)}" readonly id="lastAudioUrlField">
                <button type="button" class="btn-cbt btn-cbt-outline" onclick="copyCredentialField('lastAudioUrlField', this)"><i class="bi bi-clipboard"></i></button>
              </div>`;
            showToast('Berhasil', 'File audio berhasil diunggah ke penyimpanan cloud.', 'success');
          })
          .withFailureHandler(err => { box.innerHTML = ''; showToast('Error', err.message, 'danger'); })
          .uploadAudioToDrive(base64, file.name, file.type || 'audio/mpeg');
      }).catch(() => showToast('Error', 'Gagal membaca file audio.', 'danger'));
    }
    
    // Dipakai di dalam modal Edit/Tambah Soal — otomatis mengisi field Link_Audio setelah upload selesai
    function handleQfAudioSelected(event) {
      const file = event.target.files[0];
      if (!validateAudioFileBeforeUpload(file)) { event.target.value = ''; return; }
      const statusEl = document.getElementById('qfAudioUploadStatus');
      statusEl.textContent = 'Mengupload audio...';
    
      fileToBase64(file).then(base64 => {
        gasRun
          .withSuccessHandler(res => {
            if (!res) { statusEl.textContent = ''; showToast('Koneksi Terputus', 'Tidak ada respons dari server saat upload audio.', 'danger'); return; }
            if (!res.success) { statusEl.textContent = ''; showToast('Gagal', res.message, 'danger'); return; }
            document.getElementById('qfLinkAudio').value = res.data.fileUrl;
            statusEl.textContent = '✅ Audio berhasil diupload & link terisi otomatis.';
            showToast('Berhasil', 'Audio berhasil diupload.', 'success');
          })
          .withFailureHandler(err => { statusEl.textContent = ''; showToast('Error', err.message, 'danger'); })
          .uploadAudioToDrive(base64, file.name, file.type || 'audio/mpeg');
      }).catch(() => showToast('Error', 'Gagal membaca file audio.', 'danger'));
    }
    
    // ════════════════════════════════════════════════════════
    // KELOLA SOAL — EDIT / TAMBAH / HAPUS SOAL INDIVIDUAL
    // ════════════════════════════════════════════════════════
    function openManageQuestions(idUjian, namaUjian) {
      if (!idUjian) { showToast('Peringatan', 'Pilih ujian terlebih dahulu.', 'warning'); return; }
      window._manageQuestionsExamId = idUjian;
      document.getElementById('manageQuestionsExamName').textContent = namaUjian || idUjian;
      navigateTo('manageQuestions');
      loadManageQuestionsTable(idUjian);
    }
    
    function loadManageQuestionsTable(idUjian) {
      const tbody = document.getElementById('manageQuestionsTableBody');
      tbody.innerHTML = `<tr><td colspan="6"><div class="skeleton" style="height:40px;"></div></td></tr>`;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">Tidak ada respons dari server.</div></td></tr>`; return; }
          if (!res.success) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">${res.message}</div></td></tr>`; return; }
          const soal = res.data.sort((a, b) => Number(a.Nomor) - Number(b.Nomor));
          window._manageQuestionsCache = soal;
          tbody.innerHTML = soal.length ? soal.map(s => `
            <tr>
              <td>${Number(s.Nomor) || '-'}</td>
              <td><span class="badge-pill badge-indigo">${escapeHtml(s.Sesi)}</span></td>
              <td style="max-width:360px;">${escapeHtml((s.Pertanyaan || '').substring(0, 90))}${(s.Pertanyaan || '').length > 90 ? '...' : ''}</td>
              <td><strong>${escapeHtml(s.Jawaban_Benar)}</strong></td>
              <td>${Number(s.Poin) || 1}</td>
              <td>
                <button class="btn-icon-sm" title="Edit" onclick="openQuestionFormModal('${escapeJsStr(s.ID_Soal)}')"><i class="bi bi-pencil"></i></button>
                <button class="btn-icon-sm" title="Hapus" onclick="deleteQuestionRow('${escapeJsStr(s.ID_Soal)}')"><i class="bi bi-trash" style="color:var(--danger);"></i></button>
              </td>
            </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-file-earmark-x"></i>Belum ada soal untuk ujian ini. Upload CSV atau tambah manual.</div></td></tr>`;
        })
        .withFailureHandler(err => { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">${err.message}</div></td></tr>`; })
        .getQuestionsByExam(idUjian);
    }
    
    function toggleAudioFieldVisibility() {
      const sesi = document.getElementById('qfSesi').value;
      document.getElementById('qfAudioWrap').style.display = sesi === 'Listening' ? '' : 'none';
    }
    
    function openQuestionFormModal(idSoal) {
      document.getElementById('qfAudioUploadStatus').textContent = '';
      if (idSoal) {
        const soal = (window._manageQuestionsCache || []).find(s => s.ID_Soal === idSoal);
        if (!soal) return;
        document.getElementById('questionFormTitle').innerHTML = '<i class="bi bi-pencil-square"></i> Edit Soal';
        document.getElementById('qfSoalId').value = soal.ID_Soal;
        document.getElementById('qfSesi').value = ['Listening','Structure','Reading'].includes(soal.Sesi) ? soal.Sesi : 'Listening';
        document.getElementById('qfPoin').value = soal.Poin || 1;
        document.getElementById('qfPertanyaan').value = soal.Pertanyaan || '';
        document.getElementById('qfPassage').value = soal.Passage_Teks || '';
        document.getElementById('qfLinkAudio').value = soal.Link_Audio || '';
        document.getElementById('qfPilihanA').value = soal.Pilihan_A || '';
        document.getElementById('qfPilihanB').value = soal.Pilihan_B || '';
        document.getElementById('qfPilihanC').value = soal.Pilihan_C || '';
        document.getElementById('qfPilihanD').value = soal.Pilihan_D || '';
        document.getElementById('qfJawabanBenar').value = soal.Jawaban_Benar || 'A';
      } else {
        document.getElementById('questionFormTitle').innerHTML = '<i class="bi bi-plus-circle"></i> Tambah Soal Manual';
        document.getElementById('qfSoalId').value = '';
        document.getElementById('qfSesi').value = 'Listening';
        document.getElementById('qfPoin').value = 1;
        ['qfPertanyaan','qfPassage','qfLinkAudio','qfPilihanA','qfPilihanB','qfPilihanC','qfPilihanD'].forEach(id => document.getElementById(id).value = '');
        document.getElementById('qfJawabanBenar').value = 'A';
      }
      toggleAudioFieldVisibility();
      openModal('modalQuestionForm');
    }
    
    function submitQuestionForm() {
      const idSoal = document.getElementById('qfSoalId').value;
      const soalObj = {
        ID_Soal: idSoal || undefined,
        ID_Ujian: window._manageQuestionsExamId,
        Sesi: document.getElementById('qfSesi').value,
        Pertanyaan: document.getElementById('qfPertanyaan').value.trim(),
        Passage_Teks: document.getElementById('qfPassage').value.trim(),
        Link_Audio: document.getElementById('qfLinkAudio').value.trim(),
        Pilihan_A: document.getElementById('qfPilihanA').value.trim(),
        Pilihan_B: document.getElementById('qfPilihanB').value.trim(),
        Pilihan_C: document.getElementById('qfPilihanC').value.trim(),
        Pilihan_D: document.getElementById('qfPilihanD').value.trim(),
        Jawaban_Benar: document.getElementById('qfJawabanBenar').value,
        Poin: Number(document.getElementById('qfPoin').value) || 1
      };
      if (!soalObj.Pertanyaan || !soalObj.Pilihan_A || !soalObj.Pilihan_B) {
        showToast('Peringatan', 'Pertanyaan, Pilihan A, dan Pilihan B wajib diisi.', 'warning');
        return;
      }
    
      if (idSoal) {
        gasRun.withSuccessHandler(handleQuestionSaved).withFailureHandler(err => showToast('Error', err.message, 'danger')).updateQuestion(soalObj);
      } else {
        gasRun.withSuccessHandler(handleQuestionSaved).withFailureHandler(err => showToast('Error', err.message, 'danger')).addSingleQuestion(window._manageQuestionsExamId, soalObj);
      }
    }
    
    function handleQuestionSaved(res) {
      if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
      if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
      showToast('Berhasil', res.message, 'success');
      closeModal('modalQuestionForm');
      loadManageQuestionsTable(window._manageQuestionsExamId);
    }
    
    function deleteQuestionRow(idSoal) {
      if (!confirm('Hapus butir soal ini dari paket ujian? Tindakan ini tidak dapat dibatalkan.')) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadManageQuestionsTable(window._manageQuestionsExamId);
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .deleteQuestion(idSoal);
    }
    
    // ════════════════════════════════════════════════════════
    // DOSEN — HASIL UJIAN
    // ════════════════════════════════════════════════════════
    function openExamResults(idUjian, namaUjian) {
      window._currentResultsExamId = idUjian;
      document.getElementById('resultsExamNameLabel').textContent = namaUjian;
      navigateTo('examResultsDosen');
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) return;
          const hasil = res.data;
          const total = hasil.length;
          const lulus = hasil.filter(h => h.Status_Lulus === 'Lulus').length;
          const avg = total ? Math.round(hasil.reduce((s,h) => s + Number(h.Skor_Total), 0) / total) : 0;
          const tinggi = total ? Math.max(...hasil.map(h => Number(h.Skor_Total))) : 0;
    
          document.getElementById('dosenResultStatCards').innerHTML =
            statCard('bi-people','icon-bg-teal', total, 'Total Peserta') +
            statCard('bi-graph-up','icon-bg-amber', avg, 'Rata-rata Skor') +
            statCard('bi-percent','icon-bg-indigo', total ? Math.round(lulus/total*100)+'%' : '0%', 'Tingkat Kelulusan') +
            statCard('bi-trophy','icon-bg-coral', tinggi, 'Skor Tertinggi');
    
          document.getElementById('dosenResultsTableBody').innerHTML = hasil.length ? hasil.map(h => {
            const cefrPill = h.Level_CEFR ? ` <span class="badge-pill badge-indigo" style="font-size:10px;padding:2px 7px;">${escapeHtml(h.Level_CEFR)}</span>` : '';
            const lSub = h.Scaled_Listening ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Listening)}</div>` : '';
            const gSub = h.Scaled_Grammar ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Grammar)}</div>` : '';
            const rSub = h.Scaled_Reading ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Reading)}</div>` : '';
            return `
            <tr>
              <td><strong>${escapeHtml(h.Nama_Peserta)}</strong></td>
              <td>${Number(h.Skor_Listening) || 0}${lSub}</td>
              <td>${Number(h.Skor_Grammar) || 0}${gSub}</td>
              <td>${Number(h.Skor_Reading) || 0}${rSub}</td>
              <td><strong>${Number(h.Skor_Total) || 0}</strong>${cefrPill}</td>
              <td>${h.Status_Lulus === 'Lulus' ? '<span class="badge-pill badge-success"><span class="dot"></span>LULUS</span>' : '<span class="badge-pill badge-danger"><span class="dot"></span>TIDAK LULUS</span>'}</td>
              <td style="text-align:right;">
                <button class="btn-cbt btn-cbt-outline" style="padding:4px 10px;font-size:11.5px;" onclick="printCertificateFromCache('${escapeJsStr(h.ID_Hasil)}', 'dosen')">
                  <i class="bi bi-award"></i> Sertifikat
                </button>
              </td>
            </tr>`;
          }).join('') : `<tr><td colspan="7"><div class="empty-state"><i class="bi bi-clipboard-x"></i>Belum ada peserta yang menyelesaikan ujian ini.</div></td></tr>`;
    
          window._currentResultsCache = hasil;
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getExamResultsForLecturer(idUjian);
    }
    
    function downloadResultsExcel() {
      const data = window._currentResultsCache || window._globalReportCache || [];
      if (!data.length) { showToast('Info', 'Tidak ada data untuk diunduh.', 'warning'); return; }
      const headers = Object.keys(data[0]);
      const headerLine = headers.join(',');

      // Sanitasi nilai sel untuk cegah CSV Formula Injection (=, +, -, @)
      const sanitizeCell = val => {
        if (val === null || val === undefined) return '""';
        let s = String(val).replace(/"/g, '""');
        if (/^[=\+\-@]/.test(s)) s = "'" + s;
        return `"${s}"`;
      };

      const rows = data.map(r => headers.map(h => sanitizeCell(r[h])).join(',')).join('\r\n');
      // Sisipkan UTF-8 BOM (\uFEFF) agar Microsoft Excel di Windows membuka karakter Unicode & kolom dengan rapi
      const blob = new Blob(['\uFEFF' + headerLine + '\r\n' + rows], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `rekap_hasil_ujian_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
    }
    
    // ════════════════════════════════════════════════════════
    // ADMIN — DASHBOARD
    // ════════════════════════════════════════════════════════
    function loadAdminDashboard() {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) { showToast('Error', res.message, 'danger'); return; }
          const d = res.data;
          
          // 4 Kartu KPI Utama dengan sub-info
          const totalSelesai = Number(d.totalHasilSelesai) || 0;
          const totalLulus = Number(d.lulus) || 0;
          const totalPeserta = Number(d.totalPeserta) || 0;
          const ujianAktif = Number(d.ujianAktif) || 0;
          const rataRata = d.rataRata || 0;
          const tingkatKelulusan = d.tingkatKelulusan !== undefined ? d.tingkatKelulusan : '0.0';

          document.getElementById('adminStatCards').innerHTML =
            statCard('bi-people-fill', 'icon-bg-teal', totalPeserta, 'Total Peserta Terdaftar', '<i class="bi bi-person-check"></i> Terdaftar di sistem') +
            statCard('bi-clipboard2-check', 'icon-bg-amber', ujianAktif, 'Ujian Aktif Berjalan', '<i class="bi bi-broadcast"></i> Sesi siap diakses') +
            statCard('bi-bar-chart-line', 'icon-bg-indigo', rataRata, 'Rata-rata Skor Institusi', '<i class="bi bi-award"></i> Skala TOEFL 310–677') +
            statCard('bi-percent', 'icon-bg-coral', tingkatKelulusan + '%', 'Tingkat Kelulusan', `<i class="bi bi-check-circle"></i> ${totalLulus} dari ${totalSelesai} siswa lulus`);

          // Update badge total selesai di header analitik
          const badgeHasil = document.getElementById('dashboardTotalHasilBadge');
          if (badgeHasil) {
            badgeHasil.innerHTML = `<i class="bi bi-mortarboard"></i> ${totalSelesai} Peserta Selesai`;
          }

          // Render Metrik Live Status Database & Kuota Free Tier (Vercel / Neon)
          if (d.dbUsage) {
            const usedEl = document.getElementById('dbUsedStorage');
            const percentEl = document.getElementById('dbPercentUsed');
            const fillEl = document.getElementById('dbQuotaMeterFill');
            const statusEl = document.getElementById('dbStatusBadge');
            const tablesEl = document.getElementById('dbTableStatsMini');

            if (usedEl) usedEl.textContent = `${d.dbUsage.usedMB || '0.00'} MB`;
            if (percentEl) percentEl.textContent = `${d.dbUsage.percentUsed || 0}%`;
            if (fillEl) {
              const p = Math.min(100, Math.max(0.2, Number(d.dbUsage.percentUsed) || 0));
              fillEl.style.width = p + '%';
              fillEl.className = 'quota-meter-fill' + (p > 90 ? ' danger' : p > 70 ? ' warning' : '');
            }
            if (statusEl) {
              const isWarning = (d.dbUsage.percentUsed > 70);
              const isDanger = (d.dbUsage.percentUsed > 90);
              statusEl.className = 'badge-pill ' + (isDanger ? 'badge-danger' : isWarning ? 'badge-amber' : 'badge-success');
              statusEl.innerHTML = `<span class="dot"></span>${d.dbUsage.statusText || 'Optimal (<70%)'}`;
            }
            if (tablesEl && Array.isArray(d.dbUsage.tableStats) && d.dbUsage.tableStats.length) {
              const DB_TABLE_META = {
                peserta: { label: 'Data Peserta', icon: 'bi-people-fill' },
                ujian: { label: 'Paket Ujian', icon: 'bi-journal-bookmark-fill' },
                soal: { label: 'Butir Soal', icon: 'bi-file-earmark-text-fill' },
                bank_soal: { label: 'Bank Soal', icon: 'bi-collection-fill' },
                hasil_ujian: { label: 'Hasil Ujian', icon: 'bi-bar-chart-fill' },
                dosen: { label: 'Akun Dosen', icon: 'bi-person-badge-fill' },
                admin: { label: 'Administrator', icon: 'bi-shield-lock-fill' },
                log_aktivitas: { label: 'Log Aktivitas', icon: 'bi-activity' },
                pengaturan_sistem: { label: 'Pengaturan', icon: 'bi-sliders' }
              };
              tablesEl.innerHTML = d.dbUsage.tableStats.map(t => {
                const rawName = String(t.name || '');
                const meta = DB_TABLE_META[rawName] || { label: rawName, icon: 'bi-table' };
                const rowCount = Number(t.rows) || 0;
                const sizeKB = t.sizeKB !== undefined ? t.sizeKB : '0.0';
                return `
                  <div class="db-table-stat-item">
                    <div class="db-table-stat-top">
                      <span class="db-table-stat-title" title="${escapeHtml(meta.label)}"><i class="bi ${meta.icon}"></i> ${escapeHtml(meta.label)}</span>
                      <span class="db-table-stat-size">${escapeHtml(String(sizeKB))} KB</span>
                    </div>
                    <div class="db-table-stat-bottom">
                      <code class="db-table-stat-code" title="Tabel: ${escapeHtml(rawName)}">${escapeHtml(rawName)}</code>
                      <span class="db-table-stat-rows">${rowCount} baris</span>
                    </div>
                  </div>`;
              }).join('');
            }
          }

          renderDistribusiChart(d.distribusi);
          renderKelulusanDonutChart(d.lulus, d.tidakLulus, tingkatKelulusan);
          renderDashboardRecentLogs(d.recentLogs);
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getAdminDashboardData();
    }

    function renderDistribusiChart(distribusi) {
      const ctx = document.getElementById('chartDistribusi');
      if (!ctx) return;
      if (appState.chartInstances.distribusi) {
        appState.chartInstances.distribusi.destroy();
      }

      const defaultBuckets = ['<420', '420-460', '461-500', '501-550', '551-600', '>600'];
      const labels = (distribusi && distribusi.length) ? distribusi.map(d => d.label) : defaultBuckets;
      const values = (distribusi && distribusi.length) ? distribusi.map(d => Number(d.count) || 0) : [0, 0, 0, 0, 0, 0];
      const totalParticipants = values.reduce((a, b) => a + b, 0);

      // Warna bertingkat CEFR: Merah (Elem), Kuning (Low-Int), Gold (Int), Teal (High-Int), Biru (Adv), Violet (Prof)
      const colors = ['#F43F5E', '#F59E0B', '#EAB308', '#0D9488', '#2563EB', '#7C3AED'];
      const tc = getChartThemeColors();

      appState.chartInstances.distribusi = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Jumlah Peserta',
            data: values,
            backgroundColor: colors,
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 28
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              titleFont: { family: 'Poppins', size: 12, weight: '600' },
              bodyFont: { family: 'Inter', size: 11.5 },
              padding: 9,
              cornerRadius: 7,
              callbacks: {
                title: items => 'Rentang Skor: ' + items[0].label,
                label: context => {
                  const val = context.raw || 0;
                  const pct = totalParticipants > 0 ? ((val / totalParticipants) * 100).toFixed(1) : 0;
                  return '  ' + val + ' Peserta (' + pct + '%)';
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: tc.tickPrimary,
                font: { family: 'Inter', size: 10.5, weight: '600' }
              }
            },
            y: {
              beginAtZero: true,
              grid: { color: tc.gridColor },
              ticks: {
                stepSize: 1,
                precision: 0,
                color: tc.tickSecondary,
                font: { family: 'Inter', size: 11 }
              }
            }
          }
        }
      });
    }

    function renderKelulusanDonutChart(lulus, tidakLulus, tingkatKelulusan) {
      const ctx = document.getElementById('chartKelulusan');
      if (!ctx) return;
      if (appState.chartInstances.kelulusan) {
        appState.chartInstances.kelulusan.destroy();
      }

      const lCount = Number(lulus) || 0;
      const tlCount = Number(tidakLulus) || 0;
      const total = lCount + tlCount;
      const pctStr = total > 0 ? ((lCount / total) * 100).toFixed(1) : (tingkatKelulusan !== undefined ? String(tingkatKelulusan) : '0.0');

      const tc = getChartThemeColors();
      const chartData = total > 0 ? [lCount, tlCount] : [0, 1];
      const chartColors = total > 0 ? ['#10B981', '#F43F5E'] : [tc.emptyRing, tc.emptyRing];

      appState.chartInstances.kelulusan = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: ['Lulus', 'Belum Lulus'],
          datasets: [{
            data: chartData,
            backgroundColor: chartColors,
            borderWidth: 2,
            borderColor: tc.cardBorder,
            hoverOffset: 3,
            _isEmptyRing: total === 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '72%',
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: total > 0,
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              titleFont: { family: 'Poppins', size: 12, weight: '600' },
              bodyFont: { family: 'Inter', size: 11.5 },
              padding: 9,
              cornerRadius: 7,
              callbacks: {
                label: ctx => {
                  const val = ctx.raw || 0;
                  const p = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                  return '  ' + ctx.label + ': ' + val + ' Peserta (' + p + '%)';
                }
              }
            }
          }
        },
        plugins: [{
          id: 'centerTextKelulusan',
          beforeDraw: function(chart) {
            const { width, height, ctx } = chart;
            const liveTc = getChartThemeColors();
            ctx.save();
            ctx.font = '700 19px Poppins, sans-serif';
            ctx.fillStyle = liveTc.textHeading;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pctStr + '%', width / 2, height / 2 - 5);

            ctx.font = '500 10.5px Inter, sans-serif';
            ctx.fillStyle = liveTc.tickSecondary;
            ctx.fillText('Lulus', width / 2, height / 2 + 13);
            ctx.restore();
          }
        }]
      });

      // Update panel mini stats di bawah Donut
      const miniEl = document.getElementById('kelulusanMiniStats');
      if (miniEl) {
        miniEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:6px 10px;background:var(--success-bg);border-radius:7px;">
            <span style="color:var(--success-text);font-weight:600;display:flex;align-items:center;gap:6px;">
              <span style="width:7px;height:7px;border-radius:50%;background:#10B981;display:inline-block;"></span>Lulus
            </span>
            <strong style="color:var(--success-text);">${lCount} Siswa</strong>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:6px 10px;background:var(--danger-bg);border-radius:7px;">
            <span style="color:var(--danger-text);font-weight:600;display:flex;align-items:center;gap:6px;">
              <span style="width:7px;height:7px;border-radius:50%;background:#F43F5E;display:inline-block;"></span>Belum Lulus
            </span>
            <strong style="color:var(--danger-text);">${tlCount} Siswa</strong>
          </div>`;
      }
    }

    function getActivityBadgeConfig(actionStr) {
      const a = String(actionStr || '').toLowerCase();
      if (a.includes('submit') || a.includes('selesai')) {
        return { label: 'Submit', badgeClass: 'badge-feed-success', icon: 'bi-check2-circle', iconBg: 'feed-icon-success' };
      }
      if (a.includes('login') || a.includes('verifikasi')) {
        return { label: 'Auth', badgeClass: 'badge-feed-info', icon: 'bi-box-arrow-in-right', iconBg: 'feed-icon-info' };
      }
      if (a.includes('mulai') || a.includes('resume') || a.includes('lanjut')) {
        return { label: 'Exam', badgeClass: 'badge-feed-warning', icon: 'bi-play-circle', iconBg: 'feed-icon-warning' };
      }
      if (a.includes('generate') || a.includes('import') || a.includes('buat') || a.includes('tambah') || a.includes('edit')) {
        return { label: 'Setup', badgeClass: 'badge-feed-purple', icon: 'bi-gear-wide-connected', iconBg: 'feed-icon-purple' };
      }
      return { label: 'Aksi', badgeClass: 'badge-feed-neutral', icon: 'bi-activity', iconBg: 'feed-icon-neutral' };
    }

    function renderDashboardRecentLogs(logs) {
      const container = document.getElementById('recentActivityList');
      if (!container) return;
      if (!logs || !logs.length) {
        container.innerHTML = '<div class="empty-state" style="padding:24px 0;"><i class="bi bi-inbox"></i>Belum ada aktivitas tercatat.</div>';
        return;
      }

      container.innerHTML = '<div class="activity-feed-list">' + logs.map(l => {
        const badge = getActivityBadgeConfig(l.Aksi);
        const userName = escapeHtml(l.Nama_User || 'Sistem');
        const actionTitle = escapeHtml(l.Aksi || 'Aktivitas');
        const detail = escapeHtml(l.Detail || '');
        const timeStr = formatDate(l.Timestamp);

        return `
          <div class="activity-feed-item">
            <div class="activity-feed-icon ${badge.iconBg}">
              <i class="bi ${badge.icon}"></i>
            </div>
            <div class="activity-feed-content">
              <div class="activity-feed-header">
                <span class="activity-user-name" title="${userName}">${userName}</span>
                <span class="activity-action-badge ${badge.badgeClass}">${badge.label}</span>
              </div>
              <div class="activity-action-title">${actionTitle}</div>
              ${detail ? `<div class="activity-detail">${detail}</div>` : ''}
              <div class="activity-time"><i class="bi bi-clock"></i> ${timeStr}</div>
            </div>
          </div>`;
      }).join('') + '</div>';
    }

    // ════════════════════════════════════════════════════════
    function loadLecturers() {
      loadAdmins();
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) return;
          window._lecturersCache = res.data || [];
          document.getElementById('lecturerTableBody').innerHTML = res.data.length ? res.data.map(d => {
            const safeName = escapeHtml(d.Nama || '');
            const initial = escapeHtml((d.Nama || 'D').charAt(0).toUpperCase());
            const emailDisplay = d.Email
              ? `<span style="font-weight:500;">${escapeHtml(d.Email)}</span>`
              : `<span class="badge-pill badge-warning" title="Akun lama belum memiliki email">Belum ada email</span>` +
                (d.Username ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Username lama: ${escapeHtml(d.Username)}</div>` : '');
            const isLockedOut = d.Locked_Until && new Date(d.Locked_Until).getTime() > Date.now();
            const pinBadge = isLockedOut
              ? ' <span class="badge-pill badge-danger" title="Terkunci sementara karena salah PIN"><i class="bi bi-lock-fill"></i> Terkunci</span>'
              : d.Must_Change_Pin
              ? ' <span class="badge-pill badge-warning" title="Masih memakai PIN awal 123456">PIN Awal</span>'
              : '';
            const nextStatus = d.Status === 'Aktif' ? 'Nonaktif' : 'Aktif';
            const toggleIcon = d.Status === 'Aktif' ? 'bi-toggle2-on' : 'bi-toggle2-off';
            return `
            <tr>
              <td><div class="avatar-circle" style="display:inline-flex;width:28px;height:28px;font-size:11px;margin-right:8px;">${initial}</div>${safeName}</td>
              <td>${emailDisplay}</td>
              <td>${d.Status === 'Aktif' ? '<span class="badge-pill badge-success"><span class="dot"></span>Aktif</span>' : '<span class="badge-pill badge-neutral"><span class="dot"></span>Nonaktif</span>'}${pinBadge}</td>
              <td>
                <button class="btn-icon-sm" title="Edit Data & Reset PIN" onclick="openEditLecturerModal('${escapeJsStr(d.ID_Dosen)}')"><i class="bi bi-pencil-square"></i></button>
                <button class="btn-icon-sm" title="${d.Status === 'Aktif' ? 'Nonaktifkan Akses' : 'Aktifkan Akses'}" onclick="toggleLecturer('${escapeJsStr(d.ID_Dosen)}','${nextStatus}')"><i class="bi ${toggleIcon}"></i></button>
              </td>
            </tr>`;
          }).join('') : `<tr><td colspan="4"><div class="empty-state"><i class="bi bi-person-x"></i>Belum ada dosen terdaftar.</div></td></tr>`;
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getAllLecturers();
    }

    function openAddLecturerModal() {
      document.getElementById('editLecturerId').value = '';
      document.getElementById('newLecturerName').value = '';
      document.getElementById('newLecturerEmail').value = '';
      const pinEl = document.getElementById('newLecturerPin');
      if (pinEl) {
        pinEl.value = '';
        pinEl.placeholder = 'Contoh: 482910 (kosongkan = PIN awal 123456)';
      }
      const lblPin = document.getElementById('lblLecturerPinField');
      if (lblPin) lblPin.textContent = 'PIN Keamanan 6 Digit';
      document.getElementById('modalLecturerTitle').innerHTML = '<i class="bi bi-person-plus"></i> Tambah Akun Dosen Penguji';
      openModal('modalAddLecturer');
    }

    function openEditLecturerModal(idDosen) {
      const lecturer = (window._lecturersCache || []).find(d => d.ID_Dosen === idDosen);
      if (!lecturer) return;
      document.getElementById('editLecturerId').value = lecturer.ID_Dosen;
      document.getElementById('newLecturerName').value = lecturer.Nama || '';
      document.getElementById('newLecturerEmail').value = lecturer.Email || '';
      const pinEl = document.getElementById('newLecturerPin');
      if (pinEl) {
        pinEl.value = '';
        pinEl.placeholder = 'Kosongkan jika tidak ingin mereset PIN';
      }
      const lblPin = document.getElementById('lblLecturerPinField');
      if (lblPin) lblPin.textContent = 'Reset PIN Baru 6 Digit (Opsional)';
      document.getElementById('modalLecturerTitle').innerHTML = '<i class="bi bi-pencil-square"></i> Edit Akun &amp; PIN Dosen';
      openModal('modalAddLecturer');
    }

    function submitAddLecturer() {
      const idEdit = document.getElementById('editLecturerId').value.trim();
      const nama = document.getElementById('newLecturerName').value.trim();
      const email = document.getElementById('newLecturerEmail').value.trim().toLowerCase();
      const pin = (document.getElementById('newLecturerPin')?.value || '').trim();
      if (!nama || !email) { showToast('Peringatan', 'Nama dan alamat email wajib diisi.', 'warning'); return; }
      if (pin && !/^\d{6}$/.test(pin)) { showToast('Format PIN', 'PIN keamanan harus tepat 6 digit angka.', 'warning'); return; }

      const handler = res => {
        if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
        if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
        closeModal('modalAddLecturer');
        showToast('Berhasil', res.message, 'success');
        loadLecturers();
      };

      if (idEdit) {
        gasRun
          .withSuccessHandler(handler)
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .updateLecturer(idEdit, nama, email, pin);
      } else {
        gasRun
          .withSuccessHandler(handler)
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .addLecturer(nama, email, 'Aktif', pin);
      }
    }

    function toggleLecturer(id, statusBaru) {
      gasRun.withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; } showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger'); loadLecturers(); }).toggleLecturerStatus(id, statusBaru);
    }

    function loadAdmins() {
      const tbody = document.getElementById('adminTableBody');
      if (!tbody) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res || !res.success) return;
          const rows = res.data || [];
          window._adminsCache = rows;
          const currentId = appState.staff ? appState.staff.ID_Admin : null;
          tbody.innerHTML = rows.length ? rows.map(a => {
            const safeName = escapeHtml(a.Nama || '');
            const initial = escapeHtml((a.Nama || 'A').charAt(0).toUpperCase());
            const isCurrent = currentId && a.ID_Admin === currentId;
            const emailDisplay = a.Email
              ? `<span style="font-weight:500;">${escapeHtml(a.Email)}</span>`
              : `<span class="badge-pill badge-warning">Belum ada email</span>`;
            const isLockedOut = a.Locked_Until && new Date(a.Locked_Until).getTime() > Date.now();
            const pinState = isLockedOut
              ? ' <span class="badge-pill badge-danger"><i class="bi bi-lock-fill"></i> Terkunci</span>'
              : a.Must_Change_Pin
              ? ' <span class="badge-pill badge-warning">PIN Awal</span>'
              : '';
            const noteBadge = (isCurrent
              ? '<span class="badge-pill badge-indigo"><span class="dot"></span>Sesi Anda Saat Ini</span>'
              : '<span class="badge-pill badge-success"><span class="dot"></span>Aktif</span>') + pinState;
            const deleteBtn = (!isCurrent && rows.length > 1)
              ? `<button class="btn-icon-sm" style="color:var(--danger);" title="Hapus Akses Admin" onclick="deleteAdminAccount('${escapeJsStr(a.ID_Admin)}')"><i class="bi bi-trash"></i></button>`
              : `<button class="btn-icon-sm" disabled title="${isCurrent ? 'Tidak dapat menghapus akun sendiri' : 'Minimal 1 admin harus tersisa'}" style="opacity:0.4;cursor:not-allowed;"><i class="bi bi-lock"></i></button>`;
            return `
            <tr>
              <td><div class="avatar-circle" style="display:inline-flex;width:28px;height:28px;font-size:11px;margin-right:8px;background:var(--primary-50);color:var(--primary);">${initial}</div>${safeName}</td>
              <td>${emailDisplay}</td>
              <td>${noteBadge}</td>
              <td>
                <button class="btn-icon-sm" title="Edit Data & Reset PIN Admin" onclick="openEditAdminModal('${escapeJsStr(a.ID_Admin)}')"><i class="bi bi-pencil-square"></i></button>
                ${deleteBtn}
              </td>
            </tr>`;
          }).join('') : `<tr><td colspan="4"><div class="empty-state"><i class="bi bi-shield-x"></i>Belum ada administrator terdaftar.</div></td></tr>`;
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getAllAdmins();
    }

    function openAddAdminModal() {
      document.getElementById('editAdminId').value = '';
      document.getElementById('newAdminName').value = '';
      document.getElementById('newAdminEmail').value = '';
      const pinEl = document.getElementById('newAdminPin');
      if (pinEl) {
        pinEl.value = '';
        pinEl.placeholder = 'Contoh: 739204 (kosongkan = PIN awal 123456)';
      }
      const lblPin = document.getElementById('lblAdminPinField');
      if (lblPin) lblPin.textContent = 'PIN Keamanan 6 Digit';
      document.getElementById('modalAdminTitle').innerHTML = '<i class="bi bi-shield-plus"></i> Tambah Akun Administrator';
      openModal('modalAddAdmin');
    }

    function openEditAdminModal(idAdmin) {
      const admin = (window._adminsCache || []).find(a => a.ID_Admin === idAdmin);
      if (!admin) return;
      document.getElementById('editAdminId').value = admin.ID_Admin;
      document.getElementById('newAdminName').value = admin.Nama || '';
      document.getElementById('newAdminEmail').value = admin.Email || '';
      const pinEl = document.getElementById('newAdminPin');
      if (pinEl) {
        pinEl.value = '';
        pinEl.placeholder = 'Kosongkan jika tidak ingin mereset PIN';
      }
      const lblPin = document.getElementById('lblAdminPinField');
      if (lblPin) lblPin.textContent = 'Reset PIN Baru 6 Digit (Opsional)';
      document.getElementById('modalAdminTitle').innerHTML = '<i class="bi bi-pencil-square"></i> Edit Akun &amp; PIN Administrator';
      openModal('modalAddAdmin');
    }

    function submitAddAdmin() {
      const idEdit = document.getElementById('editAdminId').value.trim();
      const nama = document.getElementById('newAdminName').value.trim();
      const email = document.getElementById('newAdminEmail').value.trim().toLowerCase();
      const pin = (document.getElementById('newAdminPin')?.value || '').trim();
      if (!nama || !email) { showToast('Peringatan', 'Nama dan alamat email wajib diisi.', 'warning'); return; }
      if (pin && !/^\d{6}$/.test(pin)) { showToast('Format PIN', 'PIN keamanan harus tepat 6 digit angka.', 'warning'); return; }

      const handler = res => {
        if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
        if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
        closeModal('modalAddAdmin');
        showToast('Berhasil', res.message, 'success');
        if (idEdit && appState.staff && appState.staff.ID_Admin === idEdit) {
          appState.staff.Nama = nama;
          appState.staff.Email = email;
          if (pin) appState.staff.mustChangePin = (pin === '123456');
          localStorage.setItem('cbt_staff', JSON.stringify(appState.staff));
          syncStaffIdentityUI(appState.staff);
        }
        loadAdmins();
      };

      if (idEdit) {
        gasRun
          .withSuccessHandler(handler)
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .updateAdmin(idEdit, nama, email, pin);
      } else {
        gasRun
          .withSuccessHandler(handler)
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .addAdmin(nama, email, pin);
      }
    }

    function deleteAdminAccount(idAdmin) {
      const admin = (window._adminsCache || []).find(a => a.ID_Admin === idAdmin);
      const label = admin ? `${admin.Nama} (${admin.Email || '-'})` : idAdmin;
      if (!confirm(`Hapus akses login Administrator untuk ${label}?`)) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          if (res.success) loadAdmins();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .deleteAdmin(idAdmin);
    }

    function copyCredentialField(fieldId, btnEl) {
      const field = document.getElementById(fieldId);
      field.select();
      navigator.clipboard.writeText(field.value).then(() => {
        const original = btnEl.innerHTML;
        btnEl.innerHTML = '<i class="bi bi-check-lg"></i>';
        setTimeout(() => btnEl.innerHTML = original, 1200);
      }).catch(() => showToast('Gagal', 'Tidak dapat menyalin otomatis, silakan salin manual.', 'warning'));
    }
    
    // ════════════════════════════════════════════════════════
    // ADMIN — PESERTA & KODE AKSES
    // ════════════════════════════════════════════════════════
    // ════════════════════════════════════════════════════════
    // ADMIN — PESERTA & KODE AKSES (UI/UX PROFESIONAL)
    // ════════════════════════════════════════════════════════
    window._participantFilter = {
      status: 'Aktif', // DEFAULT: Hanya tampilkan kode aktif/siap pakai agar kode terpakai otomatis tersembunyi
      search: '',
      examId: '',
      rombel: ''
    };

    function loadParticipants() {
      const tbody = document.getElementById('participantTableBody');
      if (tbody) tbody.innerHTML = `<tr><td colspan="7"><div class="skeleton" style="height:36px;"></div></td></tr>`;

      gasRun
        .withSuccessHandler(res => {
          if (!res) {
            showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger');
            return;
          }
          if (!res.success) return;
          window._participantsCache = res.data || [];
          populateParticipantFilterOptions(window._participantsCache);
          renderParticipantsTable();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getAllParticipants();

      // Isi dropdown ujian target untuk modal generate, modal cetak & filter tabel
      gasRun.withSuccessHandler(res => {
        if (!res || !res.success) return;
        window._examsListCache = res.data;
        const examOpts = res.data.map(u => `<option value="${u.ID_Ujian}">${escapeHtml(u.Nama_Ujian)}</option>`).join('');
        const genSelect = document.getElementById('genCodeExamSelect');
        if (genSelect) genSelect.innerHTML = examOpts;
        const printSelect = document.getElementById('printCodesExamSelect');
        if (printSelect) printSelect.innerHTML = '<option value="">Semua Ujian (semua kode akses)</option>' + examOpts;
        populateParticipantFilterOptions(window._participantsCache || []);
      }).getAllExamsAdmin();
    }

    function populateParticipantFilterOptions(data) {
      const examFilter = document.getElementById('participantExamFilter');
      if (examFilter && window._examsListCache) {
        const currentVal = examFilter.value;
        const examIds = Array.from(new Set(data.map(p => p.ID_Ujian_Target).filter(Boolean)));
        examFilter.innerHTML = '<option value="">Semua Ujian Target</option>' +
          examIds.map(id => {
            const exam = (window._examsListCache || []).find(u => u.ID_Ujian === id);
            const name = exam ? exam.Nama_Ujian : id;
            return `<option value="${id}">${escapeHtml(name)}</option>`;
          }).join('');
        examFilter.value = currentVal;
      }

      const rombelFilter = document.getElementById('participantRombelFilter');
      if (rombelFilter) {
        const currentVal = rombelFilter.value;
        const rombels = Array.from(new Set(data.map(p => p.Rombel || 'Umum').filter(Boolean))).sort();
        rombelFilter.innerHTML = '<option value="">Semua Rombel</option>' +
          rombels.map(r => `<option value="${r}">${escapeHtml(r)}</option>`).join('');
        rombelFilter.value = currentVal;
      }
    }

    function setParticipantStatusFilter(status, el) {
      window._participantFilter.status = status;
      const pills = document.querySelectorAll('#participantStatusTabs .tab-pill');
      pills.forEach(p => p.classList.remove('active'));
      if (el) el.classList.add('active');
      renderParticipantsTable();
    }

    function handleParticipantFilterChange() {
      const searchInput = document.getElementById('participantSearchInput');
      const examFilter = document.getElementById('participantExamFilter');
      const rombelFilter = document.getElementById('participantRombelFilter');

      window._participantFilter.search = searchInput ? searchInput.value.trim().toLowerCase() : '';
      window._participantFilter.examId = examFilter ? examFilter.value : '';
      window._participantFilter.rombel = rombelFilter ? rombelFilter.value : '';

      renderParticipantsTable();
    }

    function renderParticipantsTable() {
      const all = window._participantsCache || [];
      const tbody = document.getElementById('participantTableBody');
      if (!tbody) return;

      // 1. Hitung metrik keseluruhan
      const countTotal = all.length;
      const countActive = all.filter(p => p.Status_Kode === 'Aktif').length;
      const countUsed = all.filter(p => p.Status_Kode === 'Used').length;
      const countExpired = all.filter(p => p.Status_Kode === 'Expired').length;

      // Update badge angka di tab filter
      const tabAll = document.getElementById('countTabAll'); if (tabAll) tabAll.textContent = countTotal;
      const tabAct = document.getElementById('countTabActive'); if (tabAct) tabAct.textContent = countActive;
      const tabUsd = document.getElementById('countTabUsed'); if (tabUsd) tabUsd.textContent = countUsed;
      const tabExp = document.getElementById('countTabExpired'); if (tabExp) tabExp.textContent = countExpired;

      // Update kartu metrik ringkasan di atas tabel
      const metricsWrap = document.getElementById('participantMetricCards');
      if (metricsWrap) {
        metricsWrap.innerHTML = `
          ${statCard('bi-key-fill', 'icon-bg-teal', countTotal, 'Total Kode Dibuat')}
          ${statCard('bi-check-circle-fill', 'icon-bg-success', countActive, 'Siap Pakai (Aktif)')}
          ${statCard('bi-mortarboard-fill', 'icon-bg-indigo', countUsed, 'Peserta Selesai (Used)')}
          ${statCard('bi-dash-circle-fill', 'icon-bg-coral', countExpired, 'Nonaktif / Kedaluwarsa')}
        `;
      }

      // 2. Terapkan filter
      const f = window._participantFilter;
      let filtered = all.filter(p => {
        if (f.status && f.status !== 'all') {
          if (p.Status_Kode !== f.status) return false;
        }
        if (f.examId && p.ID_Ujian_Target !== f.examId) return false;
        if (f.rombel && (p.Rombel || 'Umum') !== f.rombel) return false;
        if (f.search) {
          const name = (p.Nama || '').toLowerCase();
          const code = (p.Kode_Akses || '').toLowerCase();
          const contact = (p.Kontak || '').toLowerCase();
          if (!name.includes(f.search) && !code.includes(f.search) && !contact.includes(f.search)) {
            return false;
          }
        }
        return true;
      });

      // Update label jumlah hasil filter
      const countLabel = document.getElementById('participantFilteredCountLabel');
      if (countLabel) {
        countLabel.textContent = `Menampilkan ${filtered.length} dari ${countTotal} peserta`;
      }

      if (!filtered.length) {
        let msg = 'Tidak ada peserta yang cocok dengan kriteria filter saat ini.';
        if (f.status === 'Aktif' && countActive === 0 && countTotal > 0) {
          msg = 'Seluruh kode akses telah selesai digunakan atau dinonaktifkan. Buka tab <strong>"Semua"</strong> atau <strong>"Sudah Ujian"</strong> untuk melihat riwayat.';
        } else if (countTotal === 0) {
          msg = 'Belum ada kode akses yang dibuat. Silakan klik tombol <strong>"Buat Kode Akses Massal"</strong> atau <strong>"Import Peserta CSV"</strong> di atas.';
        }
        tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><i class="bi bi-funnel"></i>${msg}</div></td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(p => {
        const isUsed = p.Status_Kode === 'Used';
        const isExpired = p.Status_Kode === 'Expired';
        const isActive = p.Status_Kode === 'Aktif';
        const isLocked = Boolean(p.Active_Token);

        const rowStyle = isUsed ? 'opacity:0.88;background:rgba(15,118,110,0.02);' : isExpired ? 'opacity:0.65;' : '';
        const examName = getExamNameById(p.ID_Ujian_Target);

        const resetSessionBtn = isLocked
          ? `<button class="btn-icon-sm" style="color:#d97706;" title="Reset Kunci Perangkat (Unlock)" onclick="resetDeviceSession('${p.ID_Peserta}', '${escapeHtml(p.Nama || 'Peserta')}')"><i class="bi bi-unlock"></i></button>`
          : '';

        // Aksi Kontekstual Sesuai Status
        let actionButtons = '';
        if (isActive) {
          actionButtons = `
            <div style="display:flex;gap:5px;justify-content:flex-end;align-items:center;">
              ${resetSessionBtn}
              <button class="btn-icon-sm" style="color:#25D366;" title="Kirim Akses via WhatsApp" onclick="sendWhatsAppCode('${p.ID_Peserta}')"><i class="bi bi-whatsapp"></i></button>
              <button class="btn-icon-sm" title="Cetak Slip Kartu (Thermal/A4)" onclick="printSingleThermalSlip('${p.ID_Peserta}')"><i class="bi bi-printer"></i></button>
              <button class="btn-icon-sm" title="Salin Kode Akses" onclick="copyAccessCode('${p.Kode_Akses}')"><i class="bi bi-clipboard"></i></button>
              <button class="btn-icon-sm" title="Nonaktifkan" onclick="deactivateCode('${p.ID_Peserta}')"><i class="bi bi-slash-circle"></i></button>
            </div>`;
        } else if (isUsed) {
          actionButtons = `
            <div style="display:flex;gap:6px;justify-content:flex-end;align-items:center;">
              ${resetSessionBtn}
              <button class="btn-icon-sm" title="Cetak Bukti Nilai Thermal" onclick="printScoreReceiptThermal('${p.ID_Peserta}')"><i class="bi bi-receipt"></i></button>
              <button class="btn-cbt btn-cbt-outline" style="padding:4px 10px;font-size:11.5px;" onclick="viewParticipantScoreDetail('${p.ID_Peserta}', '${escapeHtml(p.Nama || 'Peserta')}')">
                <i class="bi bi-bar-chart-line"></i> Lihat Nilai
              </button>
            </div>`;
        } else {
          // Expired / Nonaktif
          actionButtons = `
            <div style="display:flex;gap:5px;justify-content:flex-end;align-items:center;">
              ${resetSessionBtn}
              <button class="btn-icon-sm" title="Aktifkan Kembali" onclick="reactivateCode('${p.ID_Peserta}')"><i class="bi bi-arrow-counterclockwise"></i></button>
              <button class="btn-icon-sm" style="color:var(--danger);" title="Hapus Data Peserta" onclick="deleteParticipant('${p.ID_Peserta}', '${escapeHtml(p.Nama || p.Kode_Akses)}')"><i class="bi bi-trash"></i></button>
            </div>`;
        }

        return `
          <tr style="${rowStyle}">
            <td>
              <div style="font-weight:600;font-size:13.5px;">${escapeHtml(p.Nama) || '<em style="color:var(--text-muted);font-weight:normal;">Belum login</em>'}</div>
              <div style="font-size:11px;color:var(--text-muted);">${p.Tanggal_Daftar ? new Date(p.Tanggal_Daftar).toLocaleDateString('id-ID', {day:'2-digit', month:'short', year:'numeric'}) : '-'}</div>
            </td>
            <td>${escapeHtml(p.Kontak) || '<span style="color:var(--text-muted);">-</span>'}</td>
            <td><span class="badge-pill badge-indigo">${escapeHtml(p.Rombel || 'Umum')}</span></td>
            <td>
              <div style="display:inline-flex;align-items:center;gap:6px;background:var(--bg-canvas);padding:3px 8px;border-radius:6px;border:1px solid var(--border-color);">
                <code style="font-size:13px;font-weight:700;color:var(--primary);">${p.Kode_Akses}</code>
                <i class="bi bi-copy" style="cursor:pointer;font-size:11.5px;color:var(--text-muted);" title="Salin Kode" onclick="copyAccessCode('${p.Kode_Akses}')"></i>
              </div>
            </td>
            <td><span style="font-size:12.5px;font-weight:500;">${escapeHtml(examName)}</span></td>
            <td>${accessStatusBadge(p.Status_Kode, isLocked, p.Device_Info)}</td>
            <td style="text-align:right;">${actionButtons}</td>
          </tr>
        `;
      }).join('');
    }

    function copyAccessCode(code) {
      if (!code) return;
      navigator.clipboard.writeText(code).then(() => {
        showToast('Kode Disalin', `Kode akses <strong>${code}</strong> berhasil disalin ke clipboard.`, 'success');
      }).catch(() => {
        const el = document.createElement('textarea');
        el.value = code;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        showToast('Kode Disalin', `Kode akses <strong>${code}</strong> berhasil disalin.`, 'success');
      });
    }

    function accessStatusBadge(status, isLocked, deviceInfo) {
      const map = { Aktif: 'badge-success', Used: 'badge-indigo', Expired: 'badge-neutral' };
      let html = `<span class="badge-pill ${map[status] || 'badge-neutral'}"><span class="dot"></span>${status}</span>`;
      if (isLocked) {
        html += ` <span class="badge-pill badge-warning" style="margin-left:4px;" title="${escapeHtml(deviceInfo || 'Perangkat Terkunci')}"><i class="bi bi-laptop"></i> Terkunci</span>`;
      }
      return html;
    }

    function resetDeviceSession(idPeserta, nama) {
      if (!confirm(`Reset kunci sesi perangkat untuk "${nama || idPeserta}"?\n\nTindakan ini akan membebaskan kunci sesi sehingga peserta dapat login kembali di komputer lain jika perangkat sebelumnya mengalami kendala teknis atau mati.`)) {
        return;
      }
      showToast('Memproses...', 'Membuka kunci sesi perangkat...', 'info');
      gasRun
        .withSuccessHandler(res => {
          if (!res) return;
          if (res.success) {
            showToast('Kunci Dilepas', res.message, 'success');
            loadParticipants();
          } else {
            showToast('Gagal', res.message, 'danger');
          }
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .resetParticipantSession(idPeserta);
    }
    function openGenerateCodesModal() { openModal('modalGenerateCodes'); }
    function submitGenerateCodes() {
      const idUjian = document.getElementById('genCodeExamSelect').value;
      const jumlah = Number(document.getElementById('genCodeJumlah').value);
      const prefix = document.getElementById('genCodePrefix').value.trim().toUpperCase();
      const rombel = document.getElementById('genCodeRombel').value.trim();
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          closeModal('modalGenerateCodes');
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', res.message, 'success');
          loadParticipants();
          // Tawarkan cetak langsung untuk batch kode yang baru saja dibuat,
          // supaya tidak perlu membagikan kode satu per satu secara manual.
          const examName = (window._examsListCache || []).find(u => u.ID_Ujian === idUjian)?.Nama_Ujian || idUjian;
          offerPrintNewBatch(res.data.codes, examName);
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .generateAccessCodesBatch(idUjian, jumlah, prefix, rombel);
    }
    function deactivateCode(id) {
      gasRun.withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadParticipants();
      }).deactivateAccessCode(id);
    }

    function reactivateCode(idPeserta) {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadParticipants();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .reactivateAccessCode(idPeserta);
    }

    function deleteParticipant(idPeserta, nama) {
      if (!confirm(`Hapus permanen data peserta "${nama}"? Aksi ini tidak dapat dibatalkan.`)) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadParticipants();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .deleteParticipantAccess(idPeserta);
    }

    function viewParticipantScoreDetail(idPeserta, namaPeserta) {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          if (!res.success || !res.data) {
            showToast('Informasi', res.message || 'Hasil ujian belum tersedia.', 'warning');
            return;
          }
          const d = res.data;
          const examName = getExamNameById(d.ID_Ujian);
          const waktuSelesaiStr = d.Waktu_Selesai ? new Date(d.Waktu_Selesai).toLocaleString('id-ID', { dateStyle:'medium', timeStyle:'short' }) : '-';

          document.getElementById('modalGenericContent').innerHTML = `
            <div class="modal-header-cbt">
              <span><i class="bi bi-file-earmark-person"></i> Rincian Hasil Ujian Peserta</span>
              <button style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;" onclick="closeModal('modalGeneric')">&times;</button>
            </div>
            <div class="modal-body-cbt">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
                <div>
                  <h3 style="margin:0;font-size:17px;font-weight:700;">${escapeHtml(namaPeserta)}</h3>
                  <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;"><i class="bi bi-journal-bookmark"></i> ${escapeHtml(examName)}</div>
                  <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;"><i class="bi bi-clock-history"></i> Selesai: ${waktuSelesaiStr}</div>
                </div>
                <div>
                  <span class="badge-pill ${d.Status_Lulus === 'Lulus' ? 'badge-success' : 'badge-danger'}" style="font-size:12px;padding:6px 14px;">
                    <span class="dot"></span>${d.Status_Lulus === 'Lulus' ? 'LULUS' : 'TIDAK LULUS'}
                  </span>
                </div>
              </div>

              <!-- Skor Total -->
              <div class="card-cbt" style="text-align:center;padding:18px;background:var(--bg-canvas);border:1px solid var(--border-color);margin-bottom:16px;">
                <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;letter-spacing:.04em;text-transform:uppercase;">${escapeHtml(getScoreSchemeDisplayName(d.Skema_Skor))}</div>
                <div style="font-size:38px;font-weight:800;color:var(--primary);margin-top:4px;">${d.Skor_Total || 0}</div>
                ${d.Level_CEFR ? `<div style="margin-top:6px;"><span class="badge-pill badge-indigo"><i class="bi bi-award"></i> CEFR ${escapeHtml(d.Level_CEFR)}</span></div>` : ''}
              </div>

              <!-- Rincian Nilai Per Seksi -->
              <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;">
                <div class="card-cbt" style="padding:12px;text-align:center;border-top:3px solid var(--primary);">
                  <div style="font-size:11px;color:var(--text-muted);font-weight:600;">LISTENING</div>
                  <div style="font-size:20px;font-weight:700;color:var(--text-main);margin-top:4px;">${d.Scaled_Listening || d.Skor_Listening || 0}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);">Benar: ${d.Skor_Listening || 0}</div>
                </div>
                <div class="card-cbt" style="padding:12px;text-align:center;border-top:3px solid #F59E0B;">
                  <div style="font-size:11px;color:var(--text-muted);font-weight:600;">STRUCTURE</div>
                  <div style="font-size:20px;font-weight:700;color:var(--text-main);margin-top:4px;">${d.Scaled_Grammar || d.Skor_Grammar || 0}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);">Benar: ${d.Skor_Grammar || 0}</div>
                </div>
                <div class="card-cbt" style="padding:12px;text-align:center;border-top:3px solid #6366F1;">
                  <div style="font-size:11px;color:var(--text-muted);font-weight:600;">READING</div>
                  <div style="font-size:20px;font-weight:700;color:var(--text-main);margin-top:4px;">${d.Scaled_Reading || d.Skor_Reading || 0}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);">Benar: ${d.Skor_Reading || 0}</div>
                </div>
              </div>
            </div>
            <div class="modal-footer-cbt" style="justify-content:space-between;">
              <button class="btn-cbt btn-cbt-primary" onclick="printOfficialCertificate(window._activeScoreDetailCert)"><i class="bi bi-award-fill"></i> Cetak E-Sertifikat / Transkrip (PDF)</button>
              <button class="btn-cbt btn-cbt-ghost" onclick="closeModal('modalGeneric')">Tutup</button>
            </div>
          `;
          window._activeScoreDetailCert = Object.assign({}, d, { Nama_Peserta: d.Nama_Peserta || namaPeserta, Nama_Ujian: d.Nama_Ujian || examName });
          openModal('modalGeneric');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getParticipantResultDetail(idPeserta);
    }
    
    // ════════════════════════════════════════════════════════
    // CETAK / UNDUH KODE AKSES — supaya tidak perlu dibagikan satu per satu
    // ════════════════════════════════════════════════════════
    function openPrintCodesModal() { openModal('modalPrintCodes'); }
    
    function getExamNameById(idUjian) {
      const found = (window._examsListCache || []).find(u => u.ID_Ujian === idUjian);
      return found ? found.Nama_Ujian : (idUjian || '-');
    }
    
    function buildPrintableCodesHtml(codesData, headingText) {
      // codesData: array of { nama, kode, ujian, status }
      const cardsHtml = codesData.map(c => `
        <div class="pcard">
          <div class="pcard-label">Kode Akses Peserta</div>
          <div class="pcard-code">${escapeHtml(c.kode)}</div>
          <div class="pcard-exam">${escapeHtml(c.ujian)}</div>
          ${c.nama ? `<div class="pcard-nama">Untuk: ${escapeHtml(c.nama)}</div>` : ''}
        </div>`).join('');
    
      return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Cetak Kode Akses - CBT Bahasa</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 24px; color: #0F172A; }
          h1 { font-size: 18px; margin-bottom: 4px; }
          .subtitle { color: #64748B; font-size: 12.5px; margin-bottom: 20px; }
          .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
          .pcard { border: 1.5px dashed #94A3B8; border-radius: 10px; padding: 16px 14px; text-align: center; page-break-inside: avoid; }
          .pcard-label { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #64748B; margin-bottom: 6px; }
          .pcard-code { font-size: 22px; font-weight: 700; letter-spacing: 1px; color: #0F766E; font-family: monospace; margin-bottom: 8px; }
          .pcard-exam { font-size: 11.5px; color: #334155; font-weight: 600; }
          .pcard-nama { font-size: 11px; color: #64748B; margin-top: 4px; }
          .toolbar { margin-bottom: 20px; }
          .toolbar button { background: #F59E0B; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 13px; }
          @media print { .toolbar { display: none; } body { margin: 10mm; } }
        </style>
      </head><body>
        <div class="toolbar"><button onclick="window.print()">🖨️ Cetak Sekarang</button></div>
        <h1>${headingText}</h1>
        <div class="subtitle">CBT Bahasa — Total ${codesData.length} kode akses. Gunting/potong tiap kartu sesuai garis putus-putus untuk dibagikan satu per satu ke peserta.</div>
        <div class="grid">${cardsHtml}</div>
      </body></html>`;
    }
    
    function printAccessCodes() {
      const idUjian = document.getElementById('printCodesExamSelect').value;
      const format = document.getElementById('printCodesFormatSelect')?.value || 'a4';
      const all = window._participantsCache || [];
      // Hanya kode yang BELUM diakses (status 'Aktif') yang boleh dicetak/dibagikan —
      // kode yang sudah 'Used' atau 'Expired' tidak berguna lagi untuk peserta baru.
      let filtered = idUjian ? all.filter(p => p.ID_Ujian_Target === idUjian) : all;
      filtered = filtered.filter(p => p.Status_Kode === 'Aktif');
    
      if (!filtered.length) { showToast('Peringatan', 'Tidak ada kode akses yang masih aktif (belum dipakai) untuk dicetak pada pilihan ini.', 'warning'); return; }
    
      const codesData = filtered.map(p => ({
        nama: p.Nama || '',
        kode: p.Kode_Akses,
        ujian: getExamNameById(p.ID_Ujian_Target)
      }));
    
      const heading = idUjian ? `Kode Akses — ${getExamNameById(idUjian)}` : 'Kode Akses — Semua Ujian';
      const instName = appState.systemSettings?.institutionName || 'PUSAT LAYANAN BAHASA CBT';
      const win = window.open('', '_blank');

      if (format === 'thermal') {
        // Format Cetak Struk Roll Thermal POS (58mm / 80mm)
        const slipsHtml = codesData.map((c, i) => `
          <div class="thermal-slip" style="page-break-after:always;margin-bottom:14px;">
            <div class="title">${escapeHtml(instName)}</div>
            <div class="sub">KARTU UJIAN #${i + 1}</div>
            <div class="line"></div>
            <div class="row"><span>Nama:</span><span><strong>${escapeHtml(c.nama || 'Peserta Ujian')}</strong></span></div>
            <div class="row"><span>Ujian:</span><span>${escapeHtml(c.ujian)}</span></div>
            <div class="line"></div>
            <div style="font-size:10px;font-weight:bold;">KODE AKSES LOGIN:</div>
            <div class="code-box">${c.kode}</div>
            <div class="line"></div>
            <div class="footer">Jaga kerahasiaan kode login.<br>Dicetak: ${new Date().toLocaleDateString('id-ID')}</div>
          </div>
        `).join('');

        win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Slip Thermal - ${heading}</title>
          <style>
            body { margin: 0; padding: 10px; font-family: 'Courier New', monospace; background: #fff; color: #000; }
            .thermal-slip { max-width: 270px; margin: 0 auto; text-align: center; border: 1px dashed #444; padding: 12px; border-radius: 4px; }
            .title { font-size: 13px; font-weight: bold; text-transform: uppercase; margin-bottom: 2px; }
            .sub { font-size: 10px; color: #444; margin-bottom: 6px; }
            .line { border-top: 1px dashed #444; margin: 6px 0; }
            .row { display: flex; justify-content: space-between; font-size: 10.5px; margin-bottom: 3px; text-align: left; }
            .code-box { font-size: 20px; font-weight: bold; letter-spacing: 2px; margin: 8px 0; padding: 6px; border: 1.5px solid #000; text-align: center; }
            .footer { font-size: 9px; color: #555; }
            @media print { body { padding: 0; } .thermal-slip { border: none; } .btn-print { display: none; } }
          </style>
        </head><body>
          <div style="text-align:center;margin-bottom:12px;" class="btn-print">
            <button onclick="window.print()" style="padding:8px 18px;font-weight:bold;cursor:pointer;background:#0F766E;color:#fff;border:none;border-radius:6px;">🖨️ Cetak Seluruh Slip Thermal (${codesData.length})</button>
          </div>
          ${slipsHtml}
        </body></html>`);
      } else {
        win.document.write(buildPrintableCodesHtml(codesData, heading));
      }

      win.document.close();
      closeModal('modalPrintCodes');
    }
    
    function downloadAccessCodesCsv() {
      const idUjian = document.getElementById('printCodesExamSelect').value;
      const all = window._participantsCache || [];
      // Sama seperti cetak: hanya kode berstatus 'Aktif' (belum diakses) yang diunduh.
      let filtered = idUjian ? all.filter(p => p.ID_Ujian_Target === idUjian) : all;
      filtered = filtered.filter(p => p.Status_Kode === 'Aktif');
    
      if (!filtered.length) { showToast('Peringatan', 'Tidak ada kode akses yang masih aktif (belum dipakai) untuk diunduh pada pilihan ini.', 'warning'); return; }
    
      const sanitizeCell = val => {
        if (val === null || val === undefined) return '""';
        let s = String(val).replace(/"/g, '""');
        if (/^[=\+\-@]/.test(s)) s = "'" + s;
        return `"${s}"`;
      };

      const rows = filtered.map(p => [p.Nama || '', p.Kontak || '', p.Kode_Akses, getExamNameById(p.ID_Ujian_Target), p.Status_Kode]);
      const csv = '\uFEFF' + 'Nama,Kontak,Kode Akses,Ujian Target,Status\r\n' + rows.map(r => r.map(sanitizeCell).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'kode_akses_peserta.csv';
      link.click();
      closeModal('modalPrintCodes');
    }

    // ── Distribusi WhatsApp & Cetak Struk Thermal (Skill Enhancement) ──
    function sendWhatsAppCode(idPeserta) {
      const p = (window._participantsCache || []).find(x => x.ID_Peserta === idPeserta);
      if (!p) return;
      const examName = getExamNameById(p.ID_Ujian_Target);
      const instName = appState.systemSettings?.institutionName || 'Pusat Layanan Bahasa CBT';
      const url = window.location.origin;

      let cleanPhone = (p.Kontak || '').replace(/[^0-9]/g, '');
      if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.slice(1);

      const text = `Halo *${p.Nama || 'Peserta Ujian'}*,\n\nBerikut adalah informasi akun CBT Kebahasaan Anda:\n🏛️ *Instansi*: ${instName}\n📝 *Paket Ujian*: ${examName}\n🏷️ *Rombel*: ${p.Rombel || 'Umum'}\n🔑 *Kode Akses*: *${p.Kode_Akses}*\n🌐 *Link Ujian*: ${url}\n\nSilakan buka tautan di atas dan masukkan kode akses Anda untuk login. Simpan pesan ini dengan baik.\nSemoga sukses dalam ujian!`;

      const waUrl = cleanPhone 
        ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(text)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

      window.open(waUrl, '_blank');
    }

    function copyWhatsAppBroadcastText() {
      const idUjian = document.getElementById('printCodesExamSelect').value;
      const all = window._participantsCache || [];
      let filtered = idUjian ? all.filter(p => p.ID_Ujian_Target === idUjian) : all;
      filtered = filtered.filter(p => p.Status_Kode === 'Aktif');

      if (!filtered.length) {
        showToast('Peringatan', 'Tidak ada kode akses aktif untuk dibuatkan teks broadcast.', 'warning');
        return;
      }

      const examName = idUjian ? getExamNameById(idUjian) : 'Ujian CBT';
      const instName = appState.systemSettings?.institutionName || 'Pusat Layanan Bahasa CBT';
      const url = window.location.origin;

      let text = `📢 *DAFTAR KODE AKSES UJIAN CBT*\n🏛️ *Instansi*: ${instName}\n📝 *Ujian*: ${examName}\n🌐 *Link Login*: ${url}\n\n`;
      filtered.forEach((p, idx) => {
        text += `${idx + 1}. *${p.Nama || 'Peserta'}* (${p.Rombel || 'Umum'}) ➔ Kode: \`${p.Kode_Akses}\`\n`;
      });
      text += `\n_Harap login tepat waktu dan simpan kode akses Anda masing-masing._`;

      navigator.clipboard.writeText(text).then(() => {
        showToast('Teks Disalin', `${filtered.length} format pesan broadcast WhatsApp berhasil disalin ke clipboard!`, 'success');
        closeModal('modalPrintCodes');
      }).catch(() => {
        showToast('Info', 'Gagal menyalin otomatis. Silakan unduh CSV.', 'warning');
      });
    }

    function printSingleThermalSlip(idPeserta) {
      const p = (window._participantsCache || []).find(x => x.ID_Peserta === idPeserta);
      if (!p) return;
      const examName = getExamNameById(p.ID_Ujian_Target);
      const instName = appState.systemSettings?.institutionName || 'PUSAT LAYANAN BAHASA';

      const slipHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Slip Ujian - ${p.Kode_Akses}</title>
        <style>
          body { margin: 0; padding: 12px; font-family: 'Courier New', monospace; background: #fff; color: #000; }
          .thermal-slip { max-width: 280px; margin: 0 auto; text-align: center; border: 1px dashed #444; padding: 14px; border-radius: 4px; }
          .title { font-size: 14px; font-weight: bold; text-transform: uppercase; margin-bottom: 2px; }
          .sub { font-size: 10px; color: #444; margin-bottom: 8px; }
          .line { border-top: 1px dashed #333; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; text-align: left; }
          .row span:first-child { color: #555; }
          .code-box { font-size: 22px; font-weight: bold; letter-spacing: 2px; margin: 10px 0; padding: 8px; border: 1.5px solid #000; text-align: center; }
          .footer { font-size: 9.5px; color: #555; margin-top: 8px; }
          @media print { body { padding: 0; } .thermal-slip { border: none; } .btn-print { display: none; } }
        </style>
      </head><body>
        <div style="text-align:center;margin-bottom:10px;" class="btn-print">
          <button onclick="window.print()" style="padding:7px 16px;font-weight:bold;cursor:pointer;background:#0F766E;color:#fff;border:none;border-radius:6px;">🖨️ Cetak Slip Thermal</button>
        </div>
        <div class="thermal-slip">
          <div class="title">${escapeHtml(instName)}</div>
          <div class="sub">KARTU LOGIN UJIAN CBT</div>
          <div class="line"></div>
          <div class="row"><span>Peserta:</span><span><strong>${escapeHtml(p.Nama || 'Peserta Ujian')}</strong></span></div>
          <div class="row"><span>Rombel:</span><span>${escapeHtml(p.Rombel || 'Umum')}</span></div>
          <div class="row"><span>Ujian:</span><span>${escapeHtml(examName)}</span></div>
          <div class="line"></div>
          <div style="font-size:10.5px;color:#333;font-weight:bold;">KODE AKSES LOGIN:</div>
          <div class="code-box">${p.Kode_Akses}</div>
          <div class="line"></div>
          <div class="footer">Jaga kerahasiaan kode login ini.<br>Dicetak: ${new Date().toLocaleString('id-ID')}</div>
        </div>
      </body></html>`;

      const w = window.open('', '_blank');
      w.document.write(slipHtml);
      w.document.close();
    }

    function printScoreReceiptThermal(idPeserta) {
      gasRun
        .withSuccessHandler(res => {
          if (!res || !res.success || !res.data) {
            showToast('Informasi', 'Data hasil ujian belum tersedia atau belum selesai.', 'warning');
            return;
          }
          const h = res.data;
          const instName = appState.systemSettings?.institutionName || 'PUSAT LAYANAN BAHASA';
          const examName = getExamNameById(h.ID_Ujian);

          const slipHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Bukti Nilai - ${h.ID_Hasil}</title>
            <style>
              body { margin: 0; padding: 12px; font-family: 'Courier New', monospace; background: #fff; color: #000; }
              .thermal-slip { max-width: 280px; margin: 0 auto; text-align: center; border: 1px dashed #444; padding: 14px; border-radius: 4px; }
              .title { font-size: 14px; font-weight: bold; text-transform: uppercase; margin-bottom: 2px; }
              .sub { font-size: 10px; color: #444; margin-bottom: 8px; }
              .line { border-top: 1px dashed #333; margin: 8px 0; }
              .row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px; text-align: left; }
              .total-box { font-size: 26px; font-weight: bold; margin: 10px 0; padding: 6px; border: 1.5px solid #000; text-align: center; }
              .footer { font-size: 9.5px; color: #555; margin-top: 8px; }
              @media print { body { padding: 0; } .thermal-slip { border: none; } .btn-print { display: none; } }
            </style>
          </head><body>
            <div style="text-align:center;margin-bottom:10px;" class="btn-print">
              <button onclick="window.print()" style="padding:7px 16px;font-weight:bold;cursor:pointer;background:#0F766E;color:#fff;border:none;border-radius:6px;">🖨️ Cetak Bukti Nilai Thermal</button>
            </div>
            <div class="thermal-slip">
              <div class="title">${escapeHtml(instName)}</div>
              <div class="sub">BUKTI HASIL TES CBT RESMI</div>
              <div class="line"></div>
              <div class="row"><span>Nama:</span><span><strong>${escapeHtml(h.Nama_Peserta || 'Peserta')}</strong></span></div>
              <div class="row"><span>Paket:</span><span>${escapeHtml(examName)}</span></div>
              <div class="row"><span>Tanggal:</span><span>${h.Waktu_Selesai ? new Date(h.Waktu_Selesai).toLocaleDateString('id-ID') : '-'}</span></div>
              <div class="line"></div>
              <div class="row"><span>Listening:</span><span>${h.Skor_Listening || 0}</span></div>
              <div class="row"><span>Structure:</span><span>${h.Skor_Grammar || 0}</span></div>
              <div class="row"><span>Reading:</span><span>${h.Skor_Reading || 0}</span></div>
              <div class="line"></div>
              <div style="font-size:10.5px;color:#333;font-weight:bold;">SKOR AKHIR TOTAL:</div>
              <div class="total-box">${h.Skor_Total || 0}</div>
              <div class="row" style="justify-content:center;font-weight:bold;">Status: ${h.Status_Lulus || 'Selesai'}</div>
              <div class="line"></div>
              <div class="footer">ID Hasil: ${h.ID_Hasil}<br>Hasil ini sah dan tercatat di database sistem.</div>
            </div>
          </body></html>`;

          const w = window.open('', '_blank');
          w.document.write(slipHtml);
          w.document.close();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getParticipantResultDetail(idPeserta);
    }
    
    // Ditampilkan otomatis setelah generate kode massal baru, agar admin bisa
    // langsung mencetak batch tersebut tanpa perlu buka modal cetak terpisah.
    function offerPrintNewBatch(codes, examName) {
      document.getElementById('modalGenericContent').innerHTML = `
        <div class="modal-header-cbt"><span><i class="bi bi-printer"></i> ${codes.length} Kode Akses Berhasil Dibuat</span>
          <button style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;" onclick="closeModal('modalGeneric')">&times;</button></div>
        <div class="modal-body-cbt">
          <p style="font-size:13.5px;color:var(--text-muted);margin-top:0;">Ujian: <strong>${examName}</strong></p>
          <p style="font-size:13px;">Cetak sekarang sebagai kartu siap potong, atau buka nanti lewat tombol "Cetak / Unduh Kode Akses" di halaman ini.</p>
        </div>
        <div class="modal-footer-cbt">
          <button class="btn-cbt btn-cbt-ghost" onclick="closeModal('modalGeneric')">Nanti Saja</button>
          <button class="btn-cbt btn-cbt-primary" onclick="printNewBatchNow(${JSON.stringify(codes)}, '${examName.replace(/'/g,"")}')"><i class="bi bi-printer"></i> Cetak Sekarang</button>
        </div>`;
      openModal('modalGeneric');
    }
    function printNewBatchNow(codes, examName) {
      const codesData = codes.map(k => ({ nama: '', kode: k, ujian: examName }));
      const win = window.open('', '_blank');
      win.document.write(buildPrintableCodesHtml(codesData, `Kode Akses Baru — ${examName}`));
      win.document.close();
      closeModal('modalGeneric');
    }
    
    // ════════════════════════════════════════════════════════
    // ADMIN — KATALOG SEMUA UJIAN
    // ════════════════════════════════════════════════════════
    function loadAllExamsAdmin() {
      gasRun
        .withSuccessHandler(res => {
          if (!res) {
            showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger');
            document.getElementById('allExamsTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-wifi-off" style="color:var(--danger);"></i>Tidak ada respons dari server.<br><span style="font-size:12px;">Pastikan server backend Vercel aktif dan database PostgreSQL telah terhubung.</span><br><button class="btn-cbt btn-cbt-outline" style="margin-top:10px;" onclick="loadAllExamsAdmin()"><i class="bi bi-arrow-clockwise"></i> Coba Lagi</button></div></td></tr>`;
            return;
          }
          if (!res.success) {
            showToast('Gagal Memuat', res.message, 'danger');
            document.getElementById('allExamsTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal memuat katalog ujian dari server:<br><code style="font-size:11.5px;">${res.message}</code></div></td></tr>`;
            return;
          }
          try {
            window._allExamsCache = res.data;
            document.getElementById('allExamsTableBody').innerHTML = res.data.length ? res.data.map(u => `
              <tr>
                <td><strong>${escapeHtml(u.Nama_Ujian || '(Tanpa Nama)')}</strong><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(u.ID_Ujian)} · ${Number(u.jumlahSesi) || 0} Sesi · ${Number(u.jumlahSoal) || 0} Soal</div></td>
                <td>${escapeHtml(u.namaDosen || '-')}</td>
                <td>${formatDate(u.Tanggal_Buka)}</td>
                <td>${Number(u.pesertaSelesai) || 0}/${Number(u.totalPeserta) || 0}</td>
                <td>${statusBadge(u.Status)}</td>
                <td>
                  <button class="btn-icon-sm" title="Lihat Hasil" onclick="openExamResults('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-eye"></i></button>
                  <button class="btn-icon-sm" title="Upload Soal" onclick="openUploadCsv('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-cloud-upload"></i></button>
                  <button class="btn-icon-sm" title="Kelola Soal" onclick="openManageQuestions('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-list-ul"></i></button>
                  <button class="btn-icon-sm" title="Edit Ujian" onclick="editExam('${escapeJsStr(u.ID_Ujian)}')"><i class="bi bi-pencil"></i></button>
                  <button class="btn-icon-sm" title="Ubah Dosen Pengampu" onclick="openReassignDosenModal('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}','${escapeJsStr(u.ID_Dosen_Pembuat || 'ADMIN')}')"><i class="bi bi-person-gear"></i></button>
                  <button class="btn-icon-sm" title="Hapus Paket Ujian" onclick="confirmDeleteExam('${escapeJsStr(u.ID_Ujian)}','${escapeJsStr(u.Nama_Ujian || '')}')"><i class="bi bi-trash" style="color:var(--danger);"></i></button>
                </td>
              </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-journal-x"></i>Belum ada ujian dibuat oleh dosen ataupun admin.</div></td></tr>`;
          } catch (renderErr) {
            showToast('Error Tampilan', 'Gagal menampilkan katalog ujian: ' + renderErr.message, 'danger');
            document.getElementById('allExamsTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal menampilkan katalog ujian:<br><code style="font-size:11.5px;">${renderErr.message}</code></div></td></tr>`;
          }
        })
        .withFailureHandler(err => {
          showToast('Error', err.message, 'danger');
          document.getElementById('allExamsTableBody').innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);"><i class="bi bi-exclamation-triangle" style="color:var(--danger);"></i>Gagal terhubung ke server:<br><code style="font-size:11.5px;">${err.message}</code></div></td></tr>`;
        })
        .getAllExamsAdmin();
    }
    
    // Admin: buka modal untuk menugaskan/mengubah dosen pengampu suatu ujian
    function openReassignDosenModal(idUjian, namaUjian, currentDosenId) {
      window._reassignTargetExamId = idUjian;
      document.getElementById('reassignExamNameLabel').textContent = namaUjian;
      gasRun.withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
        if (!res.success) return;
        const select = document.getElementById('reassignDosenSelect');
        select.innerHTML = '<option value="ADMIN">Dikelola Langsung oleh Admin</option>' +
          res.data.filter(d => d.Status === 'Aktif').map(d => `<option value="${d.ID_Dosen}">${d.Nama}</option>`).join('');
        select.value = currentDosenId || 'ADMIN';
      }).getAllLecturers();
      openModal('modalReassignDosen');
    }
    
    function submitReassignDosen() {
      const idDosenBaru = document.getElementById('reassignDosenSelect').value;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          closeModal('modalReassignDosen');
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', res.message, 'success');
          loadAllExamsAdmin();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .reassignExamLecturer(window._reassignTargetExamId, idDosenBaru);
    }
    
    // ════════════════════════════════════════════════════════
    // ADMIN — LAPORAN GLOBAL
    // ════════════════════════════════════════════════════════
    function loadGlobalReport() {
      const filterUjian = document.getElementById('reportExamFilter').value;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) return;
          window._globalReportCache = res.data;
          const total = res.data.length;
          const lulus = res.data.filter(h => h.Status_Lulus === 'Lulus').length;
          const avg = total ? Math.round(res.data.reduce((s,h) => s+Number(h.Skor_Total),0)/total) : 0;
          document.getElementById('reportStatCards').innerHTML =
            statCard('bi-people','icon-bg-teal', total, 'Total Entri') +
            statCard('bi-check-circle','icon-bg-amber', lulus, 'Lulus') +
            statCard('bi-x-circle','icon-bg-coral', total-lulus, 'Tidak Lulus') +
            statCard('bi-graph-up','icon-bg-indigo', avg, 'Rata-rata Skor');
    
          document.getElementById('globalReportTableBody').innerHTML = total ? res.data.map(h => {
            const cefrPill = h.Level_CEFR ? ` <span class="badge-pill badge-indigo" style="font-size:10px;padding:2px 7px;">${escapeHtml(h.Level_CEFR)}</span>` : '';
            const lSub = h.Scaled_Listening ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Listening)}</div>` : '';
            const gSub = h.Scaled_Grammar ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Grammar)}</div>` : '';
            const rSub = h.Scaled_Reading ? `<div style="font-size:10.5px;color:var(--text-muted);">Konv: ${Number(h.Scaled_Reading)}</div>` : '';
            return `
            <tr>
              <td><strong>${escapeHtml(h.Nama_Peserta)}</strong></td>
              <td>${escapeHtml(h.Nama_Ujian || h.ID_Ujian)}</td>
              <td>${Number(h.Skor_Listening) || 0}${lSub}</td>
              <td>${Number(h.Skor_Grammar) || 0}${gSub}</td>
              <td>${Number(h.Skor_Reading) || 0}${rSub}</td>
              <td><strong>${Number(h.Skor_Total) || 0}</strong>${cefrPill}</td>
              <td>${h.Status_Lulus === 'Lulus' ? '<span class="badge-pill badge-success"><span class="dot"></span>LULUS</span>' : '<span class="badge-pill badge-danger"><span class="dot"></span>TIDAK LULUS</span>'}</td>
              <td style="text-align:right;">
                <button class="btn-cbt btn-cbt-outline" style="padding:4px 10px;font-size:11.5px;" onclick="printCertificateFromCache('${escapeJsStr(h.ID_Hasil)}', 'global')">
                  <i class="bi bi-award"></i> Sertifikat
                </button>
              </td>
            </tr>`;
          }).join('') : `<tr><td colspan="8"><div class="empty-state"><i class="bi bi-clipboard-data"></i>Belum ada data hasil ujian.</div></td></tr>`;
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getGlobalReport(filterUjian || null);
    
      gasRun.withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
        if (res.success) document.getElementById('reportExamFilter').innerHTML = '<option value="">Semua Ujian</option>' + res.data.map(u => `<option value="${escapeHtml(u.ID_Ujian)}">${escapeHtml(u.Nama_Ujian)}</option>`).join('');
      }).getAllExamsAdmin();
    }

    // ════════════════════════════════════════════════════════
    // E-SERTIFIKAT & TRANSKRIP NILAI RESMI (A4 LANDSCAPE PDF)
    // ════════════════════════════════════════════════════════
    function getScoreSchemeDisplayName(code) {
      if (code === 'single_section_100') return 'Mode Per-Seksi Tunggal (Skala 0–100)';
      if (code === 'single_section_toefl') return 'Mode Per-Seksi Tunggal (Skala ETS 20–68)';
      if (code === 'linear') return 'Skala Linear Institusi';
      return 'Konversi Resmi ETS TOEFL ITP (310–677)';
    }

    function printCertificateFromCache(idHasil, source) {
      const list = source === 'global' ? (window._globalReportCache || []) : (window._currentResultsCache || []);
      const row = list.find(x => x.ID_Hasil === idHasil);
      if (!row) { showToast('Info', 'Data hasil tidak ditemukan.', 'warning'); return; }
      printOfficialCertificate(row);
    }

    function printLastParticipantCertificate() {
      if (!window._lastParticipantCertData) {
        showToast('Info', 'Dokumen sertifikat tidak tersedia untuk sesi ini.', 'warning');
        return;
      }
      printOfficialCertificate(window._lastParticipantCertData);
    }

    function printOfficialCertificate(h) {
      if (!h) return;
      const s = appState.systemSettings || {};
      const instName = s.institutionName || 'PUSAT LAYANAN BAHASA';
      const directorName = s.directorName || 'Kepala Pusat Layanan Bahasa';
      const directorNIP = s.directorNIP || '-';
      const validityDays = Number(s.certValidityDays) || 730;
      const testDate = h.Waktu_Selesai ? new Date(h.Waktu_Selesai) : new Date();
      const validUntil = new Date(testDate.getTime() + validityDays * 86400000);
      const fmtID = (dt) => dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
      const examName = h.Nama_Ujian || getExamNameById(h.ID_Ujian) || 'Ujian Kemahiran Kebahasaan';
      const schemeText = getScoreSchemeDisplayName(h.Skema_Skor);
      const serialNo = `CERT-${testDate.getFullYear()}-${String(h.ID_Hasil || 'CBT').replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`;
      const verifyCode = h.verifyCode || serialNo;
      const isPassed = h.Status_Lulus === 'Lulus';
      const logoUrl = `${window.location.origin}/logo-instansi.jpg`;

      const sectionRows = [
        { label: 'Section 1 — Listening Comprehension', raw: Number(h.Skor_Listening) || 0, scaled: Number(h.Scaled_Listening) || 0 },
        { label: 'Section 2 — Structure & Written Expression', raw: Number(h.Skor_Grammar) || 0, scaled: Number(h.Scaled_Grammar) || 0 },
        { label: 'Section 3 — Reading Comprehension', raw: Number(h.Skor_Reading) || 0, scaled: Number(h.Scaled_Reading) || 0 }
      ].filter((sec, _, arr) => {
        // Pada mode per-seksi tunggal, hanya tampilkan seksi yang benar-benar diujikan (>0)
        if (h.Skema_Skor === 'single_section_100' || h.Skema_Skor === 'single_section_toefl') {
          const anyNonZero = arr.some(x => x.raw > 0 || x.scaled > 0);
          return !anyNonZero || sec.raw > 0 || sec.scaled > 0;
        }
        return true;
      });

      const secRowsHtml = sectionRows.map(sec => `
        <tr>
          <td>${escapeHtml(sec.label)}</td>
          <td style="text-align:center;">${sec.raw}</td>
          <td style="text-align:center;font-weight:700;color:#0F766E;">${sec.scaled || sec.raw}</td>
        </tr>`).join('');

      const certHtml = `<!DOCTYPE html>
<html lang="id"><head><meta charset="UTF-8">
<title>E-Sertifikat &amp; Transkrip — ${escapeHtml(h.Nama_Peserta || 'Peserta')}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px; font-family: 'Segoe UI', Arial, sans-serif; background: #F1F5F9; color: #0F172A; }
  .toolbar { max-width: 1020px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 10px; }
  .toolbar button { background: #0F766E; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 13px; }
  .cert-sheet { max-width: 1020px; margin: 0 auto; background: #fff; padding: 28px 36px; border: 8px double #0F766E; border-radius: 8px; position: relative; box-shadow: 0 10px 30px rgba(15,23,42,0.10); }
  .cert-inner { border: 1.5px solid #CBD5E1; padding: 26px 34px; border-radius: 4px; }
  .cert-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0F766E; padding-bottom: 14px; margin-bottom: 20px; }
  .cert-brand { display: flex; align-items: center; gap: 14px; }
  .cert-brand img { width: 62px; height: 62px; object-fit: contain; }
  .cert-inst { font-size: 18px; font-weight: 800; color: #0F766E; letter-spacing: .04em; text-transform: uppercase; }
  .cert-doc-sub { font-size: 11.5px; color: #475569; margin-top: 2px; }
  .cert-serial { text-align: right; font-size: 11px; color: #475569; line-height: 1.5; }
  .cert-serial code { font-weight: 700; color: #0F172A; background: #F1F5F9; padding: 2px 6px; border-radius: 4px; }
  .cert-title { text-align: center; margin-bottom: 16px; }
  .cert-title h1 { margin: 0; font-size: 24px; letter-spacing: .08em; color: #0F172A; text-transform: uppercase; }
  .cert-title p { margin: 4px 0 0; font-size: 12.5px; color: #64748B; }
  .cert-recipient { text-align: center; margin: 16px 0 20px; }
  .cert-recipient .lbl { font-size: 12px; color: #64748B; text-transform: uppercase; letter-spacing: .06em; }
  .cert-recipient .name { font-size: 28px; font-weight: 800; color: #0F766E; margin: 4px 0; border-bottom: 2px solid #F59E0B; display: inline-block; padding: 0 24px 4px; }
  .cert-recipient .exam { font-size: 13px; color: #334155; margin-top: 6px; }
  .cert-body-grid { display: grid; grid-template-columns: 1.55fr 0.95fr; gap: 22px; align-items: stretch; margin-top: 16px; }
  .score-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .score-table th { background: #0F766E; color: #fff; padding: 9px 12px; text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .03em; }
  .score-table td { padding: 9px 12px; border-bottom: 1px solid #E2E8F0; }
  .total-panel { background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 8px; padding: 16px; text-align: center; display: flex; flex-direction: column; justify-content: center; }
  .total-panel .t-lbl { font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: #64748B; letter-spacing: .05em; }
  .total-panel .t-val { font-size: 44px; font-weight: 800; color: #0F766E; line-height: 1.1; margin: 6px 0; }
  .pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: .04em; }
  .pill-pass { background: #DCFCE7; color: #15803D; }
  .pill-fail { background: #FEE2E2; color: #B91C1C; }
  .pill-cefr { background: #E0E7FF; color: #3730A3; margin-left: 6px; }
  .cert-footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 24px; padding-top: 14px; border-top: 1px dashed #CBD5E1; }
  .verify-box { font-size: 11px; color: #475569; line-height: 1.55; max-width: 440px; }
  .verify-code { display: inline-block; margin-top: 4px; font-family: monospace; font-size: 13px; font-weight: 700; color: #0F766E; background: #F0FDFA; border: 1px solid #99F6E4; padding: 3px 10px; border-radius: 6px; }
  .sign-box { text-align: center; min-width: 240px; font-size: 12px; }
  .sign-space { height: 52px; }
  .sign-name { font-weight: 700; color: #0F172A; border-top: 1.5px solid #0F172A; padding-top: 4px; }
  .sign-nip { font-size: 11px; color: #64748B; margin-top: 2px; }
  @media print {
    body { background: #fff; padding: 0; }
    .toolbar { display: none; }
    .cert-sheet { box-shadow: none; max-width: 100%; }
  }
</style></head><body>
  <div class="toolbar">
    <button onclick="window.print()">🖨️ Cetak / Simpan sebagai PDF</button>
  </div>
  <div class="cert-sheet">
    <div class="cert-inner">
      <div class="cert-header">
        <div class="cert-brand">
          <img src="${escapeHtml(logoUrl)}" alt="Logo Instansi" onerror="this.style.display='none'">
          <div>
            <div class="cert-inst">${escapeHtml(instName)}</div>
            <div class="cert-doc-sub">Official Language Proficiency Score Report &amp; Certificate</div>
          </div>
        </div>
        <div class="cert-serial">
          No. Seri: <code>${escapeHtml(serialNo)}</code><br>
          Tanggal Ujian: <strong>${escapeHtml(fmtID(testDate))}</strong><br>
          Berlaku Hingga: <strong>${escapeHtml(fmtID(validUntil))}</strong>
        </div>
      </div>

      <div class="cert-title">
        <h1>${isPassed ? 'Certificate of Proficiency' : 'Official Score Transcript'}</h1>
        <p>${escapeHtml(schemeText)}</p>
      </div>

      <div class="cert-recipient">
        <div class="lbl">Diberikan Kepada / Awarded To</div>
        <div class="name">${escapeHtml(h.Nama_Peserta || 'Peserta Ujian')}</div>
        <div class="exam">Paket Ujian: <strong>${escapeHtml(examName)}</strong></div>
      </div>

      <div class="cert-body-grid">
        <div>
          <table class="score-table">
            <thead>
              <tr>
                <th>Komponen Seksi</th>
                <th style="text-align:center;">Benar (Raw)</th>
                <th style="text-align:center;">Skor Konversi</th>
              </tr>
            </thead>
            <tbody>${secRowsHtml}</tbody>
          </table>
        </div>
        <div class="total-panel">
          <div class="t-lbl">Total Skor Akhir</div>
          <div class="t-val">${Number(h.Skor_Total) || 0}</div>
          <div>
            <span class="pill ${isPassed ? 'pill-pass' : 'pill-fail'}">${isPassed ? 'PASSED / LULUS' : escapeHtml(h.Status_Lulus || 'SELESAI')}</span>
            ${h.Level_CEFR ? `<span class="pill pill-cefr">CEFR ${escapeHtml(h.Level_CEFR)}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="cert-footer">
        <div class="verify-box">
          <strong>Otentisitas Dokumen Elektronik:</strong><br>
          Transkrip nilai ini diterbitkan secara otomatis oleh sistem CBT Bahasa dan tercatat sah pada basis data institusi.<br>
          Kode Verifikasi HMAC: <span class="verify-code">${escapeHtml(verifyCode)}</span>
        </div>
        <div class="sign-box">
          <div>Kepala / Penanggung Jawab,</div>
          <div class="sign-space"></div>
          <div class="sign-name">${escapeHtml(directorName)}</div>
          <div class="sign-nip">NIP/NIDN: ${escapeHtml(directorNIP)}</div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

      const win = window.open('', '_blank');
      if (!win) {
        showToast('Popup Diblokir', 'Izinkan jendela pop-up browser untuk mencetak E-Sertifikat PDF.', 'warning');
        return;
      }
      win.document.write(certHtml);
      win.document.close();
    }

    // ════════════════════════════════════════════════════════
    // LIVE PROCTORING MONITOR (PENGAWASAN UJIAN REAL-TIME)
    // ════════════════════════════════════════════════════════
    let _liveProctorTimer = null;

    function stopLiveProctorAutoRefresh() {
      if (_liveProctorTimer) {
        clearInterval(_liveProctorTimer);
        _liveProctorTimer = null;
      }
    }

    function toggleLiveProctorAutoRefresh() {
      stopLiveProctorAutoRefresh();
      const cb = document.getElementById('liveAutoRefreshToggle');
      if (cb && cb.checked) {
        _liveProctorTimer = setInterval(() => {
          const sec = document.getElementById('section-liveProctoring');
          if (sec && sec.classList.contains('active')) {
            loadLiveProctoring(true);
          } else {
            stopLiveProctorAutoRefresh();
          }
        }, 15000);
      }
    }

    function initLiveProctoringPage() {
      const fetchExamsFn = (appState.staff && appState.staff.role === 'admin')
        ? () => gasRun.withSuccessHandler(populateLiveFilter).getAllExamsAdmin()
        : () => gasRun.withSuccessHandler(populateLiveFilter).getExamsByLecturer(getExamOwnerId());

      const populateLiveFilter = (res) => {
        if (!res || !res.success) return;
        const sel = document.getElementById('liveProctorExamFilter');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '<option value="">Semua Paket Ujian Aktif</option>' +
          (res.data || []).map(u => `<option value="${escapeHtml(u.ID_Ujian)}">${escapeHtml(u.Nama_Ujian)}</option>`).join('');
        sel.value = prev;
      };

      fetchExamsFn();
      loadLiveProctoring();
      toggleLiveProctorAutoRefresh();
    }

    function loadLiveProctoring(isSilent = false) {
      const tbody = document.getElementById('liveProctorTableBody');
      if (!tbody) return;
      if (!isSilent) {
        tbody.innerHTML = `<tr><td colspan="7"><div class="skeleton" style="height:44px;"></div></td></tr>`;
      }
      const filterExam = document.getElementById('liveProctorExamFilter')?.value || '';

      gasRun
        .withSuccessHandler(res => {
          if (!res || !res.success) {
            if (!isSilent) tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state" style="color:var(--danger);">${escapeHtml((res && res.message) || 'Gagal memuat sesi aktif.')}</div></td></tr>`;
            return;
          }
          const list = res.data || [];
          const totalActive = list.length;
          const flaggedViolators = list.filter(x => x.cheatViolations > 0).length;
          const overtimeCount = list.filter(x => x.isOvertime).length;
          const avgPct = totalActive
            ? Math.round(list.reduce((acc, x) => acc + (x.totalQuestions > 0 ? (x.answeredCount / x.totalQuestions) * 100 : 0), 0) / totalActive)
            : 0;

          const statWrap = document.getElementById('liveProctorStatCards');
          if (statWrap) {
            statWrap.innerHTML =
              statCard('bi-broadcast-pin', 'icon-bg-teal', totalActive, 'Peserta Sedang Ujian') +
              statCard('bi-check2-circle', 'icon-bg-indigo', avgPct + '%', 'Rata-rata Progres') +
              statCard('bi-exclamation-triangle-fill', 'icon-bg-amber', flaggedViolators, 'Terindikasi Pelanggaran') +
              statCard('bi-hourglass-bottom', 'icon-bg-coral', overtimeCount, 'Melewati Batas Waktu');
          }

          const updEl = document.getElementById('liveProctorLastUpdate');
          if (updEl) {
            updEl.innerHTML = `<i class="bi bi-clock"></i> Pembaruan terakhir: <strong>${new Date().toLocaleTimeString('id-ID')}</strong>`;
          }

          if (!list.length) {
            tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><i class="bi bi-broadcast"></i>Tidak ada peserta yang sedang mengerjakan ujian saat ini.</div></td></tr>`;
            return;
          }

          tbody.innerHTML = list.map(s => {
            const pct = s.totalQuestions > 0 ? Math.min(100, Math.round((s.answeredCount / s.totalQuestions) * 100)) : 0;
            const absSec = Math.abs(s.remainingSeconds || 0);
            const mins = Math.floor(absSec / 60);
            const secs = absSec % 60;
            const timeLabel = s.isOvertime
              ? `<span class="badge-pill badge-danger">Lewat +${mins}m</span>`
              : `<span class="badge-pill ${mins < 10 ? 'badge-warning' : 'badge-success'}">${mins}m ${String(secs).padStart(2, '0')}d</span>`;

            const vioBadge = s.cheatViolations > 0
              ? `<span class="badge-pill badge-danger"><i class="bi bi-exclamation-octagon"></i> ${s.cheatViolations}x</span>`
              : `<span class="badge-pill badge-success">Aman (0)</span>`;

            const syncBadge = s.isOnline
              ? `<span style="color:var(--success);font-weight:600;font-size:11.5px;"><i class="bi bi-circle-fill" style="font-size:8px;"></i> Online</span>`
              : `<span style="color:var(--text-muted);font-size:11.5px;"><i class="bi bi-circle" style="font-size:8px;"></i> Idle</span>`;

            return `
              <tr>
                <td>
                  <strong>${escapeHtml(s.Nama_Peserta)}</strong>
                  <div style="font-size:11px;color:var(--text-muted);"><code>${escapeHtml(s.Kode_Akses)}</code> · ${escapeHtml(s.Rombel)}</div>
                </td>
                <td style="font-size:12.5px;font-weight:500;">${escapeHtml(s.Nama_Ujian)}</td>
                <td style="min-width:140px;">
                  <div style="font-size:12px;font-weight:600;margin-bottom:4px;">${s.answeredCount} / ${s.totalQuestions} soal (${pct}%)</div>
                  <div style="height:6px;background:var(--border-color);border-radius:999px;overflow:hidden;">
                    <div style="width:${pct}%;height:100%;background:var(--primary);border-radius:999px;"></div>
                  </div>
                </td>
                <td>${timeLabel}</td>
                <td>${vioBadge}</td>
                <td>
                  ${syncBadge}
                  <div style="font-size:10.5px;color:var(--text-muted);max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(s.deviceInfo)}">${escapeHtml(s.deviceInfo || '-')}</div>
                </td>
                <td style="text-align:right;white-space:nowrap;">
                  <button class="btn-icon-sm" style="color:#d97706;" title="Reset Kunci Perangkat (Izinkan Pindah PC)" onclick="resetDeviceFromLiveMonitor('${escapeJsStr(s.ID_Peserta)}','${escapeJsStr(s.Nama_Peserta)}')"><i class="bi bi-unlock"></i></button>
                  <button class="btn-cbt btn-cbt-danger" style="padding:4px 10px;font-size:11.5px;margin-left:4px;" title="Selesaikan & Nilai Paksa dari Cloud Auto-Save" onclick="confirmForceSubmitSession('${escapeJsStr(s.ID_Hasil)}','${escapeJsStr(s.Nama_Peserta)}')">
                    <i class="bi bi-stop-circle"></i> Paksa Submit
                  </button>
                </td>
              </tr>`;
          }).join('');
        })
        .withFailureHandler(err => {
          if (!isSilent) tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state" style="color:var(--danger);">${escapeHtml(err.message)}</div></td></tr>`;
        })
        .getLiveProctoringSessions(filterExam || null);
    }

    function resetDeviceFromLiveMonitor(idPeserta, nama) {
      if (!confirm(`Lepas kunci perangkat untuk "${nama}"?\n\nPeserta dapat login kembali di komputer lain dan seluruh progres jawabannya akan pulih otomatis dari Cloud.`)) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) return;
          showToast(res.success ? 'Kunci Perangkat Dilepas' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadLiveProctoring();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .resetParticipantSession(idPeserta);
    }

    function confirmForceSubmitSession(idHasil, nama) {
      if (!confirm(`Paksa selesaikan (Force Submit) ujian peserta "${nama}" sekarang?\n\nSeluruh jawaban terakhir yang tersimpan di Cloud Auto-Save akan dinilai resmi dan kode akses peserta akan dikunci.`)) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) return;
          showToast(res.success ? 'Force Submit Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          if (res.success) loadLiveProctoring();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .forceSubmitExamSession(idHasil);
    }
    
    // ════════════════════════════════════════════════════════
    // ADMIN — LOG AKTIVITAS
    // ════════════════════════════════════════════════════════
    function loadActivityLog() {
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Gagal terhubung ke Server CBT. Periksa koneksi internet Anda atau hubungi Administrator sistem.', 'danger'); return; }
          if (!res.success) return;
          document.getElementById('activityLogTableBody').innerHTML = res.data.length ? res.data.map(l => `
            <tr><td style="white-space:nowrap;">${formatDate(l.Timestamp)}</td><td><span class="badge-pill badge-indigo">${escapeHtml(l.Peran)}</span></td>
            <td>${escapeHtml(l.Nama_User)}</td><td>${escapeHtml(l.Aksi)}</td><td style="color:var(--text-muted);">${escapeHtml(l.Detail || '')}</td></tr>`).join('')
            : `<tr><td colspan="5"><div class="empty-state"><i class="bi bi-journal-x"></i>Belum ada log.</div></td></tr>`;
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getActivityLog(100);
    }
    
    // ════════════════════════════════════════════════════════
    // KUSTOMISASI FOTO LATAR BELAKANG LOGIN & PENGATURAN SISTEM
    // ════════════════════════════════════════════════════════
    const DEFAULT_LOGIN_BG_URL = 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1920&q=85';
    const LOGIN_BG_PRESETS = [
      {
        id: 'campus_library',
        label: 'Perpustakaan & Pusat Bahasa',
        url: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1920&q=85'
      },
      {
        id: 'language_lab',
        label: 'Laboratorium Multimedia',
        url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1920&q=85'
      },
      {
        id: 'university_hall',
        label: 'Gedung Kampus Akademik',
        url: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1920&q=85'
      },
      {
        id: 'reading_archive',
        label: 'Ruang Baca & Literatur',
        url: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1920&q=85'
      },
      {
        id: 'academic_auditorium',
        label: 'Auditorium & Uji Kompetensi',
        url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1920&q=85'
      }
    ];

    function applyLoginBackground(rawUrl, persistLocal = true) {
      const cleanUrl = String(rawUrl || '').trim() || DEFAULT_LOGIN_BG_URL;
      const safeCssUrl = cleanUrl.replace(/["'()\\]/g, '\\$&');
      document.documentElement.style.setProperty('--auth-bg-image', `url("${safeCssUrl}")`);

      const previewEl = document.getElementById('settingLoginBgPreview');
      if (previewEl) {
        previewEl.style.backgroundImage = `url("${safeCssUrl}")`;
      }

      const settingInput = document.getElementById('settingLoginBgUrl');
      if (settingInput && !cleanUrl.startsWith('data:image/')) {
        settingInput.value = cleanUrl;
      }

      if (persistLocal) {
        try { localStorage.setItem('cbt_login_bg', cleanUrl); } catch (e) {}
      }
    }

    function renderLoginBgPresetGrid(activeUrl) {
      const grid = document.getElementById('loginBgPresetGrid');
      if (!grid) return;
      const current = String(activeUrl || localStorage.getItem('cbt_login_bg') || DEFAULT_LOGIN_BG_URL).trim();
      grid.innerHTML = LOGIN_BG_PRESETS.map(p => {
        const isActive = p.url === current;
        return `
          <div class="login-bg-preset-card ${isActive ? 'active' : ''}"
               style="background-image:url('${p.url}');"
               onclick="selectLoginBgPreset('${p.id}')">
            <div class="login-bg-preset-label">
              <span>${escapeHtml(p.label)}</span>
              ${isActive ? '<i class="bi bi-check-circle-fill" style="color:#34D399;"></i>' : ''}
            </div>
          </div>`;
      }).join('');
    }

    function openLoginBgModal() {
      const currentUrl = localStorage.getItem('cbt_login_bg') ||
                         (appState.systemSettings && appState.systemSettings.loginBgUrl) ||
                         DEFAULT_LOGIN_BG_URL;
      const urlInput = document.getElementById('customLoginBgUrlInput');
      if (urlInput) {
        urlInput.value = currentUrl.startsWith('data:image/') ? '' : currentUrl;
      }
      const statusEl = document.getElementById('loginBgUploadStatus');
      if (statusEl) {
        statusEl.textContent = currentUrl.startsWith('data:image/')
          ? 'Menggunakan foto unggahan perangkat Anda.'
          : 'Otomatis dioptimalkan agar ringan & tajam.';
      }
      renderLoginBgPresetGrid(currentUrl);
      openModal('modalLoginBgPicker');
    }

    function selectLoginBgPreset(presetId) {
      const preset = LOGIN_BG_PRESETS.find(p => p.id === presetId);
      if (!preset) return;
      const urlInput = document.getElementById('customLoginBgUrlInput');
      if (urlInput) urlInput.value = preset.url;
      applyLoginBackground(preset.url, true);
      renderLoginBgPresetGrid(preset.url);
    }

    function handleLoginBgFileUpload(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const statusEl = document.getElementById('loginBgUploadStatus');
      if (statusEl) statusEl.textContent = 'Memproses & mengoptimalkan foto...';

      const reader = new FileReader();
      reader.onload = function(evt) {
        const img = new Image();
        img.onload = function() {
          const maxW = 1600;
          const scale = img.width > maxW ? (maxW / img.width) : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

          applyLoginBackground(dataUrl, true);
          const settingInput = document.getElementById('settingLoginBgUrl');
          if (settingInput) settingInput.value = dataUrl;
          const urlInput = document.getElementById('customLoginBgUrlInput');
          if (urlInput) urlInput.value = '';
          if (statusEl) statusEl.innerHTML = `<strong style="color:var(--success);"><i class="bi bi-check-circle"></i> Foto "${escapeHtml(file.name)}" siap diterapkan!</strong>`;
          renderLoginBgPresetGrid(dataUrl);
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    }

    function applyCustomLoginBgModal() {
      const urlInput = document.getElementById('customLoginBgUrlInput');
      const customUrl = urlInput ? urlInput.value.trim() : '';
      const targetUrl = customUrl || localStorage.getItem('cbt_login_bg') || DEFAULT_LOGIN_BG_URL;
      applyLoginBackground(targetUrl, true);

      const settingInput = document.getElementById('settingLoginBgUrl');
      if (settingInput) settingInput.value = targetUrl;

      // Jika sedang login sebagai Admin, simpan juga ke pengaturan server agar berlaku bagi seluruh peserta
      if (appState.staff && appState.staff.role === 'admin') {
        const merged = Object.assign({}, appState.systemSettings || {}, { loginBgUrl: targetUrl });
        appState.systemSettings = merged;
        gasRun.withSuccessHandler(() => {}).saveSystemSettings({ loginBgUrl: targetUrl });
      }

      closeModal('modalLoginBgPicker');
      showToast('Latar Diperbarui', 'Foto latar belakang halaman login berhasil diterapkan.', 'success');
    }

    function resetLoginBgDefault() {
      applyLoginBackground(DEFAULT_LOGIN_BG_URL, true);
      const urlInput = document.getElementById('customLoginBgUrlInput');
      if (urlInput) urlInput.value = DEFAULT_LOGIN_BG_URL;
      const settingInput = document.getElementById('settingLoginBgUrl');
      if (settingInput) settingInput.value = DEFAULT_LOGIN_BG_URL;
      renderLoginBgPresetGrid(DEFAULT_LOGIN_BG_URL);
      if (appState.staff && appState.staff.role === 'admin') {
        gasRun.withSuccessHandler(() => {}).saveSystemSettings({ loginBgUrl: DEFAULT_LOGIN_BG_URL });
      }
      showToast('Default Dipulihkan', 'Latar belakang dikembalikan ke tema kampus bawaan.', 'info');
    }

    function applyLoadedSettings(settings) {
      if (!settings) return;
      appState.systemSettings = Object.assign({}, appState.systemSettings || {}, settings);
      if (settings.institutionName) {
        const brandEls = document.querySelectorAll('.app-sidebar .brand .name, [data-inst-name]');
        brandEls.forEach(el => el.textContent = settings.institutionName);
      }
      if (settings.loginBgUrl) {
        applyLoginBackground(settings.loginBgUrl, true);
      }
      if (settings.audioMaxPlays !== undefined) appState.audioMaxPlayLimit = Number(settings.audioMaxPlays) || 2;
      if (settings.cheatTolerance !== undefined) appState.maxCheatViolations = Number(settings.cheatTolerance);
      if (settings.cheatAction !== undefined) appState.cheatAction = settings.cheatAction;
      if (settings.enforceFullscreen !== undefined) appState.enforceFullscreen = settings.enforceFullscreen !== '0';
      if (settings.requireSoundCheck !== undefined) appState.requireSoundCheck = settings.requireSoundCheck !== '0';
      if (settings.releaseScore !== undefined) appState.releaseScore = settings.releaseScore;
      if (settings.showSectionBreakdown !== undefined) appState.showSectionBreakdown = settings.showSectionBreakdown !== '0';
      if (settings.scoringMode !== undefined) appState.scoringMode = settings.scoringMode;

      const originHint = document.getElementById('currentOriginHint');
      if (originHint && window.location && window.location.origin) {
        originHint.textContent = window.location.origin;
      }

      if (typeof initGoogleSignInButton === 'function') {
        initGoogleSignInButton();
      }

      try {
        localStorage.setItem('cbt_system_settings', JSON.stringify(appState.systemSettings));
      } catch(e){}
    }

    function populateSettingsForm(data) {
      if (!data) return;
      const setVal = (id, val, def) => {
        const el = document.getElementById(id);
        if (el) el.value = (val !== undefined && val !== null && val !== '') ? val : def;
      };
      setVal('settingScoringMode', data.scoringMode, 'toefl_itp');
      setVal('settingPassing', data.passingScoreDefault, 500);
      setVal('settingDurasi', data.durasiDefault, 115);
      setVal('settingSkalaMin', data.skalaMin, 310);
      setVal('settingSkalaMax', data.skalaMax, 677);
      setVal('settingCheatTolerance', data.cheatTolerance, '3');
      setVal('settingCheatAction', data.cheatAction, 'auto_submit');
      setVal('settingEnforceFullscreen', data.enforceFullscreen, '1');
      setVal('settingAudioMaxPlays', data.audioMaxPlays, '2');
      setVal('settingRequireSoundCheck', data.requireSoundCheck, '1');
      setVal('settingReleaseScore', data.releaseScore, 'instant');
      setVal('settingShowSectionBreakdown', data.showSectionBreakdown, '1');
      setVal('settingInstitutionName', data.institutionName, '');
      setVal('settingCertValidityDays', data.certValidityDays, 730);
      setVal('settingDirectorName', data.directorName, '');
      setVal('settingDirectorNIP', data.directorNIP, '');
      setVal('settingLoginBgUrl', data.loginBgUrl, DEFAULT_LOGIN_BG_URL);
      setVal('settingGoogleClientId', data.googleClientId, DEFAULT_GOOGLE_CLIENT_ID);
      setVal('settingGoogleAuthMode', data.googleAuthMode, 'google_direct');

      const originHint = document.getElementById('currentOriginHint');
      if (originHint && window.location && window.location.origin) {
        originHint.textContent = window.location.origin;
      }
    }

    function loadSystemSettings() {
      // Muat instan dari memori lokal terlebih dahulu
      try {
        const cached = localStorage.getItem('cbt_system_settings');
        if (cached) populateSettingsForm(JSON.parse(cached));
      } catch(e){}

      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          if (!res.success || !res.data) return;
          populateSettingsForm(res.data);
          applyLoadedSettings(res.data);
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .getSystemSettings();
    }

    function handleSaveSettings(e) {
      e.preventDefault();
      const skalaMin = Number(document.getElementById('settingSkalaMin').value);
      const skalaMax = Number(document.getElementById('settingSkalaMax').value);
      if (skalaMax <= skalaMin) { 
        showToast('Peringatan', 'Skala Nilai Maksimum harus lebih besar dari Skala Minimum.', 'warning'); 
        return; 
      }

      const settings = {
        scoringMode: document.getElementById('settingScoringMode').value,
        passingScoreDefault: document.getElementById('settingPassing').value,
        durasiDefault: document.getElementById('settingDurasi').value,
        skalaMin: skalaMin,
        skalaMax: skalaMax,
        cheatTolerance: document.getElementById('settingCheatTolerance').value,
        cheatAction: document.getElementById('settingCheatAction').value,
        enforceFullscreen: document.getElementById('settingEnforceFullscreen').value,
        audioMaxPlays: document.getElementById('settingAudioMaxPlays').value,
        requireSoundCheck: document.getElementById('settingRequireSoundCheck').value,
        releaseScore: document.getElementById('settingReleaseScore').value,
        showSectionBreakdown: document.getElementById('settingShowSectionBreakdown').value,
        institutionName: document.getElementById('settingInstitutionName').value.trim(),
        certValidityDays: document.getElementById('settingCertValidityDays').value,
        directorName: document.getElementById('settingDirectorName').value.trim(),
        directorNIP: document.getElementById('settingDirectorNIP').value.trim(),
        loginBgUrl: (document.getElementById('settingLoginBgUrl') ? document.getElementById('settingLoginBgUrl').value.trim() : '') || DEFAULT_LOGIN_BG_URL,
        googleClientId: document.getElementById('settingGoogleClientId') ? document.getElementById('settingGoogleClientId').value.trim() : '',
        googleAuthMode: document.getElementById('settingGoogleAuthMode') ? document.getElementById('settingGoogleAuthMode').value : 'google_direct'
      };

      // Terapkan langsung ke lingkungan aplikasi aktif
      applyLoadedSettings(settings);

      gasRun
        .withSuccessHandler(res => {
          showToast(res.success ? 'Berhasil Disimpan' : 'Gagal', res.message || 'Seluruh parameter pengaturan sistem institusi berhasil diperbarui.', res.success ? 'success' : 'danger');
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .saveSystemSettings(settings);
    }
    
    // ════════════════════════════════════════════════════════
    // DIAGNOSTIK SISTEM
    // ════════════════════════════════════════════════════════
    function triggerSeedDummyData() {
      if (!confirm('Muat 2 Paket Ujian Uji Coba (TOEFL Inggris 16 soal + 4 audio asli, dan TOAFL Arab 10 soal RTL) beserta 3 kode akses peserta uji coba (DEMO-EN01, DEMO-EN02, DEMO-AR01)?')) return;
      const box = document.getElementById('diagnosticsResult');
      if (box) box.innerHTML = `<div class="skeleton" style="height:64px;"></div>`;
      gasRun
        .withSuccessHandler(res => {
          if (!res || !res.success) {
            showToast('Gagal', (res && res.message) || 'Gagal memuat data uji coba.', 'danger');
            if (box) box.innerHTML = '';
            return;
          }
          showToast('Data Uji Coba Siap', res.message, 'success');
          if (box) {
            box.innerHTML = `
              <div style="background:var(--success-bg);color:var(--success-text);border-radius:var(--radius-input);padding:14px;font-size:13px;line-height:1.6;">
                <strong><i class="bi bi-check-circle-fill"></i> Paket Uji Coba Berhasil Dimuat!</strong><br>
                &bull; <strong>TOEFL ITP Inggris (16 Soal + 4 Audio Asli):</strong> gunakan kode akses <code>DEMO-EN01</code> atau <code>DEMO-EN02</code> di tab Peserta Ujian.<br>
                &bull; <strong>TOAFL Bahasa Arab RTL (10 Soal, Skala 0–100):</strong> gunakan kode akses <code>DEMO-AR01</code> di tab Peserta Ujian.
              </div>`;
          }
        })
        .withFailureHandler(err => {
          if (box) box.innerHTML = '';
          showToast('Error', err.message, 'danger');
        })
        .seedDummyDemoData();
    }

    function runDiagnostics() {
      const box = document.getElementById('diagnosticsResult');
      box.innerHTML = `<div class="skeleton" style="height:80px;"></div>`;
    
      gasRun
        .withSuccessHandler(res => {
          if (!res) {
            box.innerHTML = `<div style="background:var(--danger-bg);color:var(--danger-text);border-radius:var(--radius-input);padding:14px;font-size:13px;">
              <strong><i class="bi bi-wifi-off"></i> Tidak ada respons dari server API CBT.</strong><br>
              Server backend belum merespons permintaan. Pastikan koneksi internet aktif, project di Vercel dalam status Ready, dan database telah terhubung.
              Coba <strong>refresh halaman (Ctrl+Shift+R)</strong> untuk mencoba kembali.
            </div>`;
            return;
          }
          if (!res.success) {
            box.innerHTML = `<div style="background:var(--danger-bg);color:var(--danger-text);border-radius:var(--radius-input);padding:14px;font-size:13px;">Diagnostik gagal dijalankan: ${res.message}</div>`;
            return;
          }
          const d = res.data;
          const tableList = d.tables || d.sheets || [];
          const tableRows = tableList.map(s => `
            <tr>
              <td><code>${s.name}</code></td>
              <td>${s.exists ? '<span class="badge-pill badge-success"><span class="dot"></span>Tersedia</span>' : '<span class="badge-pill badge-danger"><span class="dot"></span>Belum Ada</span>'}</td>
              <td>${s.exists ? s.rowCount + ' baris data' : '-'}</td>
            </tr>`).join('');
    
          const ujianPreviewRows = (d.ujianPreview || []).map(u => `
            <tr>
              <td>${u.ID_Ujian || '<em style="color:var(--danger);">(kosong)</em>'}</td>
              <td>${u.Nama_Ujian || '<em style="color:var(--danger);">(kosong)</em>'}</td>
              <td><code>${u.ID_Dosen_Pembuat || '<span style="color:var(--danger);">(KOSONG!)</span>'}</code></td>
              <td>${u.Status || '<em style="color:var(--danger);">(kosong)</em>'}</td>
              <td style="font-size:11px;">${u.Tanggal_Buka || '-'}</td>
            </tr>`).join('');
    
          box.innerHTML = `
            <div style="background:${d.ok ? 'var(--success-bg)' : 'var(--warning-bg)'};color:${d.ok ? 'var(--success-text)' : 'var(--warning-text)'};border-radius:var(--radius-input);padding:14px;font-size:13px;margin-bottom:14px;">
              <strong><i class="bi ${d.ok ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}"></i> ${d.ok ? 'Sistem sehat — koneksi API & struktur tabel database PostgreSQL normal.' : 'Ditemukan masalah pada struktur tabel database.'}</strong>
            </div>
            <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:10px;">
              Mesin Database: <strong>${d.databaseType || 'PostgreSQL Relasional (Neon/Vercel)'}</strong><br>
              Status Koneksi: <span class="badge-pill badge-success" style="display:inline-flex;"><span class="dot"></span>Terhubung Aktif</span>
            </div>
            <div class="table-wrap"><table class="table-cbt">
              <thead><tr><th>Nama Tabel Relasional</th><th>Status Integritas</th><th>Total Baris Data</th></tr></thead>
              <tbody>${tableRows}</tbody>
            </table></div>
            ${d.errors.length ? `<div style="background:var(--danger-bg);color:var(--danger-text);border-radius:var(--radius-input);padding:12px;font-size:12.5px;margin-top:14px;"><strong>Detail Error:</strong><br>${d.errors.join('<br>')}</div>` : ''}
            ${ujianPreviewRows ? `
            <div style="margin-top:20px;font-weight:700;font-family:'Poppins';font-size:14px;">Data Tabel "Ujian" (Integritas Relasi Dosen & Ujian)</div>
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Menampilkan verifikasi relasi penugasan dosen pembuat paket ujian aktif.</div>
            <div class="table-wrap"><table class="table-cbt">
              <thead><tr><th>ID Ujian</th><th>Nama Ujian</th><th>ID Dosen Pembuat</th><th>Status</th><th>Tanggal Buka</th></tr></thead>
              <tbody>${ujianPreviewRows}</tbody>
            </table></div>` : ''}
          `;
        })
        .withFailureHandler(err => {
          box.innerHTML = `<div style="background:var(--danger-bg);color:var(--danger-text);border-radius:var(--radius-input);padding:14px;font-size:13px;">Gagal terhubung ke server: ${err.message}</div>`;
        })
        .runDiagnostics();
    }
    
    // ════════════════════════════════════════════════════════
    // ITEM ANALYSIS — statistik tingkat kesulitan per butir soal
    // ════════════════════════════════════════════════════════
    function openItemAnalysis(idUjian, namaUjian) {
      if (!idUjian) { showToast('Peringatan', 'Pilih ujian terlebih dahulu.', 'warning'); return; }
      document.getElementById('itemAnalysisExamName').textContent = namaUjian || idUjian;
      navigateTo('itemAnalysis');
      const tbody = document.getElementById('itemAnalysisTableBody');
      const summaryBox = document.getElementById('itemAnalysisSummary');
      tbody.innerHTML = `<tr><td colspan="9"><div class="skeleton" style="height:40px;"></div></td></tr>`;
      summaryBox.innerHTML = '';
    
      gasRun
        .withSuccessHandler(res => {
          if (!res) { tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state" style="color:var(--danger);">Tidak ada respons dari server.</div></td></tr>`; return; }
          if (!res.success) { tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state" style="color:var(--danger);">${res.message}</div></td></tr>`; return; }
    
          const d = res.data;
          if (!d.items.length) {
            tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><i class="bi bi-bar-chart"></i>Belum ada peserta yang menyelesaikan ujian ini, atau ujian belum memiliki soal.</div></td></tr>`;
            return;
          }
    
          const mudah = d.items.filter(i => i.tingkatKesulitan === 'Mudah').length;
          const sedang = d.items.filter(i => i.tingkatKesulitan === 'Sedang').length;
          const sulit = d.items.filter(i => i.tingkatKesulitan === 'Sulit').length;
          const dayaPembedaBaik = d.items.filter(i => (i.dayaPembedaVal || 0) >= 0.30).length;

          summaryBox.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;">
              ${statCard('bi-people', 'icon-bg-teal', d.totalPeserta, 'Total Peserta Dianalisis')}
              ${statCard('bi-emoji-smile', 'icon-bg-success', mudah, 'Soal Kategori Mudah')}
              ${statCard('bi-emoji-neutral', 'icon-bg-amber', sedang, 'Soal Kategori Sedang')}
              ${statCard('bi-emoji-frown', 'icon-bg-coral', sulit, 'Soal Kategori Sulit')}
              ${statCard('bi-check2-all', 'icon-bg-indigo', dayaPembedaBaik, 'Daya Pembeda Baik (D ≥ 0.30)')}
            </div>`;
    
          const difficultyBadge = { Mudah: 'badge-success', Sedang: 'badge-warning', Sulit: 'badge-danger' };
          tbody.innerHTML = d.items.map(it => {
            const dVal = it.dayaPembedaVal !== undefined ? it.dayaPembedaVal : 0;
            const dColor = dVal >= 0.40 ? 'var(--success)' : dVal >= 0.30 ? 'var(--primary)' : dVal >= 0.20 ? '#D97706' : 'var(--danger)';
            return `
            <tr>
              <td>${it.Nomor}</td>
              <td><span class="badge-pill badge-indigo">${it.Sesi}</span></td>
              <td style="max-width:320px;">${escapeHtml((it.Pertanyaan || '').substring(0, 80))}${(it.Pertanyaan || '').length > 80 ? '...' : ''}</td>
              <td><strong>${it.Jawaban_Benar}</strong></td>
              <td>${it.jumlahBenar}/${it.totalJawab}</td>
              <td><strong>${it.persentaseBenar}%</strong></td>
              <td><span class="badge-pill ${difficultyBadge[it.tingkatKesulitan]}"><span class="dot"></span>${it.tingkatKesulitan}</span></td>
              <td>
                <span style="font-weight:700;color:${dColor};">${dVal}</span>
                <div style="font-size:10.5px;color:var(--text-muted);">${it.dayaPembedaKategori || '-'}</div>
              </td>
              <td style="font-size:11.5px;">A:${it.distribusi.A} · B:${it.distribusi.B} · C:${it.distribusi.C} · D:${it.distribusi.D} · Kosong:${it.distribusi.Kosong}</td>
            </tr>`;
          }).join('');
        })
        .withFailureHandler(err => { tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state" style="color:var(--danger);">${err.message}</div></td></tr>`; })
        .getItemAnalysis(idUjian);
    }
    
    // ════════════════════════════════════════════════════════
    // BANK SOAL TERPUSAT
    // ════════════════════════════════════════════════════════
    function initBankSoalPage() {
      gasRun.withSuccessHandler(res => {
        if (!res || !res.success) return;
        const options = '<option value="">Semua Topik</option>' + res.data.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
        document.getElementById('bankFilterTopik').innerHTML = options;
      }).getBankSoalTopics();
      loadBankSoalTable();
    }
    
    function loadBankSoalTable() {
      const filters = {
        sesi: document.getElementById('bankFilterSesi').value,
        topik: document.getElementById('bankFilterTopik').value,
        level: document.getElementById('bankFilterLevel').value
      };
      const tbody = document.getElementById('bankSoalTableBody');
      tbody.innerHTML = `<tr><td colspan="6"><div class="skeleton" style="height:40px;"></div></td></tr>`;
    
      gasRun
        .withSuccessHandler(res => {
          if (!res) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">Tidak ada respons dari server.</div></td></tr>`; return; }
          if (!res.success) { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">${escapeHtml(res.message)}</div></td></tr>`; return; }
          window._bankSoalCache = res.data;
          const levelBadge = { Mudah: 'badge-success', Sedang: 'badge-warning', Sulit: 'badge-danger' };
          tbody.innerHTML = res.data.length ? res.data.map(b => `
            <tr>
              <td><span class="badge-pill badge-indigo">${escapeHtml(b.Sesi)}</span></td>
              <td>${escapeHtml(b.Topik || 'Umum')}</td>
              <td><span class="badge-pill ${levelBadge[b.Level_Kesulitan] || 'badge-neutral'}"><span class="dot"></span>${escapeHtml(b.Level_Kesulitan || 'Sedang')}</span></td>
              <td style="max-width:340px;">${escapeHtml((b.Pertanyaan || '').substring(0, 80))}${(b.Pertanyaan || '').length > 80 ? '...' : ''}</td>
              <td><strong>${escapeHtml(b.Jawaban_Benar)}</strong></td>
              <td>
                <button class="btn-icon-sm" title="Edit" onclick="openBankSoalFormModal('${escapeJsStr(b.ID_Bank)}')"><i class="bi bi-pencil"></i></button>
                <button class="btn-icon-sm" title="Hapus" onclick="deleteBankSoalRow('${escapeJsStr(b.ID_Bank)}')"><i class="bi bi-trash" style="color:var(--danger);"></i></button>
              </td>
            </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-collection"></i>Belum ada soal di Bank Soal. Tambah manual atau import CSV.</div></td></tr>`;
        })
        .withFailureHandler(err => { tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state" style="color:var(--danger);">${err.message}</div></td></tr>`; })
        .getBankSoalList(filters);
    }
    
    function toggleBankAudioFieldVisibility() {
      document.getElementById('bfAudioWrap').style.display = document.getElementById('bfSesi').value === 'Listening' ? '' : 'none';
    }
    
    function openBankSoalFormModal(idBank) {
      document.getElementById('bfAudioUploadStatus').textContent = '';
      if (idBank) {
        const b = (window._bankSoalCache || []).find(x => x.ID_Bank === idBank);
        if (!b) return;
        document.getElementById('bankSoalFormTitle').innerHTML = '<i class="bi bi-pencil-square"></i> Edit Soal Bank';
        document.getElementById('bfIdBank').value = b.ID_Bank;
        document.getElementById('bfSesi').value = ['Listening','Structure','Reading'].includes(b.Sesi) ? b.Sesi : 'Listening';
        document.getElementById('bfLevel').value = b.Level_Kesulitan || 'Sedang';
        document.getElementById('bfTopik').value = b.Topik || '';
        document.getElementById('bfPoin').value = b.Poin || 1;
        document.getElementById('bfPertanyaan').value = b.Pertanyaan || '';
        document.getElementById('bfPassage').value = b.Passage_Teks || '';
        document.getElementById('bfLinkAudio').value = b.Link_Audio || '';
        document.getElementById('bfPilihanA').value = b.Pilihan_A || '';
        document.getElementById('bfPilihanB').value = b.Pilihan_B || '';
        document.getElementById('bfPilihanC').value = b.Pilihan_C || '';
        document.getElementById('bfPilihanD').value = b.Pilihan_D || '';
        document.getElementById('bfJawabanBenar').value = b.Jawaban_Benar || 'A';
      } else {
        document.getElementById('bankSoalFormTitle').innerHTML = '<i class="bi bi-plus-circle"></i> Tambah ke Bank Soal';
        document.getElementById('bfIdBank').value = '';
        document.getElementById('bfSesi').value = 'Listening';
        document.getElementById('bfLevel').value = 'Sedang';
        document.getElementById('bfPoin').value = 1;
        ['bfTopik','bfPertanyaan','bfPassage','bfLinkAudio','bfPilihanA','bfPilihanB','bfPilihanC','bfPilihanD'].forEach(id => document.getElementById(id).value = '');
        document.getElementById('bfJawabanBenar').value = 'A';
      }
      toggleBankAudioFieldVisibility();
      openModal('modalBankSoalForm');
    }
    
    function handleBfAudioSelected(event) {
      const file = event.target.files[0];
      if (!validateAudioFileBeforeUpload(file)) { event.target.value = ''; return; }
      const statusEl = document.getElementById('bfAudioUploadStatus');
      statusEl.textContent = 'Mengupload audio...';
      fileToBase64(file).then(base64 => {
        gasRun
          .withSuccessHandler(res => {
            if (!res) { statusEl.textContent = ''; showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
            if (!res.success) { statusEl.textContent = ''; showToast('Gagal', res.message, 'danger'); return; }
            document.getElementById('bfLinkAudio').value = res.data.fileUrl;
            statusEl.textContent = '✅ Audio berhasil diupload & link terisi otomatis.';
          })
          .withFailureHandler(err => { statusEl.textContent = ''; showToast('Error', err.message, 'danger'); })
          .uploadAudioToDrive(base64, file.name, file.type || 'audio/mpeg');
      }).catch(() => showToast('Error', 'Gagal membaca file audio.', 'danger'));
    }
    
    function submitBankSoalForm() {
      const idBank = document.getElementById('bfIdBank').value;
      const soalObj = {
        ID_Bank: idBank || undefined,
        Sesi: document.getElementById('bfSesi').value,
        Topik: document.getElementById('bfTopik').value.trim() || 'Umum',
        Level_Kesulitan: document.getElementById('bfLevel').value,
        Pertanyaan: document.getElementById('bfPertanyaan').value.trim(),
        Passage_Teks: document.getElementById('bfPassage').value.trim(),
        Link_Audio: document.getElementById('bfLinkAudio').value.trim(),
        Pilihan_A: document.getElementById('bfPilihanA').value.trim(),
        Pilihan_B: document.getElementById('bfPilihanB').value.trim(),
        Pilihan_C: document.getElementById('bfPilihanC').value.trim(),
        Pilihan_D: document.getElementById('bfPilihanD').value.trim(),
        Jawaban_Benar: document.getElementById('bfJawabanBenar').value,
        Poin: Number(document.getElementById('bfPoin').value) || 1
      };
      if (!soalObj.Pertanyaan || !soalObj.Pilihan_A || !soalObj.Pilihan_B) {
        showToast('Peringatan', 'Pertanyaan, Pilihan A, dan Pilihan B wajib diisi.', 'warning');
        return;
      }
      const idOwner = appState.staff.role === 'admin' ? 'ADMIN' : appState.staff.ID_Dosen;
      const handler = res => {
        if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
        if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
        showToast('Berhasil', res.message, 'success');
        closeModal('modalBankSoalForm');
        initBankSoalPage();
      };
      if (idBank) {
        gasRun.withSuccessHandler(handler).withFailureHandler(err => showToast('Error', err.message, 'danger')).updateBankSoal(soalObj);
      } else {
        gasRun.withSuccessHandler(handler).withFailureHandler(err => showToast('Error', err.message, 'danger')).addBankSoal(soalObj, idOwner);
      }
    }
    
    function deleteBankSoalRow(idBank) {
      if (!confirm('Hapus butir soal ini dari Bank Soal Terpusat? Tindakan ini tidak dapat dibatalkan.')) return;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          showToast(res.success ? 'Berhasil' : 'Gagal', res.message, res.success ? 'success' : 'danger');
          loadBankSoalTable();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .deleteBankSoal(idBank);
    }
    
    function downloadBankCsvTemplate() {
      const headers = 'Sesi,Topik,Level_Kesulitan,Pertanyaan,Passage_Teks,Link_Audio,Pilihan_A,Pilihan_B,Pilihan_C,Pilihan_D,Jawaban_Benar,Poin';
      const example = 'Structure,Tenses,Sedang,"She ___ to school every day.","","","goes","go","going","gone",A,1';
      const blob = new Blob([headers + '\n' + example], { type: 'text/csv' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'template_bank_soal.csv';
      link.click();
    }
    
    function openImportBankCsvModal() {
      document.getElementById('bankCsvFileName').textContent = '';
      document.getElementById('bankCsvValidationResult').innerHTML = '';
      openModal('modalImportBankCsv');
    }
    
    let selectedBankCsvFile = null;
    function handleBankCsvSelected(event) {
      selectedBankCsvFile = event.target.files[0];
      if (selectedBankCsvFile) document.getElementById('bankCsvFileName').textContent = '📄 ' + selectedBankCsvFile.name;
    }
    
    let parsedBankCsvQuestions = [];
    function validateAndPreviewBankCsv() {
      if (!selectedBankCsvFile) { showToast('Peringatan', 'Pilih file CSV terlebih dahulu.', 'warning'); return; }
      Papa.parse(selectedBankCsvFile, {
        header: true, skipEmptyLines: true, encoding: 'UTF-8',
        complete: function(results) {
          parsedBankCsvQuestions = results.data;
          const errors = [];
          results.data.forEach((row, i) => {
            if (!row.Sesi || !row.Pertanyaan || !row.Jawaban_Benar) errors.push({ row: i + 1, msg: 'Kolom wajib kosong.' });
            else if (!['A','B','C','D'].includes(String(row.Jawaban_Benar).toUpperCase())) errors.push({ row: i + 1, msg: 'Jawaban_Benar harus A/B/C/D.' });
          });
          const validCount = results.data.length - errors.length;
          document.getElementById('bankCsvValidationResult').innerHTML = `
            <div style="display:flex;gap:12px;margin-bottom:12px;">
              <span class="badge-pill badge-success"><span class="dot"></span>${validCount} Baris Valid</span>
              ${errors.length ? `<span class="badge-pill badge-danger"><span class="dot"></span>${errors.length} Baris Bermasalah</span>` : ''}
            </div>
            <div style="text-align:right;">
              <button class="btn-cbt btn-cbt-primary" ${errors.length ? 'disabled' : ''} onclick="confirmImportBankCsv()"><i class="bi bi-upload"></i> Konfirmasi Impor (${validCount} Butir)</button>
            </div>`;
        }
      });
    }
    
    function confirmImportBankCsv() {
      const idOwner = appState.staff.role === 'admin' ? 'ADMIN' : appState.staff.ID_Dosen;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', `${res.data.success} soal berhasil ditambahkan ke Bank Soal.`, 'success');
          closeModal('modalImportBankCsv');
          initBankSoalPage();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .importBankSoalBatch(parsedBankCsvQuestions, idOwner);
    }
    
    // ════════════════════════════════════════════════════════
    // TARIK SOAL DARI BANK SOAL KE UJIAN (Manual / Acak)
    // ════════════════════════════════════════════════════════
    function openPullFromBankModal() {
      if (!window._manageQuestionsExamId) { showToast('Peringatan', 'Buka halaman Kelola Soal untuk ujian tertentu terlebih dahulu.', 'warning'); return; }
      switchPullTab('random');
      gasRun.withSuccessHandler(res => {
        if (!res || !res.success) return;
        document.getElementById('prTopik').innerHTML = '<option value="">Semua Topik</option>' + res.data.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
      }).getBankSoalTopics();
      openModal('modalPullFromBank');
    }
    
    function switchPullTab(tab) {
      document.getElementById('pullTabRandom').classList.toggle('active', tab === 'random');
      document.getElementById('pullTabManual').classList.toggle('active', tab === 'manual');
      document.getElementById('pullRandomPanel').style.display = tab === 'random' ? '' : 'none';
      document.getElementById('pullManualPanel').style.display = tab === 'manual' ? '' : 'none';
      window._pullActiveTab = tab;
      if (tab === 'manual') loadManualBankPicker();
    }
    
    function loadManualBankPicker() {
      const sesi = document.getElementById('pmSesiFilter').value;
      const listEl = document.getElementById('manualBankPickerList');
      listEl.innerHTML = `<div class="skeleton" style="height:40px;"></div>`;
      gasRun
        .withSuccessHandler(res => {
          if (!res || !res.success) { listEl.innerHTML = `<div class="empty-state" style="color:var(--danger);">Gagal memuat Bank Soal.</div>`; return; }
          window._pullManualCache = res.data;
          listEl.innerHTML = res.data.length ? res.data.map(b => `
            <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border-bottom:1px solid var(--border-color);cursor:pointer;">
              <input type="checkbox" class="pull-manual-checkbox" value="${escapeHtml(b.ID_Bank)}" style="margin-top:3px;">
              <div>
                <span class="badge-pill badge-indigo" style="margin-right:6px;">${escapeHtml(b.Sesi)}</span>
                <span style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(b.Topik || 'Umum')} · ${escapeHtml(b.Level_Kesulitan || 'Sedang')}</span>
                <div style="font-size:13px;margin-top:4px;">${escapeHtml((b.Pertanyaan || '').substring(0, 100))}</div>
              </div>
            </label>`).join('') : `<div class="empty-state">Tidak ada soal di Bank Soal untuk filter ini.</div>`;
        })
        .withFailureHandler(err => { listEl.innerHTML = `<div class="empty-state" style="color:var(--danger);">${err.message}</div>`; })
        .getBankSoalList(sesi ? { sesi } : {});
    }
    
    function submitPullFromBank() {
      const idUjian = window._manageQuestionsExamId;
      if (window._pullActiveTab === 'manual') {
        const checked = Array.from(document.querySelectorAll('.pull-manual-checkbox:checked')).map(c => c.value);
        if (!checked.length) { showToast('Peringatan', 'Pilih minimal satu soal.', 'warning'); return; }
        gasRun
          .withSuccessHandler(res => {
            if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
            if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
            showToast('Berhasil', res.message, 'success');
            closeModal('modalPullFromBank');
            loadManageQuestionsTable(idUjian);
          })
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .pullFromBankToExam(idUjian, checked);
      } else {
        const criteria = {
          sesi: document.getElementById('prSesi').value,
          topik: document.getElementById('prTopik').value,
          level: document.getElementById('prLevel').value,
          jumlah: Number(document.getElementById('prJumlah').value) || 0
        };
        if (criteria.jumlah <= 0) { showToast('Peringatan', 'Jumlah soal harus lebih dari 0.', 'warning'); return; }
        gasRun
          .withSuccessHandler(res => {
            if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
            if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
            showToast('Berhasil', res.message, 'success');
            closeModal('modalPullFromBank');
            loadManageQuestionsTable(idUjian);
          })
          .withFailureHandler(err => showToast('Error', err.message, 'danger'))
          .pullRandomFromBank(idUjian, criteria);
      }
    }
    
    // ════════════════════════════════════════════════════════
    // PERBANDINGAN PERFORMA ANTAR ROMBEL
    // ════════════════════════════════════════════════════════
    function initRombelComparisonPage() {
      gasRun.withSuccessHandler(res => {
        if (!res || !res.success) return;
        document.getElementById('rombelExamFilter').innerHTML = '<option value="">Semua Ujian</option>' +
          res.data.map(u => `<option value="${escapeHtml(u.ID_Ujian)}">${escapeHtml(u.Nama_Ujian)}</option>`).join('');
      }).getAllExamsAdmin();
      loadRombelComparison();
    }

    function loadRombelComparison() {
      const idUjian = document.getElementById('rombelExamFilter').value;
      const tbody = document.getElementById('rombelComparisonTableBody');
      const statContainer = document.getElementById('rombelStatCards');
      const badgeCount = document.getElementById('rombelCountBadge');
      const infoLabel = document.getElementById('rombelFilterInfo');

      tbody.innerHTML = '<tr><td colspan="7"><div class="skeleton" style="height:48px;"></div></td></tr>';

      gasRun
        .withSuccessHandler(res => {
          if (!res) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state" style="color:var(--danger);">Tidak ada respons dari server.</div></td></tr>';
            return;
          }
          if (!res.success) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state" style="color:var(--danger);">' + escapeHtml(res.message) + '</div></td></tr>';
            return;
          }

          const rawData = res.data || [];
          if (!rawData.length) {
            tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state" style="padding:32px 0;"><i class="bi bi-bar-chart"></i>Belum ada data hasil ujian untuk rombel yang dipilih.</div></td></tr>';
            if (statContainer) statContainer.innerHTML = '';
            if (badgeCount) badgeCount.textContent = '0 Rombel';
            renderRombelDualCharts([], [], []);
            return;
          }

          // Urutkan data berdasarkan Rata-rata Skor tertinggi (Leaderboard Ranking)
          const data = rawData.slice().sort((a, b) => (Number(b.rataRata) || 0) - (Number(a.rataRata) || 0));

          // Hitung Metrik Ringkasan (KPI Cards)
          const totalRombel = data.length;
          const totalPesertaAll = data.reduce((acc, r) => acc + (Number(r.totalPeserta) || 0), 0);
          const topBatch = data[0];
          const totalWeightScore = data.reduce((acc, r) => acc + ((Number(r.rataRata) || 0) * (Number(r.totalPeserta) || 0)), 0);
          const avgOverall = totalPesertaAll > 0 ? Math.round(totalWeightScore / totalPesertaAll) : 0;

          if (badgeCount) {
            badgeCount.innerHTML = '<i class="bi bi-collection"></i> ' + totalRombel + ' Rombel Teranalisis';
          }
          if (infoLabel) {
            infoLabel.textContent = idUjian ? 'Menampilkan data untuk ujian terpilih' : 'Menampilkan metrik agregasi seluruh rombel';
          }

          if (statContainer) {
            statContainer.innerHTML =
              statCard('bi-collection-fill', 'icon-bg-teal', totalRombel, 'Total Rombel', '<i class="bi bi-layers"></i> Kelompok batch aktif') +
              statCard('bi-people-fill', 'icon-bg-indigo', totalPesertaAll, 'Total Peserta', '<i class="bi bi-person-check"></i> Peserta selesai ujian') +
              statCard('bi-trophy-fill', 'icon-bg-amber', topBatch ? escapeHtml(topBatch.rombel) : '-', 'Batch Terbaik (#1)', '<i class="bi bi-award"></i> Skor: ' + (topBatch ? topBatch.rataRata : 0)) +
              statCard('bi-graph-up-arrow', 'icon-bg-coral', avgOverall, 'Rata-rata Keseluruhan', '<i class="bi bi-speedometer2"></i> Skala TOEFL Institusi');
          }

          // Render Tabel Leaderboard Rombel
          tbody.innerHTML = data.map((r, idx) => {
            let rankBadge = '<span class="badge-rank rank-normal">' + (idx + 1) + '</span>';
            if (idx === 0) rankBadge = '<span class="badge-rank rank-gold" title="Peringkat 1">🥇 1</span>';
            else if (idx === 1) rankBadge = '<span class="badge-rank rank-silver" title="Peringkat 2">🥈 2</span>';
            else if (idx === 2) rankBadge = '<span class="badge-rank rank-bronze" title="Peringkat 3">🥉 3</span>';

            const passingPct = Number(r.tingkatKelulusan) || 0;
            const barColor = passingPct >= 75 ? '#10B981' : (passingPct >= 50 ? '#0D9488' : '#F59E0B');

            return `
              <tr>
                <td style="text-align:center;">${rankBadge}</td>
                <td>
                  <div style="font-weight:700;color:var(--text-heading);font-size:13.5px;">${escapeHtml(r.rombel)}</div>
                </td>
                <td style="text-align:center;">
                  <span class="badge-pill badge-neutral" style="font-size:12px;"><i class="bi bi-person"></i> ${r.totalPeserta}</span>
                </td>
                <td style="text-align:center;">
                  <span style="font-family:'Poppins',sans-serif;font-weight:700;font-size:14px;color:var(--primary);">${r.rataRata}</span>
                </td>
                <td style="text-align:center;">
                  <span style="font-size:12.5px;color:var(--text-muted);font-weight:500;">${r.terendah} — ${r.tertinggi}</span>
                </td>
                <td style="text-align:center;">
                  <span class="badge-pill badge-success" style="font-size:11px;" title="Jumlah Lulus"><i class="bi bi-check-circle"></i> ${r.lulus} Lulus</span>
                  <span class="badge-pill badge-danger" style="font-size:11px;margin-left:4px;" title="Jumlah Tidak Lulus"><i class="bi bi-x-circle"></i> ${r.tidakLulus}</span>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <div style="flex:1;background:var(--border-color);border-radius:999px;height:8px;overflow:hidden;">
                      <div style="width:${Math.min(passingPct, 100)}%;background:${barColor};height:100%;border-radius:999px;transition:width .4s ease;"></div>
                    </div>
                    <span style="font-size:12px;font-weight:700;color:var(--text-heading);width:45px;text-align:right;">${passingPct}%</span>
                  </div>
                </td>
              </tr>`;
          }).join('');

          // Render Dual Charts: Skor & Kelulusan
          renderRombelDualCharts(data.map(r => r.rombel), data.map(r => Number(r.rataRata) || 0), data.map(r => Number(r.tingkatKelulusan) || 0));
        })
        .withFailureHandler(err => {
          tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state" style="color:var(--danger);">' + escapeHtml(err.message) + '</div></td></tr>';
        })
        .getRombelComparison(idUjian || null);
    }

    function renderRombelDualCharts(labels, scores, passingRates) {
      const tc = getChartThemeColors();
      // 1. Chart Rata-rata Skor per Rombel
      const ctxSkor = document.getElementById('chartRombelComparison');
      if (ctxSkor) {
        if (appState.chartInstances.rombel) appState.chartInstances.rombel.destroy();
        
        const palette = ['#0D9488', '#2563EB', '#F59E0B', '#7C3AED', '#EC4899', '#10B981', '#06B6D4'];
        const barColors = labels.map((_, i) => palette[i % palette.length]);

        appState.chartInstances.rombel = new Chart(ctxSkor, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Rata-rata Skor',
              data: scores,
              backgroundColor: barColors,
              borderRadius: 6,
              borderSkipped: false,
              maxBarThickness: 32
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                titleFont: { family: 'Poppins', size: 12, weight: '600' },
                bodyFont: { family: 'Inter', size: 11.5 },
                padding: 9,
                cornerRadius: 7,
                callbacks: {
                  label: ctx => ' Rata-rata: ' + ctx.raw + ' (Skala TOEFL)'
                }
              }
            },
            scales: {
              x: {
                grid: { display: false },
                ticks: { color: tc.tickPrimary, font: { family: 'Inter', size: 11, weight: '600' } }
              },
              y: {
                beginAtZero: true,
                grid: { color: tc.gridColor },
                ticks: { color: tc.tickSecondary, font: { family: 'Inter', size: 11 } }
              }
            }
          }
        });
      }

      // 2. Chart Tingkat Kelulusan per Rombel (Horizontal Bar Chart)
      const ctxLulus = document.getElementById('chartRombelPassingRate');
      if (ctxLulus) {
        if (appState.chartInstances.rombelLulus) appState.chartInstances.rombelLulus.destroy();

        appState.chartInstances.rombelLulus = new Chart(ctxLulus, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label: 'Kelulusan (%)',
              data: passingRates,
              backgroundColor: passingRates.map(p => p >= 75 ? '#10B981' : (p >= 50 ? '#0D9488' : '#F59E0B')),
              borderRadius: 6,
              borderSkipped: false,
              maxBarThickness: 24
            }]
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                titleFont: { family: 'Poppins', size: 12, weight: '600' },
                bodyFont: { family: 'Inter', size: 11.5 },
                padding: 9,
                cornerRadius: 7,
                callbacks: {
                  label: ctx => ' Kelulusan: ' + ctx.raw + '%'
                }
              }
            },
            scales: {
              x: {
                min: 0,
                max: 100,
                grid: { color: tc.gridColor },
                ticks: {
                  callback: val => val + '%',
                  color: tc.tickSecondary,
                  font: { family: 'Inter', size: 10.5 }
                }
              },
              y: {
                grid: { display: false },
                ticks: { color: tc.tickPrimary, font: { family: 'Inter', size: 11, weight: '600' } }
              }
            }
          }
        });
      }
    }


    // ════════════════════════════════════════════════════════
    // IMPORT PESERTA MASSAL VIA CSV
    // ════════════════════════════════════════════════════════
    function openImportParticipantsModal() {
      document.getElementById('pesertaCsvFileName').textContent = '';
      document.getElementById('pesertaCsvValidationResult').innerHTML = '';
      gasRun.withSuccessHandler(res => {
        if (!res || !res.success) return;
        document.getElementById('importPesertaExamSelect').innerHTML = res.data.map(u => `<option value="${escapeHtml(u.ID_Ujian)}">${escapeHtml(u.Nama_Ujian)}</option>`).join('');
      }).getAllExamsAdmin();
      openModal('modalImportParticipants');
    }
    
    function downloadPesertaCsvTemplate() {
      const headers = 'Nama,Kontak,Rombel,Kode_Akses';
      const example = 'Budi Santoso,budi@mail.com,Rombel A,';
      const blob = new Blob([headers + '\n' + example], { type: 'text/csv' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'template_import_peserta.csv';
      link.click();
    }
    
    let selectedPesertaCsvFile = null;
    function handlePesertaCsvSelected(event) {
      selectedPesertaCsvFile = event.target.files[0];
      if (selectedPesertaCsvFile) document.getElementById('pesertaCsvFileName').textContent = '📄 ' + selectedPesertaCsvFile.name;
    }
    
    let parsedPesertaCsv = [];
    function validateAndPreviewPesertaCsv() {
      if (!selectedPesertaCsvFile) { showToast('Peringatan', 'Pilih file CSV terlebih dahulu.', 'warning'); return; }
      Papa.parse(selectedPesertaCsvFile, {
        header: true, skipEmptyLines: true, encoding: 'UTF-8',
        complete: function(results) {
          parsedPesertaCsv = results.data;
          const errors = [];
          results.data.forEach((row, i) => { if (!row.Nama || !row.Nama.trim()) errors.push({ row: i + 1, msg: 'Kolom Nama wajib diisi.' }); });
          const validCount = results.data.length - errors.length;
          document.getElementById('pesertaCsvValidationResult').innerHTML = `
            <div style="display:flex;gap:12px;margin-bottom:12px;">
              <span class="badge-pill badge-success"><span class="dot"></span>${validCount} Baris Valid</span>
              ${errors.length ? `<span class="badge-pill badge-danger"><span class="dot"></span>${errors.length} Baris Bermasalah</span>` : ''}
            </div>
            <div style="text-align:right;">
              <button class="btn-cbt btn-cbt-primary" ${errors.length ? 'disabled' : ''} onclick="confirmImportPesertaCsv()"><i class="bi bi-upload"></i> Konfirmasi Impor (${validCount} Peserta)</button>
            </div>`;
        }
      });
    }
    
    function confirmImportPesertaCsv() {
      const idUjian = document.getElementById('importPesertaExamSelect').value;
      gasRun
        .withSuccessHandler(res => {
          if (!res) { showToast('Koneksi Terputus', 'Tidak ada respons dari server.', 'danger'); return; }
          if (!res.success) { showToast('Gagal', res.message, 'danger'); return; }
          showToast('Berhasil', `${res.data.success} peserta berhasil diimpor.`, 'success');
          closeModal('modalImportParticipants');
          loadParticipants();
        })
        .withFailureHandler(err => showToast('Error', err.message, 'danger'))
        .importParticipantsBatch(idUjian, parsedPesertaCsv, 'LANG');
    }
