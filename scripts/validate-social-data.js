/*!
 * 社保参数数据层校验脚本
 * 用法：node scripts/validate-social-data.js
 * 说明：无第三方依赖。逐字段无损比对 js/data/social-standards.js 与页面内 var CITIES，
 *      并做结构与一致性检查。任何比对失败以退出码 1 结束。
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..');
var DATA_FILE = path.join(ROOT, 'js', 'data', 'social-standards.js');
var HTML_FILE = path.join(ROOT, 'tools', 'flexible-social-security-calculator.html');

var SHARED_FIELDS = [
  'name', 'pensionMin', 'pensionMax', 'pensionRate',
  'medicalMode', 'medicalFixed', 'medicalMin', 'medicalMax', 'medicalRate',
  'medicalNote', 'medicalRef', 'levels', 'levelHint'
];

var CONFIDENCE_VALUES = ['official', 'derived', 'reference'];
var TIER_MODES = ['default-percent', 'percent-list', 'amount-list', 'any-integer'];
var MUNICIPALITIES = ['北京市', '上海市', '天津市', '重庆市'];

var errors = [];
var warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function isBlank(v) {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

function isYearMonth(v) {
  return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

// 数组按值比较；缺失字段与 undefined 视为等同
function sameValue(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }
  return a === b;
}

function show(v) {
  if (v === undefined) return 'undefined';
  if (Array.isArray(v)) return JSON.stringify(v);
  return JSON.stringify(v);
}

// ---------- 1. 载入数据层 ----------
var social;
try {
  social = require(DATA_FILE);
} catch (e) {
  console.error('无法载入数据文件：' + DATA_FILE);
  console.error(e.message);
  process.exit(1);
}

var records = social && Array.isArray(social.records) ? social.records : [];
console.log('数据文件：js/data/social-standards.js');
console.log('记录条数：' + records.length);

if (records.length !== 25) {
  fail('records 应为 25 条，实际 ' + records.length + ' 条');
}

// ---------- 2. 从页面提取 CITIES ----------
var html;
try {
  html = fs.readFileSync(HTML_FILE, 'utf8');
} catch (e) {
  console.error('无法读取页面文件：' + HTML_FILE);
  console.error(e.message);
  process.exit(1);
}

var match = html.match(/var\s+CITIES\s*=\s*(\[[\s\S]*?\];)/);
var htmlCities;
if (!match) {
  console.error('未能在页面中找到 var CITIES = [...]; 定义');
  process.exit(1);
}

try {
  htmlCities = new Function('return ' + match[1].replace(/;$/, ''))();
} catch (e) {
  console.error('解析页面 CITIES 失败：' + e.message);
  process.exit(1);
}

console.log('页面 CITIES 条数：' + htmlCities.length);

if (htmlCities.length !== 25) {
  fail('页面 CITIES 应为 25 条，实际 ' + htmlCities.length + ' 条');
}

// ---------- 3. 无损比对 ----------
var byName = {};
records.forEach(function (r) {
  if (byName[r.name]) fail('数据中城市名重复：' + r.name);
  byName[r.name] = r;
});

var comparedCount = 0;
htmlCities.forEach(function (city) {
  var rec = byName[city.name];
  if (!rec) {
    fail('数据缺少城市：' + city.name);
    return;
  }
  comparedCount++;
  SHARED_FIELDS.forEach(function (field) {
    var hv = city[field];
    var dv = rec[field];
    if (!sameValue(hv, dv)) {
      fail('字段不一致 -> 城市:' + city.name + ' 字段:' + field +
        ' | HTML值:' + show(hv) + ' | 数据值:' + show(dv));
    }
  });
});

records.forEach(function (r) {
  var found = htmlCities.some(function (c) { return c.name === r.name; });
  if (!found) fail('数据中存在页面没有的城市：' + (r.name || '(空名)'));
});

// ---------- 4. 结构校验 ----------
var idSet = {};
records.forEach(function (r, i) {
  var tag = '记录[' + i + '] ' + (r.name || '(空名)');

  if (isBlank(r.id)) fail(tag + '：id 为空');
  if (!isBlank(r.id)) {
    if (idSet[r.id]) fail(tag + '：id 重复 ' + r.id);
    idSet[r.id] = true;
  }
  if (isBlank(r.province)) fail(tag + '：province 为空');
  if (isBlank(r.regionCode)) fail(tag + '：regionCode 为空');
  if (isBlank(r.periodLabel)) fail(tag + '：periodLabel 为空');

  if (!isYearMonth(r.effectiveFrom)) fail(tag + '：effectiveFrom 不是 YYYY-MM（' + show(r.effectiveFrom) + '）');
  if (r.effectiveTo !== null && !isYearMonth(r.effectiveTo)) {
    fail(tag + '：effectiveTo 应为 null 或 YYYY-MM（' + show(r.effectiveTo) + '）');
  }

  if (typeof r.pensionMin !== 'number' || !(r.pensionMin > 0)) fail(tag + '：pensionMin 应大于 0');
  if (typeof r.pensionMax !== 'number' || r.pensionMax < r.pensionMin) fail(tag + '：pensionMax 应不小于 pensionMin');

  if (r.medicalMode === 'fixed') {
    if (typeof r.medicalFixed !== 'number' || !(r.medicalFixed > 0)) fail(tag + '：fixed 模式 medicalFixed 应大于 0');
  } else if (r.medicalMode === 'ratio') {
    if (typeof r.medicalRate !== 'number' || !(r.medicalRate > 0)) fail(tag + '：ratio 模式 medicalRate 应大于 0');
    var hasBase = (typeof r.medicalMin === 'number' && r.medicalMin > 0) ||
      (typeof r.medicalMax === 'number' && r.medicalMax > 0) ||
      (typeof r.medicalBaseFixed === 'number' && r.medicalBaseFixed > 0);
    if (!hasBase) fail(tag + '：ratio 模式缺少有效医保基数（medicalMin/medicalMax/medicalBaseFixed）');
  } else {
    fail(tag + '：medicalMode 非法（' + show(r.medicalMode) + '）');
  }

  if (CONFIDENCE_VALUES.indexOf(r.medicalConfidence) === -1) {
    fail(tag + '：medicalConfidence 非法（' + show(r.medicalConfidence) + '）');
  }
  if (TIER_MODES.indexOf(r.tierMode) === -1) {
    fail(tag + '：tierMode 非法（' + show(r.tierMode) + '）');
  }
});

// ---------- 5. 警告 ----------
var emptySource = [];
records.forEach(function (r) {
  if (isBlank(r.sourcePensionUrl) || isBlank(r.sourceMedicalUrl)) {
    emptySource.push(r.name);
  }
});
if (emptySource.length) {
  warn('来源链接待补（sourcePensionUrl 或 sourceMedicalUrl 为空）：' + emptySource.join('、'));
}

var refWithoutRef = [];
records.forEach(function (r) {
  if (r.medicalConfidence === 'reference' && r.medicalRef !== true) {
    refWithoutRef.push(r.name);
  }
});
if (refWithoutRef.length) {
  warn('medicalConfidence=reference 但 medicalRef 不为 true：' + refWithoutRef.join('、'));
}

var group = {};
records.forEach(function (r) {
  if (MUNICIPALITIES.indexOf(r.province) > -1) return;
  var key = r.province + '|' + r.effectiveFrom;
  if (!group[key]) group[key] = [];
  group[key].push(r);
});
Object.keys(group).forEach(function (key) {
  var list = group[key];
  if (list.length < 2) return;
  var first = list[0];
  var mismatch = list.filter(function (r) {
    return r.pensionMin !== first.pensionMin || r.pensionMax !== first.pensionMax;
  });
  if (mismatch.length) {
    var detail = list.map(function (r) {
      return r.name + '(' + r.pensionMin + '/' + r.pensionMax + ')';
    }).join('、');
    warn('同省同生效期养老基数不一致：' + key.replace('|', ' ') + ' -> ' + detail);
  }
});

// ---------- 6. 汇总 ----------
var stat = { official: 0, derived: 0, reference: 0 };
records.forEach(function (r) {
  if (stat[r.medicalConfidence] !== undefined) stat[r.medicalConfidence]++;
});

console.log('');
if (warnings.length) {
  console.log('警告（' + warnings.length + '）：');
  warnings.forEach(function (w) { console.log('  [WARN] ' + w); });
  console.log('');
} else {
  console.log('警告（0）：无');
  console.log('');
}

if (errors.length) {
  console.log('错误（' + errors.length + '）：');
  errors.forEach(function (e) { console.log('  [ERROR] ' + e); });
  console.log('');
  console.log('比对城市数：' + comparedCount + ' / ' + records.length);
  console.log('SOCIAL DATA VALIDATION FAILED');
  process.exit(1);
}

console.log('比对城市数：' + comparedCount + ' / 25（逐字段无损比对通过）');
console.log('城市总数：' + records.length);
console.log('confidence 分布：official=' + stat.official + '，derived=' + stat.derived + '，reference=' + stat.reference);
console.log('警告数：' + warnings.length);
console.log('SOCIAL DATA VALIDATION PASSED');
process.exit(0);
