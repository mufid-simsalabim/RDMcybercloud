/**
 * RDM CyberCloud Kabupaten Cianjur — UI Utilities
 */
(function (global) {
  'use strict';

  var Config = global.RDMConfig;

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  }

  function applyTheme(theme) {
    var root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(Config.STORAGE_KEYS.THEME, theme);
    } catch (e) {}
  }

  function toggleTheme() {
    var isDark = document.documentElement.classList.contains('dark');
    applyTheme(isDark ? 'light' : 'dark');
  }

  function showToast(message, type) {
    var container = document.getElementById('toastContainer');
    if (!container) return;

    var variant = type || 'success';
    var styles = {
      success: {
        wrap: 'bg-emerald-950 text-white border-emerald-700/80 dark:bg-emerald-900 dark:border-emerald-600/80',
        iconWrap: 'bg-emerald-500/20 text-emerald-300',
        icon: 'check-circle-2',
      },
      error: {
        wrap: 'bg-rose-950 text-white border-rose-700/80 dark:bg-rose-900 dark:border-rose-600/80',
        iconWrap: 'bg-rose-500/20 text-rose-300',
        icon: 'alert-circle',
      },
      info: {
        wrap: 'bg-slate-900 text-white border-slate-700 dark:bg-slate-800 dark:border-slate-600',
        iconWrap: 'bg-amber-500/20 text-amber-300',
        icon: 'info',
      },
    };
    var s = styles[variant] || styles.success;

    var el = document.createElement('div');
    el.className = 'toast-item flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-xl ' + s.wrap;
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ' + s.iconWrap + '">' +
        '<i data-lucide="' + s.icon + '" class="w-4 h-4"></i>' +
      '</div>' +
      '<p class="text-sm font-semibold leading-snug flex-1">' + escapeHtml(message) + '</p>';

    container.appendChild(el);
    refreshIcons();

    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 240);
    }, 3000);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    // Fallback for file:// or non-secure contexts
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  function downloadFile(content, filename, mimeType) {
    var blob = new Blob([content], { type: mimeType || 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function displayHost(url) {
    try {
      var parsed = new URL(url);
      return parsed.hostname + (parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '');
    } catch (e) {
      return url;
    }
  }

  global.RDMUI = {
    escapeHtml: escapeHtml,
    refreshIcons: refreshIcons,
    toggleTheme: toggleTheme,
    showToast: showToast,
    copyToClipboard: copyToClipboard,
    downloadFile: downloadFile,
    displayHost: displayHost,
  };
})(window);
