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

  /**
   * 全局禁用数字输入框滚轮改值。
   * 滚轮发生在已聚焦的 number 输入框上时先移除焦点，避免误改金额、年限等参数；
   * 不调用 preventDefault，保留页面本身的滚动。事件委托对后续动态生成的输入框同样生效。
   */
  document.addEventListener('wheel', function (event) {
    var target = event.target;
    if (!target || target.tagName !== 'INPUT' || target.type !== 'number') return;
    if (document.activeElement !== target) return;
    target.blur();
  }, { passive: true, capture: true });

  /* =============================================================
   * 分类与工具注册表（单一事实源）
   * 说明：
   *   - CATEGORIES / TOOLS 是全站分类与工具元数据的唯一来源，
   *     首页分类、工具卡片、相关推荐等后续均应从本表取数，不在各页面散写。
   *   - 本表只存展示/导航用的元数据，计算参数（税率、基数、公式等）
   *     不放入本表，仍留在各工具页的业务脚本里。
   *   - 纯静态数据，不发起任何网络请求。
   * 校验规则（后续脚本引用时自行验证，这里以注释声明约束）：
   *   1. 每个 TOOLS 条目的 category 必须能在 CATEGORIES 中找到对应 id；
   *   2. 同一 slug 不得在 TOOLS 中重复出现。
   * ============================================================= */

  // 全站分类：顺序即页面展示顺序，anchor 对应首页锚点，navLabel 用于顶部导航短标签
  FinanceTools.CATEGORIES = [
    { id: 'flex-severance',    name: '灵活就业与离职补偿', anchor: '#flex-severance',   navLabel: '灵活就业' },
    { id: 'salary-tax',        name: '工资薪金与劳务个税', anchor: '#salary-tax',       navLabel: '工资个税' },
    { id: 'social-pension',    name: '社保与养老',         anchor: '#social-pension',   navLabel: '社保养老' },
    { id: 'property-loan',     name: '房产与贷款',         anchor: '#property-loan',    navLabel: '房产贷款' },
    { id: 'personal-finance',  name: '家庭理财与储蓄',     anchor: '#personal-finance', navLabel: '理财储蓄' },
    { id: 'project-invest',    name: '项目投融资测算',     anchor: '#project-invest',   navLabel: '项目投资' },
    { id: 'business-tax',      name: '企业财税',           anchor: '#business-tax',     navLabel: '企业财税' }
  ];

  // 全站工具：slug 为文件名去掉 .html，description 取自首页工具卡片现有文案
  FinanceTools.TOOLS = [
    // flex-severance 灵活就业与离职补偿
    { slug: 'flexible-social-security-calculator', name: '灵活就业社保缴费计算器', category: 'flex-severance', description: '25城默认参数，测算养老医保缴费金额', related: ['severance-compensation-calculator', 'severance-pay-tax-calculator'] },
    { slug: 'severance-compensation-calculator',   name: '离职补偿金计算器',       category: 'flex-severance', description: 'N / 2N 与代通知金测算，自动处理高薪封顶', related: ['flexible-social-security-calculator', 'severance-pay-tax-calculator'] },
    { slug: 'severance-pay-tax-calculator',        name: '离职补偿金个税计算器',   category: 'flex-severance', description: '一次性经济补偿金个税测算', related: ['flexible-social-security-calculator', 'severance-compensation-calculator'] },

    // salary-tax 工资薪金与劳务个税
    { slug: 'salary-tax',             name: '工资个税计算器',     category: 'salary-tax', description: '按累计预扣法计算工资薪金个人所得税，支持五险一金与专项附加扣除，输出每月到手工资。', related: ['year-end-bonus-tax', 'annual-tax-calculator', 'labor-remuneration-tax', 'tax-reverse-calculator'] },
    { slug: 'year-end-bonus-tax',     name: '年终奖个税对比计算器', category: 'salary-tax', description: '同时测算单独计税与合并计税的个税，给出两者差额并推荐更划算的方式。', related: ['salary-tax', 'annual-tax-calculator', 'labor-remuneration-tax', 'tax-reverse-calculator'] },
    { slug: 'annual-tax-calculator',  name: '个税年度汇算计算器', category: 'salary-tax', description: '全年综合所得汇算补退税测算', related: ['salary-tax', 'year-end-bonus-tax', 'labor-remuneration-tax', 'tax-reverse-calculator'] },
    { slug: 'labor-remuneration-tax', name: '劳务报酬个税计算器', category: 'salary-tax', description: '按次测算劳务报酬的应纳税所得额、应预扣预缴个税与税后实际到手金额。', related: ['salary-tax', 'year-end-bonus-tax', 'annual-tax-calculator', 'tax-reverse-calculator'] },
    { slug: 'tax-reverse-calculator', name: '税后工资反推税前计算器', category: 'salary-tax', description: '已知税后收入反推税前工资与个税', related: ['salary-tax', 'year-end-bonus-tax', 'annual-tax-calculator', 'labor-remuneration-tax'] },

    // social-pension 社保与养老
    { slug: 'social-security-calculator', name: '五险一金计算器', category: 'social-pension', description: '测算个人五险一金缴费明细与税前扣除额', related: ['pension-retirement-calculator', 'personal-pension-tax-calculator'] },
    { slug: 'pension-retirement-calculator', name: '养老金（退休待遇）测算器', category: 'social-pension', description: '按缴费年限、平均缴费指数、个人账户储存额与退休年龄，测算基础养老金、个人账户养老金，中人可加算过渡性养老金。', related: ['social-security-calculator', 'personal-pension-tax-calculator'] },
    { slug: 'personal-pension-tax-calculator', name: '个人养老金节税测算', category: 'social-pension', description: '按 12000 元年度税前扣除限额与边际税率，测算个人养老金缴费期节税额、领取环节 3% 税负与净税优，支持多年缴费估算。', related: ['social-security-calculator', 'pension-retirement-calculator'] },

    // property-loan 房产与贷款
    { slug: 'loan-calculator',             name: '贷款月供计算器',   category: 'property-loan', description: '等额本息与等额本金对比：月供、首月月供、每月递减金额、总利息及利息差额。', related: ['loan-prepayment-calculator', 'housing-fund-loan-calculator', 'lpr-calculator', 'rental-tax-calculator'] },
    { slug: 'loan-prepayment-calculator',  name: '提前还款计算器',   category: 'property-loan', description: '缩短年限与减少月供两种方案对比', related: ['loan-calculator', 'housing-fund-loan-calculator', 'lpr-calculator', 'rental-tax-calculator'] },
    { slug: 'housing-fund-loan-calculator',name: '公积金贷款计算器', category: 'property-loan', description: '公积金贷款月供与总利息测算', related: ['loan-calculator', 'loan-prepayment-calculator', 'lpr-calculator', 'rental-tax-calculator'] },
    { slug: 'lpr-calculator',              name: '房贷LPR利率换算计算器', category: 'property-loan', description: 'LPR加点算实际利率与月供', related: ['loan-calculator', 'loan-prepayment-calculator', 'housing-fund-loan-calculator', 'rental-tax-calculator'] },
    { slug: 'rental-tax-calculator',       name: '房屋租金税费计算器', category: 'property-loan', description: '测算个人出租住房的增值税、房产税、个税与综合税费，输出税后到手租金。', related: ['loan-calculator', 'loan-prepayment-calculator', 'housing-fund-loan-calculator', 'lpr-calculator'] },

    // personal-finance 家庭理财与储蓄
    { slug: 'compound-calculator',    name: '复利定投计算器',           category: 'personal-finance', description: '按每月固定投入与年化收益率，测算若干年后的期末总资产、总收益与收益占比。', related: ['one-time-finance', 'saving-goal', 'fund-profit-calculator', 'dividend-yield-calculator'] },
    { slug: 'one-time-finance',       name: '一次性理财到期收益计算器', category: 'personal-finance', description: '输入本金、年化收益率与持有天数，测算到期本息总额与总收益金额。', related: ['compound-calculator', 'saving-goal', 'fund-profit-calculator', 'dividend-yield-calculator'] },
    { slug: 'saving-goal',            name: '目标储蓄规划器',           category: 'personal-finance', description: '已知目标金额与储蓄年限，反推每月需存入金额与累计总投入。', related: ['compound-calculator', 'one-time-finance', 'fund-profit-calculator', 'dividend-yield-calculator'] },
    { slug: 'fund-profit-calculator', name: '基金持仓盈亏计算器',       category: 'personal-finance', description: '按成本净值与当前净值测算持仓总成本、当前市值、浮动盈亏与盈亏比例。', related: ['compound-calculator', 'one-time-finance', 'saving-goal', 'dividend-yield-calculator'] },
    { slug: 'dividend-yield-calculator', name: '股息率与分红再投资计算器', category: 'personal-finance', description: '测算股息率与分红再投复利收益', related: ['compound-calculator', 'one-time-finance', 'saving-goal', 'fund-profit-calculator'] },

    // project-invest 项目投融资测算
    { slug: 'irr-calculator',                   name: 'IRR 内部收益率计算器',   category: 'project-invest', description: '按初始投资与每年现金流回款，迭代求解项目年化内部收益率与静态回本年限。', related: ['npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'npv-calculator',                   name: 'NPV 净现值计算器',       category: 'project-invest', description: '输入初始投资、折现率与第 1~10 年现金流，计算项目净现值与累计现金流总额。', related: ['irr-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'payback-period-calculator',        name: '静态投资回收期测算器',   category: 'project-invest', description: '逐年累计净现金流，定位由负转正的年份，测算项目回本周期与期末累计现金流。', related: ['irr-calculator', 'npv-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'break-even-calculator',            name: '盈亏平衡点测算器',       category: 'project-invest', description: '按固定成本与单品售价、变动成本，测算保本销量、保本销售额与边际贡献率。', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'equity-dilution-calculator',       name: '股权稀释简易测算器',     category: 'project-invest', description: '按投前估值与融资金额，测算融资后总股本、创始人持股比例与新投资者持股比例。', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'time-value-money',                 name: '货币时间价值计算器',     category: 'project-invest', description: '支持算终值与算现值两种模式切换，完成复利终值与复利现值的换算。', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'convertible-bond-value', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'convertible-bond-value',           name: '可转债转股价值计算器',   category: 'project-invest', description: '计算可转债的转股价值与转股溢价率，判断相对正股的估值高低。', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-yield', 'convertible-bond-call-calculator'] },
    { slug: 'convertible-bond-yield',           name: '可转债到期保本收益计算器', category: 'project-invest', description: '按票面利率与到期赎回价测算持有到期的总利息、本息合计与到期年化收益率。', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-call-calculator'] },
    { slug: 'convertible-bond-call-calculator', name: '可转债强赎价格测算器',   category: 'project-invest', description: '测算正股强赎触发价与风险', related: ['irr-calculator', 'npv-calculator', 'payback-period-calculator', 'break-even-calculator', 'equity-dilution-calculator', 'time-value-money', 'convertible-bond-value', 'convertible-bond-yield'] },

    // business-tax 企业财税
    { slug: 'vat-simple-calculator',   name: '增值税简易测算计算器', category: 'business-tax', description: '输入含税收入与征收率，换算不含税收入并测算应交增值税税额。', related: ['stamp-duty-calculator', 'business-income-tax', 'corporate-income-tax'] },
    { slug: 'stamp-duty-calculator',   name: '企业印花税测算计算器', category: 'business-tax', description: '选择应税税目并输入合同计税金额，快速测算应交印花税金额。', related: ['vat-simple-calculator', 'business-income-tax', 'corporate-income-tax'] },
    { slug: 'business-income-tax',     name: '经营所得个税计算器',   category: 'business-tax', description: '按五级超额累进税率测算经营所得个税，输出应缴税额与实际税负率。', related: ['vat-simple-calculator', 'stamp-duty-calculator', 'corporate-income-tax'] },
    { slug: 'corporate-income-tax',    name: '企业所得税简易计算器', category: 'business-tax', description: '自动区分小型微利与一般企业口径，测算年度所得税额、适用税率与税后利润。', related: ['vat-simple-calculator', 'stamp-duty-calculator', 'business-income-tax'] }
  ];

  // 自动回填 related：同分类内除自身外的其他工具 slug（后续步骤再人工细化）
  (function populateRelated() {
    var i, j, tool, others;
    for (i = 0; i < FinanceTools.TOOLS.length; i++) {
      tool = FinanceTools.TOOLS[i];
      others = [];
      for (j = 0; j < FinanceTools.TOOLS.length; j++) {
        if (j !== i && FinanceTools.TOOLS[j].category === tool.category) {
          others.push(FinanceTools.TOOLS[j].slug);
        }
      }
      tool.related = others;
    }
  })();

  // 按 slug 取工具条目
  FinanceTools.getToolBySlug = function (slug) {
    for (var i = 0; i < FinanceTools.TOOLS.length; i++) {
      if (FinanceTools.TOOLS[i].slug === slug) {
        return FinanceTools.TOOLS[i];
      }
    }
    return undefined;
  };

  // 按 id 取分类条目
  FinanceTools.getCategoryById = function (id) {
    for (var i = 0; i < FinanceTools.CATEGORIES.length; i++) {
      if (FinanceTools.CATEGORIES[i].id === id) {
        return FinanceTools.CATEGORIES[i];
      }
    }
    return undefined;
  };

  // 挂载到全局，供各工具页使用
  global.FinanceTools = FinanceTools;
})(window);
