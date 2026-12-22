/* 生成「25城灵活就业社保缴费对照表」的静态 tbody 与数据月份。
 * 数据来源：js/data/social-standards.js + js/data/social-standards-store.js（与计算器同一数据源）。
 * 运行：node scripts/generate-social-comparison.js
 * 只替换 HTML 中标记之间的内容，不触碰其它结构；生成的 <tr> 为完整静态 HTML，便于搜索引擎抓取。
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const data = require(path.join(root, 'js', 'data', 'social-standards.js'));
const store = require(path.join(root, 'js', 'data', 'social-standards-store.js'));

const htmlPath = path.join(root, 'tools', 'flexible-social-security-comparison.html');
const ROWS_START = '<!-- SOCIAL_COMPARISON_ROWS_START -->';
const ROWS_END = '<!-- SOCIAL_COMPARISON_ROWS_END -->';
const MONTH_START = '<!-- SOCIAL_COMPARISON_MONTH_START -->';
const MONTH_END = '<!-- SOCIAL_COMPARISON_MONTH_END -->';
const CALCULATOR_URL = 'flexible-social-security-calculator.html';

// 以数据层 updatedAt 决定月份，避免跨月运行时误选下一期间。
const month = String(data.meta.updatedAt || '').slice(0, 7);
if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('meta.updatedAt 不是 YYYY-MM-DD：' + data.meta.updatedAt);

const details = store.getSocialDetails(new Date(month + '-01'));
if (details.length !== 25) throw new Error('当前月份可投影城市应为 25，实际 ' + details.length);

// 已在校验脚本中固定的医保参考月缴（仅这些城市展示，不额外推算其它城市）。
const EXPECTED_MEDICAL = {
  '南京': 412,
  '武汉': 371.18,
  '郑州': 521.6,
  '南昌': 724.94,
  '杭州': 486.59
};

const CONFIDENCE_LABELS = {
  official: '官方依据',
  derived: '按官方规则测算',
  reference: '参考 / 原文待补'
};
const CONFIDENCE_CLASS = {
  official: 'sc-tag-official',
  derived: 'sc-tag-derived',
  reference: 'sc-tag-reference'
};

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(value) {
  const n = Number(value);
  if (!isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function rateText(value) {
  const n = Number(value);
  if (!isFinite(n)) return '';
  return String(n) + '%';
}

function domainOf(url) {
  try {
    return new URL(url).hostname;
  } catch (err) {
    return '';
  }
}

function medicalAmount(record) {
  if (record.medicalMode !== 'ratio') return null;
  const base = Number(record.medicalMin);
  const rate = Number(record.medicalRate);
  if (!(base > 0) || !(rate > 0)) return null;
  const extra = Number(record.medicalExtraMonthly) || 0;
  return Math.round((base * rate / 100 + extra) * 100) / 100;
}

function statusLabel(period) {
  if (!period) return '期间缺失';
  if (period.coverageStatus === 'current-snapshot') return '当前快照，起始月待核';
  if (period.coverageStatus === 'historical-known') {
    return '历史期间 ' + (period.effectiveFrom || '起始月待核') + (period.effectiveTo ? '—' + period.effectiveTo : ' 起');
  }
  if (period.coverageStatus === 'partial-history') return '历史期间未完整结构化';
  return '当前期间，执行月明确';
}

function statusClass(period) {
  if (!period) return '';
  return period.coverageStatus === 'current-snapshot' ? ' sc-tag-snapshot' : '';
}

function pensionCell(record) {
  const range = money(record.pensionMin) + '–' + money(record.pensionMax) + ' 元/月';
  const out = [];
  out.push('<span class="sc-value">' + esc(range) + '</span>');

  if (record.tierMode === 'percent-list' && Array.isArray(record.tierValues) && record.tierValues.length) {
    out.push('<span class="sc-sub">可选档次：' + esc(record.tierValues.map(function (v) { return v + '%'; }).join('、')) + '</span>');
  } else if (record.tierMode === 'amount-list' && Array.isArray(record.tierValues) && record.tierValues.length) {
    out.push('<span class="sc-sub">可选基数：' + esc(record.tierValues.map(money).join('、')) + ' 元/月</span>');
  } else if (record.tierMode === 'any-integer') {
    out.push('<span class="sc-sub">可在上下限之间自选整数基数</span>');
  }

  out.push('<span class="sc-sub">费率 ' + esc(rateText(record.pensionRate)) + '</span>');
  return out.join('\n              ');
}

function medicalCell(record) {
  const out = [];
  if (record.medicalMode === 'fixed') {
    out.push('<span class="sc-value">固定 ' + esc(money(record.medicalFixed)) + ' 元/月</span>');
  } else {
    const same = Number(record.medicalMin) === Number(record.medicalMax);
    const baseText = same
      ? '基数 ' + money(record.medicalMin) + ' 元/月'
      : '基数 ' + money(record.medicalMin) + '–' + money(record.medicalMax) + ' 元/月';
    out.push('<span class="sc-value">' + esc(baseText) + '</span>');
    out.push('<span class="sc-sub">费率 ' + esc(rateText(record.medicalRate)) + '</span>');
    if (Number(record.medicalExtraMonthly) > 0) {
      out.push('<span class="sc-sub">另加大病/固定费用 ' + esc(money(record.medicalExtraMonthly)) + ' 元/月</span>');
    }
    const expected = EXPECTED_MEDICAL[record.name];
    if (expected != null) {
      const amount = medicalAmount(record);
      if (amount == null || Math.abs(amount - expected) > 0.01) {
        throw new Error(record.name + ' 医保测算值与既有校验不一致：生成 ' + amount + '，期望 ' + expected);
      }
      out.push('<span class="sc-value">参考月缴约 ' + esc(money(expected)) + ' 元</span>');
    }
  }
  if (record.medicalNote) {
    out.push('<span class="sc-note">' + esc(record.medicalNote) + '</span>');
  }
  return out.join('\n              ');
}

function sourceLine(label, url, doc, verifiedAt) {
  const href = esc(url);
  const text = '来源：' + esc(domainOf(url) || '未记录域名');
  const parts = [];
  parts.push('<p class="sc-source"><span class="sc-sub">' + esc(label) + '</span>'
    + '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + text + '</a></p>');
  if (doc) parts.push('<p class="sc-sub">文号：' + esc(doc) + '</p>');
  if (verifiedAt) parts.push('<p class="sc-sub">核验日期：' + esc(verifiedAt) + '</p>');
  return parts.join('\n              ');
}

function detailsBlock(pensionPeriod, medicalPeriod) {
  const items = [];
  if (pensionPeriod && pensionPeriod.remark) {
    // 养老 period.remark 是记录级口径备注，历史数据中可能同时包含医保说明，因此按中性标题展示。
    items.push('<p>口径备注：' + esc(pensionPeriod.remark) + '</p>');
  }
  if (pensionPeriod && pensionPeriod.historyNote) {
    items.push('<p>养老历史：' + esc(pensionPeriod.historyNote) + '</p>');
  }
  if (medicalPeriod && medicalPeriod.remark) {
    items.push('<p>医保口径：' + esc(medicalPeriod.remark) + '</p>');
  }
  if (medicalPeriod && medicalPeriod.historyNote) {
    items.push('<p>医保历史：' + esc(medicalPeriod.historyNote) + '</p>');
  }
  if (!items.length) return '';
  return '<details class="sc-details"><summary>口径备注与历史说明</summary>\n                '
    + items.join('\n                ') + '\n              </details>';
}

function buildRow(record) {
  const pension = record.pensionPeriod;
  const medical = record.medicalPeriod;

  const pensionPeriodText = pension
    ? (pension.label || (pension.effectiveFrom ? pension.effectiveFrom + ' 起执行' : '执行月份待核'))
    : '未记录';
  const medicalPeriodText = medical
    ? (medical.effectiveFrom ? medical.effectiveFrom + ' 起执行' : '医保起始月待核')
    : '医保起始月待核';

  const confidence = record.medicalConfidence;
  const confidenceTag = confidence
    ? '<span class="sc-tag ' + (CONFIDENCE_CLASS[confidence] || '') + '">' + esc(CONFIDENCE_LABELS[confidence] || confidence) + '</span>'
    : '';

  const sourceCells = [
    sourceLine('养老来源', record.sourcePensionUrl, pension && pension.source.sourceDoc, pension && pension.source.verifiedAt),
    sourceLine('医保来源', record.sourceMedicalUrl, medical && medical.source.sourceDoc, medical && medical.source.verifiedAt)
  ].join('\n              ');

  return [
    '          <tr>',
    '            <td>',
    '              <span class="sc-city">' + esc(record.name) + '</span>',
    '              <span class="sc-sub">养老：' + esc(pensionPeriodText) + '</span>',
    '              <span class="sc-sub">医保：' + esc(medicalPeriodText) + '</span>',
    '            </td>',
    '            <td>',
    '              ' + pensionCell(record),
    '            </td>',
    '            <td>',
    '              ' + medicalCell(record),
    '            </td>',
    '            <td>',
    '              ' + (confidenceTag ? confidenceTag + '\n              ' : '')
      + '<span class="sc-tag' + statusClass(medical) + '">' + esc(statusLabel(medical)) + '</span>',
    '              <span class="sc-tag">养老已核来源</span>',
    '            </td>',
    '            <td>',
    '              ' + sourceCells,
    '              ' + detailsBlock(pension, medical),
    '            </td>',
    '            <td><a class="sc-go" href="' + CALCULATOR_URL + '">去测算</a></td>',
    '          </tr>'
  ].join('\n');
}

function main() {
  const html = fs.readFileSync(htmlPath, 'utf8');
  if (html.indexOf(ROWS_START) < 0 || html.indexOf(ROWS_END) < 0) {
    throw new Error('未找到表格行标记，请检查 ' + htmlPath);
  }
  if (html.indexOf(MONTH_START) < 0 || html.indexOf(MONTH_END) < 0) {
    throw new Error('未找到数据月份标记，请检查 ' + htmlPath);
  }

  const rows = details.map(buildRow).join('\n');
  const rowsPattern = new RegExp(ROWS_START + '[\\s\\S]*?' + ROWS_END);
  const monthPattern = new RegExp(MONTH_START + '[\\s\\S]*?' + MONTH_END);

  let next = html.replace(rowsPattern, ROWS_START + '\n' + rows + '\n              ' + ROWS_END);
  next = next.replace(monthPattern, MONTH_START + month + MONTH_END);

  fs.writeFileSync(htmlPath, next, 'utf8');

  // 输出生成结果与关键测算值，便于人工快速核对。
  console.log('数据月份：' + month);
  console.log('生成城市数：' + details.length + ' 行');
  console.log('输出文件：' + path.relative(root, htmlPath));
  const snapshotCount = details.filter(function (r) {
    return r.medicalPeriod && r.medicalPeriod.coverageStatus === 'current-snapshot';
  }).length;
  console.log('医保起始月待核：' + snapshotCount + ' 城');

  const checks = [];
  Object.keys(EXPECTED_MEDICAL).forEach(function (name) {
    const record = details.find(function (r) { return r.name === name; });
    const amount = record ? medicalAmount(record) : null;
    const ok = amount != null && Math.abs(amount - EXPECTED_MEDICAL[name]) <= 0.01;
    checks.push(name + '=' + money(amount) + (ok ? ' ✓' : ' ✗（期望 ' + money(EXPECTED_MEDICAL[name]) + '）'));
  });
  console.log('关键测算值：' + checks.join('，'));

  const keyPeriods = ['武汉', '郑州', '南昌', '杭州'].map(function (name) {
    const record = details.find(function (r) { return r.name === name; });
    return name + '=' + (record && record.medicalEffectiveFrom ? record.medicalEffectiveFrom : '待核');
  });
  console.log('医保执行月：' + keyPeriods.join('，'));
}

main();
