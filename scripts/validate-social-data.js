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
const confidenceCount = { official: 0, derived: 0, reference: 0 };

records.forEach(function (r) {
  if (!r.id || ids.has(r.id)) errors.push(`id 为空或重复：${r.name || r.id}`);
  ids.add(r.id);

  if (!r.province) errors.push(`${r.name}: province 为空`);
  if (!r.regionCode) errors.push(`${r.name}: regionCode 为空`);
  if (!r.periodLabel) errors.push(`${r.name}: periodLabel 为空`);
  if (!/^\d{4}-\d{2}$/.test(r.effectiveFrom || '')) {
    errors.push(`${r.name}: effectiveFrom 不是 YYYY-MM`);
  }
  if (r.effectiveTo !== null && r.effectiveTo !== undefined && !/^\d{4}-\d{2}$/.test(r.effectiveTo)) {
    errors.push(`${r.name}: effectiveTo 必须为 null 或 YYYY-MM`);
  }
  if (r.medicalEffectiveFrom && !/^\d{4}-\d{2}$/.test(r.medicalEffectiveFrom)) {
    errors.push(`${r.name}: medicalEffectiveFrom 必须为 YYYY-MM`);
  }
  if (r.medicalExtraMonthly != null && !(Number(r.medicalExtraMonthly) >= 0)) {
    errors.push(`${r.name}: medicalExtraMonthly 必须为非负数`);
  }
  if (r.tierMode === 'amount-list') {
    if (!Array.isArray(r.tierValues) || !r.tierValues.length) {
      errors.push(`${r.name}: amount-list 缺少 tierValues`);
    } else if (r.tierValues.some(function (v, i) {
      return !(v > 0) || v < r.pensionMin || v > r.pensionMax || (i > 0 && v <= r.tierValues[i - 1]);
    })) {
      errors.push(`${r.name}: tierValues 必须递增且位于养老上下限内`);
    }
  }

  if (!(r.pensionMin > 0) || !(r.pensionMax >= r.pensionMin)) {
    errors.push(`${r.name}: 养老基数上下限非法`);
  }

  if (r.medicalMode === 'fixed') {
    if (!(r.medicalFixed > 0)) errors.push(`${r.name}: fixed 医保金额非法`);
  } else if (r.medicalMode === 'ratio') {
    if (!(r.medicalRate > 0)) errors.push(`${r.name}: ratio 医保费率非法`);
    const hasBase = (r.medicalMin > 0) || (r.medicalBaseFixed > 0);
    if (!hasBase) errors.push(`${r.name}: ratio 医保缺少有效基数`);
  } else {
    errors.push(`${r.name}: medicalMode 非法`);
  }

  if (!['default-percent', 'percent-list', 'amount-list', 'any-integer'].includes(r.tierMode)) {
    errors.push(`${r.name}: tierMode 非法`);
  }

  if (!['official', 'derived', 'reference'].includes(r.medicalConfidence)) {
    errors.push(`${r.name}: medicalConfidence 非法`);
  } else {
    confidenceCount[r.medicalConfidence] += 1;
  }

  if (!r.sourcePensionUrl || !r.sourceMedicalUrl) {
    errors.push(`${r.name}: sourcePensionUrl 或 sourceMedicalUrl 为空`);
  } else {
    if (!/^https?:\/\/\S+$/.test(r.sourcePensionUrl)) {
      errors.push(`${r.name}: sourcePensionUrl 格式非法`);
    }
    if (!/^https?:\/\/\S+$/.test(r.sourceMedicalUrl)) {
      errors.push(`${r.name}: sourceMedicalUrl 格式非法`);
    }
  }
});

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
assert(cityMap['杭州'].medicalMin === 5122 && cityMap['杭州'].medicalRate === 9.5, '杭州当前医保应按5122元基数、9.5%费率映射');
assert(cityMap['广州'].medicalMin === 6234 && cityMap['广州'].medicalMax === 31170, '广州医保基数映射错误');
assert(cityMap['宁波'].medicalMin === 5122 && cityMap['宁波'].medicalRate === 10.5, '宁波医保映射错误');
const nanjingRecord = records.find(function (r) { return r.id === 'nanjing'; });
const wuxiRecord = records.find(function (r) { return r.id === 'wuxi'; });
const shanghaiRecord = records.find(function (r) { return r.id === 'shanghai'; });
const chongqingRecord = records.find(function (r) { return r.id === 'chongqing'; });

