(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FinanceTools = root.FinanceTools || {};
    root.FinanceTools.SocialPensionTarget = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function toNumber(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function clamp(value, min, max) {
    if (max > 0 && value > max) return max;
    if (value < min) return min;
    return value;
  }

  // 固定金额档：取最接近参考基数的档位，距离相同取较低金额
  function pickClosestTier(tiers, reference) {
    if (!Array.isArray(tiers) || !tiers.length) return null;
    var best = toNumber(tiers[0]);
    for (var i = 1; i < tiers.length; i++) {
      var current = toNumber(tiers[i]);
      var diff = Math.abs(current - reference);
      var bestDiff = Math.abs(best - reference);
      if (diff < bestDiff || (diff === bestDiff && current < best)) best = current;
    }
    return best;
  }

  // 解析深链“pension=100”对应的目标养老缴费基数：
  // - 普通百分比城市：100%（percent-list 无 100% 时用计算器默认档）
  // - amount-list（苏州、无锡）：就近固定金额档
  // - any-integer（长沙）：下限 ÷ 0.6 四舍五入并夹在上下限之间
  function resolve(city) {
    if (!city) return null;
    var min = toNumber(city.pensionMin);
    var max = toNumber(city.pensionMax);
    var rate = toNumber(city.pensionRate);
    if (!(min > 0) || !(rate > 0)) return null;

    var reference = min / 0.6;

    if (city.tierMode === 'amount-list' && Array.isArray(city.tierValues) && city.tierValues.length) {
      var tier = pickClosestTier(city.tierValues, reference);
      return {
        mode: 'amount',
        level: tier,
        base: tier,
        pensionMonthly: tier * rate / 100,
        theoreticalBase: reference,
        theoreticalMonthly: reference * rate / 100,
        usedDefaultLevel: false
      };
    }

    if (city.tierMode === 'any-integer') {
      var integer = clamp(Math.round(reference), min, max);
      return {
        mode: 'integer',
        level: null,
        base: integer,
        pensionMonthly: integer * rate / 100,
        theoreticalBase: reference,
        theoreticalMonthly: reference * rate / 100,
        usedDefaultLevel: false
      };
    }

    var levels = Array.isArray(city.levels) && city.levels.length ? city.levels : null;
    var level = 100;
    var usedDefault = false;
    if (levels && levels.indexOf(100) < 0) {
      level = toNumber(levels[0]);
      usedDefault = true;
    }
    var base = reference * level / 100;
    return {
      mode: 'percent',
      level: level,
      base: base,
      pensionMonthly: base * rate / 100,
      theoreticalBase: reference,
      theoreticalMonthly: reference * rate / 100,
      usedDefaultLevel: usedDefault
    };
  }

  return {
    pickClosestTier: pickClosestTier,
    resolve: resolve
  };
});
