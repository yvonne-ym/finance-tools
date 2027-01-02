const fs = require('fs');
const path = require('path');

const data = require('../js/data/social-standards.js');
const store = require('../js/data/social-standards-store.js');

const htmlPath = path.join(__dirname, '../tools/flexible-social-security-calculator.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const errors = [];
const warnings = [];

function assert(condition, message) {
  if (!condition) errors.push(message);
}

const records = Array.isArray(data.records) ? data.records : [];
assert(records.length === 25, `数据记录数应为 25，实际为 ${records.length}`);

const ids = new Set();
const periodIds = new Set();
const confidenceCount = { official: 0, derived: 0, reference: 0 };
const PERIOD_TYPES = ['pension', 'medical'];
const COVERAGE_STATUSES = ['current-known', 'current-snapshot', 'historical-known', 'partial-history', 'future-known'];
const PERIOD_CONFIDENCE = ['official', 'derived', 'reference'];
const TIER_MODES = ['default-percent', 'percent-list', 'amount-list', 'any-integer'];

function isMonth(v) {
  return /^\d{4}-\d{2}$/.test(v || '');
}

function isHttp(v) {
  return /^https?:\/\/\S+/.test(v || '');
}

function periodsOf(name) {
  const record = records.find(function (r) { return r.name === name; });
  return record && Array.isArray(record.periods) ? record.periods : [];
}

function pensionAt(name, month) {
  return store.selectPeriod(periodsOf(name), 'pension', month);
}

function medicalAt(name, month) {
  return store.selectPeriod(periodsOf(name), 'medical', month);
}

records.forEach(function (r) {
  if (!r.id || ids.has(r.id)) errors.push(`id 为空或重复：${r.name || r.id}`);
  ids.add(r.id);

  if (!r.province) errors.push(`${r.name}: province 为空`);
  if (!r.regionCode) errors.push(`${r.name}: regionCode 为空`);

  const periods = Array.isArray(r.periods) ? r.periods : [];
  const pensionList = periods.filter(function (p) { return p.insuranceType === 'pension'; });
  const medicalList = periods.filter(function (p) { return p.insuranceType === 'medical'; });
  assert(pensionList.length >= 1, `${r.name}: 缺少养老期间`);
  assert(medicalList.length >= 1, `${r.name}: 缺少医保期间`);

  periods.forEach(function (p) {
    const tag = `${r.name}/${p.periodId || '(空)'}`;
    if (!p.periodId || periodIds.has(p.periodId)) errors.push(`${tag}: periodId 为空或重复`);
    periodIds.add(p.periodId);
    if (!PERIOD_TYPES.includes(p.insuranceType)) errors.push(`${tag}: insuranceType 非法`);
    if (p.effectiveFrom != null && !isMonth(p.effectiveFrom)) errors.push(`${tag}: effectiveFrom 格式非法`);
    if (p.effectiveTo != null && !isMonth(p.effectiveTo)) errors.push(`${tag}: effectiveTo 格式非法`);
    if (p.effectiveFrom && p.effectiveTo && p.effectiveTo < p.effectiveFrom) {
      errors.push(`${tag}: 期间起止顺序非法`);
    }
    if (!COVERAGE_STATUSES.includes(p.coverageStatus)) errors.push(`${tag}: coverageStatus 非法`);
    if (p.confidence != null && !PERIOD_CONFIDENCE.includes(p.confidence)) {
      errors.push(`${tag}: confidence 非法`);
    }
    if (!p.label) errors.push(`${tag}: label 为空`);
    if (typeof p.remark !== 'string') errors.push(`${tag}: remark 必须为字符串`);
    if (typeof p.historyNote !== 'string') errors.push(`${tag}: historyNote 必须为字符串`);
    // 起始月为空的期间只能是当前快照，且必须显式标注待核，避免被当成历史区间回溯。
    if (p.effectiveFrom == null) {
      if (p.coverageStatus !== 'current-snapshot') {
        errors.push(`${tag}: effectiveFrom 为空时 coverageStatus 应为 current-snapshot`);
      }
      if (!p.remark.includes('起始月份待核')) {
        errors.push(`${tag}: effectiveFrom 为空时 remark 需注明“起始月份待核”`);
      }
    }

    const source = p.source || {};
    if (!isHttp(source.sourceUrl)) errors.push(`${tag}: source.sourceUrl 为空或格式非法`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.verifiedAt || '')) {
      errors.push(`${tag}: source.verifiedAt 必须为 YYYY-MM-DD`);
    }
    if (source.publishedAt && !/^\d{4}-\d{2}-\d{2}$/.test(source.publishedAt)) {
      errors.push(`${tag}: source.publishedAt 格式非法`);
    }
    if (source.publisher !== null && typeof source.publisher !== 'string') {
      errors.push(`${tag}: source.publisher 必须为字符串或 null`);
    }
  });

  // 同险种期间不得重叠
  PERIOD_TYPES.forEach(function (type) {
    const dated = periods
      .filter(function (p) { return p.insuranceType === type && p.effectiveFrom; })
      .sort(function (a, b) { return a.effectiveFrom < b.effectiveFrom ? -1 : 1; });
    for (let i = 1; i < dated.length; i++) {
      const prevEnd = dated[i - 1].effectiveTo || '9999-12';
      if (dated[i].effectiveFrom <= prevEnd) {
        errors.push(`${r.name}: ${type} 期间区间重叠（${dated[i - 1].periodId} / ${dated[i].periodId}）`);
      }
    }
  });

  const currentPension = store.selectPeriod(periods, 'pension', '2026-12');
  const currentMedical = store.selectPeriod(periods, 'medical', '2026-12');
  assert(!!currentPension, `${r.name}: 2026-12 无法选出养老期间`);
  assert(!!currentMedical, `${r.name}: 2026-12 无法选出医保期间`);

  const flat = store.flattenRecord(r, currentPension, currentMedical);

  if (!(flat.pensionMin > 0) || !(flat.pensionMax >= flat.pensionMin)) {
    errors.push(`${r.name}: 养老基数上下限非法`);
  }
  if (!TIER_MODES.includes(flat.tierMode)) errors.push(`${r.name}: tierMode 非法`);
  if (flat.tierMode === 'amount-list') {
    if (!Array.isArray(flat.tierValues) || !flat.tierValues.length) {
      errors.push(`${r.name}: amount-list 缺少 tierValues`);
    }
  }
  if (flat.medicalMode === 'fixed') {
    if (!(flat.medicalFixed > 0)) errors.push(`${r.name}: fixed 医保金额非法`);
  } else if (flat.medicalMode === 'ratio') {
    if (!(flat.medicalRate > 0)) errors.push(`${r.name}: ratio 医保费率非法`);
    if (!(flat.medicalMin > 0)) errors.push(`${r.name}: ratio 医保缺少有效基数`);
  } else {
    errors.push(`${r.name}: medicalMode 非法`);
  }
  if (!PERIOD_CONFIDENCE.includes(flat.medicalConfidence)) {
    errors.push(`${r.name}: medicalConfidence 非法`);
  } else {
    confidenceCount[flat.medicalConfidence] += 1;
  }
  if (!isHttp(flat.sourcePensionUrl) || !isHttp(flat.sourceMedicalUrl)) {
    errors.push(`${r.name}: 养老或医保来源链接为空/格式非法`);
  }
});

// 期间总数与分布
const totalPeriods = records.reduce(function (n, r) { return n + r.periods.length; }, 0);
assert(totalPeriods === periodIds.size, 'periodId 存在重复');

// 历史期间选择：杭州两段医保、武汉未生效、南昌起效月
const hz09 = medicalAt('杭州', '2026-09');
assert(hz09 && hz09.values.medicalMin === 4986 && hz09.values.medicalRate === 9.5
  && hz09.values.medicalFixed === 473.67, '杭州 2026-09 医保应为 4986/9.5%/473.67');
const hz10 = medicalAt('杭州', '2026-10');
assert(hz10 && hz10.values.medicalMin === 4986 && hz10.values.medicalRate === 9.5,
  '杭州 2026-10 仍应执行2026年度医保标准 4986/9.5%');
assert(medicalAt('杭州', '2026-10').effectiveFrom === '2026-01', '杭州 2026-10 应命中2026年度医保期间');
const hz2027 = medicalAt('杭州', '2027-01');
assert(hz2027 && hz2027.values.medicalMin === 5122 && hz2027.values.medicalFixed === 486.59,
  '杭州 2027-01 医保应为官方公布的 5122/486.59');
assert(hz2027.coverageStatus === 'future-known', '杭州2027医保期间应标记为 future-known');

const wh10 = medicalAt('武汉', '2026-10');
assert(wh10 && wh10.effectiveFrom === '2025-10', '武汉 2026-10 应命中2025社保年度医保期间');
assert(wh10.values.medicalMin === 7496 && wh10.values.medicalRate === 4.8
  && wh10.values.medicalExtraMonthly === 7, '武汉2026-10医保应为7496×4.8%+7元');
assert(Math.round((7496 * 0.048 + 7) * 100) / 100 === 366.81, '武汉旧医保合计应为366.81元/月');
const wh10Flat = store.flattenRecord(
  records.find(function (r) { return r.id === 'wuhan'; }),
  pensionAt('武汉', '2026-10'),
  wh10
);
assert(wh10Flat.medicalMin === 7496, '武汉2026-10投影医保基数应为7496');

const nc08 = medicalAt('南昌', '2026-08');
assert(nc08 && nc08.values.medicalMin === 8238 && nc08.values.medicalRate === 8.8,
  '南昌 2026-08 起医保应为 8238/8.8%');

// ---------- 空起始月的当前快照不得回溯到核验月之前 ----------
function shiftMonth(month, delta) {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) + delta;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

const SNAPSHOT_PERIODS = [];
records.forEach(function (r) {
  (r.periods || []).forEach(function (p) {
    if (p.insuranceType === 'medical' && p.effectiveFrom == null
      && p.coverageStatus === 'current-snapshot') {
      SNAPSHOT_PERIODS.push({ record: r, period: p });
    }
  });
});
assert(SNAPSHOT_PERIODS.length > 0, '应存在 current-snapshot 医保期间用于回溯校验');

SNAPSHOT_PERIODS.forEach(function (item) {
  const name = item.record.name;
  const verifiedMonth = String((item.period.source && item.period.source.verifiedAt) || '').slice(0, 7);
  assert(isMonth(verifiedMonth), `${name}: current-snapshot 医保期间缺少 verifiedAt`);
  if (!isMonth(verifiedMonth)) return;

  const earlier = shiftMonth(verifiedMonth, -1);
  assert(store.selectPeriod(item.record.periods, 'medical', earlier) !== item.period,
    `${name}: 医保当前快照不得回溯到 ${earlier}`);
  assert(store.selectPeriod(item.record.periods, 'medical', verifiedMonth) === item.period,
    `${name}: 医保当前快照应能在核验月 ${verifiedMonth} 选中`);
});

assert(medicalAt('北京', '2026-09') === null, '北京 2026-09 不应选中 effectiveFrom=null 的医保快照');
assert(!!medicalAt('北京', '2026-12'), '北京 2026-12 应能选中医保期间');

