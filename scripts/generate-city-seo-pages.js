/*
 * 生成 25 个城市的灵活就业社保 SEO 指南页（当前数据层覆盖的全部城市）。
 *
 * 数据来源：
 *   js/data/social-standards.js
 *   js/data/social-standards-store.js
 *
 * 运行：node scripts/generate-city-seo-pages.js
 * 同时刷新 tools/flexible-social-security-comparison.html 中的城市指南内链区块。
 *
 * 设计原则：
 * 1. 核心基数、费率、来源 URL、执行期间均来自数据层，不在本脚本中手写政策数字；
 * 2. 页面为静态 HTML，不依赖前端 JS 渲染正文，便于搜索引擎抓取；
 * 3. 只做“下限/60%档”等明确假设的静态示例，实际金额以计算器和经办机构为准；
 * 4. 历史期间、医保起始月待核、申报基数差异等限制直接展示，避免把当前快照写成全年规则。
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const data = require(path.join(root, 'js', 'data', 'social-standards.js'));
const store = require(path.join(root, 'js', 'data', 'social-standards-store.js'));

const toolsDir = path.join(root, 'tools');
const SITE_ORIGIN = 'https://crfmc.com.cn';
const PAGE_DATE = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });

const dataMonth = String(data.meta.updatedAt || '').slice(0, 7);
if (!/^\d{4}-\d{2}$/.test(dataMonth)) {
  throw new Error('social-standards.meta.updatedAt 不是 YYYY-MM-DD：' + data.meta.updatedAt);
}

const details = store.getSocialDetails(new Date(dataMonth + '-01'));
const byId = Object.fromEntries(details.map(function (item) { return [item.id, item]; }));

const CITY_CONFIG = [
  {
    id: 'beijing',
    slug: 'beijing',
    card: '养老基数、医保固定额、历史期间与官方来源',
    lead: '面向在北京以灵活就业身份参加职工养老、医疗保险的自由职业者、个体工商户和换工作空档期人员，核对当前基数、医保固定额、历史期间和官方来源。',
    focus: [
      '北京当前养老期间自 2026 年 7 月起执行；2026 年 1—6 月仍沿用旧标准，不能用新下限倒推上半年缴费。',
      '北京医保当前按固定月缴额展示；若存在大额医疗互助等另收项目，以北京医保、税务部门的实际缴费通知为准。'
    ]
  },
  {
    id: 'shanghai',
    slug: 'shanghai',
    card: '养老医保基数比例、全口径工资与补偿口径区分',
    lead: '面向在上海以灵活就业身份缴纳职工养老、医疗保险的人员，区分养老基数、医保比例、全口径平均工资以及经济补偿和个税口径。',
    focus: [
      '上海医保采用基数乘以比例的计算方式，养老与医保的执行期间需要分别核对。',
      '上海经济补偿三倍封顶采用全口径城镇单位就业人员月平均工资；该工资序列不能直接当作社保缴费基数。'
    ]
  },
  {
    id: 'guangzhou',
    slug: 'guangzhou',
    card: '广东省养老区间、广州医保申报基数与计算示例',
    lead: '面向在广州以灵活就业身份参保的人员，核对广东省养老基数区间、广州医保申报基数与比例，以及缴费测算中的常见口径差异。',
    focus: [
      '广州养老保险使用广东省统一公布的基数区间；广州医保以个人申报工资收入为缴费基数，长期护理保险等按当地规定执行。',
      '若个人申报工资不等于医保基数下限，医保月缴额会随申报基数变化，不能只按养老下限估算。'
    ]
  },
  {
    id: 'shenzhen',
    slug: 'shenzhen',
    card: '养老医保参数、个税免税口径与官方来源',
    lead: '面向在深圳以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老和医保参数，并区分社保缴费、离职补偿个税免税等不同工资口径。',
    focus: [
      '深圳养老保险使用广东省统一公布的基数区间；医保按深圳本地基数和比例计算。',
      '深圳税务公布的一次性补偿收入个税免税标准属于个税口径，不是社保缴费基数，也不是每月灵活就业缴费金额。'
    ]
  },
  {
    id: 'hangzhou',
    slug: 'hangzhou',
    card: '省加权工资口径、医保 2027 年切换提示与来源',
    lead: '面向在杭州以灵活就业身份缴纳职工养老、医疗保险的人员，核对浙江省加权平均工资口径、养老基数区间，以及医保当前标准与 2027 年调整。',
    focus: [
      '杭州养老基数按浙江省 2025 年度非私营和私营单位就业人员加权平均工资 8537 元/月确定，下限 5122 元、上限 25611 元，自 2026 年 1 月起执行。',
      '杭州灵活就业医保当前基数为 4986 元、费率 9.5%（含生育），月缴 473.67 元；2027 年 1 月 1 日起调整为 5122 元、486.59 元，不能把新基数提前套用到 2026 年。'
    ]
  },
  {
    id: 'chengdu',
    slug: 'chengdu',
    card: '养老档次选择、医保固定额三种口径与来源',
    lead: '面向在成都以灵活就业身份参保的人员，核对养老基数与可选档次，以及统账结合、含生育、单建统筹三种医保固定额口径。',
    focus: [
      '成都医保当前按统账结合（不含生育）固定 595.18 元/月展示，含生育为 645.30 元/月、单建统筹为 313.24 元/月；该金额自 2026 年 10 月起执行。',
      '成都养老基数 4699–23493 元/月，档次为 60%、80%、100%、150%、200%、250%、300%，医保固定额不随养老档次变化。'
    ]
  },
  {
    id: 'chongqing',
    slug: 'chongqing',
    card: '养老基数、医保一档/二档固定额与长护险',
    lead: '面向在重庆以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数区间、医保一档与二档固定额，以及长期护理保险等另收项目。',
    focus: [
      '重庆医保当前按二档 569.25 元/月展示，一档为 258.75 元/月，长期护理保险另计；医保起始月份待核，不能据此推算全年同一标准。',
      '重庆养老基数 4553–22765 元/月；医保为固定额模式，不随养老所选缴费档次同步变化。'
    ]
  },
  {
    id: 'wuhan',
    slug: 'wuhan',
    card: '2026 社保年度基数、医保 4.8%＋大额与补差提示',
    lead: '面向在武汉以灵活就业身份参保的人员，核对 2026 社保年度基数标准、养老基数区间、医保 4.8% 费率与大额医疗保险费，以及基数调整后的补差安排。',
    focus: [
      '湖北 2026 社保年度缴费基数月标准为 7587 元，个人基数下限 4552 元、上限 22761 元；基数调整后的补差金额、费款所属期和扣款时间以税务、人社经办指引及征收系统为准。',
      '武汉医保按 7587 元 × 4.8% + 7 元大额医疗保险费 = 371.18 元/月，新基数启用后由系统自动核定，无需个人选档。'
    ]
  },
  {
    id: 'xian',
    slug: 'xian',
    card: '养老基数、医保固定额与阶段性减征费率',
    lead: '面向在西安以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数、医保固定月缴额及其中的大额医疗补助和阶段性减征费率。',
    focus: [
      '西安医保按固定 407.20 元/月展示，其中含每月 8 元大额医疗补助；8% 为 2026 年阶段性减征费率，政策到期后可能恢复。',
      '西安养老基数 4737–23685 元/月；医保固定额不随养老档次变化，医保起始月份待核。'
    ]
  },
  {
    id: 'suzhou',
    slug: 'suzhou',
    card: '12 个固定基数档、医保固定 407 元与来源',
    lead: '面向在苏州以灵活就业身份参保的人员，核对官方 12 个固定养老基数档、医保固定月缴额构成，以及固定档次与百分比档的差异。',
    focus: [
      '苏州养老采用官方 12 个固定基数档（5025—25127 元），百分比档与固定档不完全对应，精确测算需在计算器中切换自定义基数并输入官方档次金额。',
      '苏州医保固定 407 元/月，由 5025 × 8% 与 5 元大额医疗费用社会共济基金构成，与养老所选档次不联动。'
    ]
  },
  {
    id: 'nanjing',
    slug: 'nanjing',
    card: '养老基数、医保 8%＋大病救助 10 元测算',
    lead: '面向在南京以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数区间，以及医保基数乘费率并另加大病医疗救助费的计算方式。',
    focus: [
      '南京医保按缴费基数 × 8% 计算，并另计大病医疗救助费 10 元/月，两项均已计入本页测算。',
      '南京养老基数 5025–25127 元/月；医保实际金额随申报基数变化，不能只按养老下限估算。'
    ]
  },
  {
    id: 'qingdao',
    slug: 'qingdao',
    card: '养老与医保同区间基数、医保 9% 测算',
    lead: '面向在青岛以灵活就业身份参保的人员，核对养老基数区间、医保基数与 9% 费率，以及医保起始月待核带来的测算边界。',
    focus: [
      '青岛养老基数 4573–22863 元/月，医保当前按同一基数区间、9% 费率展示。',
      '青岛医保起始月份待核，当前金额为核验时点快照，不宜直接回溯到未核实月份或据此推算全年。'
    ]
  },
  {
    id: 'changsha',
    slug: 'changsha',
    card: '区间自选整数基数、医保 372.22 元执行期间',
    lead: '面向在长沙以灵活就业身份参保的人员，核对区间内自选整数基数的规则、医保 372.22 元/月的执行期间及其包含的生育和大病保险。',
    focus: [
      '长沙养老允许在 4106–20529 元区间内自选任一整数基数，不与固定百分比档一一对应，计算器需使用整数基数输入。',
      '长沙医保 372.22 元/月自 2026 年 10 月 1 日起执行，含生育保险与每月 15 元大病保险费；2026 年 1—9 月不适用该金额。'
    ]
  },
  {
    id: 'zhengzhou',
    slug: 'zhengzhou',
    card: '省基数 6520 元、医保 80% 核定与补缴提示',
    lead: '面向在郑州以灵活就业身份缴纳职工养老、医疗保险的人员，核对河南省 2026 社保年度基数基准、医保 80% 核定口径，以及基数调整后的补缴要求。',
    focus: [
      '河南自 2026 年 7 月 1 日起以 6520 元/月确定缴费基数上下限，下限 3912 元、上限 19560 元；因基数调整产生的差额应在 2026 年 12 月底前补缴，期间免收滞纳金。',
      '郑州医保按上年度在岗职工月平均工资 80% 即 5216 元为基数，基本医保 9% 与生育保险 1% 合计 10%，月缴 521.6 元；职工大额医疗费用补充保险 130 元/年未计入月缴。'
    ]
  },
  {
    id: 'dongguan',
    slug: 'dongguan',
    card: '广东养老区间、医保申报工资与统账 7.5%',
    lead: '面向在东莞以灵活就业身份参保的人员，核对广东省养老基数区间、医保按本人申报工资核定及 2026 年下半年统账结合费率。',
    focus: [
      '东莞养老使用广东省统一基数区间，2026 年 1—6 月下限为 5510 元、7 月起为 5521 元；上半年历史期间与当时上限待补录。',
      '东莞医保按本人申报工资收入核定，2026 年 7—12 月统账结合（有个账）为 5% + 2% + 大额补助 0.5%，合计 7.5%，与养老基数不联动。'
    ]
  },
  {
    id: 'tianjin',
    slug: 'tianjin',
    card: '养老 9 月新基数、医保 8.5% 不同步调整',
    lead: '面向在天津以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数 9 月调整前后的差异，以及医保基数与 8.5% 费率的执行月份。',
    focus: [
      '天津 2026 年 1—8 月养老基数为 5124—25620 元，9—12 月为 5180—25902 元；本页展示的是 9 月起口径，上半年不能按新下限计算。',
      '天津医保基数为 5180 元、费率 8.5%，8.5% 费率自 2026 年 3 月起执行，医保与养老的调整月份不同步。'
    ]
  },
  {
    id: 'dalian',
    slug: 'dalian',
    card: '养老基数、医保固定 499.59 元与来源补充说明',
    lead: '面向在大连以灵活就业身份参保的人员，核对养老基数、医保固定月缴额构成，以及官方 2026 年直接通知仍在补充的说明。',
    focus: [
      '大连医保按固定 499.59 元/月展示：基数 8190 元，基本医疗 5.8% 为 475.02 元，大额医疗费用补助 0.3% 为 24.57 元，2026 年继续执行。',
      '大连官方 2026 年直接通知链接仍在补充中，当前数值另经公开缴费资料交叉核对，实际以医保、税务征收结果为准。'
    ]
  },
  {
    id: 'shenyang',
    slug: 'shenyang',
    card: '养老基数、医保 484.56 元与 2027 年调整',
    lead: '面向在沈阳以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数、医保固定月缴额，以及 2027 年起的医保金额调整。',
    focus: [
      '沈阳医保 484.56 元/月为 2026 年口径，2027 年 1 月 1 日起调整为 514.08 元/月，跨年测算应按新期间重新计算。',
      '沈阳养老基数 4533–22665 元/月；医保按固定额缴纳，不随养老所选档次变化，医保起始月份待核。'
    ]
  },
  {
    id: 'wuxi',
    slug: 'wuxi',
    card: '12 个固定基数档、医保 8% 推导口径',
    lead: '面向在无锡以灵活就业身份参保的人员，核对养老与医保共用的 12 个固定基数档、医保 8% 费率的推导方式及未计入的大额补助。',
    focus: [
      '无锡养老与医保均采用 12 个固定基数档（5025—25127 元），百分比档与固定档不完全对应，精确测算需在计算器输入官方档次金额。',
      '无锡医保 8% 按单位 7% + 个人 2% 之和降 1 个百分点执行；职工大额医疗费用补助 0.2% 未计入本页测算，实际以当地核定为准。'
    ]
  },
  {
    id: 'foshan',
    slug: 'foshan',
    card: '广东养老区间、医保统账 6.5% 与基数区间',
    lead: '面向在佛山以灵活就业身份参保的人员，核对广东省养老基数区间、医保独立的基数区间与统账结合费率。',
    focus: [
      '佛山养老使用广东省统一基数区间，2026 年 7 月起下限 5521 元、上限 27603 元。',
      '佛山医保基数区间为 4669–9660 元，统账结合口径 6.5%（4.5% + 2%），单建统筹为 4.5%；医保基数区间与养老不同，需分别核对。'
    ]
  },
  {
    id: 'hefei',
    slug: 'hefei',
    card: '养老基数、医保 6.4% 自 7 月执行',
    lead: '面向在合肥以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老基数区间，以及医保企业费率与执行月份的差异。',
    focus: [
      '合肥医保自 2026 年 7 月起按企业费率 6.4%、以基数下限 4354 元计算，月缴 278.66 元（官方示例四舍五入为 278.7 元）。',
      '合肥养老基数 4354–21772 元/月，自 2026 年 1 月起执行；医保执行月份晚于养老，不能按养老起始月套用。'
    ]
  },
  {
    id: 'jinan',
    slug: 'jinan',
    card: '养老基数、医保个人账户与非账户两档',
    lead: '面向在济南以灵活就业身份参保的人员，核对养老基数区间、医保建立个人账户与不建账户两种固定月缴口径。',
    focus: [
      '济南医保按建立个人账户口径 411.57 元/月展示，不建账户为 330.11 元/月，选择哪种口径以个人参保登记为准。',
      '济南养老基数 4573–22863 元/月；医保起始月份待核，实际金额以济南医保、税务核定为准。'
    ]
  },
  {
    id: 'fuzhou',
    slug: 'fuzhou',
    card: '养老 1 月、医保 7 月分别执行的基数',
    lead: '面向在福州以灵活就业身份缴纳职工养老、医疗保险的人员，核对养老与医保分别执行的基数及 10% 医保费率。',
    focus: [
      '福州养老自 2026 年 1 月起执行 4579—22893 元；医保基数 4579 元、费率 10%，自 2026 年 7 月 1 日起执行。',
      '福州养老与医保执行月份不同，不能把医保新基数回溯到 2026 年上半年。'
    ]
  },
  {
    id: 'nanchang',
    slug: 'nanchang',
    card: '养老省标准、医保专用全口径与按年缴纳',
    lead: '面向在南昌以灵活就业身份参保的人员，核对江西省养老基数标准、医保专用全口径工资与 8.8% 费率，以及基本医保按年缴纳的征收节奏。',
    focus: [
      '南昌养老基数下限 3990 元、上限 19947 元（2026 年省缴费基数标准 6649 元），灵活就业 60% 档月缴 798 元，低于 60% 档的已缴费人员需补齐差额。',
      '南昌医保使用另一套全口径月平均工资 8238 元、费率 8.8%（含生育 0.8%），月度折算约 724.94 元；大病保险 0.5% 另计，且基本医保按年一次性缴纳，不能与养老基数混用。'
    ]
  },
  {
    id: 'ningbo',
    slug: 'ningbo',
    card: '省加权工资口径、医保 10.5% 与长护险',
    lead: '面向在宁波以灵活就业身份缴纳职工养老、医疗保险的人员，核对浙江省养老基数区间、医保 60% 基数核定与 10.5% 费率。',
    focus: [
      '宁波养老基数 5122–25611 元/月，与浙江省 2025 年度加权平均工资口径一致。',
      '宁波医保基数按省社平 60% 核定为 5122 元、费率 10.5%（含生育 0.5%），长期护理保险另按当地规定执行；医保起始月份待核。'
    ]
  }
];

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function endSentence(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  return /[。！？!?]$/.test(text) ? text : text + '。';
}

function formatPolicyText(value) {
  return esc(value).replace(/(https?:\/\/[^\s<。；，、）)]+)/g, function (url) {
    return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>';
  });
}

function normalizedText(value) {
  return String(value || '').replace(/\s+/g, '');
}

function money(value, digits) {
  const n = Number(value);
  if (!isFinite(n)) return '—';
  if (digits != null) return n.toFixed(digits);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (err) {
    return '官方来源';
  }
}

function sourceLink(url, label) {
  if (!url) return '';
  const text = label || domainOf(url);
  return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + '</a>';
}

function calculatorUrl(cityName) {
  return 'flexible-social-security-calculator.html?city=' + encodeURIComponent(cityName)
    + '&pension=100&medical=current';
}

function medicalPlain(record) {
  if (record.medicalMode === 'fixed') {
    return '医保按固定金额 ' + money(record.medicalFixed) + ' 元/月展示';
  }
  const same = Number(record.medicalMin) === Number(record.medicalMax);
  const range = same
    ? money(record.medicalMin) + ' 元/月'
    : money(record.medicalMin) + '–' + money(record.medicalMax) + ' 元/月';
  let text = '医保基数' + range + '、比例 ' + money(record.medicalRate) + '%';
  if (Number(record.medicalExtraMonthly) > 0) {
    text += '，另加固定费用 ' + money(record.medicalExtraMonthly) + ' 元/月';
  }
  return text;
}

function medicalHtml(record) {
  if (record.medicalMode === 'fixed') {
    return '医疗保险当前按 <strong>' + money(record.medicalFixed) + '</strong> 元/月的固定金额展示。';
  }

  const same = Number(record.medicalMin) === Number(record.medicalMax);
  const range = same
    ? '<strong>' + money(record.medicalMin) + '</strong> 元/月'
    : '<strong>' + money(record.medicalMin) + '–' + money(record.medicalMax) + '</strong> 元/月';
  let html = '医疗保险缴费基数为 ' + range + '，缴费比例为 <strong>' + money(record.medicalRate) + '%</strong>';
  if (Number(record.medicalExtraMonthly) > 0) {
    html += '，并按规定另加 <strong>' + money(record.medicalExtraMonthly) + '</strong> 元/月固定费用';
  }
  html += '。';
  if (record.medicalNote) {
    const note = String(record.medicalNote).replace(/。+$/, '');
    html += '<br><span class="city-note-inline">' + esc(note) + '。</span>';
  }
  return html;
}

function lowerExample(record) {
  const pensionBase = Number(record.pensionMin);
  const pensionMonthly = pensionBase * Number(record.pensionRate) / 100;

  let medicalBase = null;
  let medicalMonthly = 0;
  let medicalClause = '';

  if (record.medicalMode === 'fixed') {
    medicalMonthly = Number(record.medicalFixed);
    medicalClause = '医保按当前固定额 ' + money(medicalMonthly, 2) + ' 元计算';
  } else {
    medicalBase = Number(record.medicalMin);
    const extra = Number(record.medicalExtraMonthly) || 0;
    medicalMonthly = medicalBase * Number(record.medicalRate) / 100 + extra;
    const fixedMedicalBase = Number(record.medicalMin) === Number(record.medicalMax);
    const baseClause = fixedMedicalBase
      ? '医保按公布的固定基数 ' + money(medicalBase) + ' 元、费率 ' + money(record.medicalRate) + '% 计算'
      : '若医保申报基数也取下限 ' + money(medicalBase) + ' 元，按 ' + money(record.medicalRate) + '% 计算';
    medicalClause = baseClause
      + (extra ? '，并加固定费用 ' + money(extra) + ' 元/月' : '')
      + '，医保月缴约 ' + money(medicalMonthly, 2) + ' 元';
  }

  const total = pensionMonthly + medicalMonthly;
  return {
    pensionBase: pensionBase,
    pensionMonthly: pensionMonthly,
    medicalBase: medicalBase,
    medicalMonthly: medicalMonthly,
    medicalClause: medicalClause,
    totalMonthly: total,
    totalYearly: total * 12
  };
}

function wageInfo(record) {
  const wage = Array.isArray(record.wageSeries) ? record.wageSeries[0] : null;
  if (!wage) return null;

  const parts = [];
  if (Number(wage.yearly) > 0) parts.push('年工资 ' + money(wage.yearly) + ' 元');
  if (Number(wage.monthlyPrecise) > 0 && Number(wage.monthly) > 0
      && Math.abs(Number(wage.monthlyPrecise) - Number(wage.monthly)) > 0.01) {
    parts.push('按月折算 ' + money(wage.monthlyPrecise, 2) + ' 元，官方取整/公布月值 ' + money(wage.monthly) + ' 元');
  } else if (Number(wage.monthly) > 0) {
    parts.push('月工资 ' + money(wage.monthly, 2) + ' 元');
  }

  return { wage: wage, text: parts.join('；') };
}

function buildRawPolicyNotes(record) {
  const entries = [];

  function add(label, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    const norm = normalizedText(trimmed);
    const duplicateIndex = entries.findIndex(function (item) {
      return item.norm === norm || item.norm.includes(norm) || norm.includes(item.norm);
    });

    if (duplicateIndex < 0) {
      entries.push({ label: label, text: trimmed, norm: norm });
    } else if (norm.length > entries[duplicateIndex].norm.length) {
      entries[duplicateIndex] = { label: entries[duplicateIndex].label, text: trimmed, norm: norm };
    }
  }

  add('养老期间备注', record.dataRemark);
  add('医保参数备注', record.medicalNote);
  add('医保期间备注', record.medicalPeriod && record.medicalPeriod.remark);
  return entries;
}

function buildFaqs(config, record, example) {
  const name = record.name;
  const medicalIsFixed = record.medicalMode === 'fixed';
  const fixedMedicalBase = !medicalIsFixed
    && Number(record.medicalMin) === Number(record.medicalMax);
  const medicalUsesDeclaredWage = !medicalIsFixed && !fixedMedicalBase
    && /申报工资|本人申报/.test(record.medicalNote || '');

  const firstAnswer = '按当前已核验期间做静态下限测算：养老基数下限为 '
    + money(example.pensionBase) + ' 元，按 ' + money(record.pensionRate)
    + '% 计算，养老月缴约 ' + money(example.pensionMonthly, 2) + ' 元；'
    + example.medicalClause + '。两项合计约 ' + money(example.totalMonthly, 2)
    + ' 元/月；若当前标准连续 12 个月不变，年化参考约 ' + money(example.totalYearly, 2)
    + ' 元（并非费款所属期不完整时的自然年实际合计）。除本示例已列明的固定附加费用外，未包含其他可能另收的大病补助、长期护理保险等费用，也不代表实际扣款金额。';

  let medicalBaseRule;
  if (medicalIsFixed) {
    medicalBaseRule = '医保当前展示为固定月缴额，通常不随个人选择的养老基数档次同步变化';
  } else if (fixedMedicalBase) {
    medicalBaseRule = '医保按公布的固定缴费基数和费率计算，也不必然随养老档次同步变化';
  } else if (medicalUsesDeclaredWage) {
    medicalBaseRule = '医保按个人申报工资等口径确定基数，并适用 ' + money(record.medicalRate) + '% 费率';
  } else {
    medicalBaseRule = '医保按独立基数区间和 ' + money(record.medicalRate) + '% 费率计算';
  }

  const medicalDifferenceAnswer = name + '养老和医保的缴费基数、费率及调整月份由不同规则规定。养老保险按基数上下限和 '
    + money(record.pensionRate) + '% 费率计算；' + medicalBaseRule
    + '。因此养老选择较低档次并不必然意味着医保也按同一基数缴费，两项险种的执行月份和附加费用应分别核对。';

  const periodParts = [
    '本页养老参数对应“' + record.periodLabel + '”。',
    ...(Array.isArray(config.focus) ? config.focus : []),
    '若页面提示历史期间尚未结构化或医保起始月待核，不应把当前金额回溯到未核实月份；实际费款所属期以官方公告和缴费系统为准。'
  ].map(endSentence);

  const wage = wageInfo(record);
  const wageAnswer = '不是。社保缴费基数用于计算养老、医保等社会保险费；经济补偿封顶、离职补偿金个税免税分别采用人社部门工资口径、统计工资或税务机关公布标准。'
    + (wage ? '本页参考工资序列为“' + wage.wage.basisLabel + '”，' + wage.text + '。' : '')
    + '这些工资数据可用于理解补偿或个税口径，但不能直接替代社保缴费基数。';

  const actualAnswer = '计算器结果是按所选城市、险种、档次或申报基数和当前数据层参数计算的参考值。实际扣款还可能受参保地政策、申报工资、险种组合、大病医疗互助、长期护理保险、生育保险、补缴、减免、费款所属期和系统取整影响。若与税务或医保经办机构的缴费通知不一致，以经办机构正式记录和实际扣款为准。';

  return [
    { q: name + '灵活就业社保按较低基数每月交多少？', a: firstAnswer },
    { q: name + '灵活就业养老和医保基数为什么不一样？', a: medicalDifferenceAnswer },
    { q: name + '社保基数年中调整后，上半年按什么标准？', a: periodParts.join('') },
    { q: name + '社保基数是否等于经济补偿或离职补偿个税使用的平均工资？', a: wageAnswer },
    { q: name + '灵活就业社保计算器结果为什么和实际扣款不同？', a: actualAnswer }
  ];
}

function renderSources(record) {
  const pensionSource = record.pensionPeriod && record.pensionPeriod.source;
  const medicalSource = record.medicalPeriod && record.medicalPeriod.source;
  const wage = wageInfo(record);
  const severance = record.severanceUsage || {};
  const tax = record.taxUsage || {};

  const items = [];
  items.push('<li><strong>养老缴费依据：</strong>'
    + sourceLink(record.sourcePensionUrl, domainOf(record.sourcePensionUrl))
    + (pensionSource && pensionSource.verifiedAt ? '（核验日期：' + esc(pensionSource.verifiedAt) + '）' : '')
    + '</li>');
  items.push('<li><strong>医保缴费依据：</strong>'
    + sourceLink(record.sourceMedicalUrl, domainOf(record.sourceMedicalUrl))
    + (medicalSource && medicalSource.verifiedAt ? '（核验日期：' + esc(medicalSource.verifiedAt) + '）' : '')
    + '</li>');

  if (wage && wage.wage.source && wage.wage.source.url) {
    items.push('<li><strong>工资口径来源：</strong>'
      + sourceLink(wage.wage.source.url, domainOf(wage.wage.source.url))
      + (wage.wage.source.verifiedAt ? '（核验日期：' + esc(wage.wage.source.verifiedAt) + '）' : '')
      + '</li>');
  }
  if (severance.evidenceUrl) {
    items.push('<li><strong>经济补偿用途依据：</strong>' + sourceLink(severance.evidenceUrl) + '</li>');
  }
  if (tax.evidenceUrl) {
    items.push('<li><strong>个税规则/税务依据：</strong>' + sourceLink(tax.evidenceUrl) + '</li>');
  }
  if (tax.filingGuideUrl) {
    items.push('<li><strong>扣缴端申报指引参考：</strong>' + sourceLink(tax.filingGuideUrl) + '</li>');
  }

  return '<ul class="city-source-list">' + items.join('') + '</ul>';
}

function renderCompensationSection(record) {
  const wage = wageInfo(record);
  const severance = record.severanceUsage || {};
  const tax = record.taxUsage || {};

  return [
    '<section class="panel">',
    '  <h2 class="panel-title">社保基数、补偿封顶和个税免税不要混用</h2>',
    wage ? '  <p>当前工资参考序列为<strong>“' + esc(wage.wage.basisLabel) + '”</strong>，' + esc(wage.text) + '。</p>' : '',
    '  <h3 class="city-subtitle">经济补偿口径</h3>',
    '  <p>' + esc(severance.note || '经济补偿封顶口径以当地人社部门最新规则为准。') + '</p>',
    severance.evidenceUrl ? '  <p>' + sourceLink(severance.evidenceUrl, '查看经济补偿用途官方依据') + '</p>' : '',
    '  <h3 class="city-subtitle">离职补偿金个税口径</h3>',
    '  <p>' + esc(tax.note || '离职补偿金个税免税口径以主管税务机关和自然人电子税务局扣缴端结果为准。') + '</p>',
    tax.evidenceUrl ? '  <p>' + sourceLink(tax.evidenceUrl, '查看个税规则或税务机关说明') + '</p>' : '',
    tax.filingGuideUrl ? '  <p>' + sourceLink(tax.filingGuideUrl, '查看扣缴端申报操作参考') + '</p>' : '',
    '  <p><a class="city-text-link" href="city-wage-caliber-table.html">查看25城工资口径、补偿封顶与个税用途对比表 →</a></p>',
    '</section>'
  ].filter(Boolean).join('\n');
}

function cityCard(config) {
  const record = byId[config.id];
  return '<a class="related-card" href="' + config.slug + '-flexible-social-security-guide.html">'
    + '<h3>' + esc(record.name) + '灵活就业指南</h3>'
    + '<p>' + esc(config.card) + '</p>'
    + '</a>';
}

function renderCitySwitch(currentId) {
  const links = CITY_CONFIG
    .filter(function (c) { return c.id !== currentId; })
    .map(function (c) {
      const r = byId[c.id];
      return '<a class="city-chip" href="' + c.slug + '-flexible-social-security-guide.html">'
        + esc(r.name) + '</a>';
    });
  return '<div class="city-link-cloud">' + links.join('') + '</div>';
}

const COMPARISON_PATH = path.join(toolsDir, 'flexible-social-security-comparison.html');
const COMPARISON_CARDS_START = '<!-- CITY_GUIDE_CARDS_START -->';
const COMPARISON_CARDS_END = '<!-- CITY_GUIDE_CARDS_END -->';
const COMPARISON_INDENT = '          ';

function updateComparisonGuideCards() {
  const html = fs.readFileSync(COMPARISON_PATH, 'utf8');
  const start = html.indexOf(COMPARISON_CARDS_START);
  const end = html.indexOf(COMPARISON_CARDS_END);
  if (start < 0 || end < 0 || end < start) {
    throw new Error('对照表缺少城市指南内链标记：' + COMPARISON_CARDS_START + ' / ' + COMPARISON_CARDS_END);
  }

  const cards = CITY_CONFIG.map(function (config) {
    return COMPARISON_INDENT + cityCard(config);
  }).join('\n');

  fs.writeFileSync(
    COMPARISON_PATH,
    html.slice(0, start + COMPARISON_CARDS_START.length)
      + '\n' + cards + '\n' + COMPARISON_INDENT
      + html.slice(end),
    'utf8'
  );
}

function renderPage(config) {
  const record = byId[config.id];
  if (!record) throw new Error('缺少城市数据：' + config.id);

  const example = lowerExample(record);
  const faqs = buildFaqs(config, record, example);
  const rawPolicyNotes = buildRawPolicyNotes(record);
  const year = String(record.effectiveFrom || dataMonth).slice(0, 4);
  const fileName = config.slug + '-flexible-social-security-guide.html';
  const canonical = SITE_ORIGIN + '/tools/' + fileName;
  const calcHref = calculatorUrl(record.name);
  const medicalPeriodText = record.medicalEffectiveFrom
    ? record.medicalEffectiveFrom + ' 起执行'
    : '起始月份待核（当前快照）';

  const seoTitle = record.name + '灵活就业社保一个月交多少？' + year + '养老医保基数与来源';
  const seoDescription = '按' + record.periodLabel + '：' + record.name
    + '养老基数' + money(record.pensionMin) + '–' + money(record.pensionMax)
    + '元、费率' + money(record.pensionRate) + '%；' + medicalPlain(record)
    + '。附下限测算、官方来源、历史期间提示和计算器入口。';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首页', item: SITE_ORIGIN + '/' },
          {
            '@type': 'ListItem',
            position: 2,
            name: '灵活就业社保计算器',
            item: SITE_ORIGIN + '/tools/flexible-social-security-calculator.html'
          },
          { '@type': 'ListItem', position: 3, name: record.name + '指南', item: canonical }
        ]
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map(function (faq) {
          return {
            '@type': 'Question',
            name: faq.q,
            acceptedAnswer: { '@type': 'Answer', text: faq.a }
          };
        })
      }
    ]
  };

  const localNotes = Array.isArray(config.focus) ? config.focus : [];

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <script>(function(){var h=location.hostname;if(location.protocol==='file:'||h===''||h==='localhost'||h==='127.0.0.1'||h==='::1'||h==='[::1]'){return;}if(h==='crfmc.com.cn'){return;}location.replace('https://crfmc.com.cn'+location.pathname+location.search+location.hash);})();</script>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(seoTitle)} - 有尺・金融工具</title>
  <meta name="description" content="${esc(seoDescription)}">
  <meta name="keywords" content="${esc(record.name)}灵活就业社保,${esc(record.name)}社保缴费基数,${esc(record.name)}灵活就业医保,${esc(year)}社保标准,${esc(record.name)}社保计算器">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(seoTitle)}">
  <meta property="og:description" content="${esc(seoDescription)}">
  <meta property="og:url" content="${esc(canonical)}">
  <link rel="stylesheet" href="../css/style.css">
  <link rel="icon" href="../favicon.ico">
  <link rel="icon" type="image/svg+xml" href="../favicon.svg">
  <link rel="apple-touch-icon" href="../apple-touch-icon.png">
  <script>
  var _hmt = _hmt || [];
  (function() {
    var hm = document.createElement("script");
    hm.src = "https://hm.baidu.com/hm.js?6d14c9fbed4a555dbcdbe761c8fcf4be";
    var s = document.getElementsByTagName("script")[0];
    s.parentNode.insertBefore(hm, s);
  })();
  </script>
  <style>
    .city-meta { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 12px 0 18px; color: var(--color-text-sub); font-size: 13px; }
    .city-meta span { display: inline-flex; gap: 4px; }
    .city-metric-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 18px 0; }
    .city-metric { border: 1px solid var(--border-color, #e5e7eb); border-radius: 12px; padding: 14px; background: var(--color-card-bg, #fff); }
    .city-metric .label { display: block; font-size: 12px; color: var(--color-text-sub); margin-bottom: 6px; }
    .city-metric .value { display: block; font-size: 22px; line-height: 1.25; font-weight: 700; color: var(--color-text); }
    .city-metric .unit { font-size: 12px; font-weight: 400; color: var(--color-text-sub); margin-left: 3px; }
    .city-cta-row { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0 10px; }
    .city-btn { display: inline-block; padding: 10px 18px; border-radius: 10px; text-decoration: none; font-weight: 600; font-size: 14px; }
    .city-btn-primary { background: var(--color-primary, #2563eb); color: #fff; }
    .city-btn-secondary { border: 1px solid var(--color-primary, #2563eb); color: var(--color-primary, #2563eb); background: transparent; }
    .city-small-note { font-size: 12.5px; color: var(--color-text-sub); line-height: 1.8; }
    .city-subtitle { margin: 18px 0 6px; font-size: 15px; }
    .city-note-inline { color: var(--color-text-sub); font-size: 13px; }
    .city-source-list { padding-left: 20px; line-height: 1.9; font-size: 13.5px; color: var(--color-text-sub); }
    .city-source-list a, .city-text-link { color: var(--color-primary); text-decoration: underline; word-break: break-all; }
    .city-faq h3 { margin: 16px 0 6px; font-size: 15px; color: var(--color-text); }
    .city-faq h3:first-child { margin-top: 0; }
    .city-faq p { margin: 0; font-size: 13.5px; line-height: 1.9; color: var(--color-text-sub); }
    .city-link-cloud { display: flex; flex-wrap: wrap; gap: 8px; }
    .city-chip { display: inline-flex; align-items: center; padding: 6px 12px; border: 1px solid var(--border-color, #e5e7eb); border-radius: 999px; color: var(--color-primary, #2563eb); font-size: 13px; text-decoration: none; background: var(--color-card-bg, #fff); }
    .city-chip:hover { border-color: var(--color-primary, #2563eb); }
    .city-data-details { margin-top: 14px; border-top: 1px solid var(--border-color, #e5e7eb); padding-top: 12px; }
    .city-data-details summary { cursor: pointer; font-weight: 600; font-size: 13.5px; color: var(--color-text); }
    .city-data-details p { margin: 10px 0 0; font-size: 12.5px; line-height: 1.85; color: var(--color-text-sub); }
    .city-data-details a { color: var(--color-primary); text-decoration: underline; word-break: break-all; }
    @media (max-width: 768px) {
      .city-metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .city-metric .value { font-size: 19px; }
    }
  </style>
</head>
<body>
  <header class="navbar">
    <div class="navbar-inner">
      <a class="navbar-brand" href="../index.html">有尺・金融工具</a>
      <nav class="navbar-menu">
        <a href="../index.html">首页</a>
        <a href="../index.html#flex-severance">灵活就业</a>
        <a href="../index.html#salary-tax">工资个税</a>
        <a href="../index.html#social-pension">社保养老</a>
        <a href="../index.html#property-loan">房产贷款</a>
        <a href="../index.html#personal-finance">理财储蓄</a>
      </nav>
    </div>
  </header>

  <main class="main">
    <div class="container">
      <div class="tool-header">
        <nav class="breadcrumb" aria-label="面包屑导航">
          <a href="../index.html">首页</a>
          <span class="breadcrumb-sep">&gt;</span>
          <a href="flexible-social-security-comparison.html">灵活就业社保对照</a>
          <span class="breadcrumb-sep">&gt;</span>
          <span class="breadcrumb-current">${esc(record.name)}指南</span>
        </nav>
        <h1>${esc(record.name)}灵活就业社保缴费标准与测算指南（${esc(year)}）</h1>
        <p>${esc(config.lead)}</p>
      </div>

      <section class="panel">
        <h2 class="panel-title">一页看懂：当前基数与下限测算</h2>
        <div class="city-meta">
          <span><strong>养老期间：</strong>${esc(record.periodLabel)}</span>
          <span><strong>医保期间：</strong>${esc(medicalPeriodText)}</span>
          <span><strong>数据更新：</strong>${esc(data.meta.updatedAt)}</span>
          <span><strong>页面整理：</strong>${esc(PAGE_DATE)}</span>
        </div>

        <div class="city-metric-grid">
          <div class="city-metric">
            <span class="label">养老基数下限</span>
            <span class="value">${money(record.pensionMin)}<span class="unit">元/月</span></span>
          </div>
          <div class="city-metric">
            <span class="label">养老月缴（下限×${money(record.pensionRate)}%）</span>
            <span class="value">${money(example.pensionMonthly, 2)}<span class="unit">元</span></span>
          </div>
          <div class="city-metric">
            <span class="label">医保${record.medicalMode === 'fixed' ? '固定月缴' : '下限月缴参考'}</span>
            <span class="value">${money(example.medicalMonthly, 2)}<span class="unit">元</span></span>
          </div>
          <div class="city-metric">
            <span class="label">养老+医保下限合计</span>
            <span class="value">${money(example.totalMonthly, 2)}<span class="unit">元/月</span></span>
          </div>
        </div>

        <p class="city-small-note">
          静态示例假设：养老保险按下限基数、费率 ${money(record.pensionRate)}% 计算；${esc(example.medicalClause)}。
          按当前标准连续 12 个月不变的年化参考约 <strong>${money(example.totalYearly, 2)} 元</strong>，并非费款所属期不完整时的自然年实际合计。若医保按个人实际申报工资计算、存在其他附加费用，或选择更高养老档次，金额会变化。
        </p>

        <div class="city-cta-row">
          <a class="city-btn city-btn-primary" href="${esc(calcHref)}">按100%目标档打开计算器</a>
          <a class="city-btn city-btn-secondary" href="flexible-social-security-comparison.html">查看25城对照表</a>
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">${esc(record.name)}养老和医保缴费参数</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">险种</th>
                <th scope="col">当前参数</th>
                <th scope="col">期间/口径</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>职工养老保险</td>
                <td>基数 ${money(record.pensionMin)}–${money(record.pensionMax)} 元/月；个人缴费比例 ${money(record.pensionRate)}%</td>
                <td>${esc(record.periodLabel)}；起始月 ${esc(record.effectiveFrom || '待核')}</td>
              </tr>
              <tr>
                <td>职工医疗保险</td>
                <td>${medicalHtml(record)}</td>
                <td>${esc(medicalPeriodText)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">本地执行口径与历史期间提示</h2>
        <ul class="city-source-list">
          ${localNotes.map(function (note) { return '<li>' + esc(note) + '</li>'; }).join('')}
          <li>参保登记条件、户籍或居住证要求、缴费渠道、是否允许养老/医保分别缴纳，以${esc(record.name)}社保、医保和税务经办机构最新规则为准。</li>
        </ul>
        ${rawPolicyNotes.length ? `
        <details class="city-data-details">
          <summary>展开完整政策备注、执行期间与来源限制</summary>
          ${rawPolicyNotes.map(function (item) {
            return '<p><strong>' + esc(item.label) + '：</strong>' + formatPolicyText(item.text) + '</p>';
          }).join('')}
        </details>` : ''}
      </section>

      <section class="panel">
        <h2 class="panel-title">计算过程示例</h2>
        <p><strong>第一步：养老月缴。</strong>按下限基数 ${money(example.pensionBase)} 元 × ${money(record.pensionRate)}%，约为 ${money(example.pensionMonthly, 2)} 元/月。</p>
        <p><strong>第二步：医保费用。</strong>${esc(example.medicalClause)}。</p>
        <p><strong>第三步：合计与连续 12 个月参考。</strong>两项合计约 ${money(example.totalMonthly, 2)} 元/月；若当前标准连续 12 个月不变，年化参考约为 ${money(example.totalYearly, 2)} 元，并非费款所属期不完整时的自然年实际合计。基数调整、附加费用、补缴或实际申报工资变化时，应重新计算。</p>
        <p><a class="city-text-link" href="${esc(calcHref)}">进入计算器（默认按 100% 目标档打开，进入后可切换档次或输入基数）→</a></p>
      </section>

      ${renderCompensationSection(record)}

      <section class="panel">
        <h2 class="panel-title">官方来源与核验</h2>
        ${renderSources(record)}
        <p class="city-small-note">来源链接指向人社、医保、税务、统计等官方网页；若官方页面后续更新或调整执行期间，以最新公告和缴费系统为准。</p>
      </section>

      <section class="panel city-faq">
        <h2 class="panel-title">${esc(record.name)}灵活就业社保常见问题</h2>
        ${faqs.map(function (faq) {
          return '<h3>' + esc(faq.q) + '</h3><p>' + esc(faq.a) + '</p>';
        }).join('')}
      </section>

      <section class="panel related-tax">
        <h2 class="panel-title">相关工具</h2>
        <div class="related-grid">
          <a class="related-card" href="${esc(calcHref)}">
            <h3>${esc(record.name)}灵活就业社保计算器</h3>
            <p>切换缴费档次、自定义基数并估算养老医保月缴额</p>
          </a>
          <a class="related-card" href="flexible-social-security-comparison.html">
            <h3>25城社保缴费对照表</h3>
            <p>横向比较养老、医保参数、执行月份和官方来源</p>
          </a>
          <a class="related-card" href="city-wage-caliber-table.html">
            <h3>工资口径与用途对比表</h3>
            <p>区分社保基数、补偿封顶和离职个税免税口径</p>
          </a>
          <a class="related-card" href="severance-pay-tax-calculator.html">
            <h3>离职补偿金个税计算器</h3>
            <p>测算一次性补偿收入的个税参考金额</p>
          </a>
        </div>
      </section>

      <section class="panel related-tax">
        <h2 class="panel-title">其他城市指南</h2>
        ${renderCitySwitch(config.id)}
      </section>
    </div>
  </main>

  <footer class="footer">
    <div class="compliance">
      <strong>合规声明：</strong>本页面仅提供数据整理与计算参考，不构成社保申报、税务、法律或投资建议；实际缴费和待遇以当地经办机构核定为准。
    </div>
    <div class="footer-copy">有尺・金融工具 · 计算结果仅供参考</div>
    <div class="footer-nav">
      <a href="../privacy.html">隐私政策</a>
      <span class="sep">|</span>
      <a href="../disclaimer.html">免责声明</a>
      <span class="sep">|</span>
      <a href="../about.html">关于我们</a>
      <span class="sep">|</span>
      <a href="../contact.html">联系我们</a>
    </div>
    <div class="footer-copy">© 2026 有尺・金融工具 版权所有</div>
  </footer>

  <script type="application/ld+json">
  ${JSON.stringify(jsonLd, null, 2).replace(/</g, '\\u003c')}
  </script>
</body>
</html>
`;
}

const configuredIds = new Set(CITY_CONFIG.map(function (c) { return c.id; }));
const dataIds = details.map(function (item) { return item.id; });
const missingConfig = dataIds.filter(function (id) { return !configuredIds.has(id); });
const extraConfig = CITY_CONFIG.map(function (c) { return c.id; }).filter(function (id) { return !byId[id]; });
if (missingConfig.length || extraConfig.length || CITY_CONFIG.length !== details.length) {
  throw new Error('城市配置与数据层不一致：缺配置 ' + missingConfig.join('、')
    + '；多余配置 ' + extraConfig.join('、'));
}

const written = [];
CITY_CONFIG.forEach(function (config) {
  const fileName = config.slug + '-flexible-social-security-guide.html';
  const outputPath = path.join(toolsDir, fileName);
  fs.writeFileSync(outputPath, renderPage(config).replace(/[ \t]+(?=\r?\n)/g, ''), 'utf8');
  written.push(fileName);
});

updateComparisonGuideCards();

console.log('已生成城市 SEO 页面：');
written.forEach(function (fileName) { console.log(' - tools/' + fileName); });
console.log('已更新 tools/flexible-social-security-comparison.html 城市指南内链：' + CITY_CONFIG.length + ' 个');
