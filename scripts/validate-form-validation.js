const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FV = require('../js/form-validation.js');

const errors = [];
function assert(condition, message) {
  if (!condition) errors.push(message);
}

// ---------- 纯解析函数 ----------
const emptyRequired = FV.parseAmount('', { label: '月税前工资', required: true });
assert(emptyRequired.ok === false && /不能为空/.test(emptyRequired.error || ''),
  '必填工资为空应报错并包含“不能为空”');

const notNumber = FV.parseAmount('abc', { label: '月税前工资', required: true });
assert(notNumber.ok === false && /只能填写数字/.test(notNumber.error || ''),
  'abc 应报错并包含“只能填写数字”');

const negative = FV.parseAmount('-1', { label: '月税前工资', required: true });
assert(negative.ok === false && /不能为负数/.test(negative.error || ''),
  '-1 应报错并包含“不能为负数”');

['Infinity', String(Number.MAX_SAFE_INTEGER) + '1', '999999999999999999999'].forEach(function (raw) {
  const result = FV.parseAmount(raw, { label: '月税前工资', required: true });
  assert(result.ok === false && /数值过大/.test(result.error || ''),
    `${raw} 应报错并包含“数值过大”`);
});

const zero = FV.parseAmount('0', { label: '月税前工资', required: true });
assert(zero.ok === true && zero.value === 0 && zero.error === null, '工资 0 应合法');

const optionalEmpty = FV.parseAmount('', { label: '每月五险一金', required: false });
assert(optionalEmpty.ok === true && optionalEmpty.value === 0 && optionalEmpty.empty === true,
  '可选字段为空应按 0 且 empty=true');

const optionalNegative = FV.parseAmount('-100', { label: '每月五险一金', required: false });
assert(optionalNegative.ok === false && /不能为负数/.test(optionalNegative.error || ''),
  '可选字段负数仍应报错');

const decimal = FV.parseAmount('15000.55', { label: '月税前工资', required: true });
assert(decimal.ok === true && decimal.value === 15000.55, '正常小数 15000.55 应解析正确');

const withComma = FV.parseAmount('15,000', { label: '月税前工资', required: true });
assert(withComma.ok === false, '含千分位逗号的输入应按非数字处理');

assert(typeof FV.setFieldError === 'function', '应导出 setFieldError');
assert(typeof FV.clearFieldErrors === 'function', '应导出 clearFieldErrors');

// ---------- 页面源码检查 ----------
const htmlPath = path.join(__dirname, '../tools/salary-tax.html');
const html = fs.readFileSync(htmlPath, 'utf8');

assert(html.includes('<link rel="stylesheet" href="../css/form-validation.css">'),
  '工资个税页未引入 css/form-validation.css');
assert(html.includes('<script src="../js/form-validation.js"></script>'),
  '工资个税页未引入 js/form-validation.js');
assert(fs.existsSync(path.join(__dirname, '../css/form-validation.css')), '缺少 css/form-validation.css');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputSalary\.value/.test(html),
  '工资不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
assert(html.includes("FV.parseAmount(inputSalary.value"), '工资字段应使用 parseAmount 校验');
assert(html.includes("FV.parseAmount(inputInsurance.value"), '五险一金字段应使用 parseAmount 校验');
assert(html.includes("FV.parseAmount(inputDeduction.value"), '专项附加扣除字段应使用 parseAmount 校验');
['outMonthTax', 'outNetSalary', 'outYearTax', 'outYearNet'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null').test(html),
    `${id} 在阻断时应通过 renderNumber(null) 显示 --`);
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', ').test(html) && !new RegExp(id + '\\.textContent').test(html),
    `${id} 应统一使用 renderNumber 渲染`);
});
assert(html.includes('id="salaryWarning"') && html.includes('class="form-warning"'),
  '缺少扣除合计大于工资的非阻断警告节点');
assert(/netSalaryClass\s*=\s*r\.netSalary\s*<\s*0/.test(html),
  '逐月到手工资为负时应添加 is-negative 样式类');
assert(html.includes('请先修正标红的输入项，修正后将自动恢复明细计算。'),
  '缺少明细表阻断提示文案');

const formCss = fs.readFileSync(path.join(__dirname, '../css/form-validation.css'), 'utf8');
assert(formCss.includes('.result-item .value .is-negative'),
  '通用校验样式缺少结果内层 span 的负数标红规则');
assert(html.includes("var KEY = 'xyztools:memory:' + location.pathname;"),
  '原有 localStorage key 逻辑应保持不变');

// ---------- positive 选项 ----------
const positiveZero = FV.parseAmount('0', { label: '单次劳务报酬税前收入', required: true, positive: true });
assert(positiveZero.ok === false && /需大于 0/.test(positiveZero.error || ''),
  'positive=true 时 0 应失败并提示“需大于 0”');
const positiveNegative = FV.parseAmount('-1', { label: '单次劳务报酬税前收入', required: true, positive: true });
assert(positiveNegative.ok === false && /需大于 0/.test(positiveNegative.error || ''),
  'positive=true 时负数应失败并提示“需大于 0”');
const positiveValue = FV.parseAmount('3500', { label: '单次劳务报酬税前收入', required: true, positive: true });
assert(positiveValue.ok === true && positiveValue.value === 3500, 'positive=true 时正数应通过');
assert(FV.parseAmount('0', { label: '年终奖金额', required: true }).ok === true,
  'positive 默认 false，0 仍应合法');