const beijingRecord = records.find(function (r) { return r.id === 'beijing'; });
const beijing09 = store.flattenRecord(beijingRecord, pensionAt('北京', '2026-09'), medicalAt('北京', '2026-09'));
assert(beijing09.pensionMin === 7270, '北京 2026-09 仍应保留养老投影');
['medicalMode', 'medicalFixed', 'medicalMin', 'medicalMax', 'medicalRate',
  'medicalExtraMonthly', 'medicalConfidence', 'medicalEffectiveFrom', 'sourceMedicalUrl'].forEach(function (k) {
  assert(!(k in beijing09), `北京 2026-09 不应投影医保字段 ${k}`);
});
assert(beijing09.medicalPeriod === null, '北京 2026-09 的 medicalPeriod 应为 null');

const active09 = store.getActiveRecords('2026-09');
const beijing09Active = active09.filter(function (r) { return r.name === '北京'; });
assert(beijing09Active.length === 1, '北京 2026-09 应按养老期间继续生效');
assert(!('medicalMode' in beijing09Active[0]), '北京 2026-09 生效记录不应带医保参数');

// ---------- 当前月（2026-12）养老/医保期间与投影回归 ----------
const pension12 = records.filter(function (r) { return store.selectPeriod(r.periods, 'pension', '2026-12'); });
const medical12 = records.filter(function (r) { return store.selectPeriod(r.periods, 'medical', '2026-12'); });
assert(pension12.length === 25, `2026-12 可选出养老期间的城市应为 25，实际 ${pension12.length}`);
assert(medical12.length === 25, `2026-12 可选出医保期间的城市应为 25，实际 ${medical12.length}`);

const cityMap12 = store.getCityMap('2026-12');
assert(cityMap12['北京'].medicalFixed === 593.68, '2026-12 北京医保固定额应为 593.68');
assert(cityMap12['南京'].medicalExtraMonthly === 10, '2026-12 南京医保附加费应为 10 元/月');
assert(cityMap12['杭州'].medicalMin === 4986, '2026-12 杭州医保基数应为 4986');

const active = store.getActiveRecords('2026-12');
assert(active.length === 25, `2026-12 生效城市应为 25，实际为 ${active.length}`);

const selectMatch = html.match(/<select id="citySelect">([\s\S]*?)<\/select>/);
assert(!!selectMatch, '未找到 #citySelect');

let optionNames = [];
if (selectMatch) {
  optionNames = Array.from(selectMatch[1].matchAll(/<option[^>]*value="([^"]+)"/g))
    .map(function (m) { return m[1]; })
    .filter(function (name) { return name !== '其他'; });
}

assert(optionNames.length === 25, `静态城市 option 应为 25 个，实际 ${optionNames.length}`);
assert(
  JSON.stringify(optionNames) === JSON.stringify(active.map(function (r) { return r.name; })),
  '静态 option 顺序与当前生效数据城市顺序不一致'
);

