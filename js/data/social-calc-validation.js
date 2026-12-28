(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FinanceTools = root.FinanceTools || {};
    root.FinanceTools.SocialCalcValidation = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // 超过安全整数范围后乘法会丢精度，按“数值过大”阻断计算，避免输出看似精确的金额
  var MAX_SAFE = 9007199254740991;

  // 防误输入阈值（不是社保政策上限）：兜底 1,000,000 元/月；已知城市取 max(兜底值, 官方上限 × 100)
  var FALLBACK_SUSPECT_LIMIT = 1000000;

  function suspectLimitFor(max) {
    var upper = Number(max);
    if (!isFinite(upper) || upper <= 0) return FALLBACK_SUSPECT_LIMIT;
    return Math.max(FALLBACK_SUSPECT_LIMIT, upper * 100);
  }

  function formatLimit(value) {
    return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 说明阈值来源：已知城市优先展示“当地官方上限 × 100”，兜底值生效时明确展示兜底金额
  function suspectLimitReason(officialMax, limit) {
    var max = Number(officialMax);
    if (isFinite(max) && max > 0 && max * 100 >= FALLBACK_SUSPECT_LIMIT) {
      return '约为当地官方基数上限 ' + formatLimit(max) + ' 元/月的 100 倍，即 '
        + formatLimit(limit) + ' 元/月';
    }
    return '为系统防误输入兜底阈值 ' + formatLimit(limit) + ' 元/月';
  }

  function suspectError(label, limit, reason) {
    var thresholdText = reason || ('为系统防误输入阈值 ' + formatLimit(limit) + ' 元/月');
    return label + '明显超出合理输入范围（当前阈值' + thresholdText
      + '），请重新输入。该提示仅用于防止多输位数，不是社保官方上限。';
  }

  // 解析输入框原文：区分空值、非数字、负数、非有限值
  function parseNumber(raw) {
    var text = raw == null ? '' : String(raw).trim();
    if (text === '') return { state: 'empty', value: null };
    var num = Number(text);
    if (isNaN(num)) return { state: 'nan', value: null };
    if (!isFinite(num)) return { state: 'infinite', value: null };
    if (num < 0) return { state: 'negative', value: num };
    return { state: 'ok', value: num };
  }

  // 校验基数输入：解析问题返回 error（阻断计算），超出当地范围返回 warning（允许试算）
  function checkBase(raw, options) {
    var opts = options || {};
    var label = opts.label || '数值';
    var parsed = parseNumber(raw);

    if (parsed.state === 'empty') {
      return { ok: false, value: null, error: '请输入' + label + '，不能为空。', warning: null };
    }
    if (parsed.state === 'nan') {
      return { ok: false, value: null, error: '请输入有效的' + label + '，只能填写数字。', warning: null };
    }
    if (parsed.state === 'infinite') {
      return { ok: false, value: null, error: label + '数值过大，请确认输入是否正确。', warning: null };
    }
    if (parsed.state === 'negative') {
      return { ok: false, value: null, error: label + '不能为负数。', warning: null };
    }
    if (parsed.value > MAX_SAFE) {
      return { ok: false, value: null, error: label + '数值过大，请确认输入是否正确。', warning: null };
    }

    // 极端值疑似多输位数：阻断计算；介于官方上限与防误输入阈值之间的仍按范围警告允许试算
    var suspectLimit = opts.suspectLimit != null
      ? Number(opts.suspectLimit)
      : suspectLimitFor(opts.max);
    var suspectReason = opts.suspectReason || suspectLimitReason(opts.max, suspectLimit);
    if (isFinite(suspectLimit) && suspectLimit > 0 && parsed.value > suspectLimit) {
      return {
        ok: false,
        value: null,
        error: suspectError(label, suspectLimit, suspectReason),
        warning: null
      };
    }

    var warnings = [];
    if (opts.integer && Math.floor(parsed.value) !== parsed.value) {
      warnings.push(label + '需为整数；离开输入框后将自动四舍五入。');
    }
    var min = Number(opts.min);
    var max = Number(opts.max);
    if (opts.min != null && opts.min !== '' && isFinite(min) && parsed.value < min) {
      warnings.push(label + '低于当地下限 ' + min + ' 元，仍按填写值试算。');
    }
    if (isFinite(max) && max > 0 && parsed.value > max) {
      warnings.push(label + '高于当地上限 ' + max + ' 元，仍按填写值试算。');
    }

    return {
      ok: true,
      value: parsed.value,
      error: null,
      warning: warnings.length ? warnings.join(' ') : null
    };
  }

  // 费率：负数、非数字、非有限值、超过 100% 均阻断计算
  function checkRate(raw, label) {
    var parsed = parseNumber(raw);
    if (parsed.state === 'empty') return { ok: false, error: '请输入' + label + '。' };
    if (parsed.state === 'nan') return { ok: false, error: '请输入有效的' + label + '，只能填写数字。' };
    if (parsed.state === 'infinite') return { ok: false, error: label + '数值过大，请确认输入是否正确。' };
    if (parsed.state === 'negative') return { ok: false, error: label + '不能为负数。' };
    if (parsed.value > 100) return { ok: false, error: label + '不能超过 100%。' };
    return { ok: true, value: parsed.value, error: null };
  }

  // 「其他城市」参数：返回 { 字段名: 错误文案 }
  // mode: 'custom' 时上下限仅作提示阈值；level/integer 等模式依赖上下限推导养老基数，必须为正数
  // medicalMode: 'fixed' 时隐藏医保比例输入且不校验，otherMedicalBase 作为每月固定金额
  function validateOtherCity(other, mode) {
    var src = other || {};
    var errors = {};
    var customMode = mode === 'custom';
    var medicalFixed = src.medicalMode === 'fixed';
    var pMin = parseNumber(src.pensionMin);
    var pMax = parseNumber(src.pensionMax);
    var pRate = checkRate(src.pensionRate, '养老缴费比例');
    var mBase = parseNumber(src.medicalBase);
    var mRate = checkRate(src.medicalRate, '医保缴费比例');

    var minEmptyMsg = customMode
      ? '请输入有效的养老基数下限（0 或正数）。'
      : '请输入有效的养老基数下限（正数）。';
    var maxEmptyMsg = customMode
      ? '请输入有效的养老基数上限（0 或正数）。'
      : '请输入有效的养老基数上限（正数）。';
    if (pMin.state !== 'ok') errors.otherPensionMin = minEmptyMsg;
    if (pMax.state !== 'ok') errors.otherPensionMax = maxEmptyMsg;
    if (pMin.state === 'ok' && pMin.value > MAX_SAFE) errors.otherPensionMin = '养老基数下限数值过大，请确认输入是否正确。';
    if (pMax.state === 'ok' && pMax.value > MAX_SAFE) errors.otherPensionMax = '养老基数上限数值过大，请确认输入是否正确。';
    // 其他城市无官方上限可参考，统一使用 1,000,000 元/月兜底阈值防误输入
    if (pMin.state === 'ok' && pMin.value <= MAX_SAFE && pMin.value > FALLBACK_SUSPECT_LIMIT) {
      errors.otherPensionMin = suspectError('养老基数下限', FALLBACK_SUSPECT_LIMIT);
    }
    if (pMax.state === 'ok' && pMax.value <= MAX_SAFE && pMax.value > FALLBACK_SUSPECT_LIMIT) {
      errors.otherPensionMax = suspectError('养老基数上限', FALLBACK_SUSPECT_LIMIT);
    }
    // 非自定义模式下，上下限为 0 会静默推导出 0 元养老基数，必须阻断
    if (!customMode && pMin.state === 'ok' && pMin.value === 0 && !errors.otherPensionMin) {
      errors.otherPensionMin = '养老基数下限必须大于 0；按档次/整数基数模式需用上下限推导养老基数。';
    }
    if (!customMode && pMax.state === 'ok' && pMax.value === 0 && !errors.otherPensionMax) {
      errors.otherPensionMax = '养老基数上限必须大于 0；按档次/整数基数模式需用上下限推导养老基数。';
    }
    if (!errors.otherPensionMax && pMin.state === 'ok' && pMax.state === 'ok' && pMax.value < pMin.value) {
      errors.otherPensionMax = '养老基数上限不能小于下限。';
    }
    if (!pRate.ok) errors.otherPensionRate = pRate.error;

    // 医保基数（比例模式）/ 每月固定额（固定额模式）：勾选医保时必须为大于 0 的有效数字
    var medicalLabel = medicalFixed ? '医保每月固定缴费金额' : '医保缴费基数';
    if (mBase.state === 'empty') {
      errors.otherMedicalBase = '请输入' + medicalLabel + '，不能为空。';
    } else if (mBase.state === 'nan') {
      errors.otherMedicalBase = '请输入有效的' + medicalLabel + '，只能填写数字。';
    } else if (mBase.state === 'infinite') {
      errors.otherMedicalBase = medicalLabel + '数值过大，请确认输入是否正确。';
    } else if (mBase.state === 'negative') {
      errors.otherMedicalBase = medicalLabel + '不能为负数。';
    } else if (mBase.state === 'ok' && mBase.value === 0) {
      errors.otherMedicalBase = medicalLabel + '必须大于 0。';
    } else if (mBase.state === 'ok' && mBase.value > MAX_SAFE) {
      errors.otherMedicalBase = medicalLabel + '数值过大，请确认输入是否正确。';
    } else if (mBase.state === 'ok' && mBase.value <= MAX_SAFE && mBase.value > FALLBACK_SUSPECT_LIMIT) {
      errors.otherMedicalBase = suspectError(medicalLabel, FALLBACK_SUSPECT_LIMIT);
    }
    // 固定额模式不参与比例计算，不校验（隐藏的）医保比例
    if (!medicalFixed && !mRate.ok) errors.otherMedicalRate = mRate.error;
    return errors;
  }

  // 失焦/change 归一化：空值与非数字返回 null（由调用方恢复默认档）；小数四舍五入；越界夹到边界
  function normalizeInteger(raw, min, max) {
    var parsed = parseNumber(raw);
    if (parsed.state === 'empty' || parsed.state === 'nan' || parsed.state === 'infinite') return null;
    var value = Math.round(parsed.value);
    var lo = Number(min);
    var hi = Number(max);
    if (isFinite(lo) && value < lo) value = lo;
    if (isFinite(hi) && hi > 0 && value > hi) value = hi;
    return value;
  }

  // 只校验当前参与计算的字段：未勾选险种、未启用的模式（隐藏输入）不参与校验
  function validateForm(state) {
    var s = state || {};
    var city = s.city || {};
    var result = { fields: {}, pensionBlocked: false, medicalBlocked: false };

    function blockPension(field, message) {
      result.fields[field] = message;
      result.pensionBlocked = true;
    }
    function blockMedical(field, message) {
      result.fields[field] = message;
      result.medicalBlocked = true;
    }

    if (city.isOther) {
      var otherErrors = validateOtherCity(s.other || {}, s.mode);
      Object.keys(otherErrors).forEach(function (field) {
        var isMedical = field.toLowerCase().indexOf('medical') > -1;
        if (isMedical) {
          if (s.medicalEnabled) blockMedical(field, otherErrors[field]);
        } else if (s.pensionEnabled) {
          blockPension(field, otherErrors[field]);
        }
      });
    }

    // 已知城市按“官方上限 × 100（不低于兜底值）”防误输入；其他城市无官方上限可参考，用兜底值
    var pensionSuspect = city.isOther ? FALLBACK_SUSPECT_LIMIT : suspectLimitFor(city.pensionMax);
    var medicalSuspect = city.isOther ? FALLBACK_SUSPECT_LIMIT : suspectLimitFor(city.medicalMax);

    if (s.pensionEnabled && s.mode === 'custom') {
      var customPension = checkBase(s.customPensionBase, {
        label: '养老缴费基数', min: city.pensionMin, max: city.pensionMax, suspectLimit: pensionSuspect
      });
      if (!customPension.ok) blockPension('customPensionBase', customPension.error);
    }

    if (s.pensionEnabled && s.mode === 'integer') {
      var integerBase = checkBase(s.integerBase, {
        label: '长沙养老基数', min: city.pensionMin, max: city.pensionMax, integer: true,
        suspectLimit: pensionSuspect
      });
      if (!integerBase.ok) blockPension('integerPensionBase', integerBase.error);
    }

    if (s.medicalEnabled && s.medicalMode === 'custom') {
      var customMedical = checkBase(s.customMedicalBase, {
        label: '医保缴费基数', min: city.medicalMin, max: city.medicalMax, suspectLimit: medicalSuspect
      });
      if (!customMedical.ok) blockMedical('customMedicalBase', customMedical.error);
    }

    return result;
  }

  return {
    MAX_SAFE: MAX_SAFE,
    FALLBACK_SUSPECT_LIMIT: FALLBACK_SUSPECT_LIMIT,
    suspectLimitFor: suspectLimitFor,
    suspectLimitReason: suspectLimitReason,
    parseNumber: parseNumber,
    checkBase: checkBase,
    checkRate: checkRate,
    validateOtherCity: validateOtherCity,
    normalizeInteger: normalizeInteger,
    validateForm: validateForm
  };
});