// ---------- 第二批个税计算器：源码检查 ----------
function checkInlineScripts(pageName, source) {
  const blocks = Array.from(source.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  assert(blocks.length > 0, `${pageName} 缺少内联脚本`);
  blocks.forEach(function (block, index) {
    try {
      new vm.Script(block[1], { filename: pageName + '-inline-' + index + '.js' });
    } catch (err) {
      errors.push(`${pageName} 内联脚本第 ${index + 1} 段语法错误：${err.message}`);
    }
  });
}

function checkCommonPage(pageName, source) {
  assert(source.includes('<link rel="stylesheet" href="../css/form-validation.css">'),
    `${pageName} 未引入 css/form-validation.css`);
  assert(source.includes('<script src="../js/form-validation.js"></script>'),
    `${pageName} 未引入 js/form-validation.js`);
  assert(source.includes('FV.parseAmount'), `${pageName} 未调用 FV.parseAmount`);
  assert(source.includes('FV.setFieldError'), `${pageName} 未调用 FV.setFieldError`);
  assert(source.includes("var KEY = 'xyztools:memory:' + location.pathname;"),
    `${pageName} 原有 localStorage key 逻辑应保持不变`);
  assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(input/.test(source),
    `${pageName} 仍存在 Math.max(0, FT.toNumber(input...)) 静默转 0`);
  checkInlineScripts(pageName, source);
}

// 年终奖
const bonusHtml = fs.readFileSync(path.join(__dirname, '../tools/year-end-bonus-tax.html'), 'utf8');
checkCommonPage('year-end-bonus-tax.html', bonusHtml);
['outSeparateTax', 'outCombinedTax', 'outDiff', 'outSalaryTaxSep', 'outSalaryTaxCom',
  'outBonusTaxSep', 'outBonusTaxCom', 'outTaxableSep', 'outTaxableCom'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null').test(bonusHtml),
    `年终奖页 ${id} 阻断时应 renderNumber(null)`);
});
assert(bonusHtml.includes("outRecommend.textContent = '请修正标红输入'"),
  '年终奖页阻断时推荐文案应为“请修正标红输入”');
assert(bonusHtml.includes('存在输入错误，修正标红字段后将自动恢复测算结果。'),
  '年终奖页阻断时应更新 tipNote 提示');
assert(bonusHtml.includes("salaryCheck = FV.parseAmount(inputSalary.value, { label: '月工资税前金额', required: true })")
  && bonusHtml.includes("bonusCheck = FV.parseAmount(inputBonus.value, { label: '年终奖金额', required: true })"),
  '年终奖页月工资与年终奖应为必填字段');

// 年度汇算
const annualHtml = fs.readFileSync(path.join(__dirname, '../tools/annual-tax-calculator.html'), 'utf8');
checkCommonPage('annual-tax-calculator.html', annualHtml);
['outTaxable', 'outTotalTax', 'outPrepaid', 'outSettlement'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null').test(annualHtml),
    `年度汇算页 ${id} 阻断时应 renderNumber(null)`);
});
assert(annualHtml.includes("settlementLabel.textContent = '年度汇算'"),
  '年度汇算页阻断时应恢复 settlementLabel 为“年度汇算”');
assert(annualHtml.includes('请先修正标红的输入项，修正后将自动恢复明细计算。'),
  '年度汇算页阻断时应显示明细表修正提示');
assert(annualHtml.indexOf('refreshRadioStyles();') > -1
  && annualHtml.indexOf('refreshRadioStyles();') < annualHtml.indexOf('settlementLabel.textContent = \'年度汇算\''),
  '年度汇算页阻断分支前应先执行 refreshRadioStyles()');

// 劳务报酬
const laborHtml = fs.readFileSync(path.join(__dirname, '../tools/labor-remuneration-tax.html'), 'utf8');
checkCommonPage('labor-remuneration-tax.html', laborHtml);
['outTaxable', 'outTax', 'outNetIncome'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null').test(laborHtml),
    `劳务报酬页 ${id} 阻断时应 renderNumber(null)`);
});
assert(/positive:\s*true/.test(laborHtml), '劳务报酬收入应启用 positive=true');
assert(laborHtml.includes('存在输入错误，修正后将自动恢复测算提示。'),
  '劳务报酬页阻断时应更新 tipNote 提示');

// ---------- 内联脚本语法：vm.Script，不引入额外依赖 ----------
(function () {
  const blocks = Array.from(html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  assert(blocks.length > 0, '工资个税页缺少内联脚本');
  blocks.forEach(function (block, index) {
    try {
      new vm.Script(block[1], { filename: 'salary-tax-inline-' + index + '.js' });
    } catch (err) {
      errors.push('salary-tax.html 内联脚本第 ' + (index + 1) + ' 段语法错误：' + err.message);
    }
  });
})();

if (errors.length) {
  errors.forEach(function (message) { console.error('[ERROR] ' + message); });
  console.error('FORM VALIDATION FAILED: ' + errors.length);
  process.exit(1);
}

console.log('parseAmount 断言全部通过（含 positive 选项）');
console.log('salary-tax.html 引入、渲染兜底与 localStorage key 检查通过');
console.log('year-end-bonus-tax / annual-tax-calculator / labor-remuneration-tax 接入与兜底检查通过');
console.log('内联脚本语法检查通过');
console.log('FORM VALIDATION PASSED');