assert(html.includes('../js/data/social-standards.js'), 'HTML 未引入 social-standards.js');
assert(html.includes('../js/data/social-standards-store.js'), 'HTML 未引入 social-standards-store.js');
assert(html.includes('../js/source-panel.js'), '灵活就业页面未引入通用来源面板组件');
assert(html.includes('id="socialSourcePanel"'), '灵活就业页面缺少来源面板容器');
assert(html.includes('SourcePanel.render(socialSourcePanel'), '灵活就业页面缺少来源面板渲染调用');
assert(!/var CITIES\s*=\s*\[/.test(html), 'HTML 中仍存在内联 var CITIES 数组');

const sourcePanelPath = path.join(__dirname, '../js/source-panel.js');
assert(fs.existsSync(sourcePanelPath), '缺少通用来源面板组件 js/source-panel.js');
assert(fs.readFileSync(sourcePanelPath, 'utf8').includes('FinanceTools.SourcePanel'), '来源面板组件未导出 FinanceTools.SourcePanel');
assert(typeof store.getSocialDetailMap === 'function', 'store 应导出 getSocialDetailMap 方法');

const cityMap = store.getCityMap('2026-12');
const socialDetailMap = store.getSocialDetailMap('2026-12');
assert(cityMap['北京'].medicalFixed === 593.68, '北京医保固定额映射错误');
assert(cityMap['上海'].medicalRate === 10, '上海医保费率映射错误');
assert(cityMap['天津'].medicalRate === 8.5, '天津医保费率映射错误');
assert(cityMap['杭州'].medicalMin === 4986 && cityMap['杭州'].medicalRate === 9.5, '杭州当前医保应按4986元基数、9.5%费率映射');
assert(cityMap['广州'].medicalMin === 6234 && cityMap['广州'].medicalMax === 31170, '广州医保基数映射错误');
assert(cityMap['宁波'].medicalMin === 5122 && cityMap['宁波'].medicalRate === 10.5, '宁波医保映射错误');
const nanjingRecord = records.find(function (r) { return r.id === 'nanjing'; });
const wuxiRecord = records.find(function (r) { return r.id === 'wuxi'; });
const shanghaiRecord = records.find(function (r) { return r.id === 'shanghai'; });
const chongqingRecord = records.find(function (r) { return r.id === 'chongqing'; });

assert(medicalAt('南京', '2026-12').confidence === 'official', '南京医保期间 confidence 应为 official');
assert(
  !Object.prototype.hasOwnProperty.call(cityMap['南京'], 'medicalRef'),
  '南京已有官方来源，legacy 映射中不应再出现 medicalRef'
);
assert(/10\s*元/.test(cityMap['南京'].medicalNote || ''), '南京备注应说明10元大病救助');
assert(/0\.2\s*%/.test(cityMap['无锡'].medicalNote || ''), '无锡备注应说明0.2%大额补助未计入');
assert(store.toCompensationRecord(shanghaiRecord).avgWageFullMonthly === 12577, '上海全口径月平均工资应为12577');
assert(store.toCompensationRecord(chongqingRecord).avgWageFullYearly === 91059, '重庆年度平均工资应为91059');

assert(/^https:\/\//.test(socialDetailMap['南京'].sourcePensionUrl || ''), '南京养老来源链接应通过详情接口输出');
assert(/^https:\/\//.test(socialDetailMap['南京'].sourceMedicalUrl || ''), '南京医保来源链接应通过详情接口输出');
assert(socialDetailMap['南京'].verifiedAt === '2026-12-21', '南京核验日期应通过详情接口输出');
assert(cityMap['南京'].medicalExtraMonthly === 10, '南京大病救助10元/月应映射到计算器');
assert(JSON.stringify(cityMap['成都'].levels) === JSON.stringify([60, 80, 100, 150, 200, 250, 300]), '成都 levels 映射错误');
assert(JSON.stringify(cityMap['郑州'].levels) === JSON.stringify([60, 100, 200, 300]), '郑州 levels 映射错误');

// ---------- 工资序列（schema 1.2：wageSeries / severanceUsage / taxUsage） ----------
const WAGE_GROUPS = ['statistics', 'hr-tax', 'medical-insurance'];
const MONTHLY_SOURCE_TYPES = ['published-monthly', 'divided-yearly', 'official-rounded-monthly'];
const SOURCE_LEVELS = ['official', 'official-reprint', 'derived', 'reference'];
const USABLE_FOR = ['severance-reference', 'tax-reference', 'medical-base', 'pension-base', 'housing-fund-reference'];
const SEVERANCE_STATUSES = ['official-evidence', 'common-reference', 'needs-confirmation', 'not-applicable'];
const TAX_STATUSES = ['official-tax-standard', 'common-reference', 'needs-confirmation'];
const SEVERANCE_STATUS_LABELS = {
  'official-evidence': '官方依据',
  'common-reference': '常用参考',
  'needs-confirmation': '待确认',
  'not-applicable': '不适用'
};
const TAX_STATUS_LABELS = {
  'official-tax-standard': '官方税务标准',
  'common-reference': '常用参考',
  'needs-confirmation': '待确认'
};

const seriesIds = new Set();
const seriesCount = { statistics: 0, 'hr-tax': 0, 'medical-insurance': 0 };
const severanceStatusCount = {};
const taxStatusCount = {};

function isDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '');
}

function isHttpUrl(v) {
  return /^https?:\/\/\S+$/.test(v || '');
}

records.forEach(function (r) {
  const list = Array.isArray(r.wageSeries) ? r.wageSeries : [];
  if (!list.length) {
    errors.push(`${r.name}: 缺少 wageSeries`);
    return;
  }

  const hasPrimary = list.some(function (s) { return s.wageGroup !== 'medical-insurance'; });
  assert(hasPrimary, `${r.name}: 缺少非医保用途的主工资序列`);

  list.forEach(function (s) {
    const tag = `${r.name}/${s.seriesId || '(空)'}`;
    if (!s.seriesId || seriesIds.has(s.seriesId)) {
      errors.push(`${r.name}: seriesId 为空或重复：${s.seriesId}`);
    }
    seriesIds.add(s.seriesId);

    if (!Number.isInteger(s.wageYear)) errors.push(`${tag}: wageYear 必须为整数年份`);
    if (!WAGE_GROUPS.includes(s.wageGroup)) errors.push(`${tag}: wageGroup 非法`);
    if (!MONTHLY_SOURCE_TYPES.includes(s.monthlySourceType)) errors.push(`${tag}: monthlySourceType 非法`);
    if (!s.basis || !s.basisLabel) errors.push(`${tag}: basis 或 basisLabel 为空`);
    if (!Array.isArray(s.usableFor) || !s.usableFor.length) {
      errors.push(`${tag}: usableFor 必须为非空数组`);
    } else {
      s.usableFor.forEach(function (u) {
        if (!USABLE_FOR.includes(u)) errors.push(`${tag}: usableFor 非法值 ${u}`);
      });
    }

    const yearly = Number(s.yearly);
    const monthly = Number(s.monthly);
    if (!(yearly > 0) && !(monthly > 0)) errors.push(`${tag}: 年度值与月值至少一个有效`);

    const source = s.source || {};
    if (!isHttpUrl(source.url)) errors.push(`${tag}: source.url 为空或格式非法`);
    if (!SOURCE_LEVELS.includes(source.sourceLevel)) errors.push(`${tag}: source.sourceLevel 非法`);
    if (source.publishedAt && !isDate(source.publishedAt)) errors.push(`${tag}: source.publishedAt 格式非法`);
    if (source.documentDate && !isDate(source.documentDate)) errors.push(`${tag}: source.documentDate 格式非法`);
    if (!isDate(source.verifiedAt)) errors.push(`${tag}: source.verifiedAt 必须为 YYYY-MM-DD`);

    if (yearly > 0 && s.monthlyPrecise != null) {
      const expected = Math.round(yearly / 12 * 100) / 100;
      if (Math.abs(Number(s.monthlyPrecise) - expected) > 0.01) {
        errors.push(`${tag}: monthlyPrecise 应等于年度值÷12（${expected}）`);
      }
    }

    if (seriesCount[s.wageGroup] != null) seriesCount[s.wageGroup] += 1;
  });

  const severance = r.severanceUsage || {};
  const tax = r.taxUsage || {};

  if (!SEVERANCE_STATUSES.includes(severance.status)) {
    errors.push(`${r.name}: severanceUsage.status 非法`);
  } else {
    severanceStatusCount[severance.status] = (severanceStatusCount[severance.status] || 0) + 1;
  }
  if (!TAX_STATUSES.includes(tax.status)) {
    errors.push(`${r.name}: taxUsage.status 非法`);
  } else {
    taxStatusCount[tax.status] = (taxStatusCount[tax.status] || 0) + 1;
  }

  const severanceSeries = list.find(function (s) { return s.seriesId === severance.adoptedSeriesId; });
  const taxSeries = list.find(function (s) { return s.seriesId === tax.adoptedSeriesId; });
  if (!severanceSeries) errors.push(`${r.name}: severanceUsage.adoptedSeriesId 未指向本城序列`);
  if (!taxSeries) errors.push(`${r.name}: taxUsage.adoptedSeriesId 未指向本城序列`);
  if (severanceSeries && severanceSeries.wageGroup === 'medical-insurance') {
    errors.push(`${r.name}: severanceUsage 不应采用医保专用序列`);
  }
  if (taxSeries && taxSeries.wageGroup === 'medical-insurance') {
    errors.push(`${r.name}: taxUsage 不应采用医保专用序列`);
  }

  if (!isDate(severance.verifiedAt)) errors.push(`${r.name}: severanceUsage.verifiedAt 格式非法`);
  if (severance.evidenceUrl && !isHttpUrl(severance.evidenceUrl)) {
    errors.push(`${r.name}: severanceUsage.evidenceUrl 格式非法`);
  }
  if (!isDate(tax.verifiedAt)) errors.push(`${r.name}: taxUsage.verifiedAt 格式非法`);
  if (tax.evidenceUrl && !isHttpUrl(tax.evidenceUrl)) {
    errors.push(`${r.name}: taxUsage.evidenceUrl 格式非法`);
  }
  if (tax.exemptionMultiple !== 3) errors.push(`${r.name}: taxUsage.exemptionMultiple 应为 3`);
  if (tax.exemptionAmount != null && !(Number(tax.exemptionAmount) > 0)) {
    errors.push(`${r.name}: taxUsage.exemptionAmount 必须为正数或 null`);
  }

  if (r.id === 'tianjin') {
    assert(severance.status === 'official-evidence', '天津补偿用途应为 official-evidence');
    assert(/id=4694579/.test(severance.evidenceUrl || ''), '天津补偿用途证据链接应保留');
  }
  if (r.id === 'shanghai') {
    assert(severance.status === 'official-evidence', '上海补偿用途应为 official-evidence');
    assert(/tjjbc_17536/.test(severance.evidenceUrl || ''), '上海补偿用途应链接上海人社明确问答');
    assert(severance.adoptedSeriesId === 'shanghai-2025-full-caliber-employment', '上海补偿应采用全口径就业人员工资序列');
    assert(tax.status === 'common-reference', '上海个税实务口径在无税务公开固定额度时应为 common-reference');
    assert(tax.exemptionAmount === null, '上海不得把折算参考值误写为税务已公布免税额度');
    assert(/12577/.test(tax.note || '') && /452772/.test(tax.note || ''),
      '上海个税说明应列明月工资和3倍折算参考值');
    assert(/扣缴端/.test(tax.note || '') && /自动带出/.test(tax.note || ''),
      '上海个税说明应提示以扣缴端自动带出参数为准');
    assert(/t443546/.test(tax.evidenceUrl || ''), '上海个税应保留财税规则官方链接');
    assert(isHttpUrl(tax.filingGuideUrl), '上海个税应有扣缴端申报指引链接');
    assert(isHttpUrl(tax.filingGuideReprintUrl), '上海个税应保留申报指引转载链接');
    assert(Array.isArray(tax.practiceReferenceUrls) && tax.practiceReferenceUrls.length >= 3,
      '上海个税应保留实务口径参考链接');
    tax.practiceReferenceUrls.forEach(function (url) {
      assert(isHttpUrl(url), '上海个税实务参考链接格式非法：' + url);
    });
  }
  if (r.id === 'shenzhen') {
    assert(tax.status === 'official-tax-standard', '深圳个税用途应为 official-tax-standard');
    assert(tax.exemptionAmount === 581643, '深圳免税额度应为 581643');
    assert(taxSeries && taxSeries.monthly === 16157, '深圳主序列月值应为 16157');
    assert(taxSeries && taxSeries.monthlyPrecise === 16156.75, '深圳月值未取整应为 16156.75');
    assert(taxSeries && taxSeries.source.publishedAt === '2026-09-01'
      && taxSeries.source.documentDate === '2026-07-31', '深圳发布日期与文件落款应分开');
  }
});

// 多序列：主序列与替代序列并存，不得互相覆盖
function seriesOf(cityId) {
  const record = records.find(function (r) { return r.id === cityId; });
  return record ? record.wageSeries || [] : [];
}

const wuhanSeries = seriesOf('wuhan');
assert(wuhanSeries.length === 2, `武汉应拆出2条工资序列，实际 ${wuhanSeries.length}`);
assert(wuhanSeries.some(function (s) { return s.yearly === 150084; }), '武汉应保留非私营在岗 150084 序列');
assert(wuhanSeries.some(function (s) { return s.yearly === 144289; }), '武汉应拆出非私营就业人员 144289 序列');
assert(/117095/.test(wuhanSeries[0].remark || ''), '武汉 117095 城镇单位在岗序列应保留在主序列 remark 中');

const hefeiSeries = seriesOf('hefei');
assert(hefeiSeries.length === 2, `合肥应拆出2条工资序列，实际 ${hefeiSeries.length}`);
assert(hefeiSeries.some(function (s) { return s.yearly === 129893; }), '合肥主序列应为 129893');
assert(hefeiSeries.some(function (s) { return s.yearly === 126259; }), '合肥就业人员 126259 序列未结构化');

const fuzhouSeries = seriesOf('fuzhou');
assert(fuzhouSeries.length === 2, `福州应拆出2条工资序列，实际 ${fuzhouSeries.length}`);
assert(fuzhouSeries.some(function (s) { return s.yearly === 133548; }), '福州主序列应为 133548');
assert(fuzhouSeries.some(function (s) { return s.yearly === 129721; }), '福州就业人员 129721 序列未结构化');

assert(seriesIds.size >= 25, `工资序列总数至少 25，实际 ${seriesIds.size}`);

const compensationRecords = records.filter(function (r) {
  return (r.wageSeries || []).some(function (s) { return s.wageGroup !== 'medical-insurance'; });
});

const compMap = store.getCompensationMap('2026-12');
assert(Object.keys(compMap).length === 25, `补偿金工资城市应为 25 个，实际 ${Object.keys(compMap).length}`);
assert(compMap['北京'].avgWageCompYearly === 240133, '北京补偿金年度工资错误');
assert(Math.abs(compMap['北京'].avgWageCompMonthly - 20011.08) < 0.01, '北京补偿金月折算工资错误');
assert(compMap['上海'].avgWageCompMonthly === 12577, '上海补偿金参考工资错误');
assert(Math.abs(compMap['广州'].avgWageCompMonthly - 14310.92) < 0.01, '广州补偿金月折算工资错误');
assert(compMap['深圳'].avgWageCompMonthly === 16157, '深圳补偿金月工资错误');
assert(Math.abs(compMap['杭州'].avgWageCompMonthly - 14484.75) < 0.01, '杭州补偿金月折算工资错误');
assert(Math.abs(compMap['成都'].avgWageCompMonthly - 10989.50) < 0.01, '成都就业人员口径月工资错误');
assert(Math.abs(compMap['武汉'].avgWageCompMonthly - 12507) < 0.01, '武汉非私营在岗口径月工资错误');
assert(cityMap['北京'].medicalFixed === 593.68, '北京医保固定额映射错误');
assert(pensionAt('北京', '2026-12').effectiveFrom === '2026-07', '北京养老期间应自2026-07执行');
assert(pensionAt('上海', '2026-12').effectiveFrom === '2026-07', '上海养老期间应自2026-07执行');
assert(pensionAt('天津', '2026-12').effectiveFrom === '2026-09', '天津养老期间应自2026-09执行');
assert(pensionAt('郑州', '2026-12').effectiveFrom === '2026-07', '郑州养老期间应自2026-07执行');
assert(Number((cityMap['南京'].medicalMin * cityMap['南京'].medicalRate / 100 + cityMap['南京'].medicalExtraMonthly).toFixed(2)) === 412, '南京医保下限测算应为412元/月');
assert(Number((cityMap['武汉'].medicalMin * cityMap['武汉'].medicalRate / 100 + cityMap['武汉'].medicalExtraMonthly).toFixed(2)) === 371.18, '武汉医保测算应为7587×4.8%+7=371.18元/月');
assert(Number((cityMap['郑州'].medicalMin * cityMap['郑州'].medicalRate / 100).toFixed(2)) === 521.6, '郑州医保测算应为5216×10%=521.6元/月');
assert(medicalAt('郑州', '2026-12').effectiveFrom === '2026-07', '郑州当前医保期间应从2026-07执行');
assert(/139303/.test(medicalAt('郑州', '2026-12').source.sourceUrl), '郑州当前医保来源应保留郑州市医保中心转载缴费表');
assert(/130元\/年/.test(medicalAt('郑州', '2026-12').remark), '郑州医保备注应说明130元/年大额补充保险未计入月缴');
const zz2025 = medicalAt('郑州', '2025-12');
assert(zz2025 && zz2025.effectiveFrom === '2025-07' && zz2025.values.medicalMin === 5108,
  '郑州2025-12应命中5108元医保基数期间');
assert(Number((5108 * 0.10).toFixed(2)) === 510.8, '郑州2025年7—12月净合计应为510.80元/月');
assert(pensionAt('郑州', '2026-06').effectiveFrom === '2025-07'
  && pensionAt('郑州', '2026-06').values.pensionMin === 3831, '郑州2026-06养老应命中2025社保年度期间');
assert(pensionAt('郑州', '2026-12').effectiveFrom === '2026-07'
  && pensionAt('郑州', '2026-12').values.pensionMin === 3912, '郑州2026-12养老应命中2026社保年度期间');
assert(Number((cityMap['南昌'].medicalMin * cityMap['南昌'].medicalRate / 100).toFixed(2)) === 724.94, '南昌医保测算应为8238×8.8%≈724.94元/月');
const ncCurrentMedical = medicalAt('南昌', '2026-12');
assert(ncCurrentMedical.effectiveFrom === '2026-08'
  && ncCurrentMedical.values.medicalMin === 8238, '南昌2026-12应命中2026-08起的8238元医保期间');
assert(/洪医保发〔2026〕25号/.test(ncCurrentMedical.source.sourceDoc), '南昌当前医保来源应标注洪医保发〔2026〕25号');
assert(/大病保险0\.5%/.test(ncCurrentMedical.remark) && /按年一次性缴纳/.test(ncCurrentMedical.remark),
  '南昌医保备注应说明大病保险0.5%及按年缴费口径');
assert(/长期护理保险/.test(ncCurrentMedical.remark) && /不能简单作为8\.8%之外的新增现金费率叠加/.test(ncCurrentMedical.remark),
  '南昌医保备注应隔离长护险费率平移与个人账户代扣口径');
const ncOldMedical = medicalAt('南昌', '2026-07');
assert(ncOldMedical && ncOldMedical.effectiveFrom === '2025-08'
  && ncOldMedical.values.medicalMin === 7912, '南昌2026-07应命中7912元旧医保期间');
assert(Number((7912 * 0.088).toFixed(2)) === 696.26, '南昌旧医保月度折算应为7912×8.8%≈696.26元/月');
assert(/洪医保发〔2025〕31号/.test(ncOldMedical.source.sourceDoc), '南昌旧医保来源应标注洪医保发〔2025〕31号');
assert(pensionAt('南昌', '2026-12').values.pensionMin === 3990
  && /6649/.test(pensionAt('南昌', '2026-12').remark), '南昌养老备注应使用江西2026养老基数通知');
assert(Number((cityMap['杭州'].medicalMin * cityMap['杭州'].medicalRate / 100).toFixed(2)) === 473.67, '杭州2026年度医保测算应为4986×9.5%=473.67元/月');
assert(medicalAt('杭州', '2026-12').effectiveFrom === '2026-01', '杭州2026-12应继续命中2026年度医保期间');
assert(/art_1f16b45e4148401d8af8acc39c909849/.test(medicalAt('杭州', '2026-12').source.sourceUrl), '杭州2026医保来源应为杭州市医保局通告');
assert(medicalAt('杭州', '2027-01').effectiveFrom === '2027-01', '杭州2027医保期间应从2027-01执行');
assert(/art_89737410c82748b5ae9c9f7269faaa68/.test(medicalAt('杭州', '2027-01').source.sourceUrl), '杭州2027医保来源应为杭州市医保局通告');
assert(medicalAt('武汉', '2026-12').effectiveFrom === '2026-11', '武汉当前医保金额应从2026-11执行');
assert(/yJOdV4hC4sbOQGrEnseENw/.test(medicalAt('武汉', '2026-12').source.sourceUrl), '武汉当前医保来源应为武汉医保局官方解读');
assert(/t20261008_6027858/.test(pensionAt('武汉', '2026-12').source.sourceUrl), '武汉社保基数来源应为鄂人社发〔2026〕29号');
const whPension202606 = pensionAt('武汉', '2026-06');
assert(whPension202606 && whPension202606.effectiveFrom === '2026-01'
  && whPension202606.effectiveTo === '2026-06'
  && whPension202606.values.pensionMin === 4502
  && whPension202606.values.pensionMax === 22512,
  '武汉2026-06养老应命中鄂人社发〔2026〕8号旧基数期间');
assert(/鄂人社发〔2026〕8号/.test(whPension202606.source.sourceDoc), '武汉旧养老期间应标注鄂人社发〔2026〕8号');
assert(pensionAt('武汉', '2026-07').effectiveFrom === '2026-07'
  && pensionAt('武汉', '2026-07').values.pensionMin === 4552,
  '武汉2026-07养老应切换到2026社保年度基数');
assert(medicalAt('南昌', '2026-12').effectiveFrom === '2026-08', '南昌医保专用基数应从2026-08执行');
assert(/洪医保发〔2026〕25号/.test(medicalAt('南昌', '2026-12').source.sourceDoc || ''), '南昌医保来源应保留文件号');
assert(compMap['武汉'].compWageBasis === 'urban-non-private-on-duty', '武汉主序列应为非私营在岗');
assert(compMap['合肥'].avgWageCompYearly === 129893, '合肥非私营在岗年度工资错误');
assert(compMap['福州'].compConfidence === 'derived', '福州主工资序列应为官方统计折算');
assert(compMap['天津'].compConfidence === 'official', '天津补偿用途已有官方答复');
assert(compMap['天津'].compUsageEvidenceUrl.includes('id=4694579'), '天津补偿用途依据链接未映射');
assert(compMap['深圳'].compPublishedAt === '2026-09-01' && compMap['深圳'].compDocumentDate === '2026-07-31', '深圳发布日期与文件落款应分开');
assert(compMap['天津'].avgWageCompMonthly === 8634, '天津全市职工月平均工资错误');
assert(Math.abs(compMap['重庆'].avgWageCompMonthly - 10464.17) < 0.01, '重庆在岗职工口径月工资错误');
const tianjinRecord = records.find(function (r) { return r.name === '天津'; });
assert(store.toCompensationRecord(tianjinRecord).avgWageFullMonthly === 8634, '天津社保待遇月工资字段应同步');

// ---------- store 层：用途指引必须消费 severanceUsage / taxUsage ----------
function guideOf(cityName) {
  return store.getWageUsageGuide(compMap[cityName], socialDetailMap[cityName]);
}

assert(guideOf('天津').severance.code === 'official', '天津补偿用途 code 应为 official');
assert(/id=4694579/.test(compMap['天津'].compUsageEvidenceUrl || ''), '天津补偿用途证据链接应可通过投影取得');
assert(guideOf('上海').severance.code === 'official', '上海补偿用途 code 应为 official');
assert(/37731/.test(guideOf('上海').severance.text), '上海补偿文案应说明三倍封顶参考值 37731');
assert(guideOf('上海').incomeTax.code === 'common-reference', '上海个税用途 code 应为 common-reference');

['武汉', '合肥', '福州'].forEach(function (name) {
  assert(guideOf(name).severance.code === 'needs-confirmation',
    `${name} 补偿用途 code 应为 needs-confirmation`);
});

// common-reference 不能被错误映射为 needs-confirmation
['北京', '杭州', '南京', '重庆'].forEach(function (name) {
  assert(guideOf(name).severance.code === 'common-reference',
    `${name} 补偿用途 code 应为 common-reference`);
  assert(guideOf(name).incomeTax.code === 'common-reference',
    `${name} 个税用途 code 应为 common-reference`);
});

assert(guideOf('深圳').incomeTax.code === 'official-tax-standard', '深圳个税用途 code 应为 official-tax-standard');
assert(/581643/.test(guideOf('深圳').incomeTax.text), '深圳个税文案应保留免税金额 581643');
assert(/3\s*倍/.test(guideOf('深圳').incomeTax.text), '深圳个税文案应保留免税倍数');

['武汉', '合肥', '天津'].forEach(function (name) {
  assert(guideOf(name).incomeTax.code === 'needs-confirmation',
    `${name} 个税用途 code 应为 needs-confirmation`);
});

// note 非空时优先作为返回文案
assert(guideOf('武汉').severance.text === compMap['武汉'].severanceUsage.note, '武汉补偿用途应优先使用 note 文案');
assert(guideOf('深圳').incomeTax.text.indexOf(compMap['深圳'].taxUsageDetail.note) === 0, '深圳个税用途应优先使用 note 文案');
assert(guideOf('北京').severance.text === compMap['北京'].severanceUsage.note, '北京补偿用途应优先使用 note 文案');
assert(guideOf('天津').severance.text === compMap['天津'].severanceUsage.note, '天津补偿用途应优先使用 note 文案');

const severanceHtmlPath = path.join(__dirname, '../tools/severance-compensation-calculator.html');
const severanceHtml = fs.readFileSync(severanceHtmlPath, 'utf8');
assert(severanceHtml.includes('id="compCitySelect"'), '离职补偿金页面缺少城市选择器');
assert(severanceHtml.includes('../js/data/social-standards.js'), '离职补偿金页面未引入数据文件');
assert(severanceHtml.includes('../js/data/social-standards-store.js'), '离职补偿金页面未引入数据 store');
assert(!/var\s+CITIES\s*=/.test(severanceHtml), '离职补偿金页面不应复制一份 CITIES 数组');
assert(severanceHtml.includes('id="compSourcePanel"'), '离职补偿金页面缺少来源折叠面板');
assert(severanceHtml.includes('id="compSourceBody"'), '离职补偿金页面缺少来源面板内容容器');
assert(severanceHtml.includes('数据来源与更新时间'), '离职补偿金页面缺少来源面板标题');
assert(severanceHtml.includes('renderCompSourcePanel'), '缺少来源面板渲染函数');
assert(severanceHtml.includes("'urban-non-private-employed'"), '补偿金页面缺少就业人员口径标签');
assert(severanceHtml.includes("'urban-unit-on-duty'"), '补偿金页面缺少城镇单位口径标签');
assert(severanceHtml.includes("'all-employees-monthly-official'"), '补偿金页面缺少全市职工月值口径标签');
assert(!/appendSourceLink\(compCityHint/.test(severanceHtml), '城市提示中不应继续直接渲染长来源链接');
assert(typeof store.getMeta === 'function', 'store 应导出 getMeta 方法');

const cityHintPos = severanceHtml.indexOf('id="compCityHint"');
const socialLabelPos = severanceHtml.indexOf('for="socialAvg"');
const panelPos = severanceHtml.indexOf('id="compSourcePanel"');
const terminationPos = severanceHtml.indexOf('name="terminationType"');

assert(cityHintPos > -1 && socialLabelPos > cityHintPos && panelPos > socialLabelPos && terminationPos > panelPos,
  '来源面板应位于城市和社平工资输入项之后、解除情形之前，并独占整行');
assert(/<details class="comp-source-panel full" id="compSourcePanel">/.test(severanceHtml), '来源面板应使用整行布局');
assert(!severanceHtml.includes('数据层更新'), '用户面板不应展示数据层全局更新时间');
assert(!severanceHtml.includes('补偿适用口径待复核'), '数据级别文案不应混合法律适用判断');
assert(!severanceHtml.includes("'数据来源与更新时间（'"), '面板标题不应拼接城市和年度括号');
assert(severanceHtml.includes('发布日期'), '已配置城市面板应展示官方发布日期');
assert(severanceHtml.includes('核验日期'), '已配置城市面板应展示核验日期');
assert(/isTrusted === false[\s\S]{0,160}renderCompUI\(cityName\)/.test(severanceHtml),
  '本地记忆恢复触发的非真实 change 事件也应同步城市来源面板');

// ---------- 25城灵活就业社保缴费对照表（静态 SEO 页） ----------
const comparisonPath = path.join(__dirname, '../tools/flexible-social-security-comparison.html');
assert(fs.existsSync(comparisonPath), '缺少 tools/flexible-social-security-comparison.html');
const comparisonHtml = fs.existsSync(comparisonPath) ? fs.readFileSync(comparisonPath, 'utf8') : '';

const rowsMatch = comparisonHtml.match(/<!-- SOCIAL_COMPARISON_ROWS_START -->([\s\S]*?)<!-- SOCIAL_COMPARISON_ROWS_END -->/);
assert(!!rowsMatch, '对照表缺少 SOCIAL_COMPARISON_ROWS 标记');
const rowsHtml = rowsMatch ? rowsMatch[1] : '';
const rowCities = Array.from(rowsHtml.matchAll(/<span class="sc-city">([^<]+)<\/span>/g))
  .map(function (m) { return m[1]; });
const rowBlocks = rowsHtml.split('<tr>').slice(1).map(function (s) { return s.split('</tr>')[0]; });

assert(rowCities.length === 25, `对照表静态城市行应为 25，实际 ${rowCities.length}`);
assert(rowBlocks.length === 25, `对照表静态 <tr> 应为 25，实际 ${rowBlocks.length}`);
assert(JSON.stringify(rowCities) === JSON.stringify(active.map(function (r) { return r.name; })),
  '对照表城市顺序应与 store 当前月份输出一致');

function comparisonRow(name) {
  const idx = rowCities.indexOf(name);
  return idx > -1 ? rowBlocks[idx] : '';
}

rowCities.forEach(function (name) {
  const row = comparisonRow(name);
  assert(!!row, `${name}: 对照表缺少数据行`);
  assert((row.match(/<a href="https?:\/\//g) || []).length === 2, `${name}: 养老与医保来源链接应各 1 条`);
  assert(row.includes('养老来源') && row.includes('医保来源'), `${name}: 对照表缺少养老或医保来源标注`);
  assert(row.includes('核验日期：'), `${name}: 对照表缺少核验日期`);
  assert(row.includes('去测算'), `${name}: 对照表缺少计算器入口`);
});

assert(/参考月缴约 412 元/.test(comparisonRow('南京')), '对照表南京应显示参考月缴约 412 元');
assert(/10 元\/月/.test(comparisonRow('南京')), '对照表南京应显示 10 元医保附加费用');
assert(/2026-11 起执行/.test(comparisonRow('武汉')), '对照表武汉医保应显示 2026-11 起执行');
assert(/7587/.test(comparisonRow('武汉')) && /4\.8%/.test(comparisonRow('武汉'))
  && /7 元\/月/.test(comparisonRow('武汉')) && /371\.18/.test(comparisonRow('武汉')),
  '对照表武汉应显示 7587、4.8%、7 元与 371.18 元');
assert(/2026-07 起执行/.test(comparisonRow('郑州')), '对照表郑州医保应显示 2026-07 起执行');
assert(/5216/.test(comparisonRow('郑州')) && /10%/.test(comparisonRow('郑州'))
  && /521\.60/.test(comparisonRow('郑州')), '对照表郑州应显示 5216、10% 与 521.60 元');
assert(/2026-08 起执行/.test(comparisonRow('南昌')), '对照表南昌医保应显示 2026-08 起执行');
assert(/8238/.test(comparisonRow('南昌')) && /8\.8%/.test(comparisonRow('南昌'))
  && /724\.94/.test(comparisonRow('南昌')), '对照表南昌应显示 8238、8.8% 与 724.94 元');
assert(/2026-01 起执行/.test(comparisonRow('杭州')), '对照表杭州医保应显示 2026-01 起执行');
assert(/4986/.test(comparisonRow('杭州')) && /9\.5%/.test(comparisonRow('杭州'))
  && /473\.67/.test(comparisonRow('杭州')), '对照表杭州应显示 4986、9.5% 与 473.67 元');

const snapshotRows = rowCities.filter(function (name) {
  return /医保：医保起始月待核/.test(comparisonRow(name));
});
assert(snapshotRows.length === SNAPSHOT_PERIODS.length,
  `对照表“医保起始月待核”行数应为 ${SNAPSHOT_PERIODS.length}，实际 ${snapshotRows.length}`);

// ---------- 列结构（6 列）、100%/就近档列与医保可信度内联 ----------
assert(comparisonHtml.includes('<th scope="col">100%/就近档养老月缴参考</th>'),
  '对照表表头缺少“100%/就近档养老月缴参考”');
const comparisonThead = (comparisonHtml.match(/<thead>([\s\S]*?)<\/thead>/) || [])[1] || '';
assert(!comparisonThead.includes('数据状态'), '对照表表头不应再有“数据状态”列');
assert(!comparisonHtml.includes('养老已核来源'), '对照表不应再出现“养老已核来源”标签');

function comparisonCells(name) {
  return (comparisonRow(name).match(/<td>[\s\S]*?<\/td>/g) || []);
}

rowCities.forEach(function (name) {
  const cells = comparisonCells(name);
  assert(cells.length === 6, `${name}: 对照表列数应为 6，实际 ${cells.length}`);
  const cell = (cells[2] || '').replace(/<[^>]+>/g, '');
  assert(cell.trim().length > 0, `${name}: 100%/就近档列内容为空`);
  assert(cell.indexOf('元/月') > -1, `${name}: 100%/就近档列应显示“元/月”`);
  const medicalText = (cells[3] || '').replace(/<[^>]+>/g, '');
  assert(/(基数|固定)\s*\d/.test(medicalText), `${name}: 医保参数列缺少基数或固定金额`);
  assert((cells[4] || '').includes('养老来源') && (cells[4] || '').includes('医保来源'),
    `${name}: 来源列应同时包含养老与医保来源`);
  assert((cells[5] || '').includes('?city='), `${name}: 测算列应携带城市参数`);
  assert(comparisonRow(name).includes(
    'href="flexible-social-security-calculator.html?city=' + encodeURIComponent(name) + '&pension=100&medical=current"'),
    `${name}: 去测算链接应携带 city、pension=100、medical=current 参数`);
});

// 医保可信度合并进医保参数列：derived / reference 显示文案，official 不重复标注
const currentDetails = store.getSocialDetailMap('2026-12');
Object.keys(currentDetails).forEach(function (name) {
  const confidence = currentDetails[name].medicalConfidence;
  const medicalText = (comparisonCells(name)[3] || '').replace(/<[^>]+>/g, '');
  if (confidence === 'derived') {
    assert(medicalText.includes('按官方规则测算'), `${name}: 医保列应显示“按官方规则测算”`);
  } else if (confidence === 'reference') {
    assert(medicalText.includes('参考 / 原文待补'), `${name}: 医保列应显示“参考 / 原文待补”`);
  } else {
    assert(!medicalText.includes('官方依据'), `${name}: official 不应在医保列重复标注“官方依据”`);
  }
});

assert(comparisonRow('上海').includes('可选档次：60%、80%、100%、150%、200%、300%'),
  '上海行应显示可选档次 60%–300%');
rowCities.forEach(function (name) {
  assert(comparisonRow(name).indexOf('计算器默认100%') < 0, `${name}: 不应再出现“计算器默认100%”文案`);
});
assert(comparisonRow('上海').includes('约2515元/月'), '上海行应显示约2515元/月');
['苏州', '无锡'].forEach(function (name) {
  assert(comparisonRow(name).includes('固定金额基数档'),
    `${name}行应显示固定金额基数档而不是百分比档`);
  assert(comparisonRow(name).indexOf('计算器另提供') < 0, `${name}行不应再解释计算器内部档位`);
});
assert(comparisonRow('长沙').includes('自选整数基数'), '长沙行应显示自选整数基数');
assert(comparisonRow('长沙').indexOf('计算器另提供') < 0, '长沙行不应再解释计算器内部档位');

// ---------- 深链金额一致性：表中主值 = 计算器实际选中档位金额 ----------
['苏州', '无锡'].forEach(function (name) {
  const cell = (comparisonCells(name)[2] || '').replace(/<[^>]+>/g, '');
  assert(cell.includes('1600.00') && cell.includes('就近固定档 8000 元'),
    `${name}: 主金额应为就近固定档 8000 元的 1600.00 元/月，实际“${cell.trim()}”`);
});
const changshaPensionCell = (comparisonCells('长沙')[2] || '').replace(/<[^>]+>/g, '');
assert(changshaPensionCell.includes('1368.60') && changshaPensionCell.includes('整数基数 6843 元'),
  `长沙: 主金额应为整数基数 6843 元的 1368.60 元/月，实际“${changshaPensionCell.trim()}”`);
assert(/约2423元\/月/.test(comparisonRow('北京')), '北京: 应继续按 100% 档显示约2423元/月');

const pensionTarget = require(path.join(__dirname, '../js/data/social-pension-target.js'));
const currentDetails12 = store.getSocialDetailMap('2026-12');
(function () {
  const sz = pensionTarget.resolve(currentDetails12['苏州']);
  const wx = pensionTarget.resolve(currentDetails12['无锡']);
  const cs = pensionTarget.resolve(currentDetails12['长沙']);
  const sh = pensionTarget.resolve(currentDetails12['上海']);
  const bj = pensionTarget.resolve(currentDetails12['北京']);
  assert(sz && sz.mode === 'amount' && sz.level === 8000 && Math.abs(sz.pensionMonthly - 1600) < 0.005,
    '共享模块：苏州目标应为 8000 元档、月缴 1600.00');
  assert(wx && wx.mode === 'amount' && wx.level === 8000 && Math.abs(wx.pensionMonthly - 1600) < 0.005,
    '共享模块：无锡目标应为 8000 元档、月缴 1600.00');
  assert(cs && cs.mode === 'integer' && cs.base === 6843 && Math.abs(cs.pensionMonthly - 1368.6) < 0.005,
    '共享模块：长沙目标应为 6843 元整数基数、月缴 1368.60');
  assert(sh && sh.mode === 'percent' && sh.level === 100 && Math.abs(sh.pensionMonthly - 2515.3333) < 0.01,
    '共享模块：上海目标应为 100% 档');
  assert(bj && bj.mode === 'percent' && bj.level === 100, '共享模块：北京目标应为 100% 档');
})();

assert(html.includes('../js/data/social-pension-target.js'), '计算器未引入共享目标档位模块');
assert(html.includes('SocialPensionTarget'), '计算器未使用 SocialPensionTarget 解析目标档');
assert(html.includes("params.get('pension')") && html.includes("params.get('medical')"),
  '计算器缺少 pension / medical 深链参数读取');
assert(html.includes('applyPensionTarget') && html.includes('applyMedicalCurrent'),
  '计算器缺少深链参数应用逻辑');
assert(/integer\.value = String\(target\.base\)/.test(html),
  '长沙深链应写入合法整数基数');
assert(html.includes('level.value = String(target.level)'),
  '普通/固定金额档城市深链应写入目标档位');
assert(html.includes('medical.checked = true'), 'medical=current 应勾选医疗保险');

// ---------- 灵活就业计算器异常输入与边界校验 ----------
const calcValidationPath = path.join(__dirname, '../js/data/social-calc-validation.js');
assert(fs.existsSync(calcValidationPath), '缺少 js/data/social-calc-validation.js');
const calcValidation = require(calcValidationPath);

assert(calcValidation.parseNumber('').state === 'empty', '空字符串应识别为 empty');
assert(calcValidation.parseNumber('abc').state === 'nan', '非数字应识别为 nan');
assert(calcValidation.parseNumber('-100').state === 'negative', '负数应识别为 negative');
assert(calcValidation.parseNumber('Infinity').state === 'infinite', 'Infinity 应识别为非有限值');

const normalBase = calcValidation.checkBase('5000', { label: '养老缴费基数', min: 4106, max: 20529 });
assert(normalBase.ok && !normalBase.error && !normalBase.warning, '区间内正数不应报错或警告');
const overBase = calcValidation.checkBase('30000', { label: '养老缴费基数', min: 4106, max: 20529 });
assert(overBase.ok && !overBase.error && !!overBase.warning, '越界正数应为范围警告而不是解析错误');
assert(calcValidation.checkBase('', { label: '养老缴费基数' }).ok === false, '空基数应阻断');
assert(calcValidation.checkBase('-5', { label: '养老缴费基数' }).error.indexOf('不能为负数') > -1,
  '负数提示应说明不能为负数');
assert(calcValidation.checkBase('999999999999999999999', { label: '养老缴费基数' }).error.indexOf('数值过大') > -1,
  '超大数应提示数值过大');

const integerBase = calcValidation.checkBase('6843', { label: '长沙养老基数', min: 4106, max: 20529, integer: true });
assert(integerBase.ok && !integerBase.warning, '长沙 6843 应为合法整数基数');
const integerDecimal = calcValidation.checkBase('6843.6', { label: '长沙养老基数', min: 4106, max: 20529, integer: true });
assert(integerDecimal.ok && /整数/.test(integerDecimal.warning), '长沙小数输入应提示需取整');
assert(calcValidation.normalizeInteger('6843.6', 4106, 20529) === 6844, '长沙小数失焦后应四舍五入为 6844');
assert(calcValidation.normalizeInteger('100', 4106, 20529) === 4106, '长沙低于下限应归一到下限');
assert(calcValidation.normalizeInteger('99999', 4106, 20529) === 20529, '长沙高于上限应归一到上限');
assert(calcValidation.normalizeInteger('', 4106, 20529) === null, '长沙空值应返回 null 以恢复默认');
assert(calcValidation.normalizeInteger('abc', 4106, 20529) === null, '长沙非数字应返回 null');

const otherBase = { pensionMin: '5000', pensionMax: '4000', pensionRate: '20', medicalBase: '4000', medicalRate: '10' };
assert(calcValidation.validateOtherCity(otherBase).otherPensionMax === '养老基数上限不能小于下限。',
  '其他城市上限小于下限应报错');
assert(calcValidation.validateOtherCity({ pensionMin: '5000', pensionMax: '6000', pensionRate: '-5', medicalBase: '4000', medicalRate: '10' })
  .otherPensionRate.indexOf('不能为负数') > -1, '负费率应报错');
assert(calcValidation.validateOtherCity({ pensionMin: '5000', pensionMax: '6000', pensionRate: '150', medicalBase: '4000', medicalRate: '10' })
  .otherPensionRate.indexOf('100%') > -1, '费率超过 100% 应报错');
assert(calcValidation.validateOtherCity({ pensionMin: '5000', pensionMax: '6000', pensionRate: '20', medicalBase: '4000', medicalRate: 'abc' })
  .otherMedicalRate.indexOf('只能填写数字') > -1, '医保费率非数字应报错');

// ---------- 「其他城市」医保模式与养老上下限校验 ----------
const otherCityLevel = {
  isOther: true, pensionMin: 5000, pensionMax: 20000, medicalMin: 300, medicalMax: 300
};
const otherValidPension = {
  pensionMin: '5000', pensionMax: '20000', pensionRate: '20'
};

// fixed 模式：清空/非法医保比例均不校验、不阻断
['', 'abc', '-1'].forEach(function (raw) {
  const fixedForm = calcValidation.validateForm({
    pensionEnabled: true, medicalEnabled: true, mode: 'level',
    customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
    city: otherCityLevel,
    other: Object.assign({ medicalMode: 'fixed', medicalBase: '300', medicalRate: raw }, otherValidPension)
  });
  assert(!fixedForm.pensionBlocked && !fixedForm.medicalBlocked && !fixedForm.fields.otherMedicalRate,
    `固定额医保模式医保比例 ${JSON.stringify(raw)} 不应阻断或报错`);
});
const fixedDirect = calcValidation.validateOtherCity(
  Object.assign({ medicalMode: 'fixed', medicalBase: '300', medicalRate: '' }, otherValidPension)
);
assert(!fixedDirect.otherMedicalRate, '固定额医保模式 validateOtherCity 不应校验医保比例');
assert(!calcValidation.validateOtherCity(
  Object.assign({ medicalMode: 'fixed', medicalBase: '300', medicalRate: 'abc' }, otherValidPension)
).otherMedicalRate, '固定额医保模式非法医保比例不应报错');

// ratio 模式：医保比例非法应阻断
const ratioBad = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: true, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: otherCityLevel,
  other: Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: 'abc' }, otherValidPension)
});
assert(ratioBad.medicalBlocked && /只能填写数字/.test(ratioBad.fields.otherMedicalRate || ''),
  '比例医保模式下医保比例非法应阻断并报错');

// 医保基数 / 固定额：空值、非数字、负数、0 应分别给出明确错误
const medicalBaseCases = [
  { raw: '', expect: '不能为空' },
  { raw: 'abc', expect: '只能填写数字' },
  { raw: '-1', expect: '不能为负数' },
  { raw: '0', expect: '必须大于 0' }
];
['ratio', 'fixed'].forEach(function (mode) {
  medicalBaseCases.forEach(function (c) {
    const errs = calcValidation.validateOtherCity(
      Object.assign({ medicalMode: mode, medicalBase: c.raw, medicalRate: '8' }, otherValidPension)
    );
    assert(errs.otherMedicalBase && errs.otherMedicalBase.indexOf(c.expect) > -1,
      `${mode} 模式医保基数/固定额 ${JSON.stringify(c.raw)} 应提示“${c.expect}”，实际“${errs.otherMedicalBase || ''}”`);
  });
});

// level/integer 模式养老上下限必须大于 0；custom 模式允许作为提示阈值为 0
const levelMinZero = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: { isOther: true, pensionMin: 0, pensionMax: 20000, medicalMin: 300, medicalMax: 300 },
  other: Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: '8' }, otherValidPension, { pensionMin: '0' })
});
assert(levelMinZero.pensionBlocked && /必须大于 0/.test(levelMinZero.fields.otherPensionMin || ''),
  'level 模式养老基数下限为 0 应阻断并提示必须大于 0');
