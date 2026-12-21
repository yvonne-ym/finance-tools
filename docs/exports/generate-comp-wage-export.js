/* 导出“统计口径 / 人社税务口径 / 用途指引”核对表。
 * 数据来源：js/data/social-standards.js + social-standards-store.js。
 * 运行：node docs/exports/generate-comp-wage-export.js
 * docs 目录不会被 GitHub Actions 同步到 OSS。
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const SS = require(path.join(root, 'js', 'data', 'social-standards-store.js'));

const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
const CONF_LABELS = {
  official: '官方文件明确用于补偿封顶',
  derived: '官方统计数据（月值为年值折算或取整）',
  reference: '相关工资口径，适用前需核对'
};
const rows = SS.getCompensationRecords()
  .slice()
  .sort((a, b) => String(a.regionCode || '').localeCompare(String(b.regionCode || '')));
const socialMap = SS.getSocialDetailMap();

function num(v, digits) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return '';
  const d = digits == null ? (Number.isInteger(n) ? 0 : 2) : digits;
  return n.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function wageText(yearly, monthly) {
  const y = yearly != null ? num(yearly) : '';
  const m = monthly != null ? num(monthly, 2) : '';
  if (y && m) return y + ' 元/年；' + m + ' 元/月';
  if (y) return y + ' 元/年';
  if (m) return m + ' 元/月';
  return '未收录';
}

function escapeMd(s) {
  return String(s == null ? '' : s)
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');
}

function csvCell(v) {
  return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
}

// 取人社/社保口径工资：优先独立的 avgWageFull* 字段；若补偿金主序列本身就是人社口径，则使用主序列。
function getHrWage(r, caliber, social) {
  const fullY = Number(social.avgWageFullYearly) > 0 ? Number(social.avgWageFullYearly) : null;
  const fullM = Number(social.avgWageFullMonthly) > 0 ? Number(social.avgWageFullMonthly) : null;

  if (fullY != null || fullM != null) {
    // 上海/天津的 comp 与人社全口径是同一组数，避免重复展示。
    const sameAsComp =
      (fullY != null && Math.abs(fullY - Number(r.avgWageCompYearly || 0)) < 1) ||
      (fullM != null && Math.abs(fullM - Number(r.avgWageCompMonthly || 0)) < 0.01);
    if (!(caliber.group === 'hr-tax' && sameAsComp)) {
      return {
        label: social.avgWageFullUsage === 'medical-only'
          ? '职工医保和大病保险专用全口径月平均工资（仅供医保用途）'
          : '全口径城镇单位就业人员平均工资（社保数据层）',
        yearly: fullY,
        monthly: fullM
      };
    }
  }

  if (caliber.group === 'hr-tax') {
    return { label: caliber.scopeLabel, yearly: caliber.yearly, monthly: caliber.monthly };
  }

  return { label: '', yearly: null, monthly: null };
}

const csvHeader = [
  '城市', '省份', '行政区划代码', '数据年度',
  '统计口径说明', '统计年工资', '统计月工资',
  '人社/社保口径说明', '人社年工资', '人社月工资',
  '养老基数下限', '养老基数上限',
  '补偿封顶用途', '个税免税用途', '社保基数用途',
  '数据级别', '税务口径标记', '发布日期', '文件落款日期', '核验日期', '来源链接', '补偿用途依据链接', '备注'
];
const csvLines = [csvHeader.map(csvCell).join(',')];

const md = [];
md.push('# 25 城工资口径与用途核对表（统计 / 人社税务 / 社保基数）');
md.push('');
md.push(`> 导出自站点数据（${today}）。同一城市可能同时存在统计口径、人社全口径和社保缴费基数，不能混作同一列横向比较。`);
md.push('> 补偿封顶、个税免税的最终执行口径以当地人社、税务官方文件为准；标注“需核对”的城市请优先核验来源。');
md.push('');
md.push('| 城市 | 年度 | 统计口径工资 | 人社/社保口径工资 | 养老基数上下限(元/月) | 用途指引（补偿封顶 / 个税免税 / 社保基数） | 来源与备注 |');
md.push('| --- | --- | --- | --- | --- | --- | --- |');

rows.forEach((r) => {
  const social = socialMap[r.name] || {};
  const caliber = SS.getWageCaliber(r);
  const guide = SS.getWageUsageGuide(r, social);
  const hr = getHrWage(r, caliber, social);

  const isStat = caliber.group === 'statistics';
  const statLabel = isStat ? caliber.scopeLabel : '未单列（当前参考序列为人社/税务口径）';
  const statWage = isStat ? wageText(caliber.yearly, caliber.monthly) : '—';
  const hrLabel = hr.label || '未单列全口径/职工平均工资';
  const hrWage = (hr.yearly != null || hr.monthly != null) ? wageText(hr.yearly, hr.monthly) : '—';
  const pension = (guide.socialBase.pensionMin && guide.socialBase.pensionMax)
    ? num(guide.socialBase.pensionMin) + '–' + num(guide.socialBase.pensionMax)
    : '未完整维护';

  const usage = [
    '补偿：' + guide.severance.text,
    '个税：' + guide.incomeTax.text,
    '社保：' + guide.socialBase.text
  ].join('<br>');

  const source = r.sourceCompUrl ? `[官方链接](${r.sourceCompUrl})` : '—';
  const sourceNote = [
    `级别：${CONF_LABELS[r.compConfidence] || r.compConfidence || '—'}`,
    `发布 ${r.compPublishedAt || '—'}；文件落款 ${r.compDocumentDate || '—'}；核验 ${r.compVerifiedAt || '—'}`,
    source,
    r.compUsageEvidenceUrl ? `[补偿用途依据](${r.compUsageEvidenceUrl})` : '',
    r.compRemark || ''
  ].filter(Boolean).join('<br>');

  md.push('| ' + [
    r.name,
    r.compWageYear ? r.compWageYear + '年' : '—',
    escapeMd(statLabel) + '<br>' + escapeMd(statWage),
    escapeMd(hrLabel) + '<br>' + escapeMd(hrWage),
    pension,
    escapeMd(usage),
    escapeMd(sourceNote)
  ].join(' | ') + ' |');

  csvLines.push([
    r.name,
    r.province,
    r.regionCode,
    r.compWageYear,
    statLabel,
    isStat && caliber.yearly != null ? caliber.yearly : '',
    isStat && caliber.monthly != null ? caliber.monthly : '',
    hrLabel,
    hr.yearly || '',
    hr.monthly || '',
    guide.socialBase.pensionMin || '',
    guide.socialBase.pensionMax || '',
    guide.severance.text,
    guide.incomeTax.text,
    guide.socialBase.text,
    CONF_LABELS[r.compConfidence] || r.compConfidence || '',
    r.taxUsage || '',
    r.compPublishedAt || '',
    r.compDocumentDate || '',
    r.compVerifiedAt || '',
    r.sourceCompUrl || '',
    r.compUsageEvidenceUrl || '',
    r.compRemark || ''
  ].map(csvCell).join(','));
});

const mdName = `全国工资口径与用途核对表-${today}.md`;
const csvName = `全国工资口径与用途核对表-${today}.csv`;
fs.writeFileSync(path.join(__dirname, mdName), md.join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(__dirname, csvName), '﻿' + csvLines.join('\r\n'), 'utf8');

console.log(`generated ${rows.length} rows:`);
console.log(' -', mdName);
console.log(' -', csvName);
