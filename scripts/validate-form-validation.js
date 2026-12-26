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

console.log('parseAmount 断言全部通过');
console.log('salary-tax.html 引入、渲染兜底与 localStorage key 检查通过');
console.log('内联脚本语法检查通过');
console.log('FORM VALIDATION PASSED');