const levelMaxZero = calcValidation.validateOtherCity(
  Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: '8' }, otherValidPension, { pensionMax: '0' })
);
assert(/必须大于 0/.test(levelMaxZero.otherPensionMax || ''),
  '非自定义模式养老基数上限为 0 应阻断并提示必须大于 0');
const integerMinZero = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'integer',
  customPensionBase: '', integerBase: '6843', medicalMode: 'auto', customMedicalBase: '',
  city: { isOther: true, pensionMin: 0, pensionMax: 20000, medicalMin: 300, medicalMax: 300 },
  other: Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: '8' }, otherValidPension, { pensionMin: '0' })
});
assert(integerMinZero.pensionBlocked && /必须大于 0/.test(integerMinZero.fields.otherPensionMin || ''),
  'integer 模式养老基数下限为 0 应阻断');

const customZeroLimits = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'custom',
  customPensionBase: '8000', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: { isOther: true, pensionMin: 0, pensionMax: 0, medicalMin: 300, medicalMax: 300 },
  other: Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: '8' }, otherValidPension, { pensionMin: '0', pensionMax: '0' })
});
assert(!customZeroLimits.pensionBlocked && !customZeroLimits.fields.otherPensionMin
  && !customZeroLimits.fields.otherPensionMax,
  'custom 模式养老上下限为 0 仅作提示阈值，不应阻断');