assert(nanjingRecord.medicalConfidence === 'official', '南京 medicalConfidence 应为 official');
assert(
  !Object.prototype.hasOwnProperty.call(cityMap['南京'], 'medicalRef'),
  '南京已有官方来源，legacy 映射中不应再出现 medicalRef'
);
assert(/10\s*元/.test(cityMap['南京'].medicalNote || ''), '南京备注应说明10元大病救助');
assert(/0\.2\s*%/.test(cityMap['无锡'].medicalNote || ''), '无锡备注应说明0.2%大额补助未计入');
assert(shanghaiRecord.avgWageFullMonthly === 12577, '上海全口径月平均工资应为12577');
assert(chongqingRecord.avgWageFullYearly === 91059, '重庆年度平均工资应为91059');

assert(/^https:\/\//.test(socialDetailMap['南京'].sourcePensionUrl || ''), '南京养老来源链接应通过详情接口输出');
assert(/^https:\/\//.test(socialDetailMap['南京'].sourceMedicalUrl || ''), '南京医保来源链接应通过详情接口输出');
assert(socialDetailMap['南京'].verifiedAt === '2026-12-21', '南京核验日期应通过详情接口输出');
assert(cityMap['南京'].medicalExtraMonthly === 10, '南京大病救助10元/月应映射到计算器');
assert(JSON.stringify(cityMap['成都'].levels) === JSON.stringify([60, 80, 100, 150, 200, 250, 300]), '成都 levels 映射错误');
assert(JSON.stringify(cityMap['郑州'].levels) === JSON.stringify([60, 100, 200, 300]), '郑州 levels 映射错误');

const compensationRecords = records.filter(function (r) {
  return r.avgWageCompMonthly != null || r.avgWageCompYearly != null;
});

compensationRecords.forEach(function (r) {
  if (!(r.avgWageCompMonthly > 0)) {
    errors.push(`${r.name}: 已配置补偿金记录时 avgWageCompMonthly 必须为正数`);
  }
  if (!Number.isInteger(r.compWageYear)) {
    errors.push(`${r.name}: compWageYear 必须为整数年份`);
  }
  if (![
    'urban-non-private-on-duty',
    'urban-non-private-employed',
    'urban-unit-on-duty',
    'all-employees-monthly-official',
    'full-caliber-employment',
    'on-duty-monthly-official'
  ].includes(r.compWageBasis)) {
    errors.push(`${r.name}: compWageBasis 非法`);
  }
  if (!['official', 'derived', 'reference'].includes(r.compConfidence)) {
    errors.push(`${r.name}: compConfidence 非法`);
  }
  if (!/^https?:\/\/\S+$/.test(r.sourceCompUrl || '')) {
    errors.push(`${r.name}: sourceCompUrl 为空或格式非法`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.compPublishedAt || '')) {
    errors.push(`${r.name}: compPublishedAt 必须为 YYYY-MM-DD`);
  }
  if (r.compDocumentDate && !/^\d{4}-\d{2}-\d{2}$/.test(r.compDocumentDate)) {
    errors.push(`${r.name}: compDocumentDate 必须为 YYYY-MM-DD`);
  }
  if (r.compUsageEvidenceUrl && !/^https?:\/\/\S+$/.test(r.compUsageEvidenceUrl)) {
    errors.push(`${r.name}: compUsageEvidenceUrl 格式非法`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.compVerifiedAt || '')) {
    errors.push(`${r.name}: compVerifiedAt 必须为 YYYY-MM-DD`);
  }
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
assert(records.find(function (r) { return r.name === '北京'; }).effectiveFrom === '2026-07', '北京当前标准应自2026-07执行');
assert(records.find(function (r) { return r.name === '上海'; }).effectiveFrom === '2026-07', '上海当前标准应自2026-07执行');
assert(records.find(function (r) { return r.name === '天津'; }).effectiveFrom === '2026-09', '天津当前社保基数应自2026-09执行');
assert(records.find(function (r) { return r.name === '郑州'; }).effectiveFrom === '2026-07', '郑州当前标准应自2026-07执行');
assert(Number((cityMap['南京'].medicalMin * cityMap['南京'].medicalRate / 100 + cityMap['南京'].medicalExtraMonthly).toFixed(2)) === 412, '南京医保下限测算应为412元/月');
assert(Number((cityMap['武汉'].medicalMin * cityMap['武汉'].medicalRate / 100 + cityMap['武汉'].medicalExtraMonthly).toFixed(2)) === 371.18, '武汉医保测算应为7587×4.8%+7=371.18元/月');
assert(Number((cityMap['郑州'].medicalMin * cityMap['郑州'].medicalRate / 100).toFixed(2)) === 521.6, '郑州医保测算应为5216×10%=521.6元/月');
assert(Number((cityMap['南昌'].medicalMin * cityMap['南昌'].medicalRate / 100).toFixed(2)) === 724.94, '南昌医保测算应为8238×8.8%≈724.94元/月');
assert(Number((cityMap['杭州'].medicalMin * cityMap['杭州'].medicalRate / 100).toFixed(2)) === 486.59, '杭州2026年10月起医保测算应为5122×9.5%=486.59元/月');
assert(records.find(function (r) { return r.name === '杭州'; }).medicalEffectiveFrom === '2026-10', '杭州当前医保基数应从2026-10费款期执行');
assert(records.find(function (r) { return r.name === '武汉'; }).medicalEffectiveFrom === '2026-11', '武汉当前医保金额应从2026-11执行');
assert(records.find(function (r) { return r.name === '南昌'; }).medicalEffectiveFrom === '2026-08', '南昌医保专用基数应从2026-08执行');
assert(/洪医保发〔2026〕25号/.test(records.find(function (r) { return r.name === '南昌'; }).sourceDoc || ''), '南昌医保来源应保留文件号');
assert(compMap['武汉'].compWageBasis === 'urban-non-private-on-duty', '武汉主序列应为非私营在岗');
assert(compMap['合肥'].avgWageCompYearly === 129893, '合肥非私营在岗年度工资错误');
assert(compMap['福州'].compConfidence === 'derived', '福州主工资序列应为官方统计折算');
assert(compMap['天津'].compConfidence === 'official', '天津补偿用途已有官方答复');
assert(compMap['天津'].compUsageEvidenceUrl.includes('id=4694579'), '天津补偿用途依据链接未映射');
assert(compMap['深圳'].compPublishedAt === '2026-09-01' && compMap['深圳'].compDocumentDate === '2026-07-31', '深圳发布日期与文件落款应分开');
assert(compMap['天津'].avgWageCompMonthly === 8634, '天津全市职工月平均工资错误');
assert(Math.abs(compMap['重庆'].avgWageCompMonthly - 10464.17) < 0.01, '重庆在岗职工口径月工资错误');
const tianjinRecord = records.find(function (r) { return r.name === '天津'; });
assert(tianjinRecord.avgWageFullMonthly === 8634, '天津社保待遇月工资字段应同步');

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

console.log('数据文件：js/data/social-standards.js');
console.log('生效期间：2026-12，记录数：' + active.length);
console.log('静态 option 比对：' + (optionNames.length === 25 ? '25 / 25 顺序一致' : '失败'));
console.log('confidence 分布：official=' + confidenceCount.official
  + '，derived=' + confidenceCount.derived
  + '，reference=' + confidenceCount.reference);
const sourceFilled = records.filter(function (r) {
  return /^https?:\/\/\S+$/.test(r.sourcePensionUrl)
    && /^https?:\/\/\S+$/.test(r.sourceMedicalUrl);
}).length;
console.log('来源链接：' + sourceFilled + ' / ' + records.length);
console.log('补偿金口径：' + compensationRecords.length + ' 城已配置');
console.log('警告数：' + warnings.length);
warnings.forEach(function (w) { console.log('[WARN] ' + w); });

if (errors.length) {
  console.error('\n校验失败：');
  errors.forEach(function (e) { console.error('[ERROR] ' + e); });
  process.exit(1);
}

console.log('SOCIAL DATA STORE VALIDATION PASSED');
