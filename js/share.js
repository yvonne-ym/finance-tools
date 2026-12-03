/* =============================================================
 * share.js —— 工具页「分享测算」通用功能
 * 说明：读取页面输入项生成分享链接；打开带参数的链接时自动还原输入并
 *      通过原有 input/change 事件触发一次实时计算。
 *      不参与任何计算逻辑，不依赖后端与第三方库。
 * ============================================================= */
(function () {
  'use strict';

  var CONTROL_SELECTOR = '.form-grid input, .form-grid select';
  var modal = null;
  var linkInput = null;
  var copyBtn = null;
  var statusEl = null;
  var lastFocus = null;

  function getControls() {
    return Array.prototype.slice.call(document.querySelectorAll(CONTROL_SELECTOR));
  }

  function controlKey(el) {
    return el.id || el.name || '';
  }

  function isUsable(el) {
    if (!el || el.disabled) return false;
    var type = (el.type || '').toLowerCase();
    return ['button', 'submit', 'reset', 'file', 'hidden', 'image'].indexOf(type) === -1;
  }

  /* 读取全部输入项，生成 URL 参数（单选按组、复选记录勾选状态） */
  function collectParams() {
    var params = new URLSearchParams();
    var els = getControls();
    var radioSeen = {};

    els.forEach(function (el) {
      if (!isUsable(el)) return;
      var type = (el.type || '').toLowerCase();
      var key = controlKey(el);
      if (!key) return;

      if (type === 'radio') {
        if (radioSeen[key]) return;
        radioSeen[key] = true;
        var checked = els.filter(function (item) {
          return (item.type || '').toLowerCase() === 'radio' &&
            controlKey(item) === key && item.checked;
        })[0];
        params.set(key, checked ? checked.value : '');
      } else if (type === 'checkbox') {
        params.set(key, el.checked ? '1' : '0');
      } else {
        params.set(key, el.value);
      }
    });

    return params;
  }

  function buildShareLink() {
    var base = location.href.split('#')[0].split('?')[0];
    var query = collectParams().toString();
    return query ? base + '?' + query : base;
  }

  function fireEvents(el) {
    ['input', 'change'].forEach(function (type) {
      var ev;
      try {
        ev = new Event(type, { bubbles: true });
      } catch (e) {
        ev = document.createEvent('Event');
        ev.initEvent(type, true, false);
      }
      el.dispatchEvent(ev);
    });
  }

  /* 打开带参数的链接时，还原全部输入项并触发一次实时计算 */
  function applyUrlParams() {
    if (!location.search || location.search === '?') return;

    var params;
    try {
      params = new URLSearchParams(location.search);
    } catch (e) {
      return;
    }

    var els = getControls();
    var touched = [];

    params.forEach(function (value, key) {
      var radios = els.filter(function (el) {
        return (el.type || '').toLowerCase() === 'radio' && controlKey(el) === key;
      });

      if (radios.length) {
        var matched = radios.filter(function (radio) {
          return radio.value === value;
        })[0];
        if (matched) {
          matched.checked = true;
          touched.push(matched);
        }
        return;
      }

      var target = els.filter(function (el) {
        return controlKey(el) === key;
      })[0];
      if (!target || target.disabled) return;

      if ((target.type || '').toLowerCase() === 'checkbox') {
        target.checked = !(value === '0' || value === 'false' || value === '');
      } else {
        target.value = value;
      }
      touched.push(target);
    });

    touched.forEach(fireEvents);
  }

  function ensureModal() {
    if (modal) return;

    modal = document.createElement('div');
    modal.className = 'share-mask';
    modal.innerHTML =
      '<div class="share-dialog" role="dialog" aria-modal="true" aria-labelledby="shareDialogTitle">' +
        '<button type="button" class="share-close" aria-label="关闭">×</button>' +
        '<h3 class="share-title" id="shareDialogTitle">分享本次测算</h3>' +
        '<p class="share-desc">复制链接发送给他人，打开即可自动还原本次测算参数与结果</p>' +
        '<input class="share-link" type="text" readonly aria-label="分享链接">' +
        '<button type="button" class="share-copy">一键复制链接</button>' +
        '<div class="share-status" role="status" aria-live="polite"></div>' +
      '</div>';
    document.body.appendChild(modal);

    linkInput = modal.querySelector('.share-link');
    copyBtn = modal.querySelector('.share-copy');
    statusEl = modal.querySelector('.share-status');

    modal.querySelector('.share-close').addEventListener('click', closeModal);
    copyBtn.addEventListener('click', copyLink);
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
    });
  }

  function openModal() {
    ensureModal();
    lastFocus = document.activeElement;
    linkInput.value = buildShareLink();
    statusEl.textContent = '';
    copyBtn.textContent = '一键复制链接';
    modal.classList.add('is-open');
    document.body.classList.add('share-lock');
    setTimeout(function () {
      linkInput.focus();
      linkInput.setSelectionRange(0, 0);
      linkInput.scrollLeft = 0;
    }, 30);
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('share-lock');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function fallbackCopy(ok, fail) {
    try {
      linkInput.focus();
      linkInput.select();
      linkInput.setSelectionRange(0, 99999);
      if (document.execCommand('copy')) ok();
      else fail();
    } catch (e) {
      fail();
    }
  }

  function copyLink() {
    var text = linkInput.value;
    var ok = function () {
      statusEl.textContent = '链接已复制';
      copyBtn.textContent = '链接已复制';
      setTimeout(function () {
        copyBtn.textContent = '一键复制链接';
      }, 1800);
    };
    var fail = function () {
      statusEl.textContent = '复制失败，请长按链接手动复制';
    };

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, function () {
        fallbackCopy(ok, fail);
      });
    } else {
      fallbackCopy(ok, fail);
    }
  }

  /* 在结果展示区右上角插入分享按钮 */
  function addTrigger() {
    if (document.querySelector('.share-trigger')) return;

    var grid = document.querySelector('.result-grid');
    if (!grid || !grid.closest) return;
    var panel = grid.closest('.panel');
    if (!panel) return;

    panel.classList.add('share-panel');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'share-trigger';
    btn.textContent = '分享测算';
    btn.addEventListener('click', openModal);
    panel.appendChild(btn);
  }

  function init() {
    addTrigger();
    applyUrlParams();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