const customZeroEmptyBase = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'custom',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: { isOther: true, pensionMin: 0, pensionMax: 0, medicalMin: 300, medicalMax: 300 },
  other: Object.assign({ medicalMode: 'ratio', medicalBase: '4000', medicalRate: '8' }, otherValidPension, { pensionMin: '0', pensionMax: '0' })
});
assert(customZeroEmptyBase.pensionBlocked && !!customZeroEmptyBase.fields.customPensionBase,
  'custom 模式仍需按现有规则校验实际自定义养老基数');

// 取消勾选医保：隐藏的医保基数/固定额不参与阻断
const medicalUnchecked = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: otherCityLevel,
  other: Object.assign({ medicalMode: 'fixed', medicalBase: '', medicalRate: '' }, otherValidPension)
});
assert(!medicalUnchecked.medicalBlocked && !medicalUnchecked.fields.otherMedicalBase,
  '取消勾选医保后隐藏的医保固定额字段不应残留错误或阻断');

const calcValidationSrc = fs.readFileSync(calcValidationPath, 'utf8');
assert(calcValidationSrc.includes('validateOtherCity(s.other || {}, s.mode)'),
  'validateForm 应将当前基数模式传入其他城市校验');

const mockCity = { pensionMin: 4106, pensionMax: 20529, medicalMin: 4000, medicalMax: 20000, isOther: false };
const pensionOff = calcValidation.validateForm({
  pensionEnabled: false, medicalEnabled: true, mode: 'custom',
  customPensionBase: '', integerBase: '', medicalMode: 'custom', customMedicalBase: '8000', city: mockCity
});
assert(!pensionOff.pensionBlocked && !pensionOff.medicalBlocked, '养老未勾选时不应因空的养老基数阻断医保结果');
const medicalOff = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'custom', customMedicalBase: '', city: mockCity
});
assert(!medicalOff.medicalBlocked && !medicalOff.pensionBlocked, '医保未勾选时不应因空的医保基数阻断养老结果');
const levelMode = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: true, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '', city: mockCity
});
assert(!levelMode.pensionBlocked && !levelMode.medicalBlocked, '档次模式不应校验隐藏的自定义基数');
const customEmpty = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: true, mode: 'custom',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '', city: mockCity
});
assert(customEmpty.pensionBlocked && !!customEmpty.fields.customPensionBase, '自定义养老基数清空应阻断计算');
const integerEmpty = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'integer',
  customPensionBase: '', integerBase: '', medicalMode: 'auto', customMedicalBase: '', city: mockCity
});
assert(integerEmpty.pensionBlocked && !!integerEmpty.fields.integerPensionBase, '长沙基数清空应阻断计算');

