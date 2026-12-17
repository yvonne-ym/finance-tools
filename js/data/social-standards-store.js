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
    'sourceCompUrl',
    'compPublishedAt',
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
    getMeta: getMeta
  };
});
