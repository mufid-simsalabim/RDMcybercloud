/**
 * RDM CyberCloud Kabupaten Cianjur — Firebase Data & Auth Service Layer
 * -------------------------------------------------------------------------
 * Terhubung langsung ke Firebase Firestore & Firebase Authentication
 * untuk proyek: hostingrdm-18a01
 */
(function (global) {
  'use strict';

  var Config = global.RDMConfig;
  var COLLECTION = Config.FIRESTORE_COLLECTION || 'madrasah';

  var app = null;
  var auth = null;
  var db = null;
  var cachedItems = [];

  if (global.firebase && Config.USE_FIREBASE && Config.FIREBASE_CONFIG) {
    try {
      app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.app()
        : global.firebase.initializeApp(Config.FIREBASE_CONFIG);
      auth = global.firebase.auth();
      db = global.firebase.firestore();
    } catch (err) {
      console.error('Gagal menginisialisasi Firebase:', err);
    }
  }

  function ensureDb() {
    if (!db) {
      throw new Error('Koneksi Firebase Firestore belum siap. Periksa koneksi internet Anda.');
    }
    return db;
  }

  function ensureAuth() {
    if (!auth) {
      throw new Error('Layanan Firebase Authentication belum siap.');
    }
    return auth;
  }

  function translateFirestoreError(err) {
    var code = err && err.code ? String(err.code) : '';
    if (code === 'permission-denied') {
      return 'Akses ditolak oleh Firestore Security Rules. Pastikan Anda sudah login Admin dan rules sudah diatur.';
    }
    if (code === 'unavailable') {
      return 'Tidak dapat terhubung ke server Firebase. Periksa koneksi internet Anda.';
    }
    return (err && err.message) || 'Terjadi kesalahan pada database Firestore.';
  }

  function translateAuthError(err) {
    var code = err && err.code ? String(err.code) : '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email atau password Admin tidak sesuai.';
      case 'auth/invalid-email':
        return 'Format email Admin tidak valid.';
      case 'auth/too-many-requests':
        return 'Terlalu banyak percobaan login gagal. Coba lagi beberapa saat lagi.';
      case 'auth/user-disabled':
        return 'Akun Admin ini telah dinonaktifkan.';
      case 'auth/operation-not-allowed':
        return 'Metode login Email/Password belum diaktifkan di Firebase Console.';
      case 'auth/network-request-failed':
        return 'Koneksi internet bermasalah saat mencoba login.';
      default:
        return (err && err.message) || 'Gagal login ke panel Admin.';
    }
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
    var validJenjang = ['RA', 'MI', 'MTs', 'MA'];
    if (validJenjang.indexOf(jenjang) === -1) {
      var lower = jenjang.toLowerCase();
      if (lower === 'ra') jenjang = 'RA';
      else if (lower === 'mts') jenjang = 'MTs';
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
     dataService (Firebase Firestore)
  ========================================================= */
  var dataService = {
    isValidHttpsUrl: isValidHttpsUrl,

    async getAll() {
      try {
        var firestore = ensureDb();
        var snapshot = await firestore.collection(COLLECTION).get();
        var items = [];
        snapshot.forEach(function (doc) {
          var d = doc.data() || {};
          items.push({
            id: doc.id,
            nama: d.nama || '',
            jenjang: d.jenjang || 'MI',
            kecamatan: d.kecamatan || '',
            nsm: d.nsm || '',
            url: d.url || '',
            status: d.status === 'Maintenance' ? 'Maintenance' : 'Aktif',
            updatedAt: d.updatedAt || '',
          });
        });
        items.sort(function (a, b) {
          return a.nama.localeCompare(b.nama, 'id');
        });
        cachedItems = items;
        return items;
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async getById(id) {
      var found = cachedItems.find(function (item) {
        return item.id === id;
      });
      if (found) return found;

      try {
        var firestore = ensureDb();
        var doc = await firestore.collection(COLLECTION).doc(id).get();
        if (!doc.exists) return null;
        var d = doc.data() || {};
        return {
          id: doc.id,
          nama: d.nama || '',
          jenjang: d.jenjang || 'MI',
          kecamatan: d.kecamatan || '',
          nsm: d.nsm || '',
          url: d.url || '',
          status: d.status === 'Maintenance' ? 'Maintenance' : 'Aktif',
          updatedAt: d.updatedAt || '',
        };
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async create(payload) {
      var data = normalizeMadrasah(payload);
      if (!data.nama || !data.jenjang || !data.kecamatan || !isValidHttpsUrl(data.url)) {
        throw new Error('Data madrasah belum lengkap atau format URL bukan https:// yang valid.');
      }

      try {
        var firestore = ensureDb();
        var record = {
          nama: data.nama,
          jenjang: data.jenjang,
          kecamatan: data.kecamatan,
          nsm: data.nsm,
          url: data.url,
          status: data.status,
          updatedAt: new Date().toISOString(),
        };
        var ref = await firestore.collection(COLLECTION).add(record);
        return Object.assign({ id: ref.id }, record);
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async update(id, payload) {
      var data = normalizeMadrasah(payload);
      if (!data.nama || !data.jenjang || !data.kecamatan || !isValidHttpsUrl(data.url)) {
        throw new Error('Data madrasah belum lengkap atau format URL bukan https:// yang valid.');
      }

      try {
        var firestore = ensureDb();
        var record = Object.assign({}, data, {
          updatedAt: new Date().toISOString(),
        });
        await firestore.collection(COLLECTION).doc(id).update(record);
        return Object.assign({ id: id }, record);
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async toggleStatus(id) {
      var current = await this.getById(id);
      if (!current) {
        throw new Error('Data madrasah tidak ditemukan.');
      }
      var nextStatus = current.status === 'Aktif' ? 'Maintenance' : 'Aktif';
      try {
        var firestore = ensureDb();
        await firestore.collection(COLLECTION).doc(id).update({
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        });
        return Object.assign({}, current, { status: nextStatus });
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async remove(id) {
      try {
        var firestore = ensureDb();
        await firestore.collection(COLLECTION).doc(id).delete();
        return true;
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
    },

    async seedDefaultData() {
      try {
        var firestore = ensureDb();
        var colRef = firestore.collection(COLLECTION);
        var batch = firestore.batch();
        var now = new Date().toISOString();

        Config.DEFAULT_MADRASAH_DATA.forEach(function (item) {
          var docRef = colRef.doc(item.id);
          batch.set(docRef, {
            nama: item.nama,
            jenjang: item.jenjang,
            kecamatan: item.kecamatan,
            nsm: item.nsm || '',
            url: item.url,
            status: item.status || 'Aktif',
            updatedAt: now,
          });
        });

        await batch.commit();
        return Config.DEFAULT_MADRASAH_DATA.length;
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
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

      var validRecords = [];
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
          ['RA', 'MI', 'MTs', 'MA'].indexOf(candidate.jenjang) === -1 ||
          !candidate.kecamatan ||
          !isValidHttpsUrl(candidate.url)
        ) {
          skipped++;
          continue;
        }

        validRecords.push(Object.assign({}, candidate, {
          updatedAt: new Date().toISOString(),
        }));
      }

      if (validRecords.length === 0) {
        return { imported: 0, skipped: skipped };
      }

      try {
        var firestore = ensureDb();
        var colRef = firestore.collection(COLLECTION);
        var chunkSize = 400; // batas batch Firestore adalah 500 operasi
        for (var start = 0; start < validRecords.length; start += chunkSize) {
          var batch = firestore.batch();
          var chunk = validRecords.slice(start, start + chunkSize);
          chunk.forEach(function (rec) {
            batch.set(colRef.doc(), rec);
          });
          await batch.commit();
        }
        return { imported: validRecords.length, skipped: skipped };
      } catch (err) {
        throw new Error(translateFirestoreError(err));
      }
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
        ['RA Contoh Cianjur', 'RA', 'Cianjur', '101232030998', 'https://rdm.racontoh.sch.id', 'Aktif'].join(','),
        ['MI Contoh Cianjur', 'MI', 'Cianjur', '111232030999', 'https://rdm.micontoh.sch.id', 'Aktif'].join(','),
        ['MTs Contoh Cipanas', 'MTs', 'Cipanas', '121232030888', 'https://rdm.mtscontoh.sch.id', 'Maintenance'].join(','),
      ];
      return '\uFEFF' + sample.join('\r\n');
    },
  };

  /* =========================================================
     authService (Firebase Authentication)
  ========================================================= */
  function mapFirebaseUser(user) {
    if (!user) return null;
    return {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email || 'Admin RDM CyberCloud',
      role: 'admin',
    };
  }

  var authService = {
    async signIn(email, password) {
      var cleanEmail = String(email || '').trim();
      var cleanPass = String(password || '');
      try {
        var firebaseAuth = ensureAuth();
        var cred = await firebaseAuth.signInWithEmailAndPassword(cleanEmail, cleanPass);
        return mapFirebaseUser(cred.user);
      } catch (err) {
        throw new Error(translateAuthError(err));
      }
    },

    async signOut() {
      var firebaseAuth = ensureAuth();
      await firebaseAuth.signOut();
      return true;
    },

    getSession() {
      if (!auth || !auth.currentUser) return null;
      return mapFirebaseUser(auth.currentUser);
    },

    onAuthStateChanged(callback) {
      if (!auth) {
        callback(null);
        return function () {};
      }
      return auth.onAuthStateChanged(function (user) {
        callback(mapFirebaseUser(user));
      });
    },
  };

  global.RDMDataService = {
    dataService: dataService,
    authService: authService,
  };
})(window);