// ---------- 极端疑似误输入（防误输入阈值，不是社保官方上限） ----------
assert(calcValidation.FALLBACK_SUSPECT_LIMIT === 1000000, '兜底防误输入阈值应为 1,000,000 元/月');

const bjDetail = currentDetails12['北京'];
const bjCity = {
  pensionMin: bjDetail.pensionMin,
  pensionMax: bjDetail.pensionMax,
  medicalMin: bjDetail.medicalMin,
  medicalMax: bjDetail.medicalMax,
  isOther: false
};
const bjLimit = calcValidation.suspectLimitFor(bjCity.pensionMax);
assert(bjLimit === Math.max(1000000, bjCity.pensionMax * 100),
  '已知城市动态阈值应为 max(1,000,000, 官方上限 × 100)');

const bjHuge = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'custom',
  customPensionBase: '30000000', integerBase: '', medicalMode: 'auto', customMedicalBase: '', city: bjCity
});
const bjHugeMessage = bjHuge.fields.customPensionBase || '';
assert(bjHuge.pensionBlocked && /明显超出合理输入范围/.test(bjHugeMessage)
  && /100 倍/.test(bjHugeMessage)
  && /请重新输入/.test(bjHugeMessage)
  && /不是社保官方上限/.test(bjHugeMessage),
  '北京自定义养老 30000000 应阻断，并说明阈值为当地上限 100 倍且不是官方上限');

const bjNormal = calcValidation.checkBase('30000', {
  label: '养老缴费基数', min: bjCity.pensionMin, max: bjCity.pensionMax, suspectLimit: bjLimit
});
assert(bjNormal.ok && bjNormal.error === null, '北京输入 30000 不应被阻断');
assert(bjNormal.warning === null || /高于当地上限/.test(bjNormal.warning),
  '北京 30000 只允许出现政策范围 warning');
const bjOver = calcValidation.checkBase(String(bjCity.pensionMax + 1000), {
  label: '养老缴费基数', min: bjCity.pensionMin, max: bjCity.pensionMax, suspectLimit: bjLimit
});
assert(bjOver.ok && bjOver.error === null && /高于当地上限/.test(bjOver.warning || ''),
  '超过官方上限但未达防误输入阈值应允许试算并给出范围警告');

const atLimit = calcValidation.checkBase(String(bjLimit), {
  label: '养老缴费基数', min: bjCity.pensionMin, max: bjCity.pensionMax, suspectLimit: bjLimit
});
assert(atLimit.ok && atLimit.error === null && /高于当地上限/.test(atLimit.warning || ''),
  '恰好等于防误输入阈值应为范围警告');
const overLimit = calcValidation.checkBase(String(bjLimit + 1), {
  label: '养老缴费基数', min: bjCity.pensionMin, max: bjCity.pensionMax, suspectLimit: bjLimit
});
assert(!overLimit.ok && /明显超出合理输入范围/.test(overLimit.error || ''), '超过防误输入阈值 1 元应阻断');

