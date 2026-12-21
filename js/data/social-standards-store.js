(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./social-standards.js'));
  } else {
    root.FinanceTools = root.FinanceTools || {};
    root.FinanceTools.SocialStandards = factory(root.FinanceTools.SOCIAL_DATA);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (data) {
  'use strict';

  var LEGACY_FIELDS = [
    'name',
    'pensionMin',
    'pensionMax',
    'pensionRate',
    'medicalMode',
    'medicalFixed',
    'medicalExtraMonthly',
    'medicalMin',
    'medicalMax',
    'medicalRate',
    'medicalNote',
    'medicalRef',
    'levels',
    'levelHint'
  ];

  var COMP_FIELDS = [
    'id',
    'name',
    'province',
    'regionCode',
    'avgWageCompMonthly',
    'avgWageCompYearly',
    'compWageYear',
    'compWageBasis',
    'compConfidence',
    'taxUsage',
    'sourceCompUrl',
    'compPublishedAt',
    'compDocumentDate',
    'compUsageEvidenceUrl',
    'compVerifiedAt',
    'compRemark'
  ];

  function monthKey(date) {
    if (typeof date === 'string') return date.slice(0, 7);
    var y = date.getFullYear();
    var m = date.getMonth() + 1;
    return y + '-' + (m < 10 ? '0' + m : String(m));
  }

  function isActive(record, key) {
    var from = record.effectiveFrom;
    var to = record.effectiveTo;
    if (from && from > key) return false;
    if (to && to < key) return false;
    return true;
  }

  function getActiveRecords(date) {
    var key = monthKey(date || new Date());
    var latestByName = {};
    var order = [];

    (data.records || []).forEach(function (record) {
      if (record.enabled === false || !isActive(record, key)) return;

      if (!Object.prototype.hasOwnProperty.call(latestByName, record.name)) {
        order.push(record.name);
        latestByName[record.name] = record;
        return;
      }

      var current = latestByName[record.name];
      if ((record.effectiveFrom || '') >= (current.effectiveFrom || '')) {
        latestByName[record.name] = record;
      }
    });

    return order.map(function (name) {
      return latestByName[name];
    });
  }

  function toLegacyCity(record) {
    var city = {};
    LEGACY_FIELDS.forEach(function (field) {
      if (record[field] !== undefined) city[field] = record[field];
    });
    return city;
  }

  function toCompensationRecord(record) {
    var item = {};
    COMP_FIELDS.forEach(function (field) {
      if (record[field] !== undefined) item[field] = record[field];
    });
    return item;
  }

  function getRegionList(date) {
    return getActiveRecords(date).map(function (record) {
      return {
        id: record.id,
        name: record.name,
        hasCompensation: record.avgWageCompMonthly != null
      };
    });
  }

  function getCompensationRecords(date) {
    return getActiveRecords(date)
      .filter(function (record) {
        return record.avgWageCompMonthly != null || record.avgWageCompYearly != null;
      })
      .map(toCompensationRecord);
  }

  function getCompensationMap(date) {
    var map = {};
    getCompensationRecords(date).forEach(function (item) {
      map[item.name] = item;
    });
    return map;
  }

  function getCities(date) {
    return getActiveRecords(date).map(toLegacyCity);
  }

  function getCityMap(date) {
    var map = {};
    getCities(date).forEach(function (city) {
      map[city.name] = city;
    });
    return map;
  }

  // 来源面板需要保留来源链接、核验日期、口径备注等审计字段；
  // 这些字段不参与既有计算映射，因此单独提供详情记录，避免 getCities() 字段无限膨胀。
  function getSocialDetails(date) {
    // 当前详情面板只读数据，直接返回生效记录，避免引入 Object.assign 等额外兼容处理。
    return getActiveRecords(date);
  }

  function getSocialDetailMap(date) {
    var map = {};
    getSocialDetails(date).forEach(function (record) {
      map[record.name] = record;
    });
    return map;
  }

  function getMeta() {
    return data.meta || {};
  }

  // ---------- 工资口径分组与用途指引 ----------
  // 统计口径：统计局劳动工资统计中的非私营在岗/就业人员、城镇单位在岗等序列。
  // 人社/税务口径：全口径就业人员平均工资、人社职工月平均工资、税务取整公布口径。
  var WAGE_GROUP_BY_BASIS = {
    'urban-non-private-on-duty': 'statistics',
    'urban-non-private-employed': 'statistics',
    'urban-unit-on-duty': 'statistics',
    'on-duty-monthly-official': 'statistics',
    'full-caliber-employment': 'hr-tax',
    'all-employees-monthly-official': 'hr-tax'
  };

  var WAGE_GROUP_LABELS = {
    statistics: '统计口径',
    'hr-tax': '人社/税务口径',
    unknown: '口径待确认'
  };

  var WAGE_SCOPE_LABELS = {
    'urban-non-private-on-duty': '城镇非私营单位在岗职工平均工资',
    'urban-non-private-employed': '城镇非私营单位就业人员平均工资',
    'urban-unit-on-duty': '城镇单位在岗职工平均工资（可能含私营单位）',
    'all-employees-monthly-official': '官方公布全市职工月平均工资',
    'full-caliber-employment': '全口径城镇单位就业人员平均工资',
    'on-duty-monthly-official': '官方公布在岗职工工资（税务按统计年值取整发布月值）'
  };

  function resolveYearlyWage(record) {
    if (!record) return null;
    if (Number(record.avgWageCompYearly) > 0) return Number(record.avgWageCompYearly);
    if (Number(record.avgWageCompMonthly) > 0) {
      return Math.round(Number(record.avgWageCompMonthly) * 12);
    }
    return null;
  }

  function getWageCaliber(record) {
    if (!record) return null;
    var group = record.wageGroup || WAGE_GROUP_BY_BASIS[record.compWageBasis] || 'unknown';
    var yearly = resolveYearlyWage(record);
    return {
      group: group,
      groupLabel: WAGE_GROUP_LABELS[group] || WAGE_GROUP_LABELS.unknown,
      scope: record.compWageBasis || '',
      scopeLabel: WAGE_SCOPE_LABELS[record.compWageBasis] || '当地公布工资口径',
      monthly: Number(record.avgWageCompMonthly) > 0 ? Number(record.avgWageCompMonthly) : null,
      yearly: yearly,
      yearlySource: Number(record.avgWageCompYearly) > 0
        ? '年度值'
        : (Number(record.avgWageCompMonthly) > 0 ? '月值×12折算' : null)
    };
  }

  // comp 来自 getCompensationMap()，social 来自 getSocialDetailMap()。
  // 仅输出基于已维护字段的使用提示，不替代当地官方文件或税务/人社裁定。
  function getWageUsageGuide(comp, social) {
    comp = comp || {};
    social = social || {};

    var severanceCode = 'verify';
    var severanceText = '经济补偿“三倍封顶”适用工资序列以当地人社部门、裁判口径或官方文件为准，当前数值仅作参考。';

    if (comp.compConfidence === 'official') {
      severanceCode = 'official';
      severanceText = '现有来源明确用于补偿封顶，可作为测算参考；仍以最新解除劳动关系补偿政策和当地执行口径为准。';
    } else if (comp.compWageBasis === 'urban-non-private-on-duty') {
      severanceCode = 'common-reference';
      severanceText = '城镇非私营单位在岗职工工资是补偿封顶的常用参考口径；当地是否直接采用、按年还是按月折算，以人社或裁判口径为准。';
    } else if (comp.compWageBasis === 'urban-non-private-employed') {
      severanceCode = 'verify-employed';
      severanceText = '当前为非私营单位就业人员口径（可能包含劳务派遣等），并非单列在岗职工口径；补偿封顶是否采用需按当地裁判规则确认。';
    } else if (comp.compWageBasis === 'urban-unit-on-duty') {
      severanceCode = 'verify-mixed-unit';
      severanceText = '当前为城镇单位在岗职工口径，统计范围可能包含私营单位，与多数城市“非私营在岗”口径不同；补偿封顶适用口径需另行确认。';
    } else if (comp.compWageBasis === 'on-duty-monthly-official') {
      severanceCode = 'common-reference';
      severanceText = '在岗职工工资由税务部门按统计年值取整公布，是补偿封顶和个税免税常用参考；当地补偿封顶执行口径仍以人社或裁判规则为准。';
    } else if (comp.compWageBasis === 'full-caliber-employment' ||
               comp.compWageBasis === 'all-employees-monthly-official') {
      severanceCode = 'verify-hr-tax';
      severanceText = '当前为人社/税务公布的全口径、全市职工或取整月平均工资，未必是经济补偿封顶专用的非私营在岗口径；需核对当地补偿封顶文件。';
    }

    var taxCode = 'tax-authority';
    var taxText = '离职补偿金个税免税额度以主管税务机关执行的“当地上年职工平均工资”为准；当前工资可作测算参考，若税务采用其他统计口径需替换。';
    if (comp.taxUsage === 'official-tax-standard') {
      taxCode = 'official-tax-standard';
      taxText = '税务机关已按该工资口径公布一次性补偿收入个税免税标准；免税额度参考为年工资×3，具体执行期间和金额以最新税务通告为准。';
    }

    var pensionMin = Number(social.pensionMin) > 0 ? Number(social.pensionMin) : null;
    var pensionMax = Number(social.pensionMax) > 0 ? Number(social.pensionMax) : null;
    var socialCode = (pensionMin && pensionMax) ? 'pension-limits' : 'unknown';
    var socialText = (pensionMin && pensionMax)
      ? '企业职工基本养老保险缴费基数上下限为 ' + pensionMin + '–' + pensionMax + ' 元/月；医疗、失业、工伤及公积金基数可能另有口径，以当地社保、税务和公积金公告为准。'
      : '社保缴费基数上下限未完整维护，以当地社保、税务部门最新公告为准。';

    return {
      severance: { code: severanceCode, text: severanceText },
      incomeTax: { code: taxCode, text: taxText },
      socialBase: {
        code: socialCode,
        pensionMin: pensionMin,
        pensionMax: pensionMax,
        text: socialText
      }
    };
  }

  return {
    LEGACY_FIELDS: LEGACY_FIELDS,
    COMP_FIELDS: COMP_FIELDS,
    monthKey: monthKey,
    isActive: isActive,
    getActiveRecords: getActiveRecords,
    toLegacyCity: toLegacyCity,
    toCompensationRecord: toCompensationRecord,
    getRegionList: getRegionList,
    getCompensationRecords: getCompensationRecords,
    getCompensationMap: getCompensationMap,
    getCities: getCities,
    getCityMap: getCityMap,
    getSocialDetails: getSocialDetails,
    getSocialDetailMap: getSocialDetailMap,
    getMeta: getMeta,
    WAGE_GROUP_LABELS: WAGE_GROUP_LABELS,
    WAGE_SCOPE_LABELS: WAGE_SCOPE_LABELS,
    resolveYearlyWage: resolveYearlyWage,
    getWageCaliber: getWageCaliber,
    getWageUsageGuide: getWageUsageGuide
  };
});
