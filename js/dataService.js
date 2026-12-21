/**
 * RDM CyberCloud Kabupaten Cianjur — Data & Auth Service Layer
 * -------------------------------------------------------------------------
 * Semua operasi CRUD & autentikasi dipisahkan di layer ini dengan antarmuka
 * async berbasis Promise agar mudah diganti ke Firebase Firestore &
 * Firebase Authentication di tahap produksi tanpa mengubah kode UI.
 */
(function (global) {
  'use strict';

  var Config = global.RDMConfig;
  var STORAGE_KEY = Config.STORAGE_KEYS.MADRASAH;
  var SESSION_KEY = Config.STORAGE_KEYS.ADMIN_SESSION;

  function generateId() {
    return 'rdm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        var seed = clone(Config.DEFAULT_MADRASAH_DATA);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return clone(Config.DEFAULT_MADRASAH_DATA);
      }
      return parsed;
    } catch (err) {
      console.error('Gagal membaca localStorage:', err);
      return clone(Config.DEFAULT_MADRASAH_DATA);
    }
  }

  function writeStore(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function isValidHttpsUrl(url) {
    if (!url || typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (!/^https:\/\/.+/i.test(trimmed)) return false;
    try {
      var parsed = new URL(trimmed);
      return parsed.protocol === 'https:' && parsed.hostname.indexOf('.') !== -1;
    } catch (e) {
      return false;
    }
  }

  function normalizeMadrasah(input) {
    var jenjang = String(input.jenjang || '').trim();
    var validJenjang = ['MI', 'MTs', 'MA'];
    if (validJenjang.indexOf(jenjang) === -1) {
      var lower = jenjang.toLowerCase();
      if (lower === 'mts') jenjang = 'MTs';
      else if (lower === 'mi') jenjang = 'MI';
      else if (lower === 'ma') jenjang = 'MA';
    }

    var status = String(input.status || 'Aktif').trim();
    status = status.toLowerCase() === 'maintenance' ? 'Maintenance' : 'Aktif';

    return {
      nama: String(input.nama || '').trim(),
      jenjang: jenjang,
      kecamatan: String(input.kecamatan || '').trim(),
      nsm: String(input.nsm || '').trim(),
      url: String(input.url || '').trim(),
      status: status,
    };
  }

  /* =========================================================
     CSV Helpers (RFC 4180 safe quoting)
  ========================================================= */
  function escapeCsvField(val) {
    var str = String(val === null || val === undefined ? '' : val);
    if (str.indexOf('"') !== -1 || str.indexOf(',') !== -1 || str.indexOf('\n') !== -1 || str.indexOf('\r') !== -1) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function parseCsvLine(line) {
    var result = [];
    var current = '';
    var inQuotes = false;

    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < line.length && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  /* =========================================================
     dataService (Firestore-ready API)
  ========================================================= */
  var dataService = {
    isValidHttpsUrl: isValidHttpsUrl,

    async getAll() {
      var items = readStore();
      return items.sort(function (a, b) {
        return a.nama.localeCompare(b.nama, 'id');
      });
    },

    async getById(id) {
      var items = readStore();
      return items.find(function (item) {
        return item.id === id;
      }) || null;
    },

    async create(payload) {
      var data = normalizeMadrasah(payload);
      if (!data.nama || !data.jenjang || !data.kecamatan || !isValidHttpsUrl(data.url)) {
        throw new Error('Data madrasah belum lengkap atau format URL bukan https:// yang valid.');
      }

      var items = readStore();
      var newItem = {
        id: generateId(),
        nama: data.nama,
        jenjang: data.jenjang,
        kecamatan: data.kecamatan,
        nsm: data.nsm,
        url: data.url,
        status: data.status,
        updatedAt: new Date().toISOString(),
      };
      items.unshift(newItem);
      writeStore(items);
      return newItem;
    },

    async update(id, payload) {
      var data = normalizeMadrasah(payload);
      if (!data.nama || !data.jenjang || !data.kecamatan || !isValidHttpsUrl(data.url)) {
        throw new Error('Data madrasah belum lengkap atau format URL bukan https:// yang valid.');
      }

      var items = readStore();
      var index = items.findIndex(function (item) {
        return item.id === id;
      });
      if (index === -1) {
        throw new Error('Data madrasah tidak ditemukan.');
      }

      items[index] = Object.assign({}, items[index], data, {
        updatedAt: new Date().toISOString(),
      });
      writeStore(items);
      return items[index];
    },

    async toggleStatus(id) {
      var items = readStore();
      var index = items.findIndex(function (item) {
        return item.id === id;
      });
      if (index === -1) {
        throw new Error('Data madrasah tidak ditemukan.');
      }

      var nextStatus = items[index].status === 'Aktif' ? 'Maintenance' : 'Aktif';
      items[index] = Object.assign({}, items[index], {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      writeStore(items);
      return items[index];
    },

    async remove(id) {
      var items = readStore();
      var filtered = items.filter(function (item) {
        return item.id !== id;
      });
      writeStore(filtered);
      return true;
    },

    async resetToDefault() {
      var seed = clone(Config.DEFAULT_MADRASAH_DATA);
      writeStore(seed);
      return seed;
    },

    async bulkImportFromCsv(csvText) {
      var lines = String(csvText || '')
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter(function (line) {
          return line.trim().length > 0;
        });

      if (lines.length < 2) {
        throw new Error('File CSV kosong atau hanya berisi header.');
      }

      var headers = parseCsvLine(lines[0]).map(function (h) {
        return h.toLowerCase().replace(/[^a-z0-9]/g, '');
      });

      var idxNama = headers.findIndex(function (h) { return h.indexOf('nama') !== -1; });
      var idxJenjang = headers.findIndex(function (h) { return h.indexOf('jenjang') !== -1; });
      var idxKec = headers.findIndex(function (h) { return h.indexOf('kecamatan') !== -1; });
      var idxNsm = headers.findIndex(function (h) { return h.indexOf('nsm') !== -1 || h.indexOf('npsn') !== -1; });
      var idxUrl = headers.findIndex(function (h) { return h.indexOf('url') !== -1 || h.indexOf('link') !== -1; });
      var idxStatus = headers.findIndex(function (h) { return h.indexOf('status') !== -1; });

      if (idxNama === -1 || idxJenjang === -1 || idxKec === -1 || idxUrl === -1) {
        throw new Error('Header CSV wajib memuat: Nama Madrasah, Jenjang, Kecamatan, URL.');
      }

      var items = readStore();
      var imported = 0;
      var skipped = 0;

      for (var i = 1; i < lines.length; i++) {
        var cols = parseCsvLine(lines[i]);
        var candidate = normalizeMadrasah({
          nama: cols[idxNama],
          jenjang: cols[idxJenjang],
          kecamatan: cols[idxKec],
          nsm: idxNsm !== -1 ? cols[idxNsm] : '',
          url: cols[idxUrl],
          status: idxStatus !== -1 ? cols[idxStatus] : 'Aktif',
        });

        if (
          !candidate.nama ||
          ['MI', 'MTs', 'MA'].indexOf(candidate.jenjang) === -1 ||
          !candidate.kecamatan ||
          !isValidHttpsUrl(candidate.url)
        ) {
          skipped++;
          continue;
        }

        items.push({
          id: generateId(),
          nama: candidate.nama,
          jenjang: candidate.jenjang,
          kecamatan: candidate.kecamatan,
          nsm: candidate.nsm,
          url: candidate.url,
          status: candidate.status,
          updatedAt: new Date().toISOString(),
        });
        imported++;
      }

      writeStore(items);
      return { imported: imported, skipped: skipped };
    },

    buildCsv(items) {
      var header = ['Nama Madrasah', 'Jenjang', 'Kecamatan', 'NSM/NPSN', 'URL Akses RDM', 'Status'];
      var rows = [header.join(',')];
      items.forEach(function (item) {
        rows.push(
          [
            escapeCsvField(item.nama),
            escapeCsvField(item.jenjang),
            escapeCsvField(item.kecamatan),
            escapeCsvField(item.nsm || ''),
            escapeCsvField(item.url),
            escapeCsvField(item.status),
          ].join(',')
        );
      });
      return '\uFEFF' + rows.join('\r\n');
    },

    buildCsvTemplate() {
      var sample = [
        ['Nama Madrasah', 'Jenjang', 'Kecamatan', 'NSM/NPSN', 'URL Akses RDM', 'Status'].join(','),
        ['MI Contoh Cianjur', 'MI', 'Cianjur', '111232030999', 'https://rdm.micontoh.sch.id', 'Aktif'].join(','),
        ['MTs Contoh Cipanas', 'MTs', 'Cipanas', '121232030888', 'https://rdm.mtscontoh.sch.id', 'Maintenance'].join(','),
      ];
      return '\uFEFF' + sample.join('\r\n');
    },
  };

  /* =========================================================
     authService (Firebase Auth-ready API)
  ========================================================= */
  var authService = {
    async signIn(username, password) {
      var cleanUser = String(username || '').trim().toLowerCase();
      var cleanPass = String(password || '');

      // Simulasi latensi ringan agar UX terasa responsif & nyata
      await new Promise(function (resolve) { setTimeout(resolve, 220); });

      var demo = Config.DEMO_ADMIN;
      var validUser = demo.usernames.indexOf(cleanUser) !== -1;
      if (!validUser || cleanPass !== demo.password) {
        throw new Error('Username/email atau password admin tidak sesuai.');
      }

      var session = {
        email: demo.email,
        displayName: demo.displayName,
        role: 'admin',
        loggedInAt: new Date().toISOString(),
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return session;
    },

    async signOut() {
      localStorage.removeItem(SESSION_KEY);
      return true;
    },

    getSession() {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
  };

  global.RDMDataService = {
    dataService: dataService,
    authService: authService,
  };
})(window);