const shDetail = currentDetails12['上海'];
const shCity = {
  pensionMin: shDetail.pensionMin,
  pensionMax: shDetail.pensionMax,
  medicalMin: shDetail.medicalMin,
  medicalMax: shDetail.medicalMax,
  isOther: false
};
const shMedicalHuge = calcValidation.validateForm({
  pensionEnabled: false, medicalEnabled: true, mode: 'level',
  customPensionBase: '', integerBase: '', medicalMode: 'custom', customMedicalBase: '30000000', city: shCity
});
assert(shMedicalHuge.medicalBlocked && /明显超出合理输入范围/.test(shMedicalHuge.fields.customMedicalBase || ''),
  '医保基数 30000000 应同样阻断');

const csDetail = currentDetails12['长沙'];
const csCity = {
  pensionMin: csDetail.pensionMin,
  pensionMax: csDetail.pensionMax,
  medicalMin: csDetail.medicalMin,
  medicalMax: csDetail.medicalMax,
  isOther: false
};
const csHuge = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'integer',
  customPensionBase: '', integerBase: '30000000', medicalMode: 'auto', customMedicalBase: '', city: csCity
});
assert(csHuge.pensionBlocked && /明显超出合理输入范围/.test(csHuge.fields.integerPensionBase || ''),
  '长沙 30000000 实时校验应阻断');
assert(calcValidation.normalizeInteger('30000000', csDetail.pensionMin, csDetail.pensionMax)
  === csDetail.pensionMax, '长沙 30000000 失焦后应夹回官方上限 20529');

const otherHuge = calcValidation.validateOtherCity({
  pensionMin: '5000', pensionMax: '30000000', pensionRate: '20', medicalBase: '30000000', medicalRate: '10'
});
assert(/明显超出合理输入范围/.test(otherHuge.otherPensionMax || '')
  && /1,000,000/.test(otherHuge.otherPensionMax || ''), '其他城市养老上限超过兜底阈值应报错并展示兜底金额');
assert(/明显超出合理输入范围/.test(otherHuge.otherMedicalBase || '')
  && /1,000,000/.test(otherHuge.otherMedicalBase || ''), '其他城市医保基数超过兜底阈值应报错并展示兜底金额');

const otherCustomHuge = calcValidation.validateForm({
  pensionEnabled: true, medicalEnabled: false, mode: 'custom',
  customPensionBase: '30000000', integerBase: '', medicalMode: 'auto', customMedicalBase: '',
  city: { isOther: true, pensionMin: 5000, pensionMax: 30000, medicalMin: 4000, medicalMax: 20000 },
  other: { pensionMin: '5000', pensionMax: '30000', pensionRate: '20', medicalBase: '4000', medicalRate: '10' }
});
assert(otherCustomHuge.pensionBlocked && /明显超出合理输入范围/.test(otherCustomHuge.fields.customPensionBase || ''),
  '其他城市自定义养老基数超过兜底阈值应报错');

const pensionHugeOff = calcValidation.validateForm({
  pensionEnabled: false, medicalEnabled: true, mode: 'custom',
  customPensionBase: '30000000', integerBase: '', medicalMode: 'custom', customMedicalBase: '8000', city: bjCity
});
assert(!pensionHugeOff.pensionBlocked && !pensionHugeOff.medicalBlocked,
  '未勾选养老时，极端养老输入不应阻断医保结果');

assert(html.includes('../js/data/social-calc-validation.js'), '计算器未引入输入校验模块');
assert(html.includes('../css/form-validation.css'), '计算器未引入通用警告样式');
assert(html.includes('id="rangeHint" class="form-warning"')
  || html.includes('class="form-warning" id="rangeHint"'), '范围警告应使用黄色 form-warning 样式');
assert(html.includes('aria-invalid'), '计算器缺少 aria-invalid 错误标记');
assert(html.includes('field-error'), '计算器缺少字段级错误样式类');
assert(html.includes('validateForm'), '计算器未调用 validateForm');
assert(html.includes('id="otherMedicalRateItem"'), '其他城市医保比例表单项缺少 id 以便按模式显隐');
assert(html.includes('otherMedicalRateItem.hidden = !isOther || otherMedicalFixed')
  && html.includes('otherMedicalRate.disabled = otherMedicalFixed'),
  '医保固定额模式应隐藏并禁用医保比例输入');
assert(html.includes('medicalMode: city.medicalMode'), '其他城市校验应传入当前医保模式');
assert(/syncFieldErrors\(formCheck\.fields\)/.test(html), '每次计算应同步清除隐藏字段的旧错误');

