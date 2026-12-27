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

// ---------- 离职经济补偿金计算器 ----------
assert(typeof FV.setFieldWarning === 'function', '应导出 setFieldWarning');
assert(typeof FV.checkWholeNumber === 'function', '应导出 checkWholeNumber');
assert(typeof FV.suspectLimit === 'function', '应导出 suspectLimit');

// 纯校验判断
const months11 = FV.checkWholeNumber('11', { label: '不满整年的月数', required: false, max: 11 });
assert(months11.ok === true && months11.value === 11, '剩余月数 11 应合法');
const months12 = FV.checkWholeNumber('12', {
  label: '不满整年的月数', required: false, max: 11,
  overMaxError: '不满整年的月数应在 0–11 之间；超过 11 个月的部分请折算为整年填写。'
});
assert(months12.ok === false && /0–11/.test(months12.error || ''), '剩余月数 12 应非法');
const decimalYears = FV.checkWholeNumber('3.5', { label: '工作年限整年数', required: true, max: 60 });
assert(decimalYears.ok === false && /整数/.test(decimalYears.error || ''), '工龄小数 3.5 应非法');
const years61 = FV.checkWholeNumber('61', {
  label: '工作年限整年数', required: true, max: 60,
  overMaxError: '工作年限明显超出常见范围（当前防误输入上限为 60 年），请确认是否多输入了数字。'
});
assert(years61.ok === false && /60 年/.test(years61.error || ''), '工龄超过 60 年应阻断');
const years60 = FV.checkWholeNumber('60', { label: '工作年限整年数', required: true, max: 60 });
assert(years60.ok === true && years60.value === 60, '工龄 60 年应合法');
const socialEmpty = FV.parseAmount('', { label: '当地上年度职工月平均工资', required: false });
assert(socialEmpty.ok === true && socialEmpty.value === 0, '社平为空应按 0 且不报错（warning 由页面展示）');
assert(FV.suspectLimit(12000, 1000000) === 1200000, '防误输入阈值应为 max(1,000,000, 社平 × 100)');
assert(FV.suspectLimit(0, 1000000) === 1000000, '社平无效时阈值应回退 1,000,000');
assert(FV.suspectLimit(5000, 1000000) === 1000000, '社平较小时阈值应不低于 1,000,000');

