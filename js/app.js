/**
 * RDM CyberCloud Kabupaten Cianjur — Main Application Controller
 */
(function () {
  'use strict';

  var Config = window.RDMConfig;
  var dataService = window.RDMDataService.dataService;
  var authService = window.RDMDataService.authService;
  var UI = window.RDMUI;

  var state = {
    madrasah: [],
    activeView: 'home', // 'home' | 'panduan' | 'tentang' | 'admin'
    publicSearch: '',
    publicJenjang: 'Semua',
    publicKecamatan: 'Semua',
    viewMode: localStorage.getItem(Config.STORAGE_KEYS.VIEW_MODE) || 'grid',
    adminSearch: '',
    adminJenjang: 'Semua',
    adminStatus: 'Semua',
    session: authService.getSession(),
    deleteTargetId: null,
  };

  /* =========================================================
     DOM Cache Helpers
  ========================================================= */
  function $(id) {
    return document.getElementById(id);
  }

  /* =========================================================
     Initialization
  ========================================================= */
  async function init() {
    populateFormKecamatanOptions();
    bindGlobalEvents();
    bindPublicEvents();
    bindAuthEvents();
    bindAdminEvents();

    updateHeaderAuth();
    syncViewSwitcherUI();

    authService.onAuthStateChanged(function (session) {
      state.session = session;
      updateHeaderAuth();
      if (state.activeView === 'admin') {
        if (!session) {
          setActiveView('home');
        } else {
          updateAdminStats();
          renderAdminTable();
        }
      }
    });

    await loadData();
    UI.refreshIcons();
  }

  async function loadData() {
    try {
      state.madrasah = await dataService.getAll();
    } catch (err) {
      console.error('Gagal memuat data Firestore:', err);
      state.madrasah = [];
      UI.showToast(err.message || 'Gagal memuat data dari Firestore.', 'error');
    }
    updatePublicStats();
    populatePublicKecamatanFilter();
    renderPublicList();
    if (state.session) {
      updateAdminStats();
      renderAdminTable();
    }
  }

  /* =========================================================
     Navigation & View Management
  ========================================================= */
  function setActiveView(viewName) {
    if (viewName === 'admin' && !state.session) {
      openModal('loginModal');
      return;
    }

    state.activeView = viewName;

    var views = {
      home: $('viewHome'),
      panduan: $('viewPanduan'),
      tentang: $('viewTentang'),
      admin: $('viewAdmin'),
    };

    Object.keys(views).forEach(function (key) {
      if (!views[key]) return;
      if (key === viewName) {
        views[key].classList.remove('hidden');
      } else {
        views[key].classList.add('hidden');
      }
    });

    // Update active nav link styles
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      if (btn.getAttribute('data-nav') === viewName) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Close mobile menu
    var mobileNav = $('mobileNav');
    if (mobileNav) mobileNav.classList.add('hidden');

    if (viewName === 'admin' && state.session) {
      updateAdminStats();
      renderAdminTable();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    UI.refreshIcons();
  }

  function updateHeaderAuth() {
    var area = $('headerAuthArea');
    if (!area) return;

    if (state.session) {
      area.innerHTML =
        '<div class="flex items-center gap-2">' +
          '<button id="goAdminPanelBtn" type="button" class="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold shadow-sm transition-all">' +
            '<i data-lucide="layout-dashboard" class="w-4 h-4"></i>' +
            '<span class="hidden sm:inline">Panel Admin</span>' +
            '<span class="sm:hidden">Panel</span>' +
          '</button>' +
        '</div>';

      var btn = $('goAdminPanelBtn');
      if (btn) {
        btn.addEventListener('click', function () {
          setActiveView('admin');
        });
      }
    } else {
      area.innerHTML =
        '<button id="openLoginBtn" type="button" class="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-4 rounded-xl border border-emerald-800/15 dark:border-emerald-500/30 bg-emerald-900 dark:bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-800 dark:hover:bg-emerald-500 shadow-sm hover:shadow-soft transition-all">' +
          '<i data-lucide="shield-check" class="w-4 h-4"></i>' +
          '<span class="hidden sm:inline">Login Admin</span>' +
          '<span class="sm:hidden">Admin</span>' +
        '</button>';

      var loginBtn = $('openLoginBtn');
      if (loginBtn) {
        loginBtn.addEventListener('click', function () {
          openModal('loginModal');
        });
      }
    }

    UI.refreshIcons();
  }

  /* =========================================================
     Modal & Drawer Helpers
  ========================================================= */
  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    if (id === 'loginModal') {
      var err = $('loginError');
      if (err) err.classList.add('hidden');
      setTimeout(function () {
        var userInput = $('loginUsername');
        if (userInput) userInput.focus();
      }, 60);
    }

    UI.refreshIcons();
  }

  function closeModal(id) {
    var el = $(id);
    if (!el) return;
    el.classList.add('hidden');
    var anyOpen = document.querySelector('.modal-backdrop:not(.hidden), .drawer-backdrop:not(.hidden)');
    if (!anyOpen) {
      document.body.style.overflow = '';
    }
  }

  /* =========================================================
     Public Stats & Filter Options
  ========================================================= */
  function updatePublicStats() {
    var list = state.madrasah;
    var total = list.length;
    var aktif = list.filter(function (m) { return m.status === 'Aktif'; }).length;
    var ra = list.filter(function (m) { return m.jenjang === 'RA'; }).length;
    var mi = list.filter(function (m) { return m.jenjang === 'MI'; }).length;
    var mts = list.filter(function (m) { return m.jenjang === 'MTs'; }).length;
    var ma = list.filter(function (m) { return m.jenjang === 'MA'; }).length;

    var kecSet = new Set();
    list.forEach(function (m) {
      if (m.kecamatan) kecSet.add(m.kecamatan);
    });

    $('statTotal').textContent = total;
    $('statAktifCount').textContent = aktif;
    $('statKecamatan').textContent = kecSet.size;
    $('statRAMI').textContent = ra + mi;
    $('statRAMIBreakdown').textContent = ra + ' RA • ' + mi + ' MI';
    $('statMTsMA').textContent = mts + ma;
    $('statMTsMABreakdown').textContent = mts + ' MTs • ' + ma + ' MA';

    // Update pill counts
    var pillMap = {
      Semua: total,
      RA: ra,
      MI: mi,
      MTs: mts,
      MA: ma,
    };
    Object.keys(pillMap).forEach(function (key) {
      var badge = document.querySelector('[data-count-jenjang="' + key + '"]');
      if (badge) badge.textContent = pillMap[key];
    });
  }

  function populatePublicKecamatanFilter() {
    var select = $('kecamatanFilter');
    if (!select) return;

    var current = state.publicKecamatan;
    var kecSet = new Set();
    state.madrasah.forEach(function (m) {
      if (m.kecamatan) kecSet.add(m.kecamatan);
    });
    var sorted = Array.from(kecSet).sort(function (a, b) {
      return a.localeCompare(b, 'id');
    });

    var optionsHtml = '<option value="Semua">Semua Kecamatan (' + sorted.length + ')</option>';
    sorted.forEach(function (kec) {
      var selected = kec === current ? ' selected' : '';
      optionsHtml += '<option value="' + UI.escapeHtml(kec) + '"' + selected + '>' + UI.escapeHtml(kec) + '</option>';
    });
    select.innerHTML = optionsHtml;

    if (current !== 'Semua' && !kecSet.has(current)) {
      state.publicKecamatan = 'Semua';
      select.value = 'Semua';
    }
  }

  function populateFormKecamatanOptions() {
    var select = $('fieldKecamatan');
    if (!select) return;
    var html = '<option value="">Pilih Kecamatan</option>';
    Config.KECAMATAN_LIST.forEach(function (kec) {
      html += '<option value="' + UI.escapeHtml(kec) + '">' + UI.escapeHtml(kec) + '</option>';
    });
    select.innerHTML = html;
  }

  function getFilteredPublicList() {
    var q = state.publicSearch.trim().toLowerCase();
    return state.madrasah.filter(function (item) {
      if (state.publicJenjang !== 'Semua' && item.jenjang !== state.publicJenjang) {
        return false;
      }
      if (state.publicKecamatan !== 'Semua' && item.kecamatan !== state.publicKecamatan) {
        return false;
      }
      if (q) {
        var hay = (item.nama + ' ' + (item.nsm || '') + ' ' + item.kecamatan + ' ' + item.jenjang).toLowerCase();
        return hay.indexOf(q) !== -1;
      }
      return true;
    });
  }

  function statusBadgeHtml(status) {
    if (status === 'Aktif') {
      return (
        '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/70">' +
          '<span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>' +
          'Aktif' +
        '</span>'
      );
    }
    return (
      '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/70">' +
        '<span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>' +
        'Maintenance' +
      '</span>'
    );
  }

  function jenjangBadgeHtml(jenjang) {
    var cfg = Config.JENJANG_STYLES[jenjang] || Config.JENJANG_STYLES.MI;
    return (
      '<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ' + cfg.badgeClass + '">' +
        '<span class="h-1.5 w-1.5 rounded-full ' + cfg.accentDot + '"></span>' +
        UI.escapeHtml(jenjang) +
      '</span>'
    );
  }

  /* =========================================================
     Public View Rendering (Grid & Compact Table)
  ========================================================= */
  function syncViewSwitcherUI() {
    document.querySelectorAll('[data-view-mode]').forEach(function (btn) {
      if (btn.getAttribute('data-view-mode') === state.viewMode) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  function renderPublicList() {
    var items = getFilteredPublicList();
    var grid = $('madrasahGrid');
    var tableWrap = $('madrasahTableWrap');
    var tableBody = $('madrasahTableBody');
    var emptyState = $('publicEmptyState');
    var summary = $('resultsSummary');
    var resetBtn = $('resetFiltersBtn');

    var hasFilter =
      state.publicSearch.trim() !== '' ||
      state.publicJenjang !== 'Semua' ||
      state.publicKecamatan !== 'Semua';

    if (resetBtn) {
      resetBtn.classList.toggle('hidden', !hasFilter);
    }

    if (summary) {
      summary.innerHTML =
        'Menampilkan <strong class="text-slate-800 dark:text-slate-200">' + items.length + '</strong> dari ' +
        '<strong class="text-slate-800 dark:text-slate-200">' + state.madrasah.length + '</strong> madrasah' +
        (state.publicKecamatan !== 'Semua' ? ' di Kec. <strong class="text-emerald-700 dark:text-emerald-400">' + UI.escapeHtml(state.publicKecamatan) + '</strong>' : '');
    }

    if (items.length === 0) {
      grid.classList.add('hidden');
      tableWrap.classList.add('hidden');
      emptyState.classList.remove('hidden');
      UI.refreshIcons();
      return;
    }

    emptyState.classList.add('hidden');

    if (state.viewMode === 'grid') {
      tableWrap.classList.add('hidden');
      grid.classList.remove('hidden');
      grid.innerHTML = items.map(renderMadrasahCard).join('');
    } else {
      grid.classList.add('hidden');
      tableWrap.classList.remove('hidden');
      tableBody.innerHTML = items.map(renderPublicTableRow).join('');
    }

    // Bind Copy buttons
    document.querySelectorAll('.btn-copy-link').forEach(function (btn) {
      btn.addEventListener('click', handleCopyLink);
    });

    UI.refreshIcons();
  }

  function renderMadrasahCard(item, idx) {
    var delay = Math.min(idx * 25, 220);
    var host = UI.displayHost(item.url);
    var nsmText = item.nsm ? 'NSM: ' + UI.escapeHtml(item.nsm) : 'NSM belum dicantumkan';

    return (
      '<article class="madrasah-card flex flex-col justify-between bg-white dark:bg-[#1E293B] rounded-2xl border border-slate-200/80 dark:border-slate-700/70 shadow-soft p-5" style="animation-delay:' + delay + 'ms">' +
        '<div>' +
          '<div class="flex items-center justify-between gap-2 mb-3.5">' +
            jenjangBadgeHtml(item.jenjang) +
            statusBadgeHtml(item.status) +
          '</div>' +

          '<h3 class="text-[17px] font-bold text-slate-900 dark:text-white leading-snug tracking-tight">' +
            UI.escapeHtml(item.nama) +
          '</h3>' +

          '<div class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">' +
            '<span class="inline-flex items-center gap-1.5 font-medium">' +
              '<i data-lucide="map-pin" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"></i>' +
              'Kec. ' + UI.escapeHtml(item.kecamatan) +
            '</span>' +
            '<span class="inline-flex items-center gap-1.5 font-mono text-[11px]">' +
              '<i data-lucide="hash" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>' +
              nsmText +
            '</span>' +
          '</div>' +

          '<div class="mt-3.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/50 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">' +
            '<i data-lucide="globe" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>' +
            '<span class="truncate font-mono text-[11px]">' + UI.escapeHtml(host) + '</span>' +
          '</div>' +
        '</div>' +

        '<div class="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700/60 flex items-center gap-2.5">' +
          '<a ' +
            'href="' + UI.escapeHtml(item.url) + '" ' +
            'target="_blank" ' +
            'rel="noopener noreferrer" ' +
            'class="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs sm:text-[13px] font-semibold shadow-sm transition-all"' +
          '>' +
            'Buka RDM' +
            '<i data-lucide="arrow-up-right" class="w-4 h-4"></i>' +
          '</a>' +
          '<button ' +
            'type="button" ' +
            'data-copy-url="' + UI.escapeHtml(item.url) + '" ' +
            'data-copy-name="' + UI.escapeHtml(item.nama) + '" ' +
            'class="btn-copy-link inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 text-slate-700 dark:text-slate-200 text-xs sm:text-[13px] font-semibold transition-all"' +
            'title="Salin link RDM ke clipboard"' +
          '>' +
            '<i data-lucide="copy" class="w-3.5 h-3.5"></i>' +
            'Salin Link' +
          '</button>' +
        '</div>' +
      '</article>'
    );
  }

  function renderPublicTableRow(item) {
    return (
      '<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">' +
        '<td class="py-3.5 px-4 sm:px-5">' +
          '<div class="font-bold text-slate-900 dark:text-white leading-snug">' + UI.escapeHtml(item.nama) + '</div>' +
          '<div class="text-[11px] font-mono text-slate-400 truncate max-w-[260px]">' + UI.escapeHtml(UI.displayHost(item.url)) + '</div>' +
        '</td>' +
        '<td class="py-3.5 px-3 whitespace-nowrap">' + jenjangBadgeHtml(item.jenjang) + '</td>' +
        '<td class="py-3.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium">' + UI.escapeHtml(item.kecamatan) + '</td>' +
        '<td class="py-3.5 px-3 whitespace-nowrap font-mono text-xs text-slate-500 dark:text-slate-400">' + UI.escapeHtml(item.nsm || '—') + '</td>' +
        '<td class="py-3.5 px-3 whitespace-nowrap">' + statusBadgeHtml(item.status) + '</td>' +
        '<td class="py-3.5 px-4 sm:px-5 whitespace-nowrap text-right">' +
          '<div class="inline-flex items-center gap-2">' +
            '<button type="button" data-copy-url="' + UI.escapeHtml(item.url) + '" data-copy-name="' + UI.escapeHtml(item.nama) + '" class="btn-copy-link inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors" title="Salin Link">' +
              '<i data-lucide="copy" class="w-3.5 h-3.5"></i> Salin' +
            '</button>' +
            '<a href="' + UI.escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold transition-colors">' +
              'Buka <i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i>' +
            '</a>' +
          '</div>' +
        '</td>' +
      '</tr>'
    );
  }

  async function handleCopyLink(e) {
    var btn = e.currentTarget;
    var url = btn.getAttribute('data-copy-url');
    if (!url) return;
    try {
      await UI.copyToClipboard(url);
      UI.showToast('Link berhasil disalin!', 'success');
    } catch (err) {
      UI.showToast('Gagal menyalin link. Salin manual dari URL.', 'error');
    }
  }

  /* =========================================================
     Admin Panel Rendering & CRUD
  ========================================================= */
  function updateAdminStats() {
    var list = state.madrasah;
    var aktif = list.filter(function (m) { return m.status === 'Aktif'; }).length;
    var maint = list.length - aktif;
    var kecSet = new Set();
    list.forEach(function (m) { if (m.kecamatan) kecSet.add(m.kecamatan); });

    $('adminStatTotal').textContent = list.length;
    $('adminStatAktif').textContent = aktif;
    $('adminStatMaintenance').textContent = maint;
    $('adminStatKec').textContent = kecSet.size;
  }

  function getFilteredAdminList() {
    var q = state.adminSearch.trim().toLowerCase();
    return state.madrasah.filter(function (item) {
      if (state.adminJenjang !== 'Semua' && item.jenjang !== state.adminJenjang) {
        return false;
      }
      if (state.adminStatus !== 'Semua' && item.status !== state.adminStatus) {
        return false;
      }
      if (q) {
        var hay = (item.nama + ' ' + (item.nsm || '') + ' ' + item.kecamatan + ' ' + item.url).toLowerCase();
        return hay.indexOf(q) !== -1;
      }
      return true;
    });
  }

  function renderAdminTable() {
    var tbody = $('adminTableBody');
    var empty = $('adminEmptyState');
    var items = getFilteredAdminList();

    if (items.length === 0) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    tbody.innerHTML = items.map(function (item) {
      var isAktif = item.status === 'Aktif';
      return (
        '<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">' +
          '<td class="py-3.5 px-4 sm:px-5 font-bold text-slate-900 dark:text-white">' +
            UI.escapeHtml(item.nama) +
          '</td>' +
          '<td class="py-3.5 px-3 whitespace-nowrap">' + jenjangBadgeHtml(item.jenjang) + '</td>' +
          '<td class="py-3.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">' + UI.escapeHtml(item.kecamatan) + '</td>' +
          '<td class="py-3.5 px-3 whitespace-nowrap font-mono text-xs text-slate-500 dark:text-slate-400">' + UI.escapeHtml(item.nsm || '—') + '</td>' +
          '<td class="py-3.5 px-3 max-w-[220px]">' +
            '<a href="' + UI.escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer" class="font-mono text-xs text-emerald-700 dark:text-emerald-400 hover:underline truncate block">' +
              UI.escapeHtml(item.url) +
            '</a>' +
          '</td>' +
          '<td class="py-3.5 px-3 whitespace-nowrap">' +
            '<button ' +
              'type="button" ' +
              'data-toggle-status="' + UI.escapeHtml(item.id) + '" ' +
              'class="btn-toggle-status inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ' +
                (isAktif
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800') +
              '" ' +
              'title="Klik untuk ubah status"' +
            '>' +
              '<span class="h-1.5 w-1.5 rounded-full ' + (isAktif ? 'bg-emerald-500' : 'bg-amber-500') + '"></span>' +
              UI.escapeHtml(item.status) +
            '</button>' +
          '</td>' +
          '<td class="py-3.5 px-4 sm:px-5 whitespace-nowrap text-right">' +
            '<div class="inline-flex items-center gap-1.5">' +
              '<button type="button" data-edit-id="' + UI.escapeHtml(item.id) + '" class="btn-edit-item inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-700 hover:border-emerald-300 dark:hover:text-emerald-400 transition-colors" title="Edit">' +
                '<i data-lucide="pencil" class="w-3.5 h-3.5"></i>' +
              '</button>' +
              '<button type="button" data-delete-id="' + UI.escapeHtml(item.id) + '" data-delete-name="' + UI.escapeHtml(item.nama) + '" class="btn-delete-item inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors" title="Hapus">' +
                '<i data-lucide="trash-2" class="w-3.5 h-3.5"></i>' +
              '</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    // Bind row actions
    document.querySelectorAll('.btn-toggle-status').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var id = btn.getAttribute('data-toggle-status');
        try {
          var updated = await dataService.toggleStatus(id);
          await loadData();
          UI.showToast('Status ' + updated.nama + ' diubah ke ' + updated.status + '.', 'info');
        } catch (err) {
          UI.showToast(err.message, 'error');
        }
      });
    });

    document.querySelectorAll('.btn-edit-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-id');
        openEditForm(id);
      });
    });

    document.querySelectorAll('.btn-delete-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.deleteTargetId = btn.getAttribute('data-delete-id');
        $('deleteTargetName').textContent = btn.getAttribute('data-delete-name');
        openModal('deleteModal');
      });
    });

    UI.refreshIcons();
  }

  function clearFormErrors() {
    ['errNama', 'errJenjang', 'errKecamatan', 'errUrl'].forEach(function (id) {
      var el = $(id);
      if (el) {
        el.textContent = '';
        el.classList.add('hidden');
      }
    });
  }

  function showFieldError(id, msg) {
    var el = $(id);
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function openAddForm() {
    clearFormErrors();
    $('formDrawerTitle').textContent = 'Tambah Madrasah Baru';
    $('fieldId').value = '';
    $('madrasahForm').reset();
    var aktifRadio = document.querySelector('input[name="fieldStatus"][value="Aktif"]');
    if (aktifRadio) aktifRadio.checked = true;
    openModal('formDrawer');
    setTimeout(function () { $('fieldNama').focus(); }, 100);
  }

  async function openEditForm(id) {
    var item = await dataService.getById(id);
    if (!item) return;

    clearFormErrors();
    $('formDrawerTitle').textContent = 'Edit Data Madrasah';
    $('fieldId').value = item.id;
    $('fieldNama').value = item.nama;
    $('fieldJenjang').value = item.jenjang;
    $('fieldKecamatan').value = item.kecamatan;
    $('fieldNsm').value = item.nsm || '';
    $('fieldUrl').value = item.url;

    var radio = document.querySelector('input[name="fieldStatus"][value="' + item.status + '"]');
    if (radio) radio.checked = true;

    openModal('formDrawer');
  }

  /* =========================================================
     Event Bindings
  ========================================================= */
  function bindGlobalEvents() {
    // Scroll shadow on sticky header
    window.addEventListener('scroll', function () {
      var header = $('siteHeader');
      if (!header) return;
      header.classList.toggle('is-scrolled', window.scrollY > 10);
    }, { passive: true });

    // Theme toggle
    $('themeToggle').addEventListener('click', function () {
      UI.toggleTheme();
    });

    // Navigation links
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActiveView(btn.getAttribute('data-nav'));
      });
    });

    // Mobile menu toggle
    $('mobileMenuBtn').addEventListener('click', function () {
      $('mobileNav').classList.toggle('hidden');
    });

    // Close modals / drawers
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    document.querySelectorAll('.modal-overlay, .drawer-overlay').forEach(function (overlay) {
      overlay.addEventListener('click', function () {
        var parent = overlay.closest('.modal-backdrop, .drawer-backdrop');
        if (parent && parent.id) closeModal(parent.id);
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeModal('loginModal');
        closeModal('formDrawer');
        closeModal('deleteModal');
      } else if (
        e.key === '/' &&
        state.activeView === 'home' &&
        document.activeElement.tagName !== 'INPUT' &&
        document.activeElement.tagName !== 'TEXTAREA' &&
        document.activeElement.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        var search = $('publicSearchInput');
        if (search) search.focus();
      }
    });
  }

  function bindPublicEvents() {
    var searchInput = $('publicSearchInput');
    var clearBtn = $('clearSearchBtn');

    searchInput.addEventListener('input', function () {
      state.publicSearch = searchInput.value;
      clearBtn.classList.toggle('hidden', searchInput.value.length === 0);
      renderPublicList();
    });

    clearBtn.addEventListener('click', function () {
      searchInput.value = '';
      state.publicSearch = '';
      clearBtn.classList.add('hidden');
      searchInput.focus();
      renderPublicList();
    });

    // Jenjang pills
    document.querySelectorAll('[data-filter-jenjang]').forEach(function (pill) {
      pill.addEventListener('click', function () {
        state.publicJenjang = pill.getAttribute('data-filter-jenjang');
        document.querySelectorAll('[data-filter-jenjang]').forEach(function (p) {
          p.classList.toggle('active', p === pill);
        });
        renderPublicList();
      });
    });

    // Kecamatan dropdown
    $('kecamatanFilter').addEventListener('change', function (e) {
      state.publicKecamatan = e.target.value;
      renderPublicList();
    });

    // View mode switcher
    document.querySelectorAll('[data-view-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.viewMode = btn.getAttribute('data-view-mode');
        localStorage.setItem(Config.STORAGE_KEYS.VIEW_MODE, state.viewMode);
        syncViewSwitcherUI();
        renderPublicList();
      });
    });

    function resetAllFilters() {
      state.publicSearch = '';
      state.publicJenjang = 'Semua';
      state.publicKecamatan = 'Semua';
      searchInput.value = '';
      clearBtn.classList.add('hidden');
      $('kecamatanFilter').value = 'Semua';
      document.querySelectorAll('[data-filter-jenjang]').forEach(function (p) {
        p.classList.toggle('active', p.getAttribute('data-filter-jenjang') === 'Semua');
      });
      renderPublicList();
    }

    $('resetFiltersBtn').addEventListener('click', resetAllFilters);
    $('emptyResetBtn').addEventListener('click', resetAllFilters);
  }

  function bindAuthEvents() {
    var pwdInput = $('loginPassword');
    var toggleBtn = $('togglePasswordBtn');

    toggleBtn.addEventListener('click', function () {
      var isPwd = pwdInput.type === 'password';
      pwdInput.type = isPwd ? 'text' : 'password';
      toggleBtn.innerHTML = '<i data-lucide="' + (isPwd ? 'eye-off' : 'eye') + '" class="w-4 h-4"></i>';
      UI.refreshIcons();
    });

    $('loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var username = $('loginUsername').value.trim();
      var password = $('loginPassword').value;
      var errBox = $('loginError');
      var errText = $('loginErrorText');
      var submitBtn = $('loginSubmitBtn');

      errBox.classList.add('hidden');
      if (!username || !password) {
        errText.textContent = 'Harap isi username/email dan password.';
        errBox.classList.remove('hidden');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.classList.add('opacity-75');

      try {
        state.session = await authService.signIn(username, password);
        closeModal('loginModal');
        $('loginForm').reset();
        pwdInput.type = 'password';
        updateHeaderAuth();
        setActiveView('admin');
        UI.showToast('Selamat datang, ' + state.session.displayName + '!', 'success');
      } catch (err) {
        errText.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-75');
      }
    });
  }

  function bindAdminEvents() {
    $('adminAddBtn').addEventListener('click', openAddForm);

    $('adminBackPublicBtn').addEventListener('click', function () {
      setActiveView('home');
    });

    $('adminLogoutBtn').addEventListener('click', async function () {
      await authService.signOut();
      state.session = null;
      updateHeaderAuth();
      setActiveView('home');
      UI.showToast('Anda telah keluar dari panel admin.', 'info');
    });

    // Admin search & filters
    $('adminSearchInput').addEventListener('input', function (e) {
      state.adminSearch = e.target.value;
      renderAdminTable();
    });
    $('adminJenjangFilter').addEventListener('change', function (e) {
      state.adminJenjang = e.target.value;
      renderAdminTable();
    });
    $('adminStatusFilter').addEventListener('change', function (e) {
      state.adminStatus = e.target.value;
      renderAdminTable();
    });

    // Save Add / Edit Form
    $('madrasahForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      clearFormErrors();

      var id = $('fieldId').value;
      var nama = $('fieldNama').value.trim();
      var jenjang = $('fieldJenjang').value;
      var kecamatan = $('fieldKecamatan').value;
      var nsm = $('fieldNsm').value.trim();
      var url = $('fieldUrl').value.trim();
      var statusEl = document.querySelector('input[name="fieldStatus"]:checked');
      var status = statusEl ? statusEl.value : 'Aktif';

      var valid = true;
      if (!nama) {
        showFieldError('errNama', 'Nama madrasah wajib diisi.');
        valid = false;
      }
      if (!jenjang) {
        showFieldError('errJenjang', 'Silakan pilih jenjang madrasah.');
        valid = false;
      }
      if (!kecamatan) {
        showFieldError('errKecamatan', 'Silakan pilih kecamatan.');
        valid = false;
      }
      if (!dataService.isValidHttpsUrl(url)) {
        showFieldError('errUrl', 'URL wajib diawali https:// dan menggunakan domain valid.');
        valid = false;
      }
      if (!valid) return;

      try {
        if (id) {
          await dataService.update(id, { nama: nama, jenjang: jenjang, kecamatan: kecamatan, nsm: nsm, url: url, status: status });
          UI.showToast('Data madrasah berhasil diperbarui.', 'success');
        } else {
          await dataService.create({ nama: nama, jenjang: jenjang, kecamatan: kecamatan, nsm: nsm, url: url, status: status });
          UI.showToast('Madrasah baru berhasil ditambahkan.', 'success');
        }
        closeModal('formDrawer');
        await loadData();
      } catch (err) {
        UI.showToast(err.message, 'error');
      }
    });

    // Confirm Delete
    $('confirmDeleteBtn').addEventListener('click', async function () {
      if (!state.deleteTargetId) return;
      try {
        await dataService.remove(state.deleteTargetId);
        state.deleteTargetId = null;
        closeModal('deleteModal');
        await loadData();
        UI.showToast('Data madrasah berhasil dihapus.', 'success');
      } catch (err) {
        UI.showToast(err.message, 'error');
      }
    });

    // CSV Export
    $('csvExportBtn').addEventListener('click', function () {
      var csv = dataService.buildCsv(state.madrasah);
      var dateStr = new Date().toISOString().slice(0, 10);
      UI.downloadFile(csv, 'rdm-cybercloud-cianjur-' + dateStr + '.csv', 'text/csv;charset=utf-8;');
      UI.showToast('Data berhasil diekspor ke CSV.', 'success');
    });

    // CSV Template Download
    $('downloadTemplateBtn').addEventListener('click', function () {
      var tpl = dataService.buildCsvTemplate();
      UI.downloadFile(tpl, 'template-import-rdm-cianjur.csv', 'text/csv;charset=utf-8;');
      UI.showToast('Template CSV berhasil diunduh.', 'info');
    });

    // CSV Import
    $('csvImportInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;

      var reader = new FileReader();
      reader.onload = async function (evt) {
        try {
          var result = await dataService.bulkImportFromCsv(evt.target.result);
          await loadData();
          if (result.imported > 0) {
            UI.showToast(
              'Import selesai: ' + result.imported + ' data ditambahkan' +
              (result.skipped > 0 ? ' (' + result.skipped + ' baris dilewati).' : '.'),
              'success'
            );
          } else {
            UI.showToast('Tidak ada baris valid yang diimpor. Periksa format CSV.', 'error');
          }
        } catch (err) {
          UI.showToast(err.message, 'error');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file, 'UTF-8');
    });

    // Seed Default Sample Data to Firestore
    $('resetDemoDataBtn').addEventListener('click', async function () {
      try {
        var count = await dataService.seedDefaultData();
        await loadData();
        UI.showToast(count + ' contoh data madrasah berhasil disimpan ke Firestore.', 'success');
      } catch (err) {
        UI.showToast(err.message, 'error');
      }
    });
  }

  /* =========================================================
     Bootstrap
  ========================================================= */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