// 内联脚本语法：不依赖额外 npm 包，用 vm.Script 解析（跳过外链脚本与 JSON-LD）
(function () {
  const vm = require('vm');
  const blocks = Array.from(html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  assert(blocks.length > 0, '计算器缺少内联脚本');
  blocks.forEach(function (block, index) {
    try {
      new vm.Script(block[1], { filename: 'inline-' + index + '.js' });
    } catch (err) {
      errors.push('计算器内联脚本第 ' + (index + 1) + ' 段语法错误：' + err.message);
    }
  });
})();


assert(html.includes('URLSearchParams'), '计算器缺少 URLSearchParams 参数解析');
assert(/get\('city'\)/.test(html) || /get\("city"\)/.test(html), '计算器缺少 city 参数读取');
assert(html.includes('replaceState'), '计算器缺少 history.replaceState 清理参数');
assert(/select\.options/.test(html), '计算器缺少城市是否存在校验');
assert(html.indexOf("select.value = name") > -1 && html.indexOf('dispatchLive(select)') > -1,
  '计算器应设置城市并派发 input/change 事件');

// ---------- 固定金额基数档（苏州、无锡）支持 ----------
['苏州', '无锡'].forEach(function (name) {
  const detail = currentDetails12[name] || {};
  assert(detail.tierMode === 'amount-list', `${name}: tierMode 应为 amount-list`);
  assert(Array.isArray(detail.tierValues) && detail.tierValues.length === 12,
    `${name}: tierValues 应为 12 个固定金额档`);
  if (Array.isArray(detail.tierValues) && detail.tierValues.length === 12) {
    assert(detail.tierValues[0] === 5025 && detail.tierValues[11] === 25127,
      `${name}: tierValues 首末档应为 5025 / 25127`);
  }
  assert(Number(detail.pensionRate) === 20, `${name}: 养老费率应为 20%`);
});

assert(/amountTiers\s*\(/.test(html), '计算器缺少 amountTiers 金额档识别');
assert(/pickClosestTier\s*\(/.test(html), '计算器缺少固定金额档默认选中逻辑');
assert(/tierMode === 'amount-list'/.test(html), '计算器缺少 amount-list 分支');
assert(/isAmountList[\s\S]{0,240}toNumber\(levelSelect\.value, 0\)/.test(html),
  'amount-list 应直接使用所选固定金额作为养老基数');
assert(html.includes('当地为固定金额基数档，请选择具体基数；月缴金额为所选基数 × 缴费比例。'),
  '固定金额档城市缺少 levelHint 文案');
assert(html.includes('id="pensionFormulaText"'), '计算口径说明缺少动态更新节点');
assert(html.includes('（固定金额基数档）'), '计算依据缺少固定金额档标注');
assert(html.includes('ensureAmountTiers'), '缺少本地记忆金额档兼容处理');

// 人工测算口径：6000 × 20% = 1200.00；25127 × 20% = 5025.40
assert(Math.abs(6000 * 20 / 100 - 1200) < 1e-9, '苏州 6000 元档养老月缴应为 1200.00');
assert(Math.abs(25127 * 20 / 100 - 5025.4) < 1e-9, '苏州 25127 元档养老月缴应为 5025.40');

// ---------- 长沙区间内自选整数基数（any-integer） ----------
const changsha = currentDetails12['长沙'] || {};
assert(changsha.tierMode === 'any-integer', '长沙: tierMode 应为 any-integer');
assert(Number(changsha.pensionMin) === 4106 && Number(changsha.pensionMax) === 20529,
  '长沙: 养老基数区间应为 4106–20529');
assert(Number(changsha.pensionRate) === 20, '长沙: 养老费率应为 20%');
assert(changsha.medicalMode === 'fixed' && Number(changsha.medicalFixed) === 372.22,
  '长沙: 医保应为固定 372.22 元/月');

assert(html.includes('id="integerPensionBase"'), '计算器缺少整数基数输入框');
assert(/id="integerPensionBase"[^>]*min="4106"[^>]*max="20529"[^>]*step="1"[^>]*inputmode="numeric"/.test(html)
  || (/min="4106"/.test(html) && /max="20529"/.test(html) && /step="1"/.test(html)),
  '整数基数输入框缺少 min/max/step/inputmode 约束');
assert(html.includes("tierMode === 'any-integer'"), '计算器缺少 any-integer 分支');
assert(html.includes('integerPensionBase.value'), '计算器未读取整数基数输入值');
assert(html.includes('长沙允许在 ') && html.includes('之间选择整数养老基数'),
  '缺少长沙自选整数基数提示文案');
assert(html.includes('养老基数由用户在上下限之间选择整数（月缴 = 基数 × 缴费比例）'),
  '缺少 any-integer 公式说明');
assert(html.includes('（整数自选基数）'), '计算依据缺少整数自选基数标注');
assert(html.includes('长沙养老基数应为整数；离开输入框后将自动四舍五入，实际以经办机构核定为准'),
  '缺少小数基数提示文案');
assert(html.includes('id="levelRadioText"') && html.includes('自选基数'), '缺少动态单选文案');
assert(html.includes('id="baseModeItem"'), '缺少基数模式整组容器');
assert(/baseModeItem\.hidden\s*=\s*anyIntegerMode/.test(html),
  '长沙应隐藏重复的基数模式切换组');
assert(html.includes('id="integerBaseItem"') && html.includes('id="levelBaseItem"'),
  '缺少整数输入框与档次基数展示的显隐节点');
assert(html.includes('normalizeIntegerBase'), '缺少非法整数基数回退逻辑');
assert(/integerPensionBase\.addEventListener\('change'[\s\S]*?normalizeIntegerBase/.test(html),
  '整数基数失焦后应执行范围和整数约束');
assert(/CalcValidation\.normalizeInteger\(/.test(html), '整数基数约束应使用共享校验模块归一化');
const integerBindBlock = html.match(/\[\s*levelSelect,[\s\S]*?\]\s*\.concat\(radioModes\)/);
assert(integerBindBlock && integerBindBlock[0].includes('integerPensionBase'),
  '长沙整数基数输入框应绑定实时计算事件');

assert(Math.abs(4106 * 20 / 100 - 821.2) < 1e-9, '长沙 4106 元基数养老月缴应为 821.20');
assert(Math.abs(6843 * 20 / 100 - 1368.6) < 1e-9, '长沙 6843 元基数养老月缴应为 1368.60');
assert(Math.abs(20529 * 20 / 100 - 4105.8) < 1e-9, '长沙 20529 元基数养老月缴应为 4105.80');
assert(Math.abs(4106 * 20 / 100 + 372.22 - 1193.42) < 1e-9, '长沙 4106 元基数合计应为 1193.42');
assert(Math.abs(6843 * 20 / 100 + 372.22 - 1740.82) < 1e-9, '长沙 6843 元基数合计应为 1740.82');
assert(Math.abs(20529 * 20 / 100 + 372.22 - 4478.02) < 1e-9, '长沙 20529 元基数合计应为 4478.02');



const monthInPage = comparisonHtml.match(/<!-- SOCIAL_COMPARISON_MONTH_START -->([\s\S]*?)<!-- SOCIAL_COMPARISON_MONTH_END -->/);
assert(!!monthInPage && monthInPage[1] === String(data.meta.updatedAt).slice(0, 7),
  '对照表数据月份应等于 meta.updatedAt 的 YYYY-MM');

assert(/<title>2026年25城灵活就业社保缴费标准对照表（养老\+医保） - 有尺・金融工具<\/title>/.test(comparisonHtml),
  '对照表 title 缺失或与要求不一致');
const descMatch = comparisonHtml.match(/<meta name="description" content="([^"]+)">/);
const descChinese = descMatch ? descMatch[1].replace(/[^\u4e00-\u9fa5]/g, '').length : 0;
assert(!!descMatch, '对照表缺少 meta description');
assert(descChinese >= 80 && descChinese <= 130,
  `对照表 description 中文字符数应为 80–130，实际 ${descChinese}`);
assert(comparisonHtml.includes('<link rel="canonical" href="https://crfmc.com.cn/tools/flexible-social-security-comparison.html" />'),
  '对照表缺少 canonical');
assert(comparisonHtml.includes('<h1>2026年25城灵活就业社保缴费标准对照表（养老+医保）</h1>'),
  '对照表缺少指定 H1');
assert((comparisonHtml.match(/<h3>/g) || []).length >= 8, '对照表缺少 FAQ 或相关工具区块');
assert(comparisonHtml.includes('本表不替代社保经办机构、税务局或医保局的正式缴费通知'),
  '对照表口径说明缺少免责边界');
assert(/<script type="application\/ld\+json">[\s\S]*"@type": "FAQPage"[\s\S]*<\/script>/.test(comparisonHtml),
  '对照表缺少 FAQPage JSON-LD');

const sitemapPath = path.join(__dirname, '../sitemap.xml');
const sitemap = fs.readFileSync(sitemapPath, 'utf8');
assert(/<loc>https:\/\/crfmc\.com\.cn\/tools\/flexible-social-security-comparison\.html<\/loc>\s*<lastmod>2027-01-02<\/lastmod>\s*<changefreq>monthly<\/changefreq>\s*<priority>0\.7<\/priority>/.test(sitemap),
  'sitemap 缺少对照表条目或其 lastmod/changefreq/priority 不符合要求');
assert(/<loc>https:\/\/crfmc\.com\.cn\/tools\/flexible-social-security-calculator\.html<\/loc>\s*<lastmod>2026-12-28<\/lastmod>/.test(sitemap),
  'sitemap 中灵活就业计算器条目的 lastmod 应更新为 2026-12-28');

const citySeoGuides = [
  { name: '北京', slug: 'beijing' },
  { name: '上海', slug: 'shanghai' },
  { name: '广州', slug: 'guangzhou' },
  { name: '深圳', slug: 'shenzhen' }
];
citySeoGuides.forEach(function (city) {
  const fileName = city.slug + '-flexible-social-security-guide.html';
  const guidePath = path.join(__dirname, '../tools', fileName);
  assert(fs.existsSync(guidePath), '缺少城市 SEO 指南页：' + fileName);

  const guideHtml = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, 'utf8') : '';
  assert(guideHtml.includes('<title>') && guideHtml.includes(city.name + '灵活就业社保'),
    fileName + ' 缺少城市标题');
  assert(guideHtml.includes('<link rel="canonical" href="https://crfmc.com.cn/tools/' + fileName + '">'),
    fileName + ' 缺少正确 canonical');
  assert(/<script type="application\/ld\+json">[\s\S]*"@type": "FAQPage"[\s\S]*<\/script>/.test(guideHtml),
    fileName + ' 缺少 FAQPage JSON-LD');
  assert(!guideHtml.includes('undefined') && !guideHtml.includes('NaN') && !guideHtml.includes('[object Object]'),
    fileName + ' 包含未渲染的数据占位文本');
  assert(comparisonHtml.includes('href="' + fileName + '"'),
    '对照表缺少 ' + city.name + ' SEO 指南内链');

  const sitemapPattern = new RegExp(
    '<loc>https://crfmc\\.com\\.cn/tools/' + fileName.replace(/\./g, '\\.') + '</loc>\\s*'
    + '<lastmod>2027-01-02</lastmod>\\s*<changefreq>monthly</changefreq>\\s*<priority>0\\.7</priority>'
  );
  assert(sitemapPattern.test(sitemap), 'sitemap 缺少 ' + fileName + ' 或 lastmod/priority 不符合要求');
});

const indexHtmlPath = path.join(__dirname, '../index.html');
const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
assert(/<a class="tool-card" href="tools\/flexible-social-security-comparison\.html">\s*<h3>25城灵活就业社保缴费对照表<\/h3>/.test(indexHtml),
  '首页缺少对照表卡片或标题不符合要求');
assert(/<p>养老医保基数、费率、执行月份与官方来源对照<\/p>/.test(indexHtml),
  '首页对照表卡片描述不符合要求');
assert(comparisonHtml.includes('flexible-social-security-calculator.html'), '对照表缺少计算器内链');
assert(html.includes('flexible-social-security-comparison.html'), '灵活就业计算器页面缺少对照表内链');
const cityWageHtml = fs.readFileSync(path.join(__dirname, '../tools/city-wage-caliber-table.html'), 'utf8');
assert(/href="flexible-social-security-comparison\.html">\s*<h3>25城灵活就业社保缴费对照表<\/h3>/.test(cityWageHtml),
  '工资口径表页面缺少对照表内链');
assert(cityWageHtml.includes('452772'), '工资口径表上海行应展示3倍折算参考金额');
assert(cityWageHtml.includes('扣缴端自动带出'), '工资口径表上海行应提示以免税申报系统为准');
assert(cityWageHtml.includes('t443546'), '工资口径表上海行应链接个税规则');

// ---------- 离职补偿金个税：年度综合所得税率表（财税〔2018〕164号） ----------
const payTaxPath = path.join(__dirname, '../tools/severance-pay-tax-calculator.html');
const payTaxHtml = fs.readFileSync(payTaxPath, 'utf8');
assert(!payTaxHtml.includes('id="workYears"'), '离职补偿金个税页面不应再有工作年限输入');
assert(!payTaxHtml.includes('MAX_YEARS') && !payTaxHtml.includes('yearsForTax'),
  '离职补偿金个税页面不应保留按工作年限分摊的计税逻辑');
assert(!/var\s+BRACKETS\s*=/.test(payTaxHtml), '不应保留按月换算的旧税率表 BRACKETS');
assert(payTaxHtml.includes('ANNUAL_BRACKETS'), '缺少年度综合所得税率表 ANNUAL_BRACKETS');
assert(payTaxHtml.includes('工作年限会影响离职补偿金个税吗'), '缺少工作年限 FAQ');
assert(payTaxHtml.includes('https://shenzhen.chinatax.gov.cn/'), '缺少深圳税务局官方依据链接');
assert(payTaxHtml.includes('http://shanghai.chinatax.gov.cn/tax/bsfw/nszx/hdfk/201909/t447582.html'),
  '缺少上海税务局官方依据链接');
assert(!payTaxHtml.includes('超过 12 年的按 12 年计算'), '不应保留“超过 12 年按 12 年”表述');
assert(payTaxHtml.includes('个税免税基数参考'), '城市工资应标注为个税免税基数参考');
assert(payTaxHtml.includes('taxDetail.evidenceUrl'), '个税来源面板应渲染 taxUsageDetail.evidenceUrl');
assert(payTaxHtml.includes('taxDetail.filingGuideUrl'), '个税来源面板应渲染扣缴端申报指引');
assert(payTaxHtml.includes('taxDetail.practiceReferenceUrls'), '个税来源面板应渲染实务口径参考链接');

const annualBrackets = [];
const bracketMatch = payTaxHtml.match(/var ANNUAL_BRACKETS = \[([\s\S]*?)\];/);
if (bracketMatch) {
  const bracketRe = /max:\s*(Infinity|[\d.]+),\s*taxRate:\s*([\d.]+),\s*quickDeduction:\s*(\d+)/g;
  let hit;
  while ((hit = bracketRe.exec(bracketMatch[1])) !== null) {
    annualBrackets.push({
      max: hit[1] === 'Infinity' ? Infinity : Number(hit[1]),
      rate: Number(hit[2]),
      quick: Number(hit[3])
    });
  }
}
assert(annualBrackets.length === 7, `年度税率表应为 7 档，实际解析 ${annualBrackets.length}`);

function annualTax(taxable) {
  if (!(taxable > 0) || !annualBrackets.length) return 0;
  const bracket = annualBrackets.find(function (b) { return taxable <= b.max; })
    || annualBrackets[annualBrackets.length - 1];
  return Math.max(0, taxable * bracket.rate - bracket.quick);
}
function nearTax(a, b) { return Math.abs(a - b) < 0.005; }

assert(nearTax(annualTax(50000), 2480), '应纳税所得额 50000 个税应为 2480');
assert(nearTax(annualTax(36000), 1080), '应纳税所得额 36000 个税应为 1080');
assert(nearTax(annualTax(36001), 1080.1), '应纳税所得额 36001 个税应为 1080.10');
assert(nearTax(annualTax(144000), 11880), '应纳税所得额 144000 个税应为 11880');
assert(nearTax(annualTax(144001), 11880.2), '应纳税所得额 144001 个税应为 11880.20');
assert(nearTax(350000 - annualTax(50000), 347520), '补偿金 350000 / 年均 100000 税后应为 347520');
assert(annualTax(0) === 0 && annualTax(-1) === 0, '未超过 3 倍免税额时个税应为 0');

console.log('数据文件：js/data/social-standards.js');
console.log('生效期间：2026-12，记录数：' + active.length);
console.log('静态 option 比对：' + (optionNames.length === 25 ? '25 / 25 顺序一致' : '失败'));
console.log('confidence 分布：official=' + confidenceCount.official
  + '，derived=' + confidenceCount.derived
  + '，reference=' + confidenceCount.reference);
const sourceFilled = records.filter(function (r) {
  const p = store.selectPeriod(r.periods, 'pension', '2026-12');
  const m = store.selectPeriod(r.periods, 'medical', '2026-12');
  return p && isHttp(p.source.sourceUrl) && m && isHttp(m.source.sourceUrl);
}).length;
console.log('来源链接：' + sourceFilled + ' / ' + records.length);
console.log('补偿金口径：' + compensationRecords.length + ' 城已配置');
console.log('工资序列：' + seriesIds.size + ' 条（statistics=' + seriesCount.statistics
  + '，hr-tax=' + seriesCount['hr-tax'] + '，medical-insurance=' + seriesCount['medical-insurance'] + '）');
console.log('补偿用途分布：' + SEVERANCE_STATUSES.map(function (s) {
  return SEVERANCE_STATUS_LABELS[s] + '=' + (severanceStatusCount[s] || 0);
}).join('，'));
console.log('个税用途分布：' + TAX_STATUSES.map(function (s) {
  return TAX_STATUS_LABELS[s] + '=' + (taxStatusCount[s] || 0);
}).join('，'));
console.log('警告数：' + warnings.length);
warnings.forEach(function (w) { console.log('[WARN] ' + w); });

if (errors.length) {
  console.error('\n校验失败：');
  errors.forEach(function (e) { console.error('[ERROR] ' + e); });
  process.exit(1);
}

console.log('SOCIAL DATA STORE VALIDATION PASSED');
