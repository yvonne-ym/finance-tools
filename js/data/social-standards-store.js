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

  return {
    LEGACY_FIELDS: LEGACY_FIELDS,
    monthKey: monthKey,
    isActive: isActive,
    getActiveRecords: getActiveRecords,
    toLegacyCity: toLegacyCity,
    getCities: getCities,
    getCityMap: getCityMap
  };
});