// 页面源码
const compHtml = fs.readFileSync(path.join(__dirname, '../tools/severance-compensation-calculator.html'), 'utf8');
checkCommonPage('severance-compensation-calculator.html', compHtml);
assert(compHtml.includes('FV.setFieldWarning'), '离职补偿页应调用 FV.setFieldWarning');
['avgSalary', 'workYears', 'extraMonths', 'socialAvg'].forEach(function (id) {
  assert(new RegExp('id="' + id + '"').test(compHtml), `离职补偿页缺少输入框 #${id}`);
});
['outBase', 'outN', 'outDouble', 'outNotice', 'outTotal'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(compHtml),
    `离职补偿页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(compHtml.includes("outMonths.textContent = '--'"), '离职补偿页阻断时工龄月数应显示 --');
assert(/capAlert\.hidden = true;[\s\S]{0,80}capAlert\.innerHTML = '';/.test(compHtml),
  '离职补偿页阻断时应隐藏并清空 capAlert');
assert(compHtml.includes('SOCIETY_MULTIPLE = 3') && compHtml.includes('MAX_YEARS = 12'),
  '离职补偿页应保留 3 倍封顶与 12 年上限常量');
assert(compHtml.includes('function convertMonths('), '离职补偿页应保留 convertMonths');
assert(compHtml.includes('var doubleN = n * 2;') && compHtml.includes('var total = payable + notice;'),
  '离职补偿页应保留 2N 与代通知金合计逻辑');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAvgSalary\.value/.test(compHtml),
  '平均工资不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
assert(!/Math\.floor\(\s*Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputWorkYears\.value/.test(compHtml),
  '工龄不应再用 Math.floor(Math.max(0, FT.toNumber(...))) 静默截断');
assert(!/if\s*\(\s*months\s*>\s*11\s*\)\s*months\s*=\s*11;/.test(compHtml),
  '剩余月数不应再静默夹到 11');
assert(compHtml.includes('工作年限整年数需为整数；不满一年的剩余月数请填写在“不满整年的月数”中。'),
  '缺少工龄小数阻断文案');
assert(compHtml.includes('不满整年的月数应在 0–11 之间；超过 11 个月的部分请折算为整年填写。'),
  '缺少剩余月数超 11 阻断文案');
assert(compHtml.includes('该上限不是社保或经济补偿政策上限。'), '缺少平均工资防误输入说明');
assert(compHtml.includes('未填写有效的当地社平工资，无法判断是否触发 3 倍封顶'), '缺少社平为 0 的黄色提示');
assert(compHtml.includes('当前工龄折算为 0 个月，补偿金额为 0'), '缺少工龄折算 0 的黄色提示');
assert(compHtml.includes('当前平均工资为 0，测算补偿金额为 0'), '缺少平均工资为 0 的黄色提示');
assert(compHtml.includes('refreshOptionStyles();'), '阻断分支前应刷新单选/勾选样式');

// 城市切换回归：仅有效城市工资可覆盖 inputSocialAvg，无数据/0/__manual__ 不得清空或改写用户输入
const socialAvgWrites = compHtml.match(/inputSocialAvg\.value\s*=\s*[^;]+;/g) || [];
assert(socialAvgWrites.length === 1 && /item\.avgWageCompMonthly/.test(socialAvgWrites[0]),
  '城市切换只应存在“有效城市工资写入 inputSocialAvg”这一处赋值');
assert(!/inputSocialAvg\.value\s*=\s*(''|"")/.test(compHtml),
  '不得在切换到无数据/0/__manual__ 城市时清空 inputSocialAvg');
assert(/if \(item && item\.avgWageCompMonthly > 0\) \{\s*inputSocialAvg\.value = item\.avgWageCompMonthly;\s*\}/.test(compHtml),
  '仅在城市存在有效 avgWageCompMonthly 时覆盖 inputSocialAvg');
assert(compHtml.includes('if (event && event.isTrusted === false)'), '本地记忆恢复分支应保持不变');

// ---------- 离职补偿金个税计算器 ----------
const payTaxHtml = fs.readFileSync(path.join(__dirname, '../tools/severance-pay-tax-calculator.html'), 'utf8');
checkCommonPage('severance-pay-tax-calculator.html', payTaxHtml);
assert(payTaxHtml.includes('FV.setFieldWarning'), '离职补偿金个税页应调用 FV.setFieldWarning');
['compensation', 'averageWage'].forEach(function (id) {
  assert(new RegExp('id="' + id + '"').test(payTaxHtml), `离职补偿金个税页缺少输入框 #${id}`);
});
['outExemption', 'outTaxable', 'outTax', 'outNet'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(payTaxHtml),
    `离职补偿金个税页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputCompensation\.value/.test(payTaxHtml),
  '补偿金不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAverageWage\.value/.test(payTaxHtml),
  '年平均工资不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');

assert(payTaxHtml.includes('该上限不是个税免税政策上限'), '缺少补偿金防误输入说明');
assert(payTaxHtml.includes('请确认是否误填为月工资'), '缺少年平均工资误填月工资提示');
assert(payTaxHtml.includes('免税额度将按 0 计算，可能高估个税'), '缺少年工资为 0 的黄色提示');
assert(payTaxHtml.includes('当前补偿金总额为 0'), '缺少补偿金为 0 的黄色提示');

// 计税口径保留
assert(payTaxHtml.includes('TAX_FREE_MULTIPLE = 3'), '应保留 TAX_FREE_MULTIPLE = 3');
assert(payTaxHtml.includes('averageWage * TAX_FREE_MULTIPLE'), '应保留免税额度公式');
assert(payTaxHtml.includes('Math.min(compensation, taxFreeAmount)'), '应保留免税收入额公式');
assert(payTaxHtml.includes('Math.max(0, compensation - taxFreeAmount)'), '应保留应纳税所得额公式');
assert(payTaxHtml.includes('ANNUAL_BRACKETS') && payTaxHtml.includes('quickDeduction'), '应保留年度税率表与速算扣除数');
assert(payTaxHtml.includes('compensation - tax'), '应保留税后到手公式');

// 城市联动回归
assert(/inputAverageWage\.value\s*=\s*wage;/.test(payTaxHtml), '有效城市工资覆盖分支应保留');
assert(!/inputAverageWage\.value\s*=\s*(''|"")/.test(payTaxHtml), '不得在无数据城市或手动填写时清空 averageWage');
assert(payTaxHtml.includes('if (event && event.isTrusted === false)'), '城市切换应保留本地恢复分支');
assert(/function resolveYearlyWage\(item\)[\s\S]{0,300}avgWageCompYearly[\s\S]{0,200}avgWageCompMonthly[\s\S]{0,120}Math\.round\(Number\(item\.avgWageCompMonthly\) \* 12\)/.test(payTaxHtml),
  'resolveYearlyWage 应保留年度优先、月度 ×12 折算逻辑');

// 防误输入阈值
assert(FV.suspectLimit(150000, 10000000) === 15000000, '年工资 150000 时阈值应为 15,000,000');
assert(FV.suspectLimit(0, 10000000) === 10000000, '年工资为 0 时阈值应为 10,000,000');
assert(FV.suspectLimit(1000000, 10000000) === 100000000, '年工资 1000000 时阈值应为 100,000,000');

// ---------- 商业贷款月供计算器 ----------
// checkWholeNumber positive 选项
const wholeZeroPos = FV.checkWholeNumber('0', { label: '贷款年限', required: true, positive: true, max: 40 });
assert(wholeZeroPos.ok === false && /需大于 0/.test(wholeZeroPos.error || ''),
  'checkWholeNumber positive=true 时 0 应失败并提示需大于 0');
const wholeNegPos = FV.checkWholeNumber('-1', { label: '贷款年限', required: true, positive: true, max: 40 });
assert(wholeNegPos.ok === false && /需大于 0/.test(wholeNegPos.error || ''),
  'checkWholeNumber positive=true 时负数应失败并提示需大于 0');
const wholePositive = FV.checkWholeNumber('30', { label: '贷款年限', required: true, positive: true, max: 40 });
assert(wholePositive.ok === true && wholePositive.value === 30, 'checkWholeNumber 正整数 30 应通过');
assert(FV.checkWholeNumber('0', { label: '工龄', required: true, max: 60 }).ok === true,
  'checkWholeNumber 不传 positive 时 0 仍应合法');

// 边界值
assert(FV.parseAmount('1000000000', { label: '贷款总金额', required: true, positive: true }).ok === true,
  '10 亿元应解析合法（是否拦截由页面阈值判断）');
['0', '4.2', '100'].forEach(function (raw) {
  assert(FV.parseAmount(raw, { label: '贷款年利率', required: true }).ok === true, `年利率 ${raw} 应合法`);
});
assert(FV.parseAmount('-1', { label: '贷款年利率', required: true }).ok === false, '年利率 -1 应非法');
function checkLoanYears(raw) {
  return FV.checkWholeNumber(raw, {
    label: '贷款年限', required: true, positive: true, max: 40,
    decimalError: '贷款年限需为整数年；不足一年的期限请按贷款合同约定折算或填写最接近的整年。',
    overMaxError: '贷款年限应在 1–40 年之间；如为特殊贷款期限，请以贷款合同和银行规则为准。'
  });
}
[['1', 1], ['30', 30], ['40', 40]].forEach(function (pair) {
  const result = checkLoanYears(pair[0]);
  assert(result.ok === true && result.value === pair[1], `贷款年限 ${pair[0]} 年应合法`);
});
assert(checkLoanYears('0').ok === false && /需大于 0/.test(checkLoanYears('0').error || ''), '贷款年限 0 应非法');
assert(checkLoanYears('30.5').ok === false && /整数年/.test(checkLoanYears('30.5').error || ''), '贷款年限 30.5 应非法');
assert(checkLoanYears('41').ok === false && /1–40/.test(checkLoanYears('41').error || ''), '贷款年限 41 应非法');
assert(checkLoanYears('').ok === false && /不能为空/.test(checkLoanYears('').error || ''), '贷款年限为空应阻断');

const loanHtml = fs.readFileSync(path.join(__dirname, '../tools/loan-calculator.html'), 'utf8');
checkCommonPage('loan-calculator.html', loanHtml);
assert(loanHtml.includes('FV.checkWholeNumber(inputYears.value'), '贷款年限应使用 FV.checkWholeNumber 校验');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAmount\.value/.test(loanHtml),
  '贷款金额不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputRate\.value/.test(loanHtml),
  '年利率不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputYears\.value/.test(loanHtml),
  '贷款年限不应再用 Math.max(0, FT.toNumber(...)) 静默转 0');
['outEbxMonthly', 'outEbxTotal', 'outEbxInterest', 'outEbjFirst', 'outEbjDecrease',
  'outEbjTotal', 'outEbjInterest', 'outInterestDiff'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(loanHtml),
    `贷款计算器 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(loanHtml.includes("outRecommend.textContent = '请修正标红输入'"), '贷款计算器阻断时应更新推荐文案');
assert(loanHtml.includes('存在输入错误，修正标红字段后将自动恢复测算结果。'), '贷款计算器阻断时应更新 tipNote');
assert(loanHtml.includes('该上限不是贷款政策上限'), '缺少贷款金额防误输入说明');
assert(loanHtml.includes('例如 0.042 应填写为 4.2'), '缺少年利率小数形式提示');
assert(loanHtml.includes('贷款年限需为整数年'), '缺少贷款年限小数提示');
assert(loanHtml.includes('贷款年限应在 1–40 年之间'), '缺少贷款年限超上限提示');
assert(loanHtml.includes('amountCheck.value > 1000000000'), '贷款金额阈值应为严格大于 10 亿元');
assert(loanHtml.includes('rateCheck.value > 100'), '年利率应超过 100 才阻断');
assert(loanHtml.includes('annualRate / 100 / 12'), '应保留月利率公式');
assert(loanHtml.includes('years * 12'), '应保留期数公式');
assert(loanHtml.includes('Math.pow(1 + monthlyRate, periods)'), '应保留等额本息 pow 公式');
assert(loanHtml.includes('monthlyPrincipal') && loanHtml.includes('ebjDecrease') && loanHtml.includes('ebjInterest'),
  '应保留等额本金 monthlyPrincipal / ebjDecrease / ebjInterest 公式');
assert(loanHtml.includes('outInterestDiff') && loanHtml.includes('recommendText'),
  '应保留利息差额与推荐逻辑');

// ---------- 提前还款计算器 ----------
const prepayHtml = fs.readFileSync(path.join(__dirname, '../tools/loan-prepayment-calculator.html'), 'utf8');
checkCommonPage('loan-prepayment-calculator.html', prepayHtml);
assert(prepayHtml.includes('FV.setFieldWarning'), '提前还款页应调用 FV.setFieldWarning');
assert(prepayHtml.includes('FV.checkWholeNumber(inputPaid.value'), '已还款期数应使用 FV.checkWholeNumber 校验');
[
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAmount\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputRate\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputPrepay\.value/,
  /Math\.round\(\s*Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputPaid\.value/
].forEach(function (re) {
  assert(!re.test(prepayHtml), '提前还款页仍存在旧的 FT.toNumber 静默转 0 写法：' + re);
});
['outBalanceBefore', 'outBalanceAfter', 'outBaseInterest', 'outShortenMonthly', 'outShortenInterest',
  'outShortenSaving', 'outReduceMonthly', 'outReduceInterest', 'outReduceSaving'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(prepayHtml),
    `提前还款页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(prepayHtml.includes("outShortenPeriods.textContent = '--'") && prepayHtml.includes("outReducePeriods.textContent = '--'"),
  '提前还款页阻断时两个期数节点应显示 --');
assert(prepayHtml.includes('存在输入错误，修正标红字段后将自动恢复测算结果。'), '提前还款页阻断时应更新 tipNote');

// 公式保留
assert(prepayHtml.includes('* 10000'), '应保留万元 → 元换算');
assert(prepayHtml.includes('annualRate / 100 / 12'), '应保留月利率公式');
assert(prepayHtml.includes('years * 12'), '应保留总期数公式');
assert(prepayHtml.includes('function remainingPrincipal('), '应保留 remainingPrincipal');
assert(prepayHtml.includes('function simulate('), '应保留 simulate');
assert(prepayHtml.includes('outShortenSaving') && prepayHtml.includes('outReduceSaving'),
  '应保留两种方案节省利息渲染');

// 文案
assert(prepayHtml.includes('100,000 万元，即 10 亿元'), '缺少 100,000 万元防误输入阈值说明');
assert(prepayHtml.includes('例如 0.042 应填写为 4.2'), '缺少年利率小数形式提示');
assert(prepayHtml.includes('已还款期数不能超过贷款总期数'), '缺少已还期数超总期数提示');
assert(prepayHtml.includes('以贷款银行结清试算为准'), '缺少提前还款超过剩余本金的黄色提示');
assert(prepayHtml.includes('贷款已结清，无需提前还款测算'), '缺少贷款已结清提示');
assert(prepayHtml.includes('贷款已按总期数结清，继续填写提前还款金额不会产生新的还款方案'),
  '缺少结清后填写提前还款金额的提示');

// 边界：万元阈值、年利率 0 合法
assert(FV.parseAmount('100000', { label: '原贷款总额', required: true, positive: true }).ok === true,
  '100,000 万元应解析合法（是否拦截由页面阈值判断）');
assert(prepayHtml.includes('amountCheck.value > 100000') && prepayHtml.includes('prepayCheck.value > 100000'),
  '万元防误输入阈值应为严格大于 100,000');
assert(FV.parseAmount('0', { label: '贷款年利率', required: true }).ok === true, '年利率 0 应合法');
assert(FV.checkWholeNumber('360', { label: '已还款期数', required: false }).ok === true, '整数期数 360 应合法');
assert(FV.checkWholeNumber('12.5', { label: '已还款期数', required: false, decimalError: '已还款期数需为整数月。' }).ok === false,
  '小数已还期数应非法');

// ---------- 公积金贷款计算器 ----------
const fundHtml = fs.readFileSync(path.join(__dirname, '../tools/housing-fund-loan-calculator.html'), 'utf8');
checkCommonPage('housing-fund-loan-calculator.html', fundHtml);
assert(fundHtml.includes('FV.setFieldWarning'), '公积金贷款页应调用 FV.setFieldWarning');
assert(fundHtml.includes('FV.checkWholeNumber(inputYears.value'), '贷款年限应使用 FV.checkWholeNumber 校验');
[
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAmount\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputRate\.value/
].forEach(function (re) {
  assert(!re.test(fundHtml), '公积金贷款页仍存在旧的 FT.toNumber 静默转 0 写法：' + re);
});
['outMonthly', 'outDecrease', 'outInterest', 'outTotal'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(fundHtml),
    `公积金贷款页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(fundHtml.includes('* 10000'), '应保留万元 → 元换算');
assert(fundHtml.includes('annualRate / 100 / 12'), '应保留月利率公式');
assert(fundHtml.includes('years * 12'), '应保留期数公式');
assert(fundHtml.includes('Math.pow(1 + monthlyRate, periods)'), '应保留等额本息 pow 公式');
assert(fundHtml.includes('monthlyPrincipal * monthlyRate') && fundHtml.includes('principal * monthlyRate * (periods + 1) / 2'),
  '应保留等额本金递减与总利息公式');
assert(fundHtml.includes('monthlyLabel.textContent = method === \'ei\' ? \'首月月供\' : \'每月月供\''),
  '应保留 monthlyLabel 按还款方式切换');
assert(fundHtml.includes('decreaseItem.hidden = method !== \'ei\''), '应保留 decreaseItem 显隐切换');
assert(fundHtml.includes('100,000 万元，即 10 亿元'), '缺少 100,000 万元防误输入阈值说明');
assert(fundHtml.includes('该上限不是公积金贷款额度政策上限'), '缺少防误输入非政策上限说明');
assert(fundHtml.includes('例如 0.031 应填写为 3.1'), '缺少年利率小数形式提示');
assert(fundHtml.includes('贷款年限应在 1–40 年之间'), '缺少 1–40 年边界提示');
assert(fundHtml.includes('多数城市公积金贷款最长年限不超过 30 年'), '缺少超 30 年黄色提示');
assert(fundHtml.includes('years > 30') && fundHtml.includes('max: 40'),
  '应保留 30 年 warning 条件与 40 年上限');

// 年限与利率边界
function checkFundYears(raw) {
  return FV.checkWholeNumber(raw, {
    label: '贷款年限', required: true, positive: true, max: 40,
    decimalError: '贷款年限需为整数年；不足一年的期限请按贷款合同约定填写最接近的整年。',
    overMaxError: '贷款年限应在 1–40 年之间；如当地公积金政策或贷款合同另有期限规则，以公积金中心和合同为准。'
  });
}
[['30', 30], ['31', 31], ['40', 40]].forEach(function (pair) {
  const result = checkFundYears(pair[0]);
  assert(result.ok === true && result.value === pair[1] && result.value <= 40,
    `公积金年限 ${pair[0]} 年应合法（31/40 由页面给 warning）`);
});
assert(checkFundYears('41').ok === false && /1–40/.test(checkFundYears('41').error || ''), '公积金年限 41 年应非法');
assert(checkFundYears('0').ok === false, '公积金年限 0 应非法');
assert(checkFundYears('30.5').ok === false && /整数年/.test(checkFundYears('30.5').error || ''), '公积金年限 30.5 应非法');
['0', '3.1', '100'].forEach(function (raw) {
  assert(FV.parseAmount(raw, { label: '公积金年利率', required: true }).ok === true, `公积金年利率 ${raw} 应合法`);
});
assert(FV.parseAmount('-1', { label: '公积金年利率', required: true }).ok === false, '公积金年利率 -1 应非法');
assert(fundHtml.includes('rateCheck.value > 100'), '公积金年利率应超过 100 才阻断');

// ---------- LPR 利率换算计算器 + allowNegative ----------
assert(FV.parseAmount('-20', { label: '基点加点', required: false, allowNegative: true }).ok === true
  && FV.parseAmount('-20', { label: '基点加点', required: false, allowNegative: true }).value === -20,
  'allowNegative=true 时 -20 应合法且 value=-20');
assert(FV.parseAmount('-20', { label: '基点加点', required: false }).ok === false,
  '不传 allowNegative 时 -20 仍应非法');
assert(FV.parseAmount('', { label: '基点加点', required: false, allowNegative: true }).ok === true,
  'allowNegative=true 时空值仍按 0 处理');
assert(FV.parseAmount('abc', { label: '基点加点', allowNegative: true }).ok === false
  && /只能填写数字/.test(FV.parseAmount('abc', { label: '基点加点', allowNegative: true }).error || ''),
  'allowNegative=true 时非数字仍错误');
assert(FV.parseAmount('Infinity', { label: '基点加点', allowNegative: true }).ok === false,
  'allowNegative=true 时 Infinity 仍错误');
assert(FV.parseAmount(String(Number.MAX_SAFE_INTEGER + 10), { label: '基点加点', allowNegative: true }).ok === false,
  'allowNegative=true 时超安全整数仍错误');
assert(FV.parseAmount('-200', { label: '基点加点', allowNegative: true, min: -100 }).ok === false,
  '显式 min: -100 时 -200 应被拦截');

const lprHtml = fs.readFileSync(path.join(__dirname, '../tools/lpr-calculator.html'), 'utf8');
checkCommonPage('lpr-calculator.html', lprHtml);
assert(lprHtml.includes('FV.checkWholeNumber(inputYears.value'), 'LPR 页贷款年限应使用 FV.checkWholeNumber 校验');
assert(lprHtml.includes('allowNegative: true'), 'LPR 页 BP 应启用 allowNegative: true');
assert(lprHtml.includes('FV.setFieldWarning'), 'LPR 页应调用 FV.setFieldWarning');
assert(/id="lprRate"[^>]*max="100"/.test(lprHtml), 'LPR 输入框 max 应调整为 100');
assert(!/id="bpValue"[^>]*min="-500"/.test(lprHtml), 'BP 输入框不应再以 min=-500 作为硬边界');
[
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAmount\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputLpr\.value/,
  /FT\.toNumber\(inputBp\.value,\s*0\)/,
  /Math\.max\(\s*0\s*,\s*lpr\s*\+\s*bp\s*\/\s*100\s*\)/
].forEach(function (re) {
  assert(!re.test(lprHtml), 'LPR 页仍存在旧静默写法：' + re);
});
assert(lprHtml.includes('FT.renderNumber(outRate, null, \'percent\')'), 'outRate 阻断时应 renderNumber(null, percent)');
assert(lprHtml.includes('FT.renderNumber(outMonthlyRate, null)'), 'outMonthlyRate 阻断时应 renderNumber(null)');
['outMonthly', 'outInterest', 'outTotal'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(lprHtml),
    `LPR 页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(lprHtml.includes('bp / 100') && lprHtml.includes('annualRate / 100 / 12') && lprHtml.includes('years * 12'),
  'LPR 页应保留 bp/100、月利率与期数公式');
assert(lprHtml.includes('Math.pow(1 + monthlyRate, periods)'), 'LPR 页应保留等额本息 pow 公式');
assert(lprHtml.includes('monthlyPrincipal') && lprHtml.includes('principal * monthlyRate * (periods + 1) / 2'),
  'LPR 页应保留等额本金公式');
assert(lprHtml.includes('FT.formatMoney(annualRate / 12, 4)'), '应保留月利率 4 位小数展示');
assert(lprHtml.includes('100,000 万元，即 10 亿元'), 'LPR 页缺少 100,000 万元阈值说明');
assert(lprHtml.includes('0.0395 应填写为 3.95'), 'LPR 页缺少小数形式示例');
assert(lprHtml.includes('应输入 50BP，而不是 0.5BP'), 'LPR 页缺少 50BP 单位提示');
assert(lprHtml.includes('实际执行年利率为负数'), 'LPR 页缺少负执行利率提示');
assert(lprHtml.includes('LPR 与加点合计后的执行年利率超过 100%'), 'LPR 页缺少执行利率超 100% 提示');
assert(lprHtml.includes('当前 LPR 数值明显高于常见报价区间'), 'LPR 页缺少 LPR 高于 20 的黄色提示');
assert(lprHtml.includes('当前加点幅度超过 500BP'), 'LPR 页缺少 BP 超过 500 的黄色提示');
assert(lprHtml.includes('if (lprCheck.ok && lprCheck.value > 100)')
  && !lprHtml.includes('if (lprCheck.ok && lprCheck.value > 20)'),
  'LPR 硬阻断应仅针对 >100，而非 >20');
assert(lprHtml.includes('FV.setFieldWarning(inputLpr, lpr > 20'), 'LPR >20 应为黄色 warning 条件');

// ---------- 企业印花税计算器 ----------
const stampHtml = fs.readFileSync(path.join(__dirname, '../tools/stamp-duty-calculator.html'), 'utf8');
checkCommonPage('stamp-duty-calculator.html', stampHtml);
assert(stampHtml.includes('FV.parseAmount'), '印花税页应调用 FV.parseAmount');
assert(stampHtml.includes('FV.setFieldError'), '印花税页应调用 FV.setFieldError');
assert(stampHtml.includes('FT.renderNumber(outStampDuty, null, \'money\')'),
  '印花税页阻断时 outStampDuty 应 renderNumber(null, money)');
assert(/outTaxRate\.textContent\s*=\s*'--'/.test(stampHtml), '印花税页阻断时税率应显示 --');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputAmount\.value/.test(stampHtml),
  '印花税页金额不应再用 Math.max(0, FT.toNumber(inputAmount.value...))');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber\(selectTaxItem\.value/.test(stampHtml),
  '印花税页税率不应再用 Math.max(0, FT.toNumber(selectTaxItem.value...))');
assert(stampHtml.includes('amount * rate'), '应保留税额 = 计税金额 × 税率公式');
assert(stampHtml.includes('0.3‰') && stampHtml.includes('减免优惠') && stampHtml.includes('尾数取整'),
  '应保留 0.3‰ 税目文案与减免优惠/尾数取整免责说明');
assert(stampHtml.includes('请选择有效的应税税目'), '缺少无效税目错误文案');
assert(stampHtml.includes('请先修正标红字段'), '缺少阻断时 tipNote 文案');
assert(stampHtml.includes("['0.0003', '0.00005', '0.0005', '0.001']"), '应保留税率白名单');
assert(stampHtml.includes('实际申报请以合同性质、税收优惠及税务机关口径为准'), '应保留原政策提示文案');
assert(!stampHtml.includes('不足 1 元按 1 元') && !stampHtml.includes('Math.round(stampDuty'), '不应新增取整逻辑');

// 印花税纯计算与输入边界
const stampRates = ['0.0003', '0.00005', '0.0005', '0.001'];
stampRates.forEach(function (r) {
  assert(isFinite(Number(r)) && Number(r) >= 0, `税率 ${r} 应可被 Number 解析且为非负数`);
});
assert(1000000 * 0.0003 === 300, '1000000 元 × 0.0003 应等于 300');
['0', '-1', '', 'abc', 'Infinity'].forEach(function (raw) {
  const r = FV.parseAmount(raw, { label: '合同计税金额', required: true, positive: true });
  assert(r.ok === false, `印花税金额 ${JSON.stringify(raw)} 不应通过 positive 必填校验`);
});
assert(FV.parseAmount('123456.78', { label: '合同计税金额', required: true, positive: true }).ok === true,
  '正常小数金额应允许');
assert(FV.parseAmount('5000000000', { label: '合同计税金额', required: true, positive: true }).ok === true,
  '大额合同金额不应被房贷阈值之类限制拦截');

// ---------- 税后工资反推税前计算器 ----------
const reverseHtml = fs.readFileSync(path.join(__dirname, '../tools/tax-reverse-calculator.html'), 'utf8');
checkCommonPage('tax-reverse-calculator.html', reverseHtml);
assert(reverseHtml.includes('FV.parseAmount'), '反推页应调用 FV.parseAmount');
assert(reverseHtml.includes('FV.setFieldError'), '反推页应调用 FV.setFieldError');
['outGross', 'outTax', 'outInsurance', 'outNet'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(reverseHtml),
    `反推页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
[
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputNet\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputInsurance\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputDeduction\.value/
].forEach(function (re) {
  assert(!re.test(reverseHtml), '反推页仍存在旧的 FT.toNumber 静默转 0 写法：' + re);
});
assert(reverseHtml.includes('BASIC_DEDUCTION = 5000'), '应保留 BASIC_DEDUCTION = 5000');
assert(reverseHtml.includes('var BRACKETS = ['), '应保留月度税率表 BRACKETS');
assert(reverseHtml.includes('fixedDeduction = BASIC_DEDUCTION + insurance + deduction'), '应保留 fixedDeduction 公式');
assert(reverseHtml.includes('(net + insurance - fixedDeduction * rate - qd) / (1 - rate)'), '应保留区间反推公式');
assert(reverseHtml.includes('tax = taxable * rate - qd'), '应保留 tax 计算');
assert(reverseHtml.includes('var verifyNet = gross - insurance - tax;'), '应保留反推一致性校验值');
assert(reverseHtml.includes('Math.abs(verifyNet - net) >= 0.02'), '应保留 0.02 元误差容忍判断');
assert(reverseHtml.includes('当前输入组合未能匹配有效税率区间'), '缺少反推失败错误文案');
assert(reverseHtml.includes('未达起征点：无需缴税，税前 = 税后 + 五险一金'), '应保留未达起征点分支');

// 输入边界
['0', '-1', 'abc', 'Infinity'].forEach(function (raw) {
  const r = FV.parseAmount(raw, { label: '月度税后到手工资', required: true, positive: true });
  assert(r.ok === false, `税后工资 ${JSON.stringify(raw)} 不应通过 positive 必填校验`);
});
assert(FV.parseAmount('', { label: '每月五险一金个人缴纳', required: false }).ok === true, '五险一金为空应合法');
assert(FV.parseAmount('0', { label: '每月专项附加扣除合计', required: false }).ok === true, '专项附加扣除 0 应合法');
assert(FV.parseAmount('-1', { label: '每月五险一金个人缴纳', required: false }).ok === false, '五险一金负数应非法');
assert(FV.parseAmount('-1', { label: '每月专项附加扣除合计', required: false }).ok === false, '专项附加扣除负数应非法');

// 独立核算默认值反推：net=10000, insurance=2000, deduction=1000
(function () {
  const brackets = [
    { min: 0, max: 3000, rate: 0.03, qd: 0 },
    { min: 3000, max: 12000, rate: 0.10, qd: 210 },
    { min: 12000, max: 25000, rate: 0.20, qd: 1410 },
    { min: 25000, max: 35000, rate: 0.25, qd: 2660 },
    { min: 35000, max: 55000, rate: 0.30, qd: 4410 },
    { min: 55000, max: 80000, rate: 0.35, qd: 7160 },
    { min: 80000, max: Infinity, rate: 0.45, qd: 15160 }
  ];
  function reverse(net, insurance, deduction) {
    const fixed = 5000 + insurance + deduction;
    if (net + insurance <= fixed) return { gross: net + insurance, tax: 0 };
    for (const b of brackets) {
      const g = (net + insurance - fixed * b.rate - b.qd) / (1 - b.rate);
      const taxable = g - fixed;
      if (taxable > b.min && taxable <= b.max) {
        return { gross: g, tax: Math.max(0, taxable * b.rate - b.qd) };
      }
    }
    return null;
  }
  const d = reverse(10000, 2000, 1000);
  assert(d && d.gross.toFixed(2) === '12211.11' && d.tax.toFixed(2) === '211.11'
    && (d.gross - 2000 - d.tax).toFixed(2) === '10000.00',
    '默认 10000/2000/1000 反推应为 gross≈12211.11、tax≈211.11、outNet=10000.00');
  const low = reverse(5000, 0, 0);
  assert(low && low.gross === 5000 && low.tax === 0, '净收入 5000 未达起征点时应 gross=5000、tax=0');
})();

// ---------- 房屋租赁税费计算器 ----------
const rentalHtml = fs.readFileSync(path.join(__dirname, '../tools/rental-tax-calculator.html'), 'utf8');
checkCommonPage('rental-tax-calculator.html', rentalHtml);
assert(rentalHtml.includes('FV.setFieldWarning'), '房屋租赁税费页应调用 FV.setFieldWarning');
['outVat', 'outPropertyTax', 'outIncomeTax', 'outTotalTax', 'outNetRent',
  'outExclusiveRent', 'outRepair', 'outTaxable'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(rentalHtml),
    `房屋租赁税费页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(/outIncomeTaxRate\.textContent\s*=\s*'--'/.test(rentalHtml), '房屋租赁税费页阻断时个税税率应显示 --');
assert(/outTaxBurden\.textContent\s*=\s*'--'/.test(rentalHtml), '房屋租赁税费页阻断时税负率应显示 --');
assert(rentalHtml.includes('存在输入错误，请先修正标红字段；修正后将自动恢复测算结果。'),
  '房屋租赁税费页阻断时应更新 tipNote');

// 旧静默写法移除
[
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputRent\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber\(inputRepair\.value/,
  /FT\.toNumber\(selectType\.value/
].forEach(function (re) {
  assert(!re.test(rentalHtml), '房屋租赁税费页仍存在旧的静默写法：' + re);
});
assert(!/inputRepair\.value\s*=[^=]/.test(rentalHtml), '修缮费用输入框原值不得被强制改写');
assert(rentalHtml.includes('var repairDeduction = Math.min(REPAIR_LIMIT, repairCheck.value)'),
  '修缮费用封顶仅用于计算扣除额');
assert(rentalHtml.includes('repairCheck.value > REPAIR_LIMIT'), '应保留修缮费用超过 800 的 warning 条件');

// 政策参数与公式保留
assert(rentalHtml.includes('var VAT_FREE_LIMIT = 100000;'), '应保留 100000 增值税免征线');
assert(rentalHtml.includes('var REPAIR_LIMIT = 800;'), '应保留 800 元修缮上限');
assert(rentalHtml.includes('vatRate: 0.015') && rentalHtml.includes('propertyTaxRate: 0.02')
  && rentalHtml.includes('incomeTaxRate: 0.10'), '应保留住房税率参数');
assert(rentalHtml.includes('vatRate: 0.05') && rentalHtml.includes('propertyTaxRate: 0.06')
  && rentalHtml.includes('incomeTaxRate: 0.20'), '应保留非住房税率参数');
assert(rentalHtml.includes('exclusiveRent = rent / (1 + rule.vatRate)')
  && rentalHtml.includes('vat = exclusiveRent * rule.vatRate'), '应保留增值税公式');
assert(rentalHtml.includes('var propertyTax = exclusiveRent * rule.propertyTaxRate;'), '应保留房产税公式');
assert(rentalHtml.includes('var taxable = exclusiveRent - vat - propertyTax - repairDeduction;'),
  '应保留个税应纳税所得额公式');
assert(rentalHtml.includes('var incomeTax = taxable * rule.incomeTaxRate;'), '应保留个税公式');
assert(rentalHtml.includes('var totalTax = vat + propertyTax + incomeTax;'), '应保留综合税费公式');
assert(rentalHtml.includes('var netRent = rent - totalTax;'), '应保留税后租金公式');
assert(rentalHtml.includes('本结果按个人出租口径测算，未含城建税及教育费附加'), '应保留原动态提示口径');

// 新增提示文案
assert(rentalHtml.includes('按当前页面的简化月度扣除口径，修缮费用最多扣除 800 元；超过部分本页未计算结转以后月份扣除，实际以税务机关口径为准。'),
  '缺少修缮费超 800 黄色提示文案');
assert(rentalHtml.includes('超过部分本页未计算结转以后月份扣除'), '缺少修缮费未结转提示');
assert(rentalHtml.includes('请选择有效的出租类型。'), '缺少无效出租类型错误文案');

// 独立核算与 DOM 桩执行页面实际脚本
(function () {
  function makeEl(id, value) {
    return {
      id: id || '',
      value: value == null ? '' : String(value),
      textContent: '',
      hidden: false,
      attributes: {},
      listeners: {},
      parentNode: { nextSibling: null, appendChild: function () {} },
      setAttribute: function (k, v) { this.attributes[k] = v; },
      removeAttribute: function (k) { delete this.attributes[k]; },
      addEventListener: function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      appendChild: function () {},
      closest: function () { return null; },
      querySelectorAll: function () { return []; }
    };
  }
  const els = {};
  function reg(id, value) { const el = makeEl(id, value); els[id] = el; return el; }
  const inputRent = reg('monthlyRent', '5000');
  const inputRepair = reg('repairCost', '800');
  const selectType = reg('rentType', 'housing');
  selectType.options = [{ value: 'housing', textContent: '出租住房' }, { value: 'nonHousing', textContent: '出租非住房' }];
  selectType.selectedIndex = 0;
  ['outVat', 'outPropertyTax', 'outIncomeTax', 'outTotalTax', 'outNetRent',
    'outExclusiveRent', 'outRepair', 'outTaxable', 'outIncomeTaxRate', 'outTaxBurden', 'tipNote'].forEach(function (id) {
    reg(id, '');
  });
  const created = [];
  const documentStub = {
    body: { appendChild: function () {} },
    getElementById: function (id) {
      if (els[id]) return els[id];
      for (let i = 0; i < created.length; i++) if (created[i].id === id) return created[i];
      return null;
    },
    createElement: function () { const n = makeEl('', ''); created.push(n); return n; }
  };
  let calculateFn = null;
  const FT = {
    renderNumber: function (el, value, type) {
      if (value === null || value === undefined) { el.textContent = '--'; return; }
      el.textContent = type === 'money' ? Number(value).toFixed(2) : String(value);
    },
    formatMoney: function (v) { return Number(v).toFixed(2); },
    formatPercent: function (v) { return Number(v).toFixed(2); },
    bindLiveCalc: function (el, fn) { calculateFn = fn; }
  };
  const blocks = Array.from(rentalHtml.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  const bizBlock = blocks.map(function (b) { return b[1]; })
    .filter(function (code) { return code.indexOf('var FT = window.FinanceTools') > -1; })[0];
  assert(!!bizBlock, '未找到房屋租赁税费页业务脚本');
  if (!bizBlock) return;
  const sandbox = {
    window: { FinanceTools: FT, FinanceFormValidation: FV },
    document: documentStub,
    location: { pathname: '/tools/rental-tax-calculator.html' }
  };
  vm.createContext(sandbox);
  new vm.Script(bizBlock, { filename: 'rental-tax-calculator-biz.js' }).runInContext(sandbox);
  assert(typeof calculateFn === 'function', '房屋租赁税费页业务脚本应绑定实时计算');

  // 默认 housing、租金 5000、修缮 800
  assert(els.outVat.textContent === '0.00', '默认场景增值税应为 0.00');
  assert(els.outPropertyTax.textContent === '100.00', '默认场景房产税应为 100.00');
  assert(els.outTaxable.textContent === '4100.00', '默认场景应纳税所得额应为 4100.00');
  assert(els.outIncomeTax.textContent === '410.00', '默认场景个税应为 410.00');
  assert(els.outTotalTax.textContent === '510.00', '默认场景税费合计应为 510.00');
  assert(els.outNetRent.textContent === '4490.00', '默认场景税后租金应为 4490.00');
  assert(els.outRepair.textContent === '800.00', '默认场景修缮扣除应为 800.00');
  assert(els.outIncomeTaxRate.textContent === '10%', '默认场景个税税率应显示 10%');

  // 修缮费 1200：扣除额仍封顶 800，输入框原值不被改写
  inputRepair.value = '1200';
  calculateFn();
  assert(els.outRepair.textContent === '800.00', '修缮费 1200 时计算扣除额应封顶 800.00');
  assert(inputRepair.value === '1200', '修缮费输入框原值不应被改写为 800');
  assert(els.outTaxable.textContent === '4100.00', '修缮费 1200 时应纳税所得额仍按 800 扣除');

  // 环境过滤：启用 warning 判断的源码已在前面断言
  assert(rentalHtml.includes('FV.setFieldWarning(inputRepair, repairCheck.value > REPAIR_LIMIT'),
    '修缮费超 800 时应通过 FV.setFieldWarning 显示黄色提示');

  // 阻断分支：租金异常
  ['0', '-100', 'abc', 'Infinity'].forEach(function (raw) {
    inputRent.value = raw;
    calculateFn();
    assert(els.outVat.textContent === '--' && els.outTotalTax.textContent === '--'
      && els.outNetRent.textContent === '--' && els.outExclusiveRent.textContent === '--'
      && els.outRepair.textContent === '--' && els.outTaxable.textContent === '--',
      `租金 ${raw} 时所有金额结果应显示 --`);
    assert(els.outIncomeTaxRate.textContent === '--' && els.outTaxBurden.textContent === '--',
      `租金 ${raw} 时税率与税负率应显示 --`);
    assert(els.tipNote.textContent === '存在输入错误，请先修正标红字段；修正后将自动恢复测算结果。',
      `租金 ${raw} 时应显示阻断提示`);
  });

  // 阻断分支：修缮费非法
  inputRent.value = '5000';
  inputRepair.value = '-1';
  calculateFn();
  assert(els.outVat.textContent === '--' && els.tipNote.textContent.indexOf('存在输入错误') > -1,
    '修缮费负数应阻断并显示 --');

  // 阻断分支：出租类型非法
  inputRepair.value = '800';
  selectType.value = 'invalid';
  selectType.selectedIndex = 0;
  calculateFn();
  assert(els.outVat.textContent === '--' && els.tipNote.textContent.indexOf('存在输入错误') > -1,
    '非法出租类型不应回退到住房规则，应阻断显示 --');

  // 恢复合法输入后自动恢复测算
  selectType.value = 'housing';
  selectType.selectedIndex = 0;
  calculateFn();
  assert(els.outTotalTax.textContent === '510.00' && els.outNetRent.textContent === '4490.00',
    '恢复合法输入后应自动恢复测算结果');
})();

// 租赁字段边界：纯函数层
['0', '-1', 'abc', 'Infinity'].forEach(function (raw) {
  const r = FV.parseAmount(raw, { label: '月租金收入', required: true, positive: true });
  assert(r.ok === false, `月租金 ${JSON.stringify(raw)} 不应通过 positive 必填校验`);
});
assert(FV.parseAmount('', { label: '月租金收入', required: true, positive: true }).ok === false,
  '月租金为空应阻断');
assert(FV.parseAmount('5000.5', { label: '月租金收入', required: true, positive: true }).ok === true,
  '月租金正常小数应允许');
assert(FV.parseAmount('', { label: '每月修缮费用', required: false }).ok === true, '修缮费空值应合法');
assert(FV.parseAmount('0', { label: '每月修缮费用', required: false }).ok === true, '修缮费 0 应合法');
assert(FV.parseAmount('-1', { label: '每月修缮费用', required: false }).ok === false, '修缮费负数应非法');
assert(FV.parseAmount('1200', { label: '每月修缮费用', required: false }).ok === true,
  '修缮费超过 800 仍应合法（由页面给 warning）');

// ---------- 个人养老金节税测算器 ----------
const pensionHtml = fs.readFileSync(path.join(__dirname, '../tools/personal-pension-tax-calculator.html'), 'utf8');
checkCommonPage('personal-pension-tax-calculator.html', pensionHtml);
assert(pensionHtml.includes('FV.setFieldWarning'), '个人养老金页应调用 FV.setFieldWarning');
['outDeduction', 'outTaxSaving', 'outWithdrawTax', 'outNetBenefit',
  'outPrincipal', 'outAccountValue', 'outTotalWithdrawTax', 'outTotalNetBenefit'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(pensionHtml),
    `个人养老金页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
[
  /FT\.toNumber\(contributionInput\.value/,
  /FT\.toNumber\(customRate\.value/,
  /FT\.toNumber\(yearsInput\.value/,
  /FT\.toNumber\(annualReturn\.value/,
  /Math\.round\(years\)/,
  /已按 10% 计算/,
  /已按 1 年计算/,
  /已按 0 计算/
].forEach(function (re) {
  assert(!re.test(pensionHtml), '个人养老金页仍存在旧静默写法/文案：' + re);
});
assert(pensionHtml.includes('var DEDUCTION_LIMIT = 12000;'), '应保留 12000 元扣除限额');
assert(pensionHtml.includes('var WITHDRAW_RATE = 3;'), '应保留领取环节 3% 税率');
assert(pensionHtml.includes('function futureValue(payment, r, n)')
  && pensionHtml.includes('if (r === 0) return payment * n;')
  && pensionHtml.includes('payment * (Math.pow(1 + r, n) - 1) / r'), '应保留年金终值公式');
assert(pensionHtml.includes('var cappedContribution = Math.min(contribution, DEDUCTION_LIMIT);')
  && pensionHtml.includes('var deduction = cappedContribution;'),
  '应保留扣除额封顶公式并统一多年口径测算缴费额');
assert(pensionHtml.includes('var principal = cappedContribution * years;')
  && pensionHtml.includes('futureValue(cappedContribution, returnRate / 100, years)'),
  '多年口径本金、节税与年金终值应统一使用封顶后缴费额');
assert(!/contributionInput\.value\s*=[^=]/.test(pensionHtml), '缴费金额输入框原值不得被改写');
assert(pensionHtml.includes('returnCheck.value < -99.99') && pensionHtml.includes('returnCheck.value > 100'),
  '收益率应校验 -99.99 至 100 范围');
assert(pensionHtml.includes('请选择有效的边际税率档位。'), '缺少无效税率档位错误文案');
assert(pensionHtml.includes('超出部分不能缴存且不可税前扣除')
  && pensionHtml.includes('本页缴费、扣除、账户积累和税优测算均按 12000 元处理'),
  '缺少缴费超限黄色提示文案');
assert(pensionHtml.includes('当前年化收益率高于本页常见保守假设区间（0–20%）'), '缺少收益率超 20 黄色提示文案');
assert(pensionHtml.includes('缴费年限需为整数年'), '缺少缴费年限小数提示');
assert(pensionHtml.includes('缴费年限应在 1–60 年之间'), '缺少缴费年限超范围提示');
assert(pensionHtml.includes("['3', '10', '20', '25', '30', '35', '45']"), '应保留预设税率白名单');

// 缴费年限边界
function checkPensionYears(raw) {
  return FV.checkWholeNumber(raw, {
    label: '缴费年限', required: true, positive: true, max: 60,
    decimalError: '缴费年限需为整数年；不足一年的缴费期间请按实际年度缴费计划填写。',
    overMaxError: '缴费年限应在 1–60 年之间；如为长期缴费规划，请确认输入是否正确。'
  });
}
[['1', 1], ['30', 30], ['60', 60]].forEach(function (pair) {
  const r = checkPensionYears(pair[0]);
  assert(r.ok === true && r.value === pair[1], `缴费年限 ${pair[0]} 年应合法`);
});
['0', '1.5', '61'].forEach(function (raw) {
  assert(checkPensionYears(raw).ok === false, `缴费年限 ${raw} 应非法`);
});

// 收益率边界（-99.99 至 100）
function checkPensionReturn(raw) {
  const r = FV.parseAmount(raw, { label: '预估账户年化收益率', required: false, allowNegative: true });
  if (r.ok && (r.value > 100 || r.value < -99.99)) return false;
  return r.ok;
}
['-5', '0', '3', '20', '21'].forEach(function (raw) {
  assert(checkPensionReturn(raw) === true, `年化收益率 ${raw} 应合法`);
});
['-100', '101', 'abc'].forEach(function (raw) {
  assert(checkPensionReturn(raw) === false, `年化收益率 ${raw} 应非法`);
});

// 税率档位边界
assert(FV.parseAmount('45', { label: '自定义边际税率', required: true, max: 45 }).ok === true, '自定义税率 45 应合法');
assert(FV.parseAmount('46', { label: '自定义边际税率', required: true, max: 45 }).ok === false, '自定义税率 46 应非法');

// DOM 桩执行页面实际脚本
(function () {
  function makeEl(id, value) {
    return {
      id: id || '',
      value: value == null ? '' : String(value),
      textContent: '',
      hidden: false,
      checked: false,
      type: '',
      attributes: {},
      listeners: {},
      classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
      parentNode: { nextSibling: null, appendChild: function () {} },
      setAttribute: function (k, v) { this.attributes[k] = v; },
      removeAttribute: function (k) { delete this.attributes[k]; },
      addEventListener: function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      appendChild: function () {},
      closest: function () { return null; },
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; }
    };
  }
  const els = {};
  function reg(id, value) { const el = makeEl(id, value); els[id] = el; return el; }
  const contributionInput = reg('annualContribution', '12000');
  const yearsInput = reg('years', '1');
  const annualReturn = reg('annualReturn', '0');
  const customRate = reg('customRate', '10');
  reg('contributionHint', '');
  reg('customRateHint', '');
  reg('returnHint', '');
  const customRateItem = reg('customRateItem', '');
  customRateItem.hidden = true;
  const basisText = reg('basisText', '');
  const calcHint = reg('calcHint', '');
  calcHint.hidden = true;
  ['outDeduction', 'outTaxSaving', 'outWithdrawTax', 'outNetBenefit',
    'outPrincipal', 'outAccountValue', 'outTotalWithdrawTax', 'outTotalNetBenefit'].forEach(function (id) {
    reg(id, '');
  });
  const multiItems = ['outPrincipal', 'outAccountValue', 'outTotalWithdrawTax', 'outTotalNetBenefit'].map(function (id) {
    const el = makeEl('', ''); el.hidden = true; return el;
  });
  const radios = ['3', '10', '20', '25', '30', '35', '45', 'custom'].map(function (v) {
    const el = makeEl('', v);
    el.type = 'radio';
    el.name = 'marginalRate';
    el.checked = v === '10';
    return el;
  });
  const created = [];
  const documentStub = {
    body: { appendChild: function () {} },
    getElementById: function (id) {
      if (els[id]) return els[id];
      for (let i = 0; i < created.length; i++) if (created[i].id === id) return created[i];
      return null;
    },
    createElement: function () { const n = makeEl('', ''); created.push(n); return n; },
    querySelectorAll: function (selector) {
      if (selector === '.multi-only') return multiItems;
      if (selector === 'input[name="marginalRate"]') return radios;
      return [];
    }
  };
  let calculateFn = null;
  const FT = {
    renderNumber: function (el, value, type) {
      if (value === null || value === undefined) { el.textContent = '--'; return; }
      el.textContent = type === 'money' ? Number(value).toFixed(2) : String(value);
    },
    formatMoney: function (v, digits) {
      const d = typeof digits === 'number' ? digits : 2;
      return Number(v).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
    },
    bindLiveCalc: function (el, fn) { calculateFn = fn; }
  };
  const blocks = Array.from(pensionHtml.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  const bizBlock = blocks.map(function (b) { return b[1]; })
    .filter(function (code) { return code.indexOf('var FT = window.FinanceTools') > -1; })[0];
  assert(!!bizBlock, '未找到个人养老金页业务脚本');
  if (!bizBlock) return;
  const sandbox = {
    window: { FinanceTools: FT, FinanceFormValidation: FV },
    document: documentStub,
    location: { pathname: '/tools/personal-pension-tax-calculator.html' }
  };
  vm.createContext(sandbox);
  new vm.Script(bizBlock, { filename: 'personal-pension-tax-calculator-biz.js' }).runInContext(sandbox);
  assert(typeof calculateFn === 'function', '个人养老金页业务脚本应绑定实时计算');

  // 默认场景：12000、1 年、0%、10% 档
  assert(els.outDeduction.textContent === '12000.00', '默认场景扣除额应为 12000.00');
  assert(els.outTaxSaving.textContent === '1200.00', '默认场景节税应为 1200.00');
  assert(els.outWithdrawTax.textContent === '360.00', '默认场景领取税额应为 360.00');
  assert(els.outNetBenefit.textContent === '840.00', '默认场景净税优应为 840.00');
  assert(customRateItem.hidden === true, '非 custom 模式应隐藏自定义税率输入框');
  assert(multiItems.every(function (el) { return el.hidden === true; }), '1 年时多年口径应保持隐藏');

  // 缴费 15000：扣除额封顶 12000，输入框原值不改写
  contributionInput.value = '15000';
  calculateFn();
  assert(els.outDeduction.textContent === '12000.00', '缴费 15000 时扣除额应为 12000.00');
  assert(contributionInput.value === '15000', '缴费 15000 时输入框原值不应被改写');
  contributionInput.value = '12000';
  calculateFn();

  // 预设模式下隐藏 customRate 的非法值不应阻断
  customRate.value = 'abc';
  calculateFn();
  assert(els.outDeduction.textContent === '12000.00' && els.outNetBenefit.textContent === '840.00',
    '预设模式下隐藏 customRate 的非法值不应阻断计算');

  // custom 模式：45 合法、46 非法
  radios.forEach(function (r) { r.checked = r.value === 'custom'; });
  customRate.value = '45';
  calculateFn();
  assert(els.outTaxSaving.textContent === '5400.00', 'custom 45 应正常计算（12000 × 45% = 5400.00）');
  customRate.value = '46';
  calculateFn();
  assert(els.outDeduction.textContent === '--' && els.outNetBenefit.textContent === '--',
    'custom 46 应阻断并显示 --');
  assert(basisText.textContent === '请先修正标红输入项，修正后将自动恢复测算。', '阻断时应更新 basisText');
  assert(calcHint.hidden === true && calcHint.textContent === '', '阻断时应清空并隐藏 calcHint');

  // 年限非法：全部 --，多年口径保持隐藏
  radios.forEach(function (r) { r.checked = r.value === '10'; });
  customRate.value = '10';
  yearsInput.value = '1.5';
  calculateFn();
  assert(els.outDeduction.textContent === '--' && els.outAccountValue.textContent === '--',
    '缴费年限 1.5 应阻断并显示 --');
  assert(multiItems.every(function (el) { return el.hidden === true; }), '阻断时多年口径应保持隐藏');
  yearsInput.value = '2';
  calculateFn();
  assert(els.outDeduction.textContent === '12000.00' && multiItems.every(function (el) { return el.hidden === false; }),
    '恢复合法年限后应正常计算并展示多年口径');

  // 负收益率年金终值（收益率输入为百分数，页面内部 ÷100）
  annualReturn.value = '0';
  calculateFn();
  assert(els.outAccountValue.textContent === '24000.00', '年缴 12000、2 年、0% 期末账户应为 24000.00');
  annualReturn.value = '-5';
  calculateFn();
  assert(els.outAccountValue.textContent === '23400.00', '年缴 12000、2 年、-5% 期末账户应为 23400.00');
  assert(els.outTotalWithdrawTax.textContent === '702.00', '年缴 12000、2 年、-5% 累计领取税额应为 702.00');
  annualReturn.value = '3';
  calculateFn();
  assert(els.outAccountValue.textContent === '24360.00', '年缴 12000、2 年、3% 期末账户应为 24360.00');

  // 超限额多年口径一致性：15000、2 年、0%、10%
  contributionInput.value = '15000';
  yearsInput.value = '2';
  annualReturn.value = '0';
  calculateFn();
  assert(contributionInput.value === '15000', '超限额时输入框原值仍应为 15000');
  assert(els.outDeduction.textContent === '12000.00', '超限额本年度扣除额应为 12000.00');
  assert(els.outTaxSaving.textContent === '1200.00', '超限额当年节税额应为 1200.00');
  assert(els.outWithdrawTax.textContent === '360.00', '超限额当年领取税额应为 360.00');
  assert(els.outNetBenefit.textContent === '840.00', '超限额当年净税优应为 840.00');
  assert(els.outPrincipal.textContent === '24000.00', '超限额累计缴费本金应按封顶额计算为 24000.00');
  assert(els.outAccountValue.textContent === '24000.00', '超限额期末账户估算应为 24000.00');
  assert(els.outTotalWithdrawTax.textContent === '720.00', '超限额累计领取税额应为 720.00');
  assert(els.outTotalNetBenefit.textContent === '1680.00', '超限额累计净税优应为 1680.00');
  assert(basisText.textContent.indexOf('输入年缴费 15,000 元，按缴费上限 12,000 元测算') > -1,
    '超限额时 basisText 应区分输入值与实际测算值');
})();

// ---------- 经营所得个税计算器 / 企业所得税简易计算器 ----------
function makeTaxPageStub(ids) {
  const els = {};
  function node(id, value) {
    return {
      id: id || '',
      value: value == null ? '' : String(value),
      textContent: '',
      hidden: false,
      attributes: {},
      classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
      parentNode: { nextSibling: null, appendChild: function () {} },
      setAttribute: function (k, v) { this.attributes[k] = v; },
      removeAttribute: function (k) { delete this.attributes[k]; },
      addEventListener: function () {},
      appendChild: function () {},
      closest: function () { return null; },
      querySelectorAll: function () { return []; }
    };
  }
  ids.forEach(function (id) { els[id] = node(id, ''); });
  const created = [];
  const documentStub = {
    body: { appendChild: function () {} },
    getElementById: function (id) {
      if (els[id]) return els[id];
      for (let i = 0; i < created.length; i++) if (created[i].id === id) return created[i];
      return null;
    },
    createElement: function () { const n = node('', ''); created.push(n); return n; }
  };
  let calculateFn = null;
  function fmt(v, digits) {
    const d = typeof digits === 'number' ? digits : 2;
    return Number(v).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const FT = {
    renderNumber: function (el, value, type) {
      if (value === null || value === undefined || !isFinite(value)) { el.textContent = '--'; return; }
      el.textContent = Number(value).toFixed(2);
    },
    formatMoney: fmt,
    formatPercent: fmt,
    bindLiveCalc: function (el, fn) { calculateFn = fn; }
  };
  return {
    els: els,
    documentStub: documentStub,
    FT: FT,
    getCalculate: function () { return calculateFn; }
  };
}

function runBizScript(htmlSource, sandbox) {
  const blocks = Array.from(htmlSource.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g));
  const bizBlock = blocks.map(function (b) { return b[1]; })
    .filter(function (code) { return code.indexOf('var FT = window.FinanceTools') > -1; })[0];
  assert(!!bizBlock, '未找到计算器业务脚本');
  if (!bizBlock) return null;
  vm.createContext(sandbox);
  new vm.Script(bizBlock, { filename: 'tax-calculator-biz.js' }).runInContext(sandbox);
  return sandbox;
}

// 经营所得个税
const businessHtml = fs.readFileSync(path.join(__dirname, '../tools/business-income-tax.html'), 'utf8');
checkCommonPage('business-income-tax.html', businessHtml);
assert(businessHtml.includes('FV.setFieldError'), '经营所得页应调用 FV.setFieldError');
assert(!/FT\.toNumber\(inputTaxable\.value/.test(businessHtml), '经营所得页不应再用 FT.toNumber 静默读取输入');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber/.test(businessHtml), '经营所得页不应再用 Math.max(0, FT.toNumber) 静默转 0');
['outTax', 'outNetIncome'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(businessHtml),
    `经营所得页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(businessHtml.includes('FT.renderNumber(outTaxBurden, null, \'percent\')'),
  '经营所得页阻断时 outTaxBurden 应 renderNumber(null, percent)');
assert(/outTaxRate\.textContent\s*=\s*'--'/.test(businessHtml), '经营所得页阻断时税率文本应显示 --');
assert(businessHtml.includes('请先修正标红输入项，修正后将自动恢复测算。'), '经营所得页缺少阻断提示文案');
assert(businessHtml.includes('全年应纳税所得额不能为负；若本年为亏损，本页不做亏损弥补结转，请按用于当期计税的应纳税所得额 0 填写。'),
  '经营所得页缺少负数错误文案');
assert(businessHtml.includes('taxable * bracket.taxRate - bracket.quickDeduction'),
  '经营所得页应保留五级超额累进税额公式');
assert(businessHtml.includes('taxRate: 0.05') && businessHtml.includes('quickDeduction: 65500'),
  '经营所得页应保留税率表参数');

(function () {
  const stub = makeTaxPageStub(['taxableIncome', 'outTax', 'outTaxBurden', 'outTaxRate', 'outNetIncome', 'tipNote']);
  const input = stub.els.taxableIncome;
  input.value = '200000';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/business-income-tax.html' }
  };
  runBizScript(businessHtml, sandbox);
  const calculateFn = stub.getCalculate();
  assert(typeof calculateFn === 'function', '经营所得页业务脚本应绑定实时计算');
  if (!calculateFn) return;
  const els = stub.els;

  assert(els.outTax.textContent === '29500.00', '经营所得默认 200000 应缴个税应为 29500.00');
  assert(els.outTaxBurden.textContent === '14.75', '经营所得默认 200000 实际税负率应为 14.75');
  assert(els.outNetIncome.textContent === '170500.00', '经营所得默认 200000 税后经营所得应为 170500.00');
  assert(els.outTaxRate.textContent.indexOf('20%') > -1 && els.outTaxRate.textContent.indexOf('10,500') > -1,
    '经营所得默认 200000 税率文本应包含 20% 与 10,500');

  [['30000', '1500.00'], ['90000', '7500.00'], ['300000', '49500.00'], ['500000', '109500.00']].forEach(function (pair) {
    input.value = pair[0];
    calculateFn();
    assert(els.outTax.textContent === pair[1], `经营所得 ${pair[0]} 应缴个税应为 ${pair[1]}`);
  });

  input.value = '0';
  calculateFn();
  assert(els.outTax.textContent === '0.00' && els.outNetIncome.textContent === '0.00',
    '经营所得 0 应合法且税额与税后所得均为 0.00');
  assert(els.tipNote.textContent.indexOf('为 0') > -1
    && els.tipNote.textContent.indexOf('请输入大于 0') === -1,
    '经营所得 0 时提示应说明税额为 0，不得再要求输入大于 0');

  ['', 'abc', '-1'].forEach(function (raw) {
    input.value = raw;
    calculateFn();
    assert(els.outTax.textContent === '--' && els.outTaxBurden.textContent === '--'
      && els.outNetIncome.textContent === '--', `经营所得输入 ${JSON.stringify(raw)} 时金额结果应显示 --`);
    assert(els.outTaxRate.textContent === '--', `经营所得输入 ${JSON.stringify(raw)} 时税率文本应显示 --`);
    assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
      `经营所得输入 ${JSON.stringify(raw)} 时应显示阻断提示`);
    assert(input.value === raw, `经营所得输入 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
  });
})();

// 企业所得税
const corpHtml = fs.readFileSync(path.join(__dirname, '../tools/corporate-income-tax.html'), 'utf8');
checkCommonPage('corporate-income-tax.html', corpHtml);
assert(corpHtml.includes('FV.setFieldError'), '企业所得税页应调用 FV.setFieldError');
assert(!/FT\.toNumber\(inputTaxable\.value/.test(corpHtml), '企业所得税页不应再用 FT.toNumber 静默读取输入');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber/.test(corpHtml), '企业所得税页不应再用 Math.max(0, FT.toNumber) 静默转 0');
['outTax', 'outNetProfit'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(corpHtml),
    `企业所得税页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(/outTaxRate\.textContent\s*=\s*'--'/.test(corpHtml), '企业所得税页阻断时税率文本应显示 --');
assert(/outType\.textContent\s*=\s*'--'/.test(corpHtml), '企业所得税页阻断时企业类型应显示 --');
assert(corpHtml.includes('请先修正标红输入项，修正后将自动恢复测算。'), '企业所得税页缺少阻断提示文案');
assert(corpHtml.includes('年度应纳税所得额不能为负；若存在待弥补亏损，请先按税法口径完成亏损弥补后填写计税所得额。'),
  '企业所得税页缺少负数错误文案');
assert(corpHtml.includes('var SMALL_LIMIT = 3000000;') && corpHtml.includes('var NORMAL_RATE = 0.25;')
  && corpHtml.includes('var SMALL_RATE = 0.20;'), '企业所得税页应保留原有计税参数');
assert(corpHtml.includes('执行至 2027 年 12 月 31 日'), '企业所得税页应保留政策期限文案');

(function () {
  const stub = makeTaxPageStub(['taxableIncome', 'outTax', 'outTaxRate', 'outNetProfit', 'outType', 'tipNote']);
  const input = stub.els.taxableIncome;
  input.value = '2000000';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/corporate-income-tax.html' }
  };
  runBizScript(corpHtml, sandbox);
  const calculateFn = stub.getCalculate();
  assert(typeof calculateFn === 'function', '企业所得税页业务脚本应绑定实时计算');
  if (!calculateFn) return;
  const els = stub.els;

  assert(els.outTax.textContent === '100000.00', '企业所得税 2000000 应纳所得税应为 100000.00');
  assert(els.outNetProfit.textContent === '1900000.00', '企业所得税 2000000 税后利润应为 1900000.00');
  assert(els.outType.textContent === '小型微利企业', '企业所得税 2000000 企业类型应为小型微利企业');
  assert(els.outTaxRate.textContent.indexOf('5%') > -1, '企业所得税 2000000 税率文本应包含 5%');

  input.value = '3000000';
  calculateFn();
  assert(els.outTax.textContent === '150000.00' && els.outNetProfit.textContent === '2850000.00',
    '企业所得税 3000000 应纳所得税应为 150000.00、税后利润 2850000.00');

  input.value = '4000000';
  calculateFn();
  assert(els.outTax.textContent === '1000000.00' && els.outNetProfit.textContent === '3000000.00',
    '企业所得税 4000000 应纳所得税应为 1000000.00、税后利润 3000000.00');
  assert(els.outType.textContent === '一般企业', '企业所得税 4000000 企业类型应为一般企业');
  assert(els.outTaxRate.textContent === '25%', '企业所得税 4000000 适用税率应为 25%');

  input.value = '0';
  calculateFn();
  assert(els.outTax.textContent === '0.00' && els.outNetProfit.textContent === '0.00',
    '企业所得税 0 应合法且税额与税后利润均为 0.00');
  assert(els.outTaxRate.textContent === '0%', '企业所得税 0 时适用税率应显示 0%');
  assert(els.outType.textContent === '无应税所得', '企业所得税 0 时企业类型应显示“无应税所得”');
  assert(els.tipNote.textContent.indexOf('为 0') > -1
    && els.tipNote.textContent.indexOf('请输入大于 0') === -1,
    '企业所得税 0 时提示应说明税额为 0，不得再要求输入大于 0');

  ['', 'abc', '-1'].forEach(function (raw) {
    input.value = raw;
    calculateFn();
    assert(els.outTax.textContent === '--' && els.outNetProfit.textContent === '--',
      `企业所得税输入 ${JSON.stringify(raw)} 时金额结果应显示 --`);
    assert(els.outTaxRate.textContent === '--' && els.outType.textContent === '--',
      `企业所得税输入 ${JSON.stringify(raw)} 时税率与企业类型应显示 --`);
    assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
      `企业所得税输入 ${JSON.stringify(raw)} 时应显示阻断提示`);
    assert(input.value === raw, `企业所得税输入 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
  });
})();

// ---------- 增值税简易测算计算器 ----------
const vatHtml = fs.readFileSync(path.join(__dirname, '../tools/vat-simple-calculator.html'), 'utf8');
checkCommonPage('vat-simple-calculator.html', vatHtml);
assert(vatHtml.includes('FV.setFieldError'), '增值税简易页应调用 FV.setFieldError');
assert(!/FT\.toNumber\(inputAmount\.value/.test(vatHtml), '增值税简易页不应再用 FT.toNumber(inputAmount.value)');
assert(!/FT\.toNumber\(inputRate\.value/.test(vatHtml), '增值税简易页不应再用 FT.toNumber(inputRate.value)');
assert(!/Math\.max\(\s*0\s*,\s*FT\.toNumber/.test(vatHtml), '增值税简易页不应再用 Math.max(0, FT.toNumber) 静默转 0');
assert(vatHtml.includes('inclusive / (1 + rate)') && vatHtml.includes('exclusive * rate'),
  '增值税简易页应保留价税分离公式');
['outExclusive', 'outVat'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(vatHtml),
    `增值税简易页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(vatHtml.includes('请先修正标红输入项，修正后将自动恢复测算。'), '增值税简易页缺少阻断提示文案');

(function () {
  const stub = makeTaxPageStub(['inclusiveAmount', 'levyRate', 'outExclusive', 'outVat', 'tipNote']);
  const inputAmount = stub.els.inclusiveAmount;
  const inputRate = stub.els.levyRate;
  inputAmount.value = '100000';
  inputRate.value = '3';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/vat-simple-calculator.html' }
  };
  runBizScript(vatHtml, sandbox);
  const calculateFn = stub.getCalculate();
  assert(typeof calculateFn === 'function', '增值税简易页业务脚本应绑定实时计算');
  if (!calculateFn) return;
  const els = stub.els;

  assert(els.outExclusive.textContent === '97087.38', '增值税简易页默认 100000/3% 不含税收入应为 97087.38');
  assert(els.outVat.textContent === '2912.62', '增值税简易页默认 100000/3% 应交增值税应为 2912.62');

  inputRate.value = '1';
  calculateFn();
  assert(els.outExclusive.textContent === '99009.90' && els.outVat.textContent === '990.10',
    '增值税简易页 1% 不含税收入应为 99009.90、税额 990.10');

  inputRate.value = '5';
  calculateFn();
  assert(els.outExclusive.textContent === '95238.10' && els.outVat.textContent === '4761.90',
    '增值税简易页 5% 不含税收入应为 95238.10、税额 4761.90');

  inputRate.value = '0';
  calculateFn();
  assert(els.outExclusive.textContent === '100000.00' && els.outVat.textContent === '0.00',
    '增值税简易页 0% 不含税收入应为 100000.00、税额 0.00');

  inputRate.value = '3';
  ['', 'abc', '-1', '0'].forEach(function (raw) {
    inputAmount.value = raw;
    calculateFn();
    assert(els.outExclusive.textContent === '--' && els.outVat.textContent === '--',
      `含税收入 ${JSON.stringify(raw)} 时两个金额结果应显示 --`);
    assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
      `含税收入 ${JSON.stringify(raw)} 时应显示阻断提示`);
    assert(inputAmount.value === raw, `含税收入 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
  });

  inputAmount.value = '100000';
  ['', 'abc', '-1', '101'].forEach(function (raw) {
    inputRate.value = raw;
    calculateFn();
    assert(els.outExclusive.textContent === '--' && els.outVat.textContent === '--',
      `征收率 ${JSON.stringify(raw)} 时两个金额结果应显示 --`);
    assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
      `征收率 ${JSON.stringify(raw)} 时应显示阻断提示`);
    assert(inputRate.value === raw, `征收率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
  });

  inputRate.value = '100';
  calculateFn();
  assert(els.outExclusive.textContent === '50000.00' && els.outVat.textContent === '50000.00',
    '征收率 100 应合法且正常计算');

  inputRate.value = '1.5';
  calculateFn();
  assert(els.outExclusive.textContent === '98522.17', '征收率 1.5 应允许小数并正常计算');
})();

// ---------- 复利定投计算器 ----------
const compoundHtml = fs.readFileSync(path.join(__dirname, '../tools/compound-calculator.html'), 'utf8');
checkCommonPage('compound-calculator.html', compoundHtml);
assert(compoundHtml.includes('FV.setFieldWarning'), '复利定投页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputMonthly\.value/,
  /FT\.toNumber\(inputRate\.value/,
  /FT\.toNumber\(inputYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /Math\.round\(\s*years\s*\*\s*12\s*\)/
].forEach(function (re) {
  assert(!re.test(compoundHtml), '复利定投页仍存在旧静默写法：' + re);
});
assert(compoundHtml.includes('Math.pow(1 + monthlyRate, periods) - 1') && compoundHtml.includes('if (monthlyRate === 0)'),
  '复利定投页应保留年金终值公式与零利率退化分支');
assert(compoundHtml.includes('min: -99.99') && compoundHtml.includes('max: 100'),
  '复利定投页收益率应限定在 -99.99 至 100');
assert(compoundHtml.includes('当前年化收益率高于常见保守假设区间（0–20%）；测算结果仅为理论假设，不代表收益承诺。'),
  '复利定投页缺少收益率超 20 的黄色提示文案');
assert(compoundHtml.includes('当前输入组合产生的结果超出可展示范围，请调小金额、年限或收益率后重试。'),
  '复利定投页缺少结果超范围提示文案');
['outTotalInvest', 'outProfit', 'outFinalAmount'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(compoundHtml),
    `复利定投页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(/FT\.renderNumber\(outProfitRate, null, 'percent'\)/.test(compoundHtml),
  '复利定投页阻断时 outProfitRate 应 renderNumber(null, percent)');

(function () {
  const stub = makeTaxPageStub([
    'monthlyAmount', 'annualRate', 'years',
    'outTotalInvest', 'outProfit', 'outFinalAmount', 'outProfitRate', 'calcWarn'
  ]);
  const inputMonthly = stub.els.monthlyAmount;
  const inputRate = stub.els.annualRate;
  const inputYears = stub.els.years;
  inputMonthly.value = '1000';
  inputRate.value = '6';
  inputYears.value = '20';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/compound-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(compoundHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '复利定投页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认 1000、6%、20 年
    assert(els.outTotalInvest.textContent === '240000.00', '复利定投默认总投入应为 240000.00');
    assert(els.outFinalAmount.textContent === '462040.90', '复利定投默认期末总资产应为 462040.90');
    assert(els.outProfit.textContent === '222040.90', '复利定投默认总收益应为 222040.90');
    assert(els.outProfitRate.textContent === '92.52', '复利定投默认收益占比应为 92.52');

    // 2. 1000、0%、1 年
    inputRate.value = '0';
    inputYears.value = '1';
    calculateFn();
    assert(els.outTotalInvest.textContent === '12000.00' && els.outFinalAmount.textContent === '12000.00',
      '复利定投 0%、1 年总投入与期末资产均应为 12000.00');
    assert(els.outProfit.textContent === '0.00' && els.outProfitRate.textContent === '0.00',
      '复利定投 0%、1 年总收益与收益占比均应为 0.00');

    // 3. 1000、-5%、2 年（负收益真实参与年金终值计算）
    inputRate.value = '-5';
    inputYears.value = '2';
    calculateFn();
    assert(els.outTotalInvest.textContent === '24000.00', '复利定投 -5%、2 年总投入应为 24000.00');
    assert(els.outFinalAmount.textContent === '22884.38', '复利定投 -5%、2 年期末资产应为 22884.38');
    assert(els.outProfit.textContent === '-1115.62', '复利定投 -5%、2 年总收益应为 -1115.62');
    assert(els.outProfitRate.textContent === '-4.65', '复利定投 -5%、2 年收益占比应为 -4.65');

    // 4. 每月投入非法
    inputRate.value = '6';
    inputYears.value = '20';
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      inputMonthly.value = raw;
      calculateFn();
      assert(els.outTotalInvest.textContent === '--' && els.outProfit.textContent === '--'
        && els.outFinalAmount.textContent === '--' && els.outProfitRate.textContent === '--',
        `每月投入 ${JSON.stringify(raw)} 时四个结果应显示 --`);
      assert(inputMonthly.value === raw, `每月投入 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });

    // 5. 收益率非法与合法边界
    inputMonthly.value = '1000';
    ['', 'abc', '-100', '101'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outTotalInvest.textContent === '--' && els.outProfit.textContent === '--'
        && els.outFinalAmount.textContent === '--' && els.outProfitRate.textContent === '--',
        `年化收益率 ${JSON.stringify(raw)} 时四个结果应显示 --`);
      assert(inputRate.value === raw, `年化收益率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['-5', '0', '100'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outTotalInvest.textContent !== '--' && els.outFinalAmount.textContent !== '--',
        `年化收益率 ${raw} 应合法`);
    });

    // 6. 投资年限非法与合法边界
    inputRate.value = '6';
    ['', '0', '1.5', '61'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outTotalInvest.textContent === '--' && els.outProfit.textContent === '--'
        && els.outFinalAmount.textContent === '--' && els.outProfitRate.textContent === '--',
        `投资年限 ${JSON.stringify(raw)} 时四个结果应显示 --`);
      assert(inputYears.value === raw, `投资年限 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['1', '20', '60'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outTotalInvest.textContent !== '--' && els.outFinalAmount.textContent !== '--',
        `投资年限 ${raw} 应合法`);
    });

    // 7. 收益率 21%：黄色警告但不阻断
    inputYears.value = '20';
    inputRate.value = '21';
    calculateFn();
    assert(els.outTotalInvest.textContent !== '--' && els.outFinalAmount.textContent !== '--',
      '收益率 21% 不应阻断计算');
    const warnNode = stub.documentStub.getElementById('annualRate-warning');
    assert(warnNode && warnNode.hidden === false
      && warnNode.textContent.indexOf('当前年化收益率高于常见保守假设区间（0–20%）') > -1,
      '收益率 21% 应出现黄色警告节点');
    inputRate.value = '6';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '收益率回到正常区间后应清除黄色警告');
    inputRate.value = '21';
    calculateFn();
    inputMonthly.value = '';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '阻断时应清除收益率黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 目标储蓄规划器 ----------
const savingHtml = fs.readFileSync(path.join(__dirname, '../tools/saving-goal.html'), 'utf8');
checkCommonPage('saving-goal.html', savingHtml);
assert(savingHtml.includes('FV.setFieldWarning'), '目标储蓄页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputGoal\.value/,
  /FT\.toNumber\(inputYears\.value/,
  /FT\.toNumber\(inputRate\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /Math\.round\(\s*years\s*\*\s*12\s*\)/
].forEach(function (re) {
  assert(!re.test(savingHtml), '目标储蓄页仍存在旧静默写法：' + re);
});
assert(savingHtml.includes('goal * monthlyRate / (Math.pow(1 + monthlyRate, periods) - 1)')
  && savingHtml.includes('if (monthlyRate === 0)'), '目标储蓄页应保留逆年金公式与零利率退化分支');
assert(savingHtml.includes('min: -99.99') && savingHtml.includes('max: 100'),
  '目标储蓄页收益率应限定在 -99.99 至 100');
assert(savingHtml.includes('当前年化收益率高于常见保守假设区间（0–20%）；测算结果仅为理论假设，不代表收益承诺。'),
  '目标储蓄页缺少收益率超 20 黄色提示文案');
assert(savingHtml.includes('在当前负收益假设下，投资收益约为')
  && savingHtml.includes('因此需投入的本金高于目标金额。'), '目标储蓄页缺少负收益提示文案');
assert(savingHtml.includes('当前输入组合产生的结果超出可展示范围，请调小目标金额、年限或收益率后重试。'),
  '目标储蓄页缺少结果超范围提示文案');
['outMonthlySave', 'outTotalInvest'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(savingHtml),
    `目标储蓄页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const stub = makeTaxPageStub(['goalAmount', 'years', 'annualRate', 'outMonthlySave', 'outTotalInvest', 'tipNote']);
  const inputGoal = stub.els.goalAmount;
  const inputYears = stub.els.years;
  const inputRate = stub.els.annualRate;
  inputGoal.value = '1000000';
  inputYears.value = '10';
  inputRate.value = '3';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/saving-goal.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(savingHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '目标储蓄页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认 1000000、10 年、3%
    assert(els.outMonthlySave.textContent === '7156.07', '目标储蓄默认每月需存应为 7156.07');
    assert(els.outTotalInvest.textContent === '858728.94', '目标储蓄默认累计总投入应为 858728.94');
    assert(els.tipNote.textContent.indexOf('141,271.06') > -1, '目标储蓄默认收益部分应约为 141,271.06');

    // 2. 1000000、10 年、0%
    inputRate.value = '0';
    calculateFn();
    assert(els.outMonthlySave.textContent === '8333.33', '目标储蓄 0% 每月需存应为 8333.33');
    assert(els.outTotalInvest.textContent === '1000000.00', '目标储蓄 0% 累计总投入应为 1000000.00');

    // 3. 100000、2 年、-5%
    inputGoal.value = '100000';
    inputYears.value = '2';
    inputRate.value = '-5';
    calculateFn();
    assert(els.outMonthlySave.textContent === '4369.79', '目标储蓄 -5% 每月需存应为 4369.79');
    assert(els.outTotalInvest.textContent === '104875.02', '目标储蓄 -5% 累计总投入应为 104875.02');
    assert(els.tipNote.textContent.indexOf('-4,875.02') > -1
      && els.tipNote.textContent.indexOf('负收益') > -1,
      '目标储蓄负收益场景应提示收益为负、本金高于目标');

    // 4. 目标金额非法
    inputRate.value = '3';
    inputYears.value = '10';
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      inputGoal.value = raw;
      calculateFn();
      assert(els.outMonthlySave.textContent === '--' && els.outTotalInvest.textContent === '--',
        `目标金额 ${JSON.stringify(raw)} 时金额结果应显示 --`);
      assert(inputGoal.value === raw, `目标金额 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });

    // 5. 年限非法与合法边界
    inputGoal.value = '1000000';
    ['', '0', '1.5', '61'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outMonthlySave.textContent === '--' && els.outTotalInvest.textContent === '--',
        `储蓄年限 ${JSON.stringify(raw)} 时金额结果应显示 --`);
      assert(inputYears.value === raw, `储蓄年限 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['1', '10', '60'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outMonthlySave.textContent !== '--' && els.outTotalInvest.textContent !== '--',
        `储蓄年限 ${raw} 应合法`);
    });

    // 6. 收益率非法与合法边界
    inputYears.value = '10';
    ['', 'abc', '-100', '101'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outMonthlySave.textContent === '--' && els.outTotalInvest.textContent === '--',
        `预期年化收益率 ${JSON.stringify(raw)} 时金额结果应显示 --`);
      assert(inputRate.value === raw, `预期年化收益率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    inputYears.value = '1';
    ['-5', '0', '100'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outMonthlySave.textContent !== '--' && els.outTotalInvest.textContent !== '--',
        `预期年化收益率 ${raw} 应合法`);
    });

    // 7. 收益率 21%：黄色警告但不阻断；恢复或阻断后清除
    inputYears.value = '10';
    inputRate.value = '21';
    calculateFn();
    assert(els.outMonthlySave.textContent !== '--' && els.outTotalInvest.textContent !== '--',
      '收益率 21% 不应阻断计算');
    const warnNode = stub.documentStub.getElementById('annualRate-warning');
    assert(warnNode && warnNode.hidden === false
      && warnNode.textContent.indexOf('当前年化收益率高于常见保守假设区间（0–20%）') > -1,
      '收益率 21% 应出现黄色警告节点');
    inputRate.value = '6';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '收益率恢复 6% 后应清除黄色警告');
    inputRate.value = '21';
    calculateFn();
    inputGoal.value = '';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '输入阻断后应清除收益率黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 一次性理财到期收益计算器 ----------
const oneTimeHtml = fs.readFileSync(path.join(__dirname, '../tools/one-time-finance.html'), 'utf8');
checkCommonPage('one-time-finance.html', oneTimeHtml);
assert(oneTimeHtml.includes('FV.setFieldWarning'), '一次性理财页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputPrincipal\.value/,
  /FT\.toNumber\(inputRate\.value/,
  /FT\.toNumber\(inputDays\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(oneTimeHtml), '一次性理财页仍存在旧静默写法：' + re);
});
assert(oneTimeHtml.includes('principal * (1 + rate * days / 365)') && oneTimeHtml.includes('var profit = total - principal;'),
  '一次性理财页应保留 365 天单利公式');
assert(oneTimeHtml.includes('min: -99.99') && oneTimeHtml.includes('max: 100'),
  '一次性理财页收益率应限定在 -99.99 至 100');
assert(oneTimeHtml.includes('当前年化收益率高于常见稳健收益假设区间（0–20%）；测算结果仅为理论值，不代表收益承诺。'),
  '一次性理财页缺少收益率超 20 黄色提示文案');
['outTotal', 'outProfit'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(oneTimeHtml),
    `一次性理财页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const stub = makeTaxPageStub(['principal', 'annualRate', 'days', 'outTotal', 'outProfit', 'calcWarn']);
  const inputPrincipal = stub.els.principal;
  const inputRate = stub.els.annualRate;
  const inputDays = stub.els.days;
  inputPrincipal.value = '100000';
  inputRate.value = '3.5';
  inputDays.value = '180';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/one-time-finance.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(oneTimeHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '一次性理财页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认 100000、3.5%、180 天
    assert(els.outTotal.textContent === '101726.03', '一次性理财默认本息总额应为 101726.03');
    assert(els.outProfit.textContent === '1726.03', '一次性理财默认总收益应为 1726.03');

    // 2. 0%
    inputRate.value = '0';
    calculateFn();
    assert(els.outTotal.textContent === '100000.00' && els.outProfit.textContent === '0.00',
      '一次性理财 0% 本息总额应为 100000.00、总收益 0.00');

    // 3. -3.5%
    inputRate.value = '-3.5';
    calculateFn();
    assert(els.outTotal.textContent === '98273.97' && els.outProfit.textContent === '-1726.03',
      '一次性理财 -3.5% 本息总额应为 98273.97、总收益 -1726.03');

    // 4. 365 天
    inputRate.value = '3.5';
    inputDays.value = '365';
    calculateFn();
    assert(els.outTotal.textContent === '103500.00' && els.outProfit.textContent === '3500.00',
      '一次性理财 365 天本息总额应为 103500.00、总收益 3500.00');

    // 5. 本金非法
    inputDays.value = '180';
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      inputPrincipal.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--' && els.outProfit.textContent === '--',
        `本金 ${JSON.stringify(raw)} 时两个金额结果应显示 --`);
      assert(inputPrincipal.value === raw, `本金 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });

    // 6. 收益率非法与合法边界
    inputPrincipal.value = '100000';
    ['', 'abc', '-100', '101'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--' && els.outProfit.textContent === '--',
        `年化收益率 ${JSON.stringify(raw)} 时两个金额结果应显示 --`);
      assert(inputRate.value === raw, `年化收益率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['-3.5', '0', '3.5', '100'].forEach(function (raw) {
      inputRate.value = raw;
      calculateFn();
      assert(els.outTotal.textContent !== '--' && els.outProfit.textContent !== '--',
        `年化收益率 ${raw} 应合法`);
    });

    // 7. 天数非法与合法边界
    inputRate.value = '3.5';
    ['', 'abc', '-1', '0', '10.5'].forEach(function (raw) {
      inputDays.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--' && els.outProfit.textContent === '--',
        `持有天数 ${JSON.stringify(raw)} 时两个金额结果应显示 --`);
      assert(inputDays.value === raw, `持有天数 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['1', '180', '365'].forEach(function (raw) {
      inputDays.value = raw;
      calculateFn();
      assert(els.outTotal.textContent !== '--' && els.outProfit.textContent !== '--',
        `持有天数 ${raw} 应合法`);
    });

    // 8. 收益率 21%：黄色警告但不阻断；恢复或阻断后清除
    inputDays.value = '180';
    inputRate.value = '21';
    calculateFn();
    assert(els.outTotal.textContent !== '--' && els.outProfit.textContent !== '--',
      '收益率 21% 不应阻断计算');
    const warnNode = stub.documentStub.getElementById('annualRate-warning');
    assert(warnNode && warnNode.hidden === false
      && warnNode.textContent.indexOf('当前年化收益率高于常见稳健收益假设区间（0–20%）') > -1,
      '收益率 21% 应出现黄色警告节点');
    inputRate.value = '3.5';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '收益率恢复合法区间后应清除黄色警告');
    inputRate.value = '21';
    calculateFn();
    inputPrincipal.value = '';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '其他字段阻断后应清除收益率黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 基金持仓盈亏计算器 ----------
const fundProfitHtml = fs.readFileSync(path.join(__dirname, '../tools/fund-profit-calculator.html'), 'utf8');
checkCommonPage('fund-profit-calculator.html', fundProfitHtml);
[
  /FT\.toNumber\(inputCostNav\.value/,
  /FT\.toNumber\(inputCurrentNav\.value/,
  /FT\.toNumber\(inputShares\.value/,
  /FT\.toNumber\(inputFee\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(fundProfitHtml), '基金盈亏页仍存在旧静默写法：' + re);
});
assert(fundProfitHtml.includes('(currentNav - costNav) * shares - fee')
  && fundProfitHtml.includes('profit / cost * 100'), '基金盈亏页应保留浮动盈亏与盈亏比例公式');
assert(fundProfitHtml.includes('当前浮动盈亏为 ') && fundProfitHtml.includes('结果未含赎回费、管理费与分红再投影响。'),
  '基金盈亏页应保留零盈亏专用提示');
['outCost', 'outMarketValue', 'outProfit'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(fundProfitHtml),
    `基金盈亏页 ${id} 阻断时应 renderNumber(null, 'money')`);
});
assert(/FT\.renderNumber\(outProfitRate, null, 'percent'\)/.test(fundProfitHtml),
  '基金盈亏页阻断时 outProfitRate 应 renderNumber(null, percent)');

(function () {
  const stub = makeTaxPageStub([
    'costNav', 'currentNav', 'shares', 'fee',
    'outCost', 'outMarketValue', 'outProfit', 'outProfitRate', 'tipNote'
  ]);
  const inputCostNav = stub.els.costNav;
  const inputCurrentNav = stub.els.currentNav;
  const inputShares = stub.els.shares;
  const inputFee = stub.els.fee;
  inputCostNav.value = '1.5000';
  inputCurrentNav.value = '1.8000';
  inputShares.value = '10000';
  inputFee.value = '0';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/fund-profit-calculator.html' }
  };
  runBizScript(fundProfitHtml, sandbox);
  const calculateFn = stub.getCalculate();
  assert(typeof calculateFn === 'function', '基金盈亏页业务脚本应绑定实时计算');
  if (!calculateFn) return;
  const els = stub.els;

  // 1. 默认
  assert(els.outCost.textContent === '15000.00', '基金盈亏默认持仓总成本应为 15000.00');
  assert(els.outMarketValue.textContent === '18000.00', '基金盈亏默认当前市值应为 18000.00');
  assert(els.outProfit.textContent === '3000.00', '基金盈亏默认浮动盈亏应为 3000.00');
  assert(els.outProfitRate.textContent === '20.00', '基金盈亏默认盈亏比例应为 20.00');

  // 2. 浮亏
  inputCurrentNav.value = '1.2';
  calculateFn();
  assert(els.outMarketValue.textContent === '12000.00', '基金盈亏浮亏场景当前市值应为 12000.00');
  assert(els.outProfit.textContent === '-3000.00', '基金盈亏浮亏场景浮动盈亏应为 -3000.00');
  assert(els.outProfitRate.textContent === '-20.00', '基金盈亏浮亏场景盈亏比例应为 -20.00');
  assert(els.tipNote.textContent.indexOf('浮亏') > -1, '基金盈亏浮亏场景 tipNote 应包含“浮亏”');

  // 3. 手续费 15
  inputCurrentNav.value = '1.8';
  inputFee.value = '15';
  calculateFn();
  assert(els.outProfit.textContent === '2985.00', '基金盈亏手续费 15 时浮动盈亏应为 2985.00');
  assert(els.outProfitRate.textContent === '19.90', '基金盈亏手续费 15 时盈亏比例应为 19.90');

  // 4. 手续费留空按 0，且不填回输入框
  inputFee.value = '';
  calculateFn();
  assert(els.outProfit.textContent === '3000.00' && els.outProfitRate.textContent === '20.00',
    '手续费留空应按 0 计算，结果与手续费 0 相同');
  assert(inputFee.value === '', '手续费留空时输入框应保持为空字符串');

  // 5. 浮动盈亏为 0
  inputCostNav.value = '1.5';
  inputCurrentNav.value = '1.5';
  inputShares.value = '10000';
  inputFee.value = '0';
  calculateFn();
  assert(els.outProfit.textContent === '0.00', '基金盈亏零盈亏场景浮动盈亏应为 0.00');
  assert(els.tipNote.textContent.indexOf('浮盈状态') === -1
    && els.tipNote.textContent.indexOf('浮动盈亏为 0.00') > -1,
    '基金盈亏零盈亏场景不应显示“浮盈状态”，应提示浮动盈亏为 0.00');

  // 6. 三个必填字段非法
  const requiredCases = [
    { input: inputCostNav, name: '持仓成本净值', setup: function () { inputCostNav.value = '1.5'; inputCurrentNav.value = '1.8'; inputShares.value = '10000'; inputFee.value = '0'; } },
    { input: inputCurrentNav, name: '当前单位净值', setup: function () { inputCostNav.value = '1.5'; inputCurrentNav.value = '1.8'; inputShares.value = '10000'; inputFee.value = '0'; } },
    { input: inputShares, name: '持有份额', setup: function () { inputCostNav.value = '1.5'; inputCurrentNav.value = '1.8'; inputShares.value = '10000'; inputFee.value = '0'; } }
  ];
  requiredCases.forEach(function (item) {
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      item.setup();
      item.input.value = raw;
      calculateFn();
      assert(els.outCost.textContent === '--' && els.outMarketValue.textContent === '--'
        && els.outProfit.textContent === '--' && els.outProfitRate.textContent === '--',
        `${item.name} 为 ${JSON.stringify(raw)} 时四个结果应显示 --`);
      assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
        `${item.name} 为 ${JSON.stringify(raw)} 时应显示阻断提示`);
      assert(item.input.value === raw, `${item.name} 为 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
  });

  // 7. 手续费非法/合法
  inputCostNav.value = '1.5';
  inputCurrentNav.value = '1.8';
  inputShares.value = '10000';
  ['abc', '-1'].forEach(function (raw) {
    inputFee.value = raw;
    calculateFn();
    assert(els.outCost.textContent === '--' && els.outMarketValue.textContent === '--'
      && els.outProfit.textContent === '--' && els.outProfitRate.textContent === '--',
      `买入手续费 ${JSON.stringify(raw)} 时四个结果应显示 --`);
    assert(inputFee.value === raw, `买入手续费 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
  });
  ['0', ''].forEach(function (raw) {
    inputFee.value = raw;
    calculateFn();
    assert(els.outCost.textContent !== '--' && els.outProfit.textContent !== '--',
      `买入手续费 ${JSON.stringify(raw)} 应合法`);
  });
})();

// ---------- 股息率与分红再投资计算器 ----------
const dividendHtml = fs.readFileSync(path.join(__dirname, '../tools/dividend-yield-calculator.html'), 'utf8');
checkCommonPage('dividend-yield-calculator.html', dividendHtml);
assert(dividendHtml.includes('FV.setFieldWarning'), '股息率页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputPrice\.value/,
  /FT\.toNumber\(inputDividend\.value/,
  /FT\.toNumber\(inputShares\.value/,
  /FT\.toNumber\(inputYears\.value/,
  /FT\.toNumber\(inputGrowth\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /Math\.min\(\s*60\s*,\s*Math\.max\(\s*0\s*,\s*Math\.round/
].forEach(function (re) {
  assert(!re.test(dividendHtml), '股息率页仍存在旧静默写法：' + re);
});
assert(dividendHtml.includes('dividend / price * 100'), '股息率页应保留静态股息率公式');
assert(dividendHtml.includes('for (var y = 0; y < years; y++)')
  && dividendHtml.includes('currentShares += cash / price;'), '股息率页应保留逐年分红再投资循环');
assert(dividendHtml.includes('当前分红增长率高于常见保守假设区间（–100% 至 20%）；高增长仅为测算假设，不代表未来分红承诺。'),
  '股息率页缺少增长率超 20 黄色提示文案');
assert(dividendHtml.includes('当前输入组合产生的结果超出可展示范围，请调小持股数量、年限或增长率后重试。'),
  '股息率页缺少结果超范围提示文案');
assert(/FT\.renderNumber\(outYield, null, 'percent'\)/.test(dividendHtml),
  '股息率页阻断时 outYield 应 renderNumber(null, percent)');
assert(/FT\.renderNumber\(outReturnRate, null, 'percent'\)/.test(dividendHtml),
  '股息率页阻断时 outReturnRate 应 renderNumber(null, percent)');
['outFirstDividend', 'outEndShares', 'outReinvestTotal', 'outEndValue', 'outReturnAmount'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(dividendHtml),
    `股息率页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const stub = makeTaxPageStub([
    'price', 'dividend', 'shares', 'years', 'growth',
    'outYield', 'outFirstDividend', 'outEndShares', 'outReinvestTotal',
    'outEndValue', 'outReturnAmount', 'outReturnRate', 'calcWarn'
  ]);
  const inputPrice = stub.els.price;
  const inputDividend = stub.els.dividend;
  const inputShares = stub.els.shares;
  const inputYears = stub.els.years;
  const inputGrowth = stub.els.growth;
  inputPrice.value = '10';
  inputDividend.value = '0.3';
  inputShares.value = '10000';
  inputYears.value = '10';
  inputGrowth.value = '0';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/dividend-yield-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(dividendHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '股息率页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认场景
    assert(els.outYield.textContent === '3.00', '股息率页默认静态股息率应为 3.00');
    assert(els.outFirstDividend.textContent === '3000.00', '股息率页默认首年分红应为 3000.00');
    assert(els.outEndShares.textContent === '13439.16', '股息率页默认期末持股应为 13439.16');
    assert(els.outReinvestTotal.textContent === '34391.64', '股息率页默认再投入总额应为 34391.64');
    assert(els.outEndValue.textContent === '134391.64', '股息率页默认期末市值应为 134391.64');
    assert(els.outReturnAmount.textContent === '34391.64', '股息率页默认总收益应为 34391.64');
    assert(els.outReturnRate.textContent === '34.39', '股息率页默认总收益率应为 34.39');

    // 2. 分红为 0、年限 2
    inputDividend.value = '0';
    inputYears.value = '2';
    calculateFn();
    assert(els.outYield.textContent === '0.00' && els.outFirstDividend.textContent === '0.00'
      && els.outReinvestTotal.textContent === '0.00' && els.outReturnAmount.textContent === '0.00'
      && els.outReturnRate.textContent === '0.00', '分红为 0 时股息率等五项应为 0.00');
    assert(els.outEndShares.textContent === '10000.00', '分红为 0 时期末持股应等于初始份额');
    assert(els.outEndValue.textContent === '100000.00', '分红为 0 时期末市值应等于初始市值');

    // 3. 增长率 -100、年限 2
    inputDividend.value = '0.3';
    inputYears.value = '2';
    inputGrowth.value = '-100';
    calculateFn();
    assert(els.outFirstDividend.textContent === '3000.00', '增长率 -100 时首年分红仍应为 3000.00');
    assert(els.outEndShares.textContent === '10300.00', '增长率 -100 时期末持股应为 10300.00');
    assert(els.outReinvestTotal.textContent === '3000.00', '增长率 -100 时累计再投入应为 3000.00');
    assert(els.outEndValue.textContent === '103000.00', '增长率 -100 时期末市值应为 103000.00');

    // 4. 股价、持股数量非法
    inputGrowth.value = '0';
    inputYears.value = '10';
    inputDividend.value = '0.3';
    const requiredCases = [
      { input: inputPrice, name: '当前股价' },
      { input: inputShares, name: '初始持股数量' }
    ];
    requiredCases.forEach(function (item) {
      ['', 'abc', '-1', '0'].forEach(function (raw) {
        inputPrice.value = '10';
        inputShares.value = '10000';
        item.input.value = raw;
        calculateFn();
        assert(els.outYield.textContent === '--' && els.outFirstDividend.textContent === '--'
          && els.outEndShares.textContent === '--' && els.outReinvestTotal.textContent === '--'
          && els.outEndValue.textContent === '--' && els.outReturnAmount.textContent === '--'
          && els.outReturnRate.textContent === '--',
          `${item.name} 为 ${JSON.stringify(raw)} 时七个结果应显示 --`);
        assert(item.input.value === raw, `${item.name} 为 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
      });
    });

    // 5. 分红非法与 0 合法
    inputPrice.value = '10';
    inputShares.value = '10000';
    ['', 'abc', '-1'].forEach(function (raw) {
      inputDividend.value = raw;
      calculateFn();
      assert(els.outYield.textContent === '--' && els.outEndValue.textContent === '--',
        `每股分红 ${JSON.stringify(raw)} 时七个结果应显示 --`);
      assert(inputDividend.value === raw, `每股分红 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    inputDividend.value = '0';
    calculateFn();
    assert(els.outEndShares.textContent !== '--', '每股分红 0 应合法');

    // 6. 年限非法与合法
    inputDividend.value = '0.3';
    ['', 'abc', '-1', '0', '1.5', '61'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outYield.textContent === '--' && els.outEndValue.textContent === '--',
        `持有年限 ${JSON.stringify(raw)} 时七个结果应显示 --`);
      assert(inputYears.value === raw, `持有年限 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['1', '10', '60'].forEach(function (raw) {
      inputYears.value = raw;
      calculateFn();
      assert(els.outYield.textContent !== '--' && els.outEndValue.textContent !== '--',
        `持有年限 ${raw} 应合法`);
    });

    // 7. 增长率非法与合法
    inputYears.value = '2';
    ['abc', '-101', '101'].forEach(function (raw) {
      inputGrowth.value = raw;
      calculateFn();
      assert(els.outYield.textContent === '--' && els.outEndValue.textContent === '--',
        `增长率 ${JSON.stringify(raw)} 时七个结果应显示 --`);
      assert(inputGrowth.value === raw, `增长率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    inputGrowth.value = '';
    calculateFn();
    assert(els.outYield.textContent !== '--' && inputGrowth.value === '',
      '增长率留空应按 0 计算且输入框保持为空字符串');
    [-100, 0, 20, 100].forEach(function (val) {
      inputGrowth.value = String(val);
      calculateFn();
      assert(els.outYield.textContent !== '--' && els.outEndValue.textContent !== '--',
        `增长率 ${val} 应合法`);
    });

    // 8. 增长率 21%：黄色警告但不阻断；恢复或阻断后清除
    inputGrowth.value = '21';
    calculateFn();
    assert(els.outEndValue.textContent !== '--', '增长率 21% 不应阻断计算');
    const warnNode = stub.documentStub.getElementById('growth-warning');
    assert(warnNode && warnNode.hidden === false
      && warnNode.textContent.indexOf('当前分红增长率高于常见保守假设区间（–100% 至 20%）') > -1,
      '增长率 21% 应出现黄色警告节点');
    inputGrowth.value = '0';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '增长率恢复 0 后应清除黄色警告');
    inputGrowth.value = '21';
    calculateFn();
    inputPrice.value = '';
    calculateFn();
    assert(!warnNode || warnNode.hidden === true, '其他字段阻断后应清除增长率黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 盈亏平衡点测算器 ----------
const breakEvenHtml = fs.readFileSync(path.join(__dirname, '../tools/break-even-calculator.html'), 'utf8');
checkCommonPage('break-even-calculator.html', breakEvenHtml);
assert(breakEvenHtml.includes('FV.setFieldError'), '盈亏平衡页应调用 FV.setFieldError');
[
  /FT\.toNumber\(inputFixedCost\.value/,
  /FT\.toNumber\(inputUnitPrice\.value/,
  /FT\.toNumber\(inputUnitCost\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /\?\s*breakEvenQty\s*:\s*1000/
].forEach(function (re) {
  assert(!re.test(breakEvenHtml), '盈亏平衡页仍存在旧静默写法或虚构基准：' + re);
});
assert(breakEvenHtml.includes('var margin = unitPrice - unitCost;')
  && breakEvenHtml.includes('fixedCost / margin')
  && breakEvenHtml.includes('breakEvenQty * unitPrice')
  && breakEvenHtml.includes('margin / unitPrice * 100'), '盈亏平衡页应保留保本销量、销售额与边际贡献率公式');
assert(breakEvenHtml.includes('单位边际贡献不大于 0，当前定价下无法计算保本销量参考表。'),
  '盈亏平衡页缺少单位边际贡献不大于 0 的参考表提示');
assert(breakEvenHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '盈亏平衡页缺少结果超范围提示');
assert(/FT\.renderNumber\(outMarginRate, null, 'percent'\)/.test(breakEvenHtml),
  '盈亏平衡页阻断时 outMarginRate 应 renderNumber(null, percent)');
['outBreakEvenQty', 'outBreakEvenAmount', 'outMargin'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(breakEvenHtml),
    `盈亏平衡页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const stub = makeTaxPageStub([
    'fixedCost', 'unitPrice', 'unitCost',
    'outBreakEvenQty', 'outBreakEvenAmount', 'outMargin', 'outMarginRate',
    'profitTableBody', 'tipNote'
  ]);
  const inputFixed = stub.els.fixedCost;
  const inputPrice = stub.els.unitPrice;
  const inputCost = stub.els.unitCost;
  inputFixed.value = '100000';
  inputPrice.value = '50';
  inputCost.value = '30';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/break-even-calculator.html' }
  };
  runBizScript(breakEvenHtml, sandbox);
  const calculateFn = stub.getCalculate();
  assert(typeof calculateFn === 'function', '盈亏平衡页业务脚本应绑定实时计算');
  if (!calculateFn) return;
  const els = stub.els;

  // 1. 默认 100000、50、30
  assert(els.outBreakEvenQty.textContent === '5000.00', '盈亏平衡默认保本销量应为 5000.00');
  assert(els.outBreakEvenAmount.textContent === '250000.00', '盈亏平衡默认保本销售额应为 250000.00');
  assert(els.outMargin.textContent === '20.00', '盈亏平衡默认单位边际贡献应为 20.00');
  assert(els.outMarginRate.textContent === '40.00', '盈亏平衡默认边际贡献率应为 40.00');
  const tableHtml = els.profitTableBody.innerHTML || '';
  const tableText = tableHtml.replace(/,/g, '');
  assert((tableHtml.match(/<tr>/g) || []).length === 4, '盈亏平衡默认参考表应包含 4 行数据');
  ['2500', '5000', '7500', '10000'].forEach(function (qtyText) {
    assert(tableText.indexOf(qtyText) > -1, `盈亏平衡默认参考表应包含 ${qtyText} 件相关文本`);
  });

  // 2. 固定成本 0
  inputFixed.value = '0';
  calculateFn();
  assert(els.outBreakEvenQty.textContent === '0.00' && els.outBreakEvenAmount.textContent === '0.00',
    '固定成本为 0 时保本销量与保本销售额应为 0.00');
  assert(els.outMargin.textContent === '20.00' && els.outMarginRate.textContent === '40.00',
    '固定成本为 0 时单位边际贡献与边际贡献率应正常');

  // 3. 售价等于变动成本
  inputFixed.value = '100000';
  inputPrice.value = '50';
  inputCost.value = '50';
  calculateFn();
  assert(els.outBreakEvenQty.textContent === '--' && els.outBreakEvenAmount.textContent === '--',
    '售价等于变动成本时保本销量与销售额应显示 --');
  assert(els.outMargin.textContent === '0.00' && els.outMarginRate.textContent === '0.00',
    '售价等于变动成本时边际贡献与边际贡献率应为 0.00');
  assert((els.profitTableBody.innerHTML || '').indexOf('无法计算保本销量参考表') > -1
    && (els.profitTableBody.innerHTML || '').indexOf('1000') === -1,
    '售价等于变动成本时参考表不应生成 1000 件基准，应显示无法计算提示');

  // 4. 售价低于变动成本
  inputPrice.value = '10';
  inputCost.value = '30';
  calculateFn();
  assert(els.outBreakEvenQty.textContent === '--' && els.outBreakEvenAmount.textContent === '--',
    '售价低于变动成本时保本销量与销售额应显示 --');
  assert(els.outMargin.textContent === '-20.00' && els.outMarginRate.textContent === '-200.00',
    '售价低于变动成本时边际贡献应为 -20.00、边际贡献率 -200.00');
  assert((els.profitTableBody.innerHTML || '').indexOf('无法计算保本销量参考表') > -1,
    '售价低于变动成本时参考表应显示无法计算提示');

  // 5. 输入非法阻断
  const invalidCases = [
    { input: inputFixed, name: '固定成本总额', values: ['', 'abc', '-1'] },
    { input: inputPrice, name: '单品售价', values: ['', 'abc', '-1', '0'] },
    { input: inputCost, name: '单品变动成本', values: ['', 'abc', '-1'] }
  ];
  invalidCases.forEach(function (item) {
    item.values.forEach(function (raw) {
      inputFixed.value = '100000';
      inputPrice.value = '50';
      inputCost.value = '30';
      item.input.value = raw;
      calculateFn();
      assert(els.outBreakEvenQty.textContent === '--' && els.outBreakEvenAmount.textContent === '--'
        && els.outMargin.textContent === '--' && els.outMarginRate.textContent === '--',
        `${item.name} 为 ${JSON.stringify(raw)} 时四个结果应显示 --`);
      assert(item.input.value === raw, `${item.name} 为 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
      assert((els.profitTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
        `${item.name} 为 ${JSON.stringify(raw)} 时参考表应显示修正提示`);
      assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
        `${item.name} 为 ${JSON.stringify(raw)} 时应显示阻断提示`);
    });
  });
  inputFixed.value = '100000';
  inputPrice.value = '50';
  inputCost.value = '0';
  calculateFn();
  assert(els.outBreakEvenQty.textContent !== '--' && els.outMargin.textContent === '50.00',
    '单品变动成本为 0 应合法');
})();

// ---------- NPV 净现值计算器 ----------
const npvHtml = fs.readFileSync(path.join(__dirname, '../tools/npv-calculator.html'), 'utf8');
checkCommonPage('npv-calculator.html', npvHtml);
assert(npvHtml.includes('FV.setFieldWarning'), 'NPV 页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputInvest\.value/,
  /FT\.toNumber\(inputDiscountRate\.value/,
  /FT\.toNumber\(el\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(npvHtml), 'NPV 页仍存在旧静默写法：' + re);
});
assert(npvHtml.includes('Math.pow(1 + rate, year)') && npvHtml.includes('/ factor')
  && npvHtml.includes('var npv = -invest'), 'NPV 页应保留折现与 NPV 计算结构');
assert(npvHtml.includes('当前折现率高于常见参考区间；高折现率会显著压低远期现金流现值，请确认是否符合项目资金成本或风险要求。'),
  'NPV 页缺少折现率超 20 黄色提示文案');
assert(npvHtml.includes('NPV 为 0，说明项目在当前折现率下刚好达到基准收益要求。'),
  'NPV 页缺少 NPV 为 0 的提示文案');
['outNpv', 'outTotalCashflow'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(npvHtml),
    `NPV 页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const ids = ['invest', 'discountRate'];
  for (let i = 1; i <= 10; i++) ids.push('cf' + i);
  ids.push('outNpv', 'outTotalCashflow', 'cashflowTableBody', 'tipNote');
  const stub = makeTaxPageStub(ids);
  const inputInvest = stub.els.invest;
  const inputRate = stub.els.discountRate;
  const cfInputs = [];
  for (let i = 1; i <= 10; i++) cfInputs.push(stub.els['cf' + i]);
  inputInvest.value = '100000';
  inputRate.value = '8';
  cfInputs[0].value = '25000';
  for (let i = 1; i <= 4; i++) cfInputs[i].value = '30000';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/npv-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(npvHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', 'NPV 页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认场景
    assert(els.outNpv.textContent === '15151.67', 'NPV 默认场景结果应为 15151.67');
    assert(els.outTotalCashflow.textContent === '145000.00', 'NPV 默认场景累计现金流总额应为 145000.00');
    const defaultTable = els.cashflowTableBody.innerHTML || '';
    assert((defaultTable.match(/<tr>/g) || []).length === 11, 'NPV 默认明细表应包含 10 个年份行与 1 个合计行');
    assert((defaultTable.match(/<td>第 \d+ 年<\/td>/g) || []).length === 10, 'NPV 默认明细表应包含 10 个年份行');
    const defaultTableText = defaultTable.replace(/,/g, '');
    assert(defaultTableText.indexOf('1.0800') > -1 && defaultTableText.indexOf('23148.15') > -1,
      'NPV 默认第 1 年折现系数应为 1.0800、折现值应为 23148.15');
    assert(defaultTableText.indexOf('合计（NPV）') > -1 && defaultTableText.indexOf('15151.67') > -1,
      'NPV 默认合计行应显示 NPV 15151.67');
    assert(els.tipNote.textContent.indexOf('NPV 为正') > -1, 'NPV 为正时应保留可行性提示');

    // 2. 负现金流合法且 NPV 恰好为 0
    inputInvest.value = '1000';
    inputRate.value = '0';
    cfInputs.forEach(function (el) { el.value = ''; });
    cfInputs[0].value = '-500';
    cfInputs[1].value = '1500';
    calculateFn();
    assert(els.outNpv.textContent === '0.00', 'NPV 负现金流场景 NPV 应为 0.00');
    assert(els.outTotalCashflow.textContent === '1000.00', 'NPV 负现金流场景累计现金流总额应为 1000.00');
    const zeroTable = els.cashflowTableBody.innerHTML || '';
    assert(zeroTable.indexOf('is-negative') > -1 && zeroTable.indexOf('-500.00') > -1,
      'NPV 负现金流与负折现值应显示负数样式');
    assert(els.tipNote.textContent.indexOf('刚好达到基准收益要求') > -1
      && els.tipNote.textContent.indexOf('NPV 为负') === -1,
      'NPV 为 0 时应提示刚好达到基准收益要求，不应落入 NPV 为负分支');

    // 3. 年度现金流留空
    assert(cfInputs[5].value === '', '年度现金流留空时输入框应保持空字符串');
    assert(zeroTable.indexOf('<td>第 6 年</td><td>0.00</td>') > -1,
      '年度现金流留空应按 0 参与计算并显示 0.00');

    // 4. 初始投资非法
    const resetBaseline = function () {
      inputInvest.value = '1000';
      inputRate.value = '8';
      cfInputs.forEach(function (el) { el.value = ''; });
      cfInputs[0].value = '1500';
    };
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      resetBaseline();
      inputInvest.value = raw;
      calculateFn();
      assert(els.outNpv.textContent === '--' && els.outTotalCashflow.textContent === '--',
        `初始投资 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert((els.cashflowTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
        `初始投资 ${JSON.stringify(raw)} 时明细表应显示修正提示`);
      assert(inputInvest.value === raw, `初始投资 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });

    // 5. 折现率非法与合法边界
    ['', 'abc', '-100', '-101', '101'].forEach(function (raw) {
      resetBaseline();
      inputRate.value = raw;
      calculateFn();
      assert(els.outNpv.textContent === '--' && els.outTotalCashflow.textContent === '--',
        `折现率 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert(inputRate.value === raw, `折现率 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });
    ['-99.99', '0', '8', '100'].forEach(function (raw) {
      resetBaseline();
      inputRate.value = raw;
      calculateFn();
      assert(els.outNpv.textContent !== '--' && els.outTotalCashflow.textContent !== '--',
        `折现率 ${raw} 应合法`);
    });
    resetBaseline();
    inputRate.value = '21';
    calculateFn();
    assert(els.outNpv.textContent !== '--', '折现率 21% 不应阻断计算');
    const rateWarn = stub.documentStub.getElementById('discountRate-warning');
    assert(rateWarn && rateWarn.hidden === false
      && rateWarn.textContent.indexOf('当前折现率高于常见参考区间') > -1,
      '折现率 21% 应出现黄色警告节点');
    inputRate.value = '20';
    calculateFn();
    assert(!rateWarn || rateWarn.hidden === true, '折现率恢复到 20% 后应清除黄色警告');

    // 6. 任一年现金流非法与负数合法
    resetBaseline();
    cfInputs[2].value = 'abc';
    calculateFn();
    assert(els.outNpv.textContent === '--' && els.outTotalCashflow.textContent === '--',
      '第 3 年现金流为 abc 时应阻断并显示 --');
    const cf3Error = stub.documentStub.getElementById('cf3-error');
    assert(cf3Error && cf3Error.textContent.indexOf('第 3 年现金流') > -1,
      '第 3 年现金流非法时应在该字段显示错误');
    assert(cfInputs[2].value === 'abc', '第 3 年现金流非法时输入框原值不应被改写');

    resetBaseline();
    inputRate.value = '0';
    cfInputs[0].value = '-1000';
    cfInputs[1].value = '';
    calculateFn();
    assert(cfInputs[0].value === '-1000', '负现金流输入不得被改写为 0');
    assert(els.outTotalCashflow.textContent === '-1000.00', '负现金流应保留参与累计现金流计算');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- IRR 内部收益率计算器 ----------
const irrHtml = fs.readFileSync(path.join(__dirname, '../tools/irr-calculator.html'), 'utf8');
checkCommonPage('irr-calculator.html', irrHtml);
[
  /FT\.toNumber\(inputInvest\.value/,
  /FT\.toNumber\(inputCashflow\.value/,
  /FT\.toNumber\(inputYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /Math\.min\(\s*10\s*,\s*Math\.max\(\s*0\s*,\s*Math\.round/
].forEach(function (re) {
  assert(!re.test(irrHtml), 'IRR 页仍存在旧静默写法：' + re);
});
assert(irrHtml.includes('function calcNPV(') && irrHtml.includes('Math.pow(1 + rate, t)')
  && irrHtml.includes('for (var i = 0; i < 200; i++)'), 'IRR 页应保留 calcNPV、折现与二分迭代结构');
assert(irrHtml.includes('当前现金流组合在支持的收益率范围内未求得 IRR，通常是累计回款不足以覆盖初始投资；静态回本年限仅供参考。'),
  'IRR 页缺少未求得 IRR 提示文案');
assert(irrHtml.includes('var low = -0.9999'), 'IRR 页二分搜索下限应恢复为 -0.9999');
assert(!/var low = 0;/.test(irrHtml), 'IRR 页不应再以 0 作为二分搜索下限');
assert(irrHtml.includes('当前现金流组合的 IRR 为负（'), 'IRR 页缺少负 IRR 且回本年限超过项目年限的提示文案');
assert(irrHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  'IRR 页缺少结果超范围提示文案');
assert(/FT\.renderNumber\(outIrr, null, 'percent'\)/.test(irrHtml),
  'IRR 页阻断时 outIrr 应 renderNumber(null, percent)');
assert(/FT\.renderNumber\(outPayback, null, 'money'\)/.test(irrHtml),
  'IRR 页阻断时 outPayback 应 renderNumber(null, money)');

(function () {
  const stub = makeTaxPageStub(['invest', 'cashflow', 'years', 'outIrr', 'outPayback', 'cashflowTableBody', 'tipNote']);
  const inputInvest = stub.els.invest;
  const inputCashflow = stub.els.cashflow;
  const inputYears = stub.els.years;
  inputInvest.value = '100000';
  inputCashflow.value = '25000';
  inputYears.value = '5';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/irr-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(irrHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', 'IRR 页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;

    // 1. 默认场景
    assert(els.outIrr.textContent === '7.93', 'IRR 默认场景内部收益率应为 7.93');
    assert(els.outPayback.textContent === '4.00', 'IRR 默认场景静态回本年限应为 4.00');
    const defaultTable = els.cashflowTableBody.innerHTML || '';
    assert((defaultTable.match(/<tr>/g) || []).length === 7, 'IRR 默认明细表应包含第 0 期、第 1–5 年与合计行共 7 个 tr');
    assert(defaultTable.indexOf('第 0 年（初始投入）') > -1 && defaultTable.indexOf('合计') > -1,
      'IRR 默认明细表应包含第 0 期与合计行');
    assert(/-?0\.00/.test(defaultTable), 'IRR 默认明细表合计 NPV 应接近 0.00');

    // 2. IRR 恰好为 0
    inputCashflow.value = '20000';
    calculateFn();
    assert(els.outIrr.textContent === '0.00', '现金流 20000 时 IRR 应显示 0.00');
    assert(els.outPayback.textContent === '5.00', '现金流 20000 时静态回本年限应为 5.00');

    // 3. 现金流不足：负 IRR 仍可求得
    inputCashflow.value = '10000';
    calculateFn();
    assert(els.outIrr.textContent === '-19.40', '现金流 10000、5 年时 IRR 应为 -19.40');
    assert(els.outPayback.textContent === '10.00', '现金流 10000、5 年时静态回本年限仍应为 10.00');
    const negativeIrrTable = els.cashflowTableBody.innerHTML || '';
    assert((negativeIrrTable.match(/<tr>/g) || []).length === 7, '负 IRR 时明细表仍应展示第 0–5 期与合计行');
    assert(els.tipNote.textContent.indexOf('IRR 为负') > -1
      && els.tipNote.textContent.indexOf('超过项目年限') > -1,
      '负 IRR 且回本年限超过项目年限时 tipNote 应包含“IRR 为负”与“超过项目年限”');
    assert(els.tipNote.textContent.indexOf('未求得 IRR') === -1,
      '负 IRR 正常求解时 tipNote 不应包含“未求得 IRR”');
    ['invest', 'cashflow', 'years'].forEach(function (id) {
      const errNode = stub.documentStub.getElementById(id + '-error');
      assert(!errNode || errNode.textContent === '', `负 IRR 场景 ${id} 不应显示字段错误`);
    });

    // 4. 输入非法阻断
    const baseline = function () {
      inputInvest.value = '100000';
      inputCashflow.value = '25000';
      inputYears.value = '5';
    };
    const invalidCases = [
      { input: inputInvest, name: '初始投资金额', values: ['', 'abc', '-1', '0'] },
      { input: inputCashflow, name: '每年现金流回款', values: ['', 'abc', '-1', '0'] },
      { input: inputYears, name: '项目年限', values: ['', 'abc', '-1', '0', '1.5', '11'] }
    ];
    invalidCases.forEach(function (item) {
      item.values.forEach(function (raw) {
        baseline();
        item.input.value = raw;
        calculateFn();
        assert(els.outIrr.textContent === '--' && els.outPayback.textContent === '--',
          `${item.name} 为 ${JSON.stringify(raw)} 时两个结果应显示 --`);
        assert((els.cashflowTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
          `${item.name} 为 ${JSON.stringify(raw)} 时明细表应显示修正提示`);
        assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
          `${item.name} 为 ${JSON.stringify(raw)} 时应显示阻断提示`);
        assert(item.input.value === raw, `${item.name} 为 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
      });
    });
    ['1', '5', '10'].forEach(function (raw) {
      baseline();
      inputYears.value = raw;
      calculateFn();
      assert(els.outPayback.textContent !== '--'
        && (els.cashflowTableBody.innerHTML || '').indexOf('请先修正标红输入项。') === -1,
        `项目年限 ${raw} 应通过校验`);
    });
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 静态投资回收期测算器 ----------
const paybackHtml = fs.readFileSync(path.join(__dirname, '../tools/payback-period-calculator.html'), 'utf8');
checkCommonPage('payback-period-calculator.html', paybackHtml);
[
  /FT\.toNumber\(inputInvest\.value/,
  /FT\.toNumber\(el\.value, 0\)/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(paybackHtml), '回收期页仍存在旧静默写法：' + re);
});
assert(paybackHtml.includes('var cumulative = [-invest]')
  && paybackHtml.includes('prev < 0 && current >= 0')
  && paybackHtml.includes('Math.abs(prev) / cf'), '回收期页应保留累计、首次转正判断与回收期公式');
['outPayback', 'outFinalCumulative'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(paybackHtml),
    `回收期页 ${id} 阻断时应 renderNumber(null, 'money')`);
});

(function () {
  const ids = ['invest'];
  for (let i = 1; i <= 10; i++) ids.push('cf' + i);
  ids.push('outPayback', 'outFinalCumulative', 'cashflowTableBody', 'tipNote');
  const stub = makeTaxPageStub(ids);
  const inputInvest = stub.els.invest;
  const cfInputs = [];
  for (let i = 1; i <= 10; i++) cfInputs.push(stub.els['cf' + i]);
  inputInvest.value = '100000';
  cfInputs[0].value = '30000';
  cfInputs[1].value = '30000';
  cfInputs[2].value = '25000';
  cfInputs[3].value = '25000';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/payback-period-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(paybackHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '回收期页业务脚本应绑定实时计算');
    if (!calculateFn) return;
    const els = stub.els;
    const resetCfs = function () {
      cfInputs.forEach(function (el) { el.value = ''; });
    };

    // 1. 默认场景
    assert(els.outPayback.textContent === '3.60', '回收期默认场景回收期应为 3.60');
    assert(els.outFinalCumulative.textContent === '10000.00', '回收期默认场景期末累计净现金流应为 10000.00');
    const defaultTable = els.cashflowTableBody.innerHTML || '';
    const defaultText = defaultTable.replace(/,/g, '');
    assert((defaultTable.match(/<tr>/g) || []).length === 11, '回收期默认明细表应包含第 0 年与第 1–10 年共 11 行');
    assert(defaultText.indexOf('第 0 年（初始投入）') > -1, '回收期默认明细表应包含第 0 年');
    assert(defaultText.indexOf('第 3 年') > -1 && defaultText.indexOf('-15000.00') > -1,
      '回收期默认第 3 年累计应为 -15000.00');
    assert(defaultText.indexOf('第 4 年') > -1 && defaultText.indexOf('10000.00') > -1,
      '回收期默认第 4 年累计应为 10000.00');

    // 2. 累计恰好为 0 算回本
    inputInvest.value = '100000';
    resetCfs();
    cfInputs[0].value = '50000';
    cfInputs[1].value = '50000';
    calculateFn();
    assert(els.outPayback.textContent === '2.00', '累计恰好为 0 时回收期应为 2.00');
    assert(els.outFinalCumulative.textContent === '0.00', '累计恰好为 0 时期末累计应为 0.00');

    // 3. 负现金流与回本后波动
    inputInvest.value = '100';
    resetCfs();
    cfInputs[0].value = '150';
    cfInputs[1].value = '-200';
    cfInputs[2].value = '200';
    calculateFn();
    assert(els.outPayback.textContent === '0.67', '首次回本仍应为第 1 年，回收期 0.67');
    assert(els.outFinalCumulative.textContent === '50.00', '负现金流波动后期末累计应为 50.00');
    const negText = (els.cashflowTableBody.innerHTML || '').replace(/,/g, '');
    assert(negText.indexOf('is-negative') > -1 && negText.indexOf('-200.00') > -1
      && negText.indexOf('-150.00') > -1, '负当年现金流与负累计应显示负数样式');

    // 4. 10 年内未回本
    inputInvest.value = '100000';
    resetCfs();
    for (let i = 0; i < 9; i++) cfInputs[i].value = '10000';
    calculateFn();
    assert(els.outPayback.textContent === '--', '10 年内未回本时回收期应显示 --');
    assert(els.outFinalCumulative.textContent === '-10000.00', '10 年内未回本时期末累计应为 -10000.00');
    assert(((els.cashflowTableBody.innerHTML || '').match(/<tr>/g) || []).length === 11,
      '10 年内未回本时明细表仍应包含 11 行');
    assert(els.tipNote.textContent.indexOf('10 年测算期内未转正') > -1,
      '10 年内未回本时 tipNote 应包含“10 年测算期内未转正”');
    ['invest', 'cf1', 'cf10'].forEach(function (id) {
      const errNode = stub.documentStub.getElementById(id + '-error');
      assert(!errNode || errNode.textContent === '', `10 年内未回本时 ${id} 不应显示字段错误`);
    });

    // 5. 非法与合法输入
    const baseline = function () {
      inputInvest.value = '100000';
      resetCfs();
      cfInputs[0].value = '30000';
      cfInputs[1].value = '30000';
      cfInputs[2].value = '25000';
      cfInputs[3].value = '25000';
    };
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      baseline();
      inputInvest.value = raw;
      calculateFn();
      assert(els.outPayback.textContent === '--' && els.outFinalCumulative.textContent === '--',
        `初始投资 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert((els.cashflowTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
        `初始投资 ${JSON.stringify(raw)} 时明细表应显示修正提示`);
      assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
        `初始投资 ${JSON.stringify(raw)} 时应显示阻断提示`);
      assert(inputInvest.value === raw, `初始投资 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
    });

    baseline();
    cfInputs[3].value = 'abc';
    calculateFn();
    assert(els.outPayback.textContent === '--' && els.outFinalCumulative.textContent === '--',
      '年度现金流为 abc 时应阻断并显示 --');
    const cf4Error = stub.documentStub.getElementById('cf4-error');
    assert(cf4Error && cf4Error.textContent.indexOf('第 4 年净现金流') > -1,
      '第 4 年现金流为 abc 时应在该年字段显示错误');
    assert(cfInputs[3].value === 'abc', '第 4 年现金流为 abc 时输入框原值不应被改写');

    inputInvest.value = '100';
    resetCfs();
    cfInputs[0].value = '150';
    cfInputs[1].value = '-200';
    cfInputs[2].value = '0';
    calculateFn();
    assert(els.outPayback.textContent !== '--'
      && (els.cashflowTableBody.innerHTML || '').indexOf('请先修正标红输入项。') === -1,
      '现金流留空、0 与负数应合法');
    assert(cfInputs[3].value === '', '现金流留空时输入框应保持空字符串');
    assert(cfInputs[1].value === '-200', '负现金流输入框原值不应被改写');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 货币时间价值计算器 ----------
const tvmHtml = fs.readFileSync(path.join(__dirname, '../tools/time-value-money.html'), 'utf8');
checkCommonPage('time-value-money.html', tvmHtml);
assert(tvmHtml.includes('FV.setFieldWarning'), '货币时间价值页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputPrincipal\.value/,
  /FT\.toNumber\(inputFutureValue\.value/,
  /FT\.toNumber\(inputFvRate\.value/,
  /FT\.toNumber\(inputPvRate\.value/,
  /FT\.toNumber\(inputFvYears\.value/,
  /FT\.toNumber\(inputPvYears\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/,
  /Math\.min\(\s*50\s*,\s*Math\.round/
].forEach(function (re) {
  assert(!re.test(tvmHtml), '货币时间价值页仍存在旧静默写法：' + re);
});
assert(tvmHtml.includes('base * Math.pow(1 + rate, years)')
  && tvmHtml.includes('base / Math.pow(1 + rate, years)'), '货币时间价值页应保留终值与现值公式');
assert(tvmHtml.includes('当前利率高于常见保守假设区间；测算结果仅为理论复利结果，不代表收益承诺。'),
  '货币时间价值页缺少利率超 20% 黄色提示文案');
assert(tvmHtml.includes('折现差额（未来金额−现值）'), 'PV 模式第二结果标题应改为中性折现差额表述');

(function () {
  const ids = [
    'mode', 'fvInputs', 'pvInputs',
    'principal', 'fvRate', 'fvYears', 'futureValue', 'pvRate', 'pvYears',
    'labelMain', 'labelSecond', 'labelBase', 'labelRatio',
    'outMain', 'outSecond', 'outBase', 'outRatio',
    'detailHead', 'detailBody', 'tipNote'
  ];
  const stub = makeTaxPageStub(ids);
  const els = stub.els;
  els.mode.value = 'fv';
  els.principal.value = '100000';
  els.fvRate.value = '5';
  els.fvYears.value = '10';
  els.futureValue.value = '200000';
  els.pvRate.value = '5';
  els.pvYears.value = '10';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/time-value-money.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(tvmHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '货币时间价值页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const resetFv = function () {
      els.principal.value = '100000';
      els.fvRate.value = '5';
      els.fvYears.value = '10';
    };
    const resetPv = function () {
      els.futureValue.value = '200000';
      els.pvRate.value = '5';
      els.pvYears.value = '10';
    };
    const countTh = function (html) { return (html.match(/<th>/g) || []).length; };
    const countTr = function (html) { return (html.match(/<tr>/g) || []).length; };

    // 1. FV 默认场景
    assert(els.outMain.textContent === '162889.46', 'FV 默认终值应为 162889.46');
    assert(els.outSecond.textContent === '62889.46', 'FV 默认累计利息应为 62889.46');
    assert(els.outBase.textContent === '100000.00', 'FV 默认投入本金应为 100000.00');
    assert(els.outRatio.textContent === '62.89', 'FV 默认累计收益率应为 62.89');
    assert(countTr(els.detailBody.innerHTML || '') === 10, 'FV 默认明细表应包含 10 行');
    assert(countTh(els.detailHead.innerHTML || '') === 4, 'FV 默认明细表头应为 4 列');

    // 2. PV 模式
    els.mode.value = 'pv';
    calculateFn();
    assert(els.outMain.textContent === '122782.65', 'PV 模式现值应为 122782.65');
    assert(els.outSecond.textContent === '77217.35', 'PV 模式折现差额应为 77217.35');
    assert(els.outBase.textContent === '200000.00', 'PV 模式基准金额应为 200000.00');
    assert(els.outRatio.textContent === '61.39', 'PV 模式现值占比应为 61.39');
    assert(countTr(els.detailBody.innerHTML || '') === 10, 'PV 明细表应包含 10 行');
    assert(countTh(els.detailHead.innerHTML || '') === 3, 'PV 明细表头应为 3 列');

    // 3. FV 负利率
    els.mode.value = 'fv';
    resetFv();
    els.fvRate.value = '-5';
    calculateFn();
    assert(els.outMain.textContent === '59873.69', 'FV 负利率终值应为 59873.69');
    assert(els.outSecond.textContent === '-40126.31', 'FV 负利率累计利息应为 -40126.31');
    assert(els.outRatio.textContent === '-40.13', 'FV 负利率累计收益率应为 -40.13');
    assert((els.detailBody.innerHTML || '').indexOf('is-negative') > -1, 'FV 负利率明细应出现负数样式');

    // 4. PV 负利率
    els.mode.value = 'pv';
    resetPv();
    els.pvRate.value = '-5';
    calculateFn();
    assert(els.outMain.textContent === '334036.51', 'PV 负利率现值应为 334036.51');
    assert(els.outSecond.textContent === '-134036.51', 'PV 负利率折现差额应为 -134036.51');
    assert(els.outRatio.textContent === '167.02', 'PV 负利率现值占比应为 167.02');

    // 5. FV 字段校验
    els.mode.value = 'fv';
    const fvInvalid = [
      { input: els.principal, name: '初始本金', values: ['', 'abc', '-1', '0'] },
      { input: els.fvRate, name: '年化利率', values: ['', 'abc', '-100', '101'] },
      { input: els.fvYears, name: '投资年限', values: ['', 'abc', '-1', '0', '1.5', '51'] }
    ];
    fvInvalid.forEach(function (item) {
      item.values.forEach(function (raw) {
        resetFv();
        item.input.value = raw;
        calculateFn();
        assert(els.outMain.textContent === '--' && els.outSecond.textContent === '--'
          && els.outBase.textContent === '--' && els.outRatio.textContent === '--',
          `FV ${item.name} 为 ${JSON.stringify(raw)} 时四个结果应显示 --`);
        assert(/colspan="4">请先修正标红输入项。/.test(els.detailBody.innerHTML || ''),
          `FV ${item.name} 为 ${JSON.stringify(raw)} 时明细表应显示 4 列修正提示`);
        assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
          `FV ${item.name} 为 ${JSON.stringify(raw)} 时应显示阻断提示`);
        assert(item.input.value === raw, `FV ${item.name} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
    });
    ['-99.99', '0', '100'].forEach(function (raw) {
      resetFv();
      els.fvRate.value = raw;
      calculateFn();
      assert(els.outMain.textContent !== '--', `FV 利率 ${raw} 应合法`);
    });
    ['1', '10', '50'].forEach(function (raw) {
      resetFv();
      els.fvYears.value = raw;
      calculateFn();
      assert(els.outMain.textContent !== '--', `FV 年限 ${raw} 应合法`);
    });

    // 6. PV 字段校验与 21% 黄色警告
    els.mode.value = 'pv';
    const pvInvalid = [
      { input: els.futureValue, name: '未来目标金额', values: ['', 'abc', '-1', '0'] },
      { input: els.pvRate, name: '年化折现率', values: ['', 'abc', '-100', '101'] },
      { input: els.pvYears, name: '折现年限', values: ['', 'abc', '-1', '0', '1.5', '51'] }
    ];
    pvInvalid.forEach(function (item) {
      item.values.forEach(function (raw) {
        resetPv();
        item.input.value = raw;
        calculateFn();
        assert(els.outMain.textContent === '--' && els.outSecond.textContent === '--'
          && els.outBase.textContent === '--' && els.outRatio.textContent === '--',
          `PV ${item.name} 为 ${JSON.stringify(raw)} 时四个结果应显示 --`);
        assert(/colspan="3">请先修正标红输入项。/.test(els.detailBody.innerHTML || ''),
          `PV ${item.name} 为 ${JSON.stringify(raw)} 时明细表应显示 3 列修正提示`);
        assert(item.input.value === raw, `PV ${item.name} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
    });
    ['-99.99', '0', '100'].forEach(function (raw) {
      resetPv();
      els.pvRate.value = raw;
      calculateFn();
      assert(els.outMain.textContent !== '--', `PV 折现率 ${raw} 应合法`);
    });
    ['1', '10', '50'].forEach(function (raw) {
      resetPv();
      els.pvYears.value = raw;
      calculateFn();
      assert(els.outMain.textContent !== '--', `PV 年限 ${raw} 应合法`);
    });
    resetPv();
    els.pvRate.value = '21';
    calculateFn();
    assert(els.outMain.textContent !== '--', 'PV 折现率 21% 不应阻断计算');
    const pvWarn = stub.documentStub.getElementById('pvRate-warning');
    assert(pvWarn && pvWarn.hidden === false
      && pvWarn.textContent.indexOf('当前利率高于常见保守假设区间') > -1,
      'PV 折现率 21% 应出现黄色警告节点');
    els.pvRate.value = '20';
    calculateFn();
    assert(!pvWarn || pvWarn.hidden === true, 'PV 折现率恢复到 20% 后应清除黄色警告');

    // 7. 模式隔离
    els.mode.value = 'fv';
    resetFv();
    els.futureValue.value = 'abc';
    calculateFn();
    assert(els.outMain.textContent === '162889.46', 'FV 模式不应被隐藏的 futureValue 非法值阻断');
    let fvErr = stub.documentStub.getElementById('futureValue-error');
    assert(!fvErr || fvErr.textContent === '', 'FV 模式下隐藏字段不应保留错误');

    els.mode.value = 'pv';
    calculateFn();
    assert(els.outMain.textContent === '--', '切换到 PV 后 futureValue 非法应阻断并显示 --');
    fvErr = stub.documentStub.getElementById('futureValue-error');
    assert(fvErr && fvErr.textContent.length > 0, '切换到 PV 后 futureValue 应显示字段错误');

    els.mode.value = 'fv';
    calculateFn();
    assert(els.outMain.textContent === '162889.46', '再切回 FV 后结果应恢复正常');
    assert(!fvErr || fvErr.textContent === '', '再切回 FV 后 PV 字段错误节点应清除');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 股权稀释简易测算器 ----------
const equityHtml = fs.readFileSync(path.join(__dirname, '../tools/equity-dilution-calculator.html'), 'utf8');
checkCommonPage('equity-dilution-calculator.html', equityHtml);
[
  /FT\.toNumber\(inputFounderShares\.value/,
  /FT\.toNumber\(inputTotalShares\.value/,
  /FT\.toNumber\(inputPreValuation\.value/,
  /FT\.toNumber\(inputFunding\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(equityHtml), '股权稀释页仍存在旧静默写法：' + re);
});
assert(equityHtml.includes('preValuation / totalShares')
  && equityHtml.includes('funding / pricePerShare')
  && equityHtml.includes('totalShares + newShares')
  && equityHtml.includes('founderShares / totalShares * 100')
  && equityHtml.includes('founderShares / postShares * 100')
  && equityHtml.includes('preFounderRatio - postFounderRatio')
  && equityHtml.includes('newShares / postShares * 100'), '股权稀释页应保留核心计算公式');
assert(equityHtml.includes('创始人持股数量不能大于公司当前总股本，请核对持股数或总股本。'),
  '股权稀释页缺少跨字段校验错误文案');
assert(equityHtml.includes('融资金额为 0 时不产生新增股份，创始人持股比例不变。'),
  '股权稀释页缺少 funding 为 0 的提示文案');
assert(equityHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '股权稀释页缺少结果超范围提示文案');

(function () {
  const stub = makeTaxPageStub([
    'founderShares', 'totalShares', 'preValuation', 'funding',
    'outPostShares', 'outFounderRatio', 'outDilution', 'outInvestorRatio',
    'outPreFounderRatio', 'outPricePerShare', 'outNewShares', 'outPostValuation', 'tipNote'
  ]);
  const els = stub.els;
  els.founderShares.value = '6000000';
  els.totalShares.value = '10000000';
  els.preValuation.value = '50000000';
  els.funding.value = '10000000';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/equity-dilution-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(equityHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '股权稀释页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const reset = function () {
      els.founderShares.value = '6000000';
      els.totalShares.value = '10000000';
      els.preValuation.value = '50000000';
      els.funding.value = '10000000';
    };
    const allBlocked = function () {
      return els.outPostShares.textContent === '--'
        && els.outFounderRatio.textContent === '--'
        && els.outDilution.textContent === '--'
        && els.outInvestorRatio.textContent === '--'
        && els.outPreFounderRatio.textContent === '--'
        && els.outPricePerShare.textContent === '--'
        && els.outNewShares.textContent === '--'
        && els.outPostValuation.textContent === '--';
    };

    // 1. 默认场景
    assert(els.outPostShares.textContent === '12000000.00', '股权稀释默认融资后总股本应为 12000000.00');
    assert(els.outFounderRatio.textContent === '50.00', '股权稀释默认创始人融资后比例应为 50.00');
    assert(els.outDilution.textContent === '10.00', '股权稀释默认稀释幅度应为 10.00');
    assert(els.outInvestorRatio.textContent === '16.67', '股权稀释默认新投资者比例应为 16.67');
    assert(els.outPreFounderRatio.textContent === '60.00%', '股权稀释默认融资前创始人比例应为 60.00%');
    assert(els.outPricePerShare.textContent === '5.00 元', '股权稀释默认每股价格应为 5.00 元');
    assert(els.outNewShares.textContent.replace(/,/g, '') === '2000000.00 股',
      '股权稀释默认新增股份应为 2000000.00 股');
    assert(els.outPostValuation.textContent.replace(/,/g, '') === '60000000.00 元',
      '股权稀释默认融资后估值应为 60000000.00 元');

    // 2. funding = 0
    reset();
    els.funding.value = '0';
    calculateFn();
    assert(els.outNewShares.textContent === '0.00 股', 'funding 为 0 时新增股份应为 0.00');
    assert(els.outPostShares.textContent === '10000000.00', 'funding 为 0 时融资后总股本等于当前总股本');
    assert(els.outFounderRatio.textContent === '60.00', 'funding 为 0 时创始人比例应为 60.00');
    assert(els.outDilution.textContent === '0.00', 'funding 为 0 时稀释幅度应为 0.00');
    assert(els.outInvestorRatio.textContent === '0.00', 'funding 为 0 时新投资者比例应为 0.00');
    assert(els.outPostValuation.textContent.replace(/,/g, '') === '50000000.00 元',
      'funding 为 0 时融资后估值应等于融资前估值');
    assert(els.tipNote.textContent.indexOf('不产生新增股份') > -1,
      'funding 为 0 时 tipNote 应说明不产生新增股份');

    // 3. 创始人持股等于总股本
    reset();
    els.founderShares.value = '10000000';
    els.totalShares.value = '10000000';
    els.funding.value = '10000000';
    calculateFn();
    assert(els.outPreFounderRatio.textContent === '100.00%', '创始人持股等于总股本时融资前比例应为 100.00%');
    assert(els.outFounderRatio.textContent === '83.33', '创始人持股等于总股本时融资后比例应为 83.33');
    assert(els.outDilution.textContent === '16.67', '创始人持股等于总股本时稀释幅度应为 16.67');
    assert(els.outInvestorRatio.textContent === '16.67', '创始人持股等于总股本时新投资者比例应为 16.67');

    // 4. 创始人持股大于总股本
    reset();
    els.founderShares.value = '10000001';
    calculateFn();
    assert(allBlocked(), '创始人持股大于总股本时八个结果位置应全部显示 --');
    let founderErr = stub.documentStub.getElementById('founderShares-error');
    assert(founderErr && founderErr.textContent.indexOf('不能大于公司当前总股本') > -1,
      '创始人持股大于总股本时 founderShares 应显示跨字段错误');
    assert(els.founderShares.value === '10000001', '跨字段阻断时输入框原值不应被改写');
    assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
      '跨字段阻断时应显示阻断提示');
    els.founderShares.value = '6000000';
    calculateFn();
    assert(els.outPostShares.textContent === '12000000.00', '改回合法值后结果应恢复');
    assert(!founderErr || founderErr.textContent === '', '改回合法值后跨字段错误应清除');

    // 5. 字段非法阻断
    const invalidCases = [
      { input: els.founderShares, name: '创始人初始持股数量', values: ['', 'abc', '-1', '0'] },
      { input: els.totalShares, name: '公司当前总股本', values: ['', 'abc', '-1', '0'] },
      { input: els.preValuation, name: '融资前估值', values: ['', 'abc', '-1', '0'] },
      { input: els.funding, name: '新增融资金额', values: ['', 'abc', '-1'] }
    ];
    invalidCases.forEach(function (item) {
      item.values.forEach(function (raw) {
        reset();
        item.input.value = raw;
        calculateFn();
        assert(allBlocked(), `${item.name} 为 ${JSON.stringify(raw)} 时八个结果位置应全部显示 --`);
        assert(els.tipNote.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
          `${item.name} 为 ${JSON.stringify(raw)} 时应显示阻断提示`);
        assert(item.input.value === raw, `${item.name} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
    });
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 可转债转股价值计算器 ----------
const cbValueHtml = fs.readFileSync(path.join(__dirname, '../tools/convertible-bond-value.html'), 'utf8');
checkCommonPage('convertible-bond-value.html', cbValueHtml);
[
  /FT\.toNumber\(inputFaceValue\.value/,
  /FT\.toNumber\(inputConvertPrice\.value/,
  /FT\.toNumber\(inputStockPrice\.value/,
  /FT\.toNumber\(inputBondPrice\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(cbValueHtml), '可转债转股价值页仍存在旧静默写法：' + re);
});
assert(cbValueHtml.includes('faceValue / convertPrice * stockPrice')
  && cbValueHtml.includes('(bondPrice / convertValue - 1) * 100'), '可转债转股价值页应保留转股价值与溢价率公式');
assert(cbValueHtml.includes('FT.renderNumber(outConvertValue, convertValue, \'money\')')
  && cbValueHtml.includes('FT.renderNumber(outPremiumRate, premiumRate, \'percent\')'),
  '可转债转股价值页应使用 renderNumber 渲染结果以支持负数样式');
assert(/FT\.renderNumber\(outConvertValue, null, 'money'\)/.test(cbValueHtml)
  && /FT\.renderNumber\(outPremiumRate, null, 'percent'\)/.test(cbValueHtml),
  '可转债转股价值页阻断时两个结果应 renderNumber(null, ...)');
assert(cbValueHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '可转债转股价值页缺少结果超范围提示文案');

(function () {
  const stub = makeTaxPageStub([
    'faceValue', 'convertPrice', 'stockPrice', 'bondPrice',
    'outConvertValue', 'outPremiumRate', 'tipWarn'
  ]);
  const els = stub.els;
  els.faceValue.value = '100';
  els.convertPrice.value = '20';
  els.stockPrice.value = '22';
  els.bondPrice.value = '115';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/convertible-bond-value.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(cbValueHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '可转债转股价值页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    // 1. 默认场景
    assert(els.outConvertValue.textContent === '110.00', '可转债默认转股价值应为 110.00');
    assert(els.outPremiumRate.textContent === '4.55', '可转债默认转股溢价率应为 4.55');

    // 2. 负溢价率
    els.bondPrice.value = '100';
    calculateFn();
    assert(els.outConvertValue.textContent === '110.00', '负溢价率时转股价值仍应为 110.00');
    assert(els.outPremiumRate.textContent === '-9.09', '转债市价 100 时溢价率应为 -9.09（负号/负数样式）');

    // 3. 四字段非法阻断
    const reset = function () {
      els.faceValue.value = '100';
      els.convertPrice.value = '20';
      els.stockPrice.value = '22';
      els.bondPrice.value = '115';
    };
    const invalidCases = [
      { input: els.faceValue, name: '可转债面值' },
      { input: els.convertPrice, name: '转股价' },
      { input: els.stockPrice, name: '正股当前价格' },
      { input: els.bondPrice, name: '可转债当前市场价' }
    ];
    invalidCases.forEach(function (item) {
      ['', 'abc', '-1', '0'].forEach(function (raw) {
        reset();
        item.input.value = raw;
        calculateFn();
        assert(els.outConvertValue.textContent === '--' && els.outPremiumRate.textContent === '--',
          `${item.name} 为 ${JSON.stringify(raw)} 时两个结果应显示 --`);
        assert(els.tipWarn.hidden === true,
          `${item.name} 为 ${JSON.stringify(raw)} 时应隐藏旧汇总提示`);
        const errNode = stub.documentStub.getElementById(item.input.id + '-error');
        assert(errNode && errNode.textContent.length > 0,
          `${item.name} 为 ${JSON.stringify(raw)} 时对应字段应显示错误`);
        assert(item.input.value === raw,
          `${item.name} 为 ${JSON.stringify(raw)} 时输入框原值不应被改写`);
      });
    });
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 可转债到期保本收益计算器 ----------
const cbYieldHtml = fs.readFileSync(path.join(__dirname, '../tools/convertible-bond-yield.html'), 'utf8');
checkCommonPage('convertible-bond-yield.html', cbYieldHtml);
[
  /FT\.toNumber\(inputBondPrice\.value/,
  /FT\.toNumber\(inputRemainYears\.value/,
  /FT\.toNumber\(inputRedeemPrice\.value/,
  /FT\.toNumber\(rateInputs\[i\]\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(cbYieldHtml), '可转债到期收益页仍存在旧静默写法：' + re);
});
assert(cbYieldHtml.includes('Math.min(1, remain)')
  && cbYieldHtml.includes('FACE_VALUE * (rate / 100) * span')
  && cbYieldHtml.includes('Math.pow(totalAmount / bondPrice, 1 / remainYears)'),
  '可转债到期收益页应保留计息时长、当年利息与年化收益率公式');
assert(/FT\.renderNumber\(outYtm, null, 'percent'\)/.test(cbYieldHtml),
  '可转债到期收益页阻断时 outYtm 应 renderNumber(null, percent)');
['outTotalInterest', 'outTotalAmount'].forEach(function (id) {
  assert(new RegExp('FT\\.renderNumber\\(' + id + ', null, \'money\'\\)').test(cbYieldHtml),
    `可转债到期收益页阻断时 ${id} 应 renderNumber(null, money)`);
});
assert(cbYieldHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '可转债到期收益页缺少结果超范围提示文案');

(function () {
  const ids = ['bondPrice', 'remainYears', 'redeemPrice'];
  for (let i = 1; i <= 6; i++) ids.push('rate' + i);
  ids.push('outTotalInterest', 'outTotalAmount', 'outYtm', 'interestTableBody', 'tipNote');
  const stub = makeTaxPageStub(ids);
  const els = stub.els;
  els.bondPrice.value = '105';
  els.remainYears.value = '3';
  els.redeemPrice.value = '110';
  els.rate1.value = '0.2';
  els.rate2.value = '0.4';
  els.rate3.value = '0.8';
  els.rate4.value = '1.5';
  els.rate5.value = '2.0';
  els.rate6.value = '2.5';
  const rateInputs = [];
  for (let i = 1; i <= 6; i++) rateInputs.push(els['rate' + i]);
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/convertible-bond-yield.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(cbYieldHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '可转债到期收益页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const reset = function () {
      els.bondPrice.value = '105';
      els.remainYears.value = '3';
      els.redeemPrice.value = '110';
      els.rate1.value = '0.2';
      els.rate2.value = '0.4';
      els.rate3.value = '0.8';
      els.rate4.value = '1.5';
      els.rate5.value = '2.0';
      els.rate6.value = '2.5';
    };
    const rowCount = function () { return ((els.interestTableBody.innerHTML || '').match(/<tr>/g) || []).length; };
    const yearRowCount = function () { return ((els.interestTableBody.innerHTML || '').match(/<td>第 \d+ 年<\/td>/g) || []).length; };

    // 1. 默认场景
    assert(els.outTotalInterest.textContent === '1.40', '可转债到期默认总利息应为 1.40');
    assert(els.outTotalAmount.textContent === '111.40', '可转债到期默认本息合计应为 111.40');
    assert(els.outYtm.textContent === '1.99', '可转债到期默认年化收益率应为 1.99');
    assert(yearRowCount() === 3 && rowCount() === 4, '可转债到期默认明细应为 3 个年度行 + 1 个合计行');

    // 2. 剩余 3.5 年
    reset();
    els.remainYears.value = '3.5';
    els.rate4.value = '1.5';
    calculateFn();
    const halfTable = els.interestTableBody.innerHTML || '';
    assert(halfTable.indexOf('<td>0.50</td>') > -1 && halfTable.indexOf('0.75') > -1,
      '剩余 3.5 年时第 4 年应计息 0.50 年、利息 0.75');
    assert(els.outTotalInterest.textContent === '2.15', '剩余 3.5 年时总利息应为 2.15');
    assert(els.outTotalAmount.textContent === '112.15', '剩余 3.5 年时本息合计应为 112.15');
    assert(els.outYtm.textContent === '1.90', '剩余 3.5 年时年化收益率应为 1.90');
    assert(yearRowCount() === 4 && rowCount() === 5, '剩余 3.5 年时明细应为 4 个年度行 + 1 个合计行');

    // 3. 负收益
    reset();
    els.bondPrice.value = '120';
    els.redeemPrice.value = '108';
    els.rate1.value = '0';
    els.rate2.value = '0';
    els.rate3.value = '0';
    calculateFn();
    assert(els.outTotalInterest.textContent === '0.00', '负收益场景总利息应为 0.00');
    assert(els.outTotalAmount.textContent === '108.00', '负收益场景本息合计应为 108.00');
    assert(els.outYtm.textContent === '-3.45', '负收益场景年化收益率应为 -3.45（保留负号，不显示 --）');

    // 4. 非法与合法边界
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      reset();
      els.bondPrice.value = raw;
      calculateFn();
      assert(els.outTotalInterest.textContent === '--' && els.outTotalAmount.textContent === '--'
        && els.outYtm.textContent === '--', `当前价格 ${JSON.stringify(raw)} 时三个结果应显示 --`);
      assert((els.interestTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
        `当前价格 ${JSON.stringify(raw)} 时明细表应显示修正提示`);
      assert(els.bondPrice.value === raw, `当前价格 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      reset();
      els.redeemPrice.value = raw;
      calculateFn();
      assert(els.outYtm.textContent === '--', `到期赎回价 ${JSON.stringify(raw)} 时应阻断`);
      assert(els.redeemPrice.value === raw, `到期赎回价 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['', 'abc', '-1', '0', '6.1', '7'].forEach(function (raw) {
      reset();
      els.remainYears.value = raw;
      calculateFn();
      assert(els.outYtm.textContent === '--' && els.outTotalInterest.textContent === '--',
        `剩余年限 ${JSON.stringify(raw)} 时结果应显示 --`);
      assert(els.remainYears.value === raw, `剩余年限 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['3.5', '6'].forEach(function (raw) {
      reset();
      els.remainYears.value = raw;
      calculateFn();
      assert(els.outYtm.textContent !== '--', `剩余年限 ${raw} 应合法`);
    });
    ['abc', '-1', '20.1'].forEach(function (raw) {
      reset();
      els.rate5.value = raw;
      calculateFn();
      assert(els.outTotalInterest.textContent === '--' && els.outYtm.textContent === '--',
        `第 5 年票面利率 ${JSON.stringify(raw)} 时（即使未使用）也应阻断`);
      assert(els.rate5.value === raw, `第 5 年票面利率 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      const rateErr = stub.documentStub.getElementById('rate5-error');
      assert(rateErr && rateErr.textContent.length > 0,
        `第 5 年票面利率 ${JSON.stringify(raw)} 时应显示字段错误`);
    });
    [['0'], ['20'], ['']].forEach(function (pair) {
      const raw = pair[0];
      reset();
      els.rate5.value = raw;
      calculateFn();
      assert(els.outYtm.textContent !== '--', `第 5 年票面利率 ${JSON.stringify(raw)} 应合法`);
      if (raw === '') assert(els.rate5.value === '', '票面利率留空时输入框应保持空字符串');
    });
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 可转债强赎价格测算器 ----------
const cbCallHtml = fs.readFileSync(path.join(__dirname, '../tools/convertible-bond-call-calculator.html'), 'utf8');
checkCommonPage('convertible-bond-call-calculator.html', cbCallHtml);
[
  /FT\.toNumber\(inputConversionPrice\.value/,
  /FT\.toNumber\(inputTriggerRatio\.value/,
  /FT\.toNumber\(inputCurrentPrice\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(cbCallHtml), '可转债强赎页仍存在旧静默写法：' + re);
});
assert(cbCallHtml.includes('conversionPrice * triggerRatio / 100')
  && cbCallHtml.includes('(triggerPrice - currentPrice) / currentPrice * 100'),
  '可转债强赎页应保留强赎触发价与距离涨幅公式');
assert(/FT\.renderNumber\(outTriggerPrice, null, 'money'\)/.test(cbCallHtml)
  && /FT\.renderNumber\(outGap, null, 'percent'\)/.test(cbCallHtml),
  '可转债强赎页阻断时两个结果应 renderNumber(null, ...)');
assert(cbCallHtml.includes('未填写当前正股价格，仅计算强赎触发价；填写现价后可测算距离触发价的涨跌幅。'),
  '可转债强赎页缺少当前股价留空提示文案');
assert(cbCallHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '可转债强赎页缺少结果超范围提示文案');

(function () {
  const stub = makeTaxPageStub([
    'conversionPrice', 'triggerRatio', 'currentPrice',
    'outTriggerPrice', 'outGap', 'calcWarn'
  ]);
  const els = stub.els;
  els.conversionPrice.value = '10';
  els.triggerRatio.value = '130';
  els.currentPrice.value = '12';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/convertible-bond-call-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(cbCallHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '可转债强赎页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const reset = function () {
      els.conversionPrice.value = '10';
      els.triggerRatio.value = '130';
      els.currentPrice.value = '12';
    };

    // 1. 默认场景
    assert(els.outTriggerPrice.textContent === '13.00', '可转债强赎默认触发价应为 13.00');
    assert(els.outGap.textContent === '8.33', '可转债强赎默认距离涨幅应为 8.33');

    // 2. 当前股价高于触发价
    els.currentPrice.value = '14';
    calculateFn();
    assert(els.outTriggerPrice.textContent === '13.00', '当前股价 14 时触发价仍应为 13.00');
    assert(els.outGap.textContent === '-7.14', '当前股价 14 时距离涨幅应为 -7.14（保留负号/负数样式）');

    // 3. 当前股价留空
    reset();
    els.currentPrice.value = '';
    calculateFn();
    assert(els.currentPrice.value === '', '当前股价留空时输入框应保持空字符串');
    assert(els.outTriggerPrice.textContent === '13.00', '当前股价留空时触发价仍应为 13.00');
    assert(els.outGap.textContent === '--', '当前股价留空时距离涨幅应显示 --');
    const curErr = stub.documentStub.getElementById('currentPrice-error');
    assert(!curErr || curErr.textContent === '', '当前股价留空不应出现字段错误');
    assert(els.calcWarn.hidden === false
      && els.calcWarn.textContent.indexOf('仅计算强赎触发价') > -1,
      '当前股价留空时 calcWarn 应提示仅计算强赎触发价');

    // 4. 字段非法与合法边界
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      reset();
      els.conversionPrice.value = raw;
      calculateFn();
      assert(els.outTriggerPrice.textContent === '--' && els.outGap.textContent === '--',
        `转股价 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert(els.calcWarn.hidden === true, `转股价 ${JSON.stringify(raw)} 时应隐藏 calcWarn`);
      assert(els.conversionPrice.value === raw, `转股价 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['', 'abc', '-1', '0', '99', '301'].forEach(function (raw) {
      reset();
      els.triggerRatio.value = raw;
      calculateFn();
      assert(els.outTriggerPrice.textContent === '--' && els.outGap.textContent === '--',
        `触发比例 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert(els.triggerRatio.value === raw, `触发比例 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['100', '130.5', '300'].forEach(function (raw) {
      reset();
      els.triggerRatio.value = raw;
      calculateFn();
      assert(els.outTriggerPrice.textContent !== '--' && els.outGap.textContent !== '--',
        `触发比例 ${raw} 应合法`);
    });
    ['abc', '-1', '0'].forEach(function (raw) {
      reset();
      els.currentPrice.value = raw;
      calculateFn();
      assert(els.outTriggerPrice.textContent === '--' && els.outGap.textContent === '--',
        `当前股价 ${JSON.stringify(raw)} 时两个结果应显示 --`);
      assert(els.currentPrice.value === raw, `当前股价 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 养老金（退休待遇）测算器 ----------
const pensionRetireHtml = fs.readFileSync(path.join(__dirname, '../tools/pension-retirement-calculator.html'), 'utf8');
checkCommonPage('pension-retirement-calculator.html', pensionRetireHtml);
assert(pensionRetireHtml.includes('FV.setFieldWarning'), '养老金页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(calcBase\.value/,
  /FT\.toNumber\(yearsInput\.value/,
  /FT\.toNumber\(accountBalance\.value/,
  /FT\.toNumber\(monthsInput\.value/,
  /FT\.toNumber\(deemedYears\.value/,
  /FT\.toNumber\(transitionRate\.value/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(pensionRetireHtml), '养老金页仍存在旧静默写法：' + re);
});
assert(pensionRetireHtml.includes('(base + base * index) / 2 * years * 0.01')
  && pensionRetireHtml.includes('balance / months')
  && pensionRetireHtml.includes('base * index * deemed * rate / 100'),
  '养老金页应保留基础养老金、个人账户养老金与过渡性养老金公式');
assert(pensionRetireHtml.includes('当前过渡系数高于常见公开区间，请以当地人社部门公布的系数为准。'),
  '养老金页缺少过渡系数超 2% 黄色提示文案');
assert(pensionRetireHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '养老金页缺少结果超范围提示文案');

(function () {
  const stub = makeTaxPageStub([
    'citySelect', 'calcBase', 'calcBaseHint', 'cityStandardRow',
    'years', 'accountBalance', 'customIndexItem', 'customIndex', 'customIndexHint',
    'months', 'monthsHint', 'deemedYears', 'transitionRate',
    'basisText', 'calcHint',
    'outBase', 'outAccount', 'outTransition', 'transitionSuffix', 'outTotal', 'outYearly'
  ]);
  const els = stub.els;
  const doc = stub.documentStub;
  const midItems = [{ hidden: true }, { hidden: true }];
  function makeRadio(name, value, checked) {
    return { name: name, value: value, checked: !!checked, addEventListener: function () {} };
  }
  const indexRadios = ['0.6', '0.8', '1', '2', '3', 'custom'].map(function (v) {
    return makeRadio('avgIndex', v, v === '1');
  });
  const ageRadios = ['50', '55', '60', 'other'].map(function (v) {
    return makeRadio('retireAge', v, v === '60');
  });
  const typeRadios = ['new', 'mid'].map(function (v) {
    return makeRadio('insuredType', v, v === 'new');
  });
  doc.querySelectorAll = function (selector) {
    if (selector === 'input[name="avgIndex"]') return indexRadios;
    if (selector === 'input[name="retireAge"]') return ageRadios;
    if (selector === 'input[name="insuredType"]') return typeRadios;
    if (selector === '.mid-only') return midItems;
    return [];
  };
  const setRadio = function (radios, value) {
    radios.forEach(function (r) { r.checked = (r.value === value); });
  };
  els.citySelect.value = '北京';
  els.calcBase.value = '12170';
  els.years.value = '15';
  els.accountBalance.value = '0';
  els.customIndex.value = '1';
  els.months.value = '139';
  els.deemedYears.value = '5';
  els.transitionRate.value = '1.2';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: doc,
    location: { pathname: '/tools/pension-retirement-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = doc;
  try {
    runBizScript(pensionRetireHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '养老金页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const resetNew = function () {
      setRadio(indexRadios, '1');
      setRadio(ageRadios, '60');
      setRadio(typeRadios, 'new');
      els.calcBase.value = '12170';
      els.years.value = '15';
      els.accountBalance.value = '0';
      els.customIndex.value = '1';
      els.months.value = '139';
      els.deemedYears.value = '5';
      els.transitionRate.value = '1.2';
    };

    // 1. 默认场景
    assert(els.outBase.textContent === '1825.50', '养老金默认基础养老金应为 1825.50');
    assert(els.outAccount.textContent === '0.00', '养老金默认个人账户养老金应为 0.00');
    assert(els.outTransition.textContent === '—', '新人模式过渡节点应显示 —');
    assert(els.outTotal.textContent === '1825.50', '养老金默认月合计应为 1825.50');
    assert(els.outYearly.textContent === '21906.00', '养老金默认年总额应为 21906.00');

    // 2. 账户余额 139000、计发月数 139
    els.accountBalance.value = '139000';
    calculateFn();
    assert(els.outAccount.textContent === '1000.00', '账户余额 139000 时个人账户养老金应为 1000.00');
    assert(els.outTotal.textContent === '2825.50', '账户余额 139000 时月合计应为 2825.50');

    // 3. 中人过渡性养老金
    resetNew();
    els.accountBalance.value = '0';
    setRadio(typeRadios, 'mid');
    els.deemedYears.value = '5';
    els.transitionRate.value = '1.2';
    calculateFn();
    assert(els.outTransition.textContent === '730.20', '中人过渡性养老金应为 730.20');
    assert(els.outTotal.textContent === '2555.70', '中人月合计应为 2555.70');
    assert(els.outYearly.textContent === '30668.40', '中人年总额应为 30668.40');
    assert(els.transitionSuffix.textContent === '元/月', '中人模式过渡后缀应为 元/月');

    // 4. 中人视同年限 0、过渡系数 0
    els.deemedYears.value = '0';
    els.transitionRate.value = '0';
    calculateFn();
    assert(els.outTransition.textContent === '0.00', '视同年限与过渡系数为 0 时过渡性养老金应为 0.00');
    assert(els.outTotal.textContent === '1825.50', '视同年限与过渡系数为 0 时月合计应等于基础加账户');

    // 5. 自定义指数
    resetNew();
    setRadio(indexRadios, 'custom');
    ['0.6', '1', '3'].forEach(function (raw) {
      els.customIndex.value = raw;
      calculateFn();
      assert(els.outBase.textContent !== '--' && els.outTotal.textContent !== '--',
        `自定义指数 ${raw} 应合法`);
    });
    ['0.59', '3.01', 'abc', ''].forEach(function (raw) {
      els.customIndex.value = raw;
      calculateFn();
      assert(els.outBase.textContent === '--' && els.outAccount.textContent === '--'
        && els.outTransition.textContent === '--' && els.outTotal.textContent === '--'
        && els.outYearly.textContent === '--', `自定义指数 ${JSON.stringify(raw)} 时五个结果应显示 --`);
      assert(els.basisText.textContent === '请先修正标红输入项，修正后将自动恢复测算。',
        `自定义指数 ${JSON.stringify(raw)} 时应显示修正提示`);
      const err = doc.getElementById('customIndex-error');
      assert(err && err.textContent.length > 0, `自定义指数 ${JSON.stringify(raw)} 时应显示字段错误`);
    });
    setRadio(indexRadios, '1');
    calculateFn();
    const customErr = doc.getElementById('customIndex-error');
    assert(!customErr || customErr.textContent === '', '切回快捷指数后 customIndex 错误应清除');
    assert(els.outBase.textContent === '1825.50', '切回快捷指数后结果应恢复');

    // 6. 通用字段非法/边界
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      resetNew();
      els.calcBase.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--', `计发基数 ${JSON.stringify(raw)} 时应阻断`);
      assert(els.calcBase.value === raw, `计发基数 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['', 'abc', '-1', '0', '60.1'].forEach(function (raw) {
      resetNew();
      els.years.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--', `缴费年限 ${JSON.stringify(raw)} 时应阻断`);
    });
    ['0.5', '15', '60'].forEach(function (raw) {
      resetNew();
      els.years.value = raw;
      calculateFn();
      assert(els.outTotal.textContent !== '--', `缴费年限 ${raw} 应合法`);
    });
    ['', 'abc', '-1'].forEach(function (raw) {
      resetNew();
      els.accountBalance.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--', `账户余额 ${JSON.stringify(raw)} 时应阻断`);
    });
    resetNew();
    els.accountBalance.value = '0';
    calculateFn();
    assert(els.outTotal.textContent === '1825.50', '账户余额 0 应合法');
    els.months.value = '';
    calculateFn();
    assert(els.outTotal.textContent === '--', 'months 为空应阻断');
    ['abc', '-1', '0', '1.5', '601'].forEach(function (raw) {
      resetNew();
      els.months.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--', `计发月数 ${JSON.stringify(raw)} 时应阻断`);
      assert(els.months.value === raw, `计发月数 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    resetNew();
    els.months.value = '139';
    calculateFn();
    assert(els.outTotal.textContent !== '--', '计发月数 139 应合法');

    // 7. 中人字段模式隔离
    resetNew();
    setRadio(typeRadios, 'mid');
    els.deemedYears.value = '';
    els.transitionRate.value = '1.2';
    calculateFn();
    assert(els.outTotal.textContent === '--', '中人视同年限为空时应阻断');
    setRadio(typeRadios, 'new');
    calculateFn();
    const deemedErr = doc.getElementById('deemedYears-error');
    assert(!deemedErr || deemedErr.textContent === '', '切换新人后 deemedYears 错误应清除');
    assert(els.outTransition.textContent === '—' && els.transitionSuffix.textContent === '',
      '切换新人后过渡节点应显示 — 且后缀为空');
    assert(els.outTotal.textContent === '1825.50', '切换新人后应按新人公式恢复结果');
    setRadio(typeRadios, 'mid');
    calculateFn();
    assert(els.outTotal.textContent === '--', '再切回中人且字段仍非法时应重新阻断');

    // 8. 过渡系数 2.1 黄色警告
    resetNew();
    setRadio(typeRadios, 'mid');
    els.deemedYears.value = '5';
    els.transitionRate.value = '2.1';
    calculateFn();
    assert(els.outTotal.textContent !== '--', '过渡系数 2.1 不应阻断计算');
    const rateWarn = doc.getElementById('transitionRate-warning');
    assert(rateWarn && rateWarn.hidden === false
      && rateWarn.textContent.indexOf('当前过渡系数高于常见公开区间') > -1,
      '过渡系数 2.1 应出现黄色警告节点');
    els.transitionRate.value = '1.2';
    calculateFn();
    assert(!rateWarn || rateWarn.hidden === true, '过渡系数恢复 1.2 后应清除黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

// ---------- 五险一金计算器（个人缴纳部分） ----------
const ssHtml = fs.readFileSync(path.join(__dirname, '../tools/social-security-calculator.html'), 'utf8');
checkCommonPage('social-security-calculator.html', ssHtml);
assert(ssHtml.includes('FV.setFieldWarning'), '五险一金页应调用 FV.setFieldWarning');
[
  /FT\.toNumber\(inputSalary\.value/,
  /FT\.toNumber\(el\.value, 0\)/,
  /FT\.toNumber\(raw, 0\)/,
  /Math\.min\(\s*100\s*,\s*Math\.max\(\s*0\s*,\s*rate\s*\)\s*\)/,
  /Math\.max\(\s*0\s*,\s*FT\.toNumber/
].forEach(function (re) {
  assert(!re.test(ssHtml), '五险一金页仍存在旧静默写法：' + re);
});
assert(ssHtml.includes('socialBase * pensionRate / 100')
  && ssHtml.includes('socialBase * medicalRate / 100')
  && ssHtml.includes('socialBase * unemploymentRate / 100')
  && ssHtml.includes('fundBase * fundRate / 100'), '五险一金页应保留四项 base * rate / 100 计算结构');
assert(ssHtml.includes('当前比例高于常见个人住房公积金区间；若包含补充公积金或当地特殊政策，请以当地规则为准。'),
  '五险一金页缺少公积金比例超 12% 黄色提示文案');
assert(ssHtml.includes('当前输入组合产生的结果超出可展示范围，请调小数值后重试。'),
  '五险一金页缺少结果超范围提示文案');

(function () {
  const stub = makeTaxPageStub([
    'salary', 'pensionRate', 'medicalRate', 'unemploymentRate', 'fundRate',
    'socialBase', 'fundBase',
    'outPension', 'outMedical', 'outUnemployment', 'outFund', 'outTotal', 'outDeductible',
    'detailTableBody', 'calcWarn'
  ]);
  const els = stub.els;
  els.salary.value = '10000';
  els.pensionRate.value = '8';
  els.medicalRate.value = '2';
  els.unemploymentRate.value = '0.5';
  els.fundRate.value = '12';
  els.socialBase.value = '';
  els.fundBase.value = '';
  const sandbox = {
    window: { FinanceTools: stub.FT, FinanceFormValidation: FV },
    document: stub.documentStub,
    location: { pathname: '/tools/social-security-calculator.html' }
  };
  const prevDoc = global.document;
  global.document = stub.documentStub;
  try {
    runBizScript(ssHtml, sandbox);
    const calculateFn = stub.getCalculate();
    assert(typeof calculateFn === 'function', '五险一金页业务脚本应绑定实时计算');
    if (!calculateFn) return;

    const reset = function () {
      els.salary.value = '10000';
      els.pensionRate.value = '8';
      els.medicalRate.value = '2';
      els.unemploymentRate.value = '0.5';
      els.fundRate.value = '12';
      els.socialBase.value = '';
      els.fundBase.value = '';
    };
    const tableText = function () { return (els.detailTableBody.innerHTML || '').replace(/,/g, ''); };
    const rowCount = function () { return ((els.detailTableBody.innerHTML || '').match(/<tr>/g) || []).length; };

    // 1. 默认场景
    assert(els.outPension.textContent === '800.00', '五险一金默认养老应为 800.00');
    assert(els.outMedical.textContent === '200.00', '五险一金默认医疗应为 200.00');
    assert(els.outUnemployment.textContent === '50.00', '五险一金默认失业应为 50.00');
    assert(els.outFund.textContent === '1200.00', '五险一金默认公积金应为 1200.00');
    assert(els.outTotal.textContent === '2250.00', '五险一金默认合计应为 2250.00');
    assert(els.outDeductible.textContent === '2250.00', '五险一金默认税前扣除总额应为 2250.00');
    assert(rowCount() === 4, '五险一金默认明细表应为 4 行');
    assert((tableText().match(/<td>10000\.00<\/td>/g) || []).length === 4,
      '五险一金默认明细表基数应均展示 10000.00');
    assert(els.socialBase.value === '' && els.fundBase.value === '',
      '默认留空时两个基数输入框应保持空字符串');

    // 2. socialBase=12000，fundBase 留空
    els.socialBase.value = '12000';
    calculateFn();
    assert(els.outPension.textContent === '960.00', 'socialBase=12000 时养老应为 960.00');
    assert(els.outMedical.textContent === '240.00', 'socialBase=12000 时医疗应为 240.00');
    assert(els.outUnemployment.textContent === '60.00', 'socialBase=12000 时失业应为 60.00');
    assert(els.outFund.textContent === '1200.00', 'socialBase=12000 时公积金仍应为 1200.00');
    assert(els.outTotal.textContent === '2460.00', 'socialBase=12000 时合计应为 2460.00');

    // 3. 四项比例均为 0
    reset();
    els.pensionRate.value = '0';
    els.medicalRate.value = '0';
    els.unemploymentRate.value = '0';
    els.fundRate.value = '0';
    calculateFn();
    ['outPension', 'outMedical', 'outUnemployment', 'outFund', 'outTotal', 'outDeductible'].forEach(function (id) {
      assert(els[id].textContent === '0.00', `四项比例为 0 时 ${id} 应为 0.00`);
    });
    assert(tableText().indexOf('0.00%') > -1, '四项比例为 0 时明细表比例应显示 0.00%');

    // 4. 非法与合法边界
    ['', 'abc', '-1', '0'].forEach(function (raw) {
      reset();
      els.salary.value = raw;
      calculateFn();
      assert(els.outTotal.textContent === '--' && els.outPension.textContent === '--',
        `月税前工资 ${JSON.stringify(raw)} 时应阻断`);
      assert((els.detailTableBody.innerHTML || '').indexOf('请先修正标红输入项。') > -1,
        `月税前工资 ${JSON.stringify(raw)} 时明细表应显示修正提示`);
      assert(els.salary.value === raw, `月税前工资 ${JSON.stringify(raw)} 时输入原值不应被改写`);
    });
    ['pensionRate', 'medicalRate', 'unemploymentRate', 'fundRate'].forEach(function (field) {
      ['', 'abc', '-1', '101'].forEach(function (raw) {
        reset();
        els[field].value = raw;
        calculateFn();
        assert(els.outTotal.textContent === '--' && els.outDeductible.textContent === '--',
          `${field} 为 ${JSON.stringify(raw)} 时应阻断`);
        assert(els[field].value === raw, `${field} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
      ['0', '100'].forEach(function (raw) {
        reset();
        els[field].value = raw;
        calculateFn();
        assert(els.outTotal.textContent !== '--', `${field} 为 ${raw} 应合法`);
      });
    });
    ['socialBase', 'fundBase'].forEach(function (field) {
      ['abc', '-1', '0'].forEach(function (raw) {
        reset();
        els[field].value = raw;
        calculateFn();
        assert(els.outTotal.textContent === '--', `${field} 为 ${JSON.stringify(raw)} 时应阻断`);
        assert(els[field].value === raw, `${field} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
      ['', '5000'].forEach(function (raw) {
        reset();
        els[field].value = raw;
        calculateFn();
        assert(els.outTotal.textContent !== '--', `${field} 为 ${JSON.stringify(raw)} 应合法`);
        assert(els[field].value === raw, `${field} 为 ${JSON.stringify(raw)} 时输入原值不应被改写`);
      });
    });

    // 5. salary 非法且基数留空：仅 salary 报错
    reset();
    els.salary.value = 'abc';
    calculateFn();
    const salaryErr = stub.documentStub.getElementById('salary-error');
    assert(salaryErr && salaryErr.textContent.length > 0, 'salary 非法时应显示字段错误');
    const socialErr = stub.documentStub.getElementById('socialBase-error');
    const fundErr = stub.documentStub.getElementById('fundBase-error');
    assert((!socialErr || socialErr.textContent === '') && (!fundErr || fundErr.textContent === ''),
      'salary 非法且基数留空时不应把空基数标为错误');

    // 6. 公积金比例 12.1% 黄色警告
    reset();
    els.fundRate.value = '12.1';
    calculateFn();
    assert(els.outTotal.textContent !== '--', '公积金比例 12.1% 不应阻断计算');
    const fundWarn = stub.documentStub.getElementById('fundRate-warning');
    assert(fundWarn && fundWarn.hidden === false
      && fundWarn.textContent.indexOf('当前比例高于常见个人住房公积金区间') > -1,
      '公积金比例 12.1% 应出现黄色警告节点');
    els.fundRate.value = '12';
    calculateFn();
    assert(!fundWarn || fundWarn.hidden === true, '公积金比例恢复 12% 后应清除黄色警告');
  } finally {
    global.document = prevDoc;
  }
})();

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
console.log('severance-compensation-calculator / severance-pay-tax-calculator 校验与兜底检查通过');
console.log('loan-calculator / loan-prepayment-calculator / housing-fund-loan-calculator / lpr-calculator / stamp-duty-calculator / tax-reverse-calculator / rental-tax-calculator / personal-pension-tax-calculator / business-income-tax / corporate-income-tax / vat-simple-calculator / compound-calculator / saving-goal / one-time-finance / fund-profit-calculator / dividend-yield-calculator / break-even-calculator / npv-calculator / irr-calculator / payback-period-calculator / time-value-money / equity-dilution-calculator / convertible-bond-value / convertible-bond-yield / convertible-bond-call-calculator / pension-retirement-calculator / social-security-calculator 校验与兜底检查通过');
console.log('内联脚本语法检查通过');
console.log('FORM VALIDATION PASSED');
