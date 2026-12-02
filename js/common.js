/* =============================================================
 * common.js —— 全站公共方法
 * 说明：目前只放最基础的格式化/取值方法，后续新增工具时，
 *      把可复用的逻辑（如日期处理、图表渲染）继续往这里加即可。
 * 注意：本文件必须在工具页的业务脚本之前引入。
 * ============================================================= */

(function (global) {
  'use strict';

  var FinanceTools = {};

  /**
   * 把用户输入安全地转成数字（非数字返回默认值，避免计算出现 NaN）
   * @param {*} value 输入值
   * @param {number} [fallback=0] 无法解析时的默认值
   * @returns {number}
   */
  FinanceTools.toNumber = function (value, fallback) {
    var def = typeof fallback === 'number' ? fallback : 0;
    var num = parseFloat(value);
    return isFinite(num) ? num : def;
  };

  /**
   * 金额格式化：千分位 + 固定小数位
   * @param {number} value
   * @param {number} [digits=2] 小数位数
   * @returns {string}
   */
  FinanceTools.formatMoney = function (value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    var num = FinanceTools.toNumber(value, 0);
    return num.toLocaleString('zh-CN', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  };

  /**
   * 百分比格式化
   * @param {number} value 已是百分制数值，如 12.34 表示 12.34%
   * @param {number} [digits=2] 小数位数
   * @returns {string}
   */
  FinanceTools.formatPercent = function (value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    return FinanceTools.formatMoney(value, d);
  };

  /**
   * 渲染数值到结果元素：自动加千分位 + 2 位小数，负值自动标红
   * @param {HTMLElement} el 结果元素
   * @param {number|null} value 数值；传 null 表示无解，显示 "--"
   * @param {string} [type='money'] 'money' 金额 | 'percent' 百分比
   */
  FinanceTools.renderNumber = function (el, value, type) {
    if (!el) return;
    if (value === null || typeof value === 'undefined' || !isFinite(value)) {
      el.textContent = '--';
      el.classList.remove('is-negative');
      return;
    }
    el.textContent = type === 'percent'
      ? FinanceTools.formatPercent(value)
      : FinanceTools.formatMoney(value);
    // 负值加 class，由 CSS 统一标红
    if (value < 0) {
      el.classList.add('is-negative');
    } else {
      el.classList.remove('is-negative');
    }
  };

  /**
   * 给输入框绑定「实时计算」：输入即触发，无需点按钮
   * @param {HTMLElement} input 输入框/下拉框
   * @param {Function} handler 计算函数
   */
  FinanceTools.bindLiveCalc = function (input, handler) {
    if (!input) return;
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  };

  // 挂载到全局，供各工具页使用
  global.FinanceTools = FinanceTools;
})(window);
