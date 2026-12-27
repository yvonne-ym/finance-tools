(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FinanceFormValidation = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var MAX_SAFE = 9007199254740991;

  /**
   * 解析并校验金额类输入。
   * @param {string|number} raw 输入框原文
   * @param {Object} [options]
   * @param {string} [options.label] 字段中文名
   * @param {boolean} [options.required=false] 是否必填
   * @param {number|null} [options.min] 允许的最小值；默认 0，allowNegative=true 且未传 min 时允许负数；显式传入时以显式值为准
   * @param {number} [options.max=Number.MAX_SAFE_INTEGER] 允许的最大值
   * @param {boolean} [options.integer=false] 是否要求整数（小数仅 warning，不阻断）
   * @param {boolean} [options.positive=false] 是否要求大于 0（用于 0 元没有测算意义的收入字段）
   * @param {boolean} [options.allowNegative=false] 是否允许负数（如 LPR 基点加点）；默认 false 保持原有行为
   * @param {boolean} [options.emptyAsZero=true] 可选字段为空时是否按 0 处理
   * @returns {{ok:boolean, value:number|null, error:string|null, warning:string|null, empty:boolean}}
   */
  function parseAmount(raw, options) {
    var opts = options || {};
    var label = opts.label || '金额';
    var required = opts.required === true;
    var positive = opts.positive === true;
    var allowNegative = opts.allowNegative === true;
    var hasExplicitMin = opts.min != null && opts.min !== '';
    var min = hasExplicitMin ? Number(opts.min) : (allowNegative ? -MAX_SAFE : 0);
    var max = opts.max != null && opts.max !== '' ? Number(opts.max) : MAX_SAFE;
    var emptyAsZero = opts.emptyAsZero !== false;
    var text = raw == null ? '' : String(raw).trim();

    if (text === '') {
      if (required) {
        return { ok: false, value: null, error: '请输入' + label + '，不能为空。', warning: null, empty: false };
      }
      if (emptyAsZero) {
        return { ok: true, value: 0, error: null, warning: null, empty: true };
      }
      return { ok: true, value: null, error: null, warning: null, empty: true };
    }

    var num = Number(text);
    if (isNaN(num)) {
      return { ok: false, value: null, error: '请输入有效的' + label + '，只能填写数字。', warning: null, empty: false };
    }
    if (!isFinite(num) || Math.abs(num) > MAX_SAFE) {
      return { ok: false, value: null, error: label + '数值过大，请确认输入是否正确。', warning: null, empty: false };
    }
    if (num < 0 && !allowNegative) {
      return {
        ok: false,
        value: null,
        error: label + (positive ? '不能为负数，需大于 0。' : '不能为负数。'),
        warning: null,
        empty: false
      };
    }
    if (positive && num <= 0) {
      return { ok: false, value: null, error: label + '需大于 0。', warning: null, empty: false };
    }
    if (isFinite(min) && num < min) {
      return { ok: false, value: null, error: label + '不能小于 ' + min + '。', warning: null, empty: false };
    }
    if (isFinite(max) && num > max) {
      return { ok: false, value: null, error: label + '不能超过 ' + max + '。', warning: null, empty: false };
    }

    var warning = null;
    if (opts.integer === true && Math.floor(num) !== num) {
      warning = label + '需为整数，当前按填写值测算。';
    }

    return { ok: true, value: num, error: null, warning: warning, empty: false };
  }

  /**
   * 防误输入阈值：取兜底值（默认 1,000,000）与基准值 × 100 的较大者。
   * @param {number} base 参考值（如当地社平工资）
   * @param {number} [fallback=1000000]
   */
  function suspectLimit(base, fallback) {
    var floor = fallback != null && isFinite(Number(fallback)) ? Number(fallback) : 1000000;
    var n = Number(base);
    return Math.max(floor, isFinite(n) && n > 0 ? n * 100 : floor);
  }

  /**
   * 校验整数输入（工龄、月数等）：空值处理同 parseAmount，小数与超过上限均阻断。
   * @param {string|number} raw
   * @param {Object} [options]
   * @param {string} [options.label]
   * @param {boolean} [options.required=false]
   * @param {boolean} [options.positive=false] 是否要求大于 0
   * @param {boolean} [options.emptyAsZero=true]
   * @param {number} [options.max] 超过时使用 overMaxError
   * @param {string} [options.decimalError] 小数时的错误文案
   * @param {string} [options.overMaxError] 超过上限时的错误文案
   */
  function checkWholeNumber(raw, options) {
    var opts = options || {};
    var label = opts.label || '数值';
    var base = parseAmount(raw, {
      label: label,
      required: opts.required === true,
      positive: opts.positive === true,
      emptyAsZero: opts.emptyAsZero !== false
    });
    if (!base.ok) return base;
    if (base.empty) return { ok: true, value: 0, error: null, warning: null, empty: true };

    if (Math.floor(base.value) !== base.value) {
      return {
        ok: false,
        value: null,
        error: opts.decimalError || (label + '需为整数。'),
        warning: null,
        empty: false
      };
    }
    if (opts.max != null && isFinite(Number(opts.max)) && base.value > Number(opts.max)) {
      return {
        ok: false,
        value: null,
        error: opts.overMaxError || (label + '不能超过 ' + opts.max + '。'),
        warning: null,
        empty: false
      };
    }
    return { ok: true, value: base.value, error: null, warning: null, empty: false };
  }

  function errorNodeId(input) {
    var id = input && input.id ? input.id : 'field';
    return id + '-error';
  }

  /**
   * 设置或清除字段级错误：红字 + aria-invalid / aria-describedby 关联，不使用浏览器弹窗。
   * @param {HTMLElement} input 输入框
   * @param {string|null} message 错误文案；空值表示清除
   */
  function setFieldError(input, message) {
    if (!input || typeof document === 'undefined') return;
    var nodeId = errorNodeId(input);
    var node = document.getElementById(nodeId);

    if (message) {
      if (!node) {
        node = document.createElement('div');
        node.className = 'hint field-error';
        node.id = nodeId;
        var host = input.closest ? input.closest('.form-item') : null;
        var anchor = input.parentNode;
        if (host && anchor && anchor !== host) {
          // 放在输入行之后，保持“请输入 / 提示”顺序自然
          if (anchor.nextSibling) host.insertBefore(node, anchor.nextSibling);
          else host.appendChild(node);
        } else {
          (host || anchor || document.body).appendChild(node);
        }
      }
      node.textContent = message;
      node.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', nodeId);
    } else {
      if (node) {
        node.hidden = true;
        node.textContent = '';
      }
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }

  /**
   * 设置或清除非阻断字段提示（黄色）：不设置 aria-invalid，不影响计算。
   * @param {HTMLElement} input
   * @param {string|null} message
   */
  function setFieldWarning(input, message) {
    if (!input || typeof document === 'undefined') return;
    var nodeId = (input.id || 'field') + '-warning';
    var node = document.getElementById(nodeId);

    if (message) {
      if (!node) {
        node = document.createElement('div');
        node.className = 'hint field-warning form-warning';
        node.id = nodeId;
        var host = input.closest ? input.closest('.form-item') : null;
        (host || input.parentNode || document.body).appendChild(node);
      }
      node.textContent = message;
      node.hidden = false;
    } else if (node) {
      node.hidden = true;
      node.textContent = '';
    }
  }

  /**
   * 清除容器内所有字段错误（城市/模式切换等场景复用）。
   * @param {HTMLElement} [container] 默认为整个文档
   */
  function clearFieldErrors(container) {
    var root = container || (typeof document !== 'undefined' ? document : null);
    if (!root || !root.querySelectorAll) return;
    Array.prototype.slice.call(root.querySelectorAll('[aria-invalid="true"]')).forEach(function (el) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    });
    Array.prototype.slice.call(root.querySelectorAll('.field-error')).forEach(function (node) {
      node.hidden = true;
      node.textContent = '';
    });
  }

  return {
    MAX_SAFE: MAX_SAFE,
    parseAmount: parseAmount,
    checkWholeNumber: checkWholeNumber,
    suspectLimit: suspectLimit,
    setFieldError: setFieldError,
    setFieldWarning: setFieldWarning,
    clearFieldErrors: clearFieldErrors
  };
});
