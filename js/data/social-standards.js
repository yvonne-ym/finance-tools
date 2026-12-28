/*!
 * 灵活就业社保 + 工资口径参数数据层
 * 说明：本文件为纯数据表，无外部依赖，不包含任何计算逻辑。
 * schema 1.3 起，养老与医保参数按 periods（险种 + 期间）存储，由 social-standards-store.js 投影为旧扁平字段。
 * 浏览器：window.FinanceTools.SOCIAL_DATA
 * Node：module.exports
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FinanceTools = root.FinanceTools || {};
    root.FinanceTools.SOCIAL_DATA = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return {
  "meta": {
    "schemaVersion": "1.3",
    "updatedAt": "2026-12-24",
    "description": "灵活就业社保参数表；按地区+生效期间版本化；更新时新增期间记录，不覆盖历史。",
    "fieldNotes": {
      "periods": "权威原始位置：社保与医保参数按“险种 + 期间”存于 periods[]，养老与医保险种的调整月份可以不同。城市记录顶层只保留身份字段与工资域字段。",
      "insuranceType": "pension=养老保险；medical=医疗保险。",
      "effectiveFrom": "期间字段：YYYY-MM，该险种本期标准的执行起始月；起始月未核实且为当前快照时允许 null。城市记录顶层的 effectiveFrom 是养老期间投影字段，非顶层原始数据。",
      "effectiveTo": "期间字段：YYYY-MM 或 null，null 表示当前仍有效。城市记录顶层的 effectiveTo 同为养老期间投影字段。",
      "periodLabel": "养老期间投影字段，取自养老 period.label；权威值在 periods[].label。",
      "coverageStatus": "current-known=当前期间且起始月明确；current-snapshot=当前快照但起始月待核（不得早于 source.verifiedAt 月份回溯）；historical-known=已完整核实的历史期间；partial-history=历史标准仅部分记录；future-known=已官方公布但尚未到执行月的未来期间。",
      "values": "期间参数原始位置：periods[].values。养老期间使用 pension*、levels、tierMode、tierValues、levelHint；医保期间使用 medical*。",
      "source": "期间来源原始位置：periods[].source，含 sourceUrl、sourceDoc（文号）、publishedAt、verifiedAt、publisher。",
      "historyNote": "已知但尚未结构化为独立期间的历史标准说明；没有则为空字符串。",
      "medicalConfidence": "医保期间投影字段，取自医保 period.confidence；official=官方文件；derived=按官方费率规则推导；reference=沿用政策或待补原文的参考值。该月无医保期间时不输出。",
      "medicalRef": "医保期间投影兼容字段：仅用于页面“参考值”后缀，必须与迁移前 HTML 中的布尔值完全一致，不得依据 confidence 自动改写。",
      "medicalMin": "医保期间投影字段，取自医保 period.values.medicalMin；该月无医保期间时不输出。",
      "medicalMax": "医保期间投影字段，取自医保 period.values.medicalMax；该月无医保期间时不输出。",
      "medicalRate": "医保期间投影字段，取自医保 period.values.medicalRate（百分数）；该月无医保期间时不输出。",
      "medicalFixed": "医保期间投影字段，取自医保 period.values.medicalFixed（固定缴费额，元/月）；该月无医保期间时不输出。",
      "medicalMode": "医保期间投影字段，取自医保 period.values.medicalMode：fixed=固定金额，ratio=按基数×费率；该月无医保期间时不输出。",
      "medicalNote": "医保期间投影字段/兼容字段，取自医保 period.values.medicalNote，供页面标准卡展示；该月无医保期间时不输出。",
      "medicalEffectiveFrom": "医保期间投影字段，取自医保 period.effectiveFrom；它表示医保自身执行月，不得用养老 effectiveFrom 推导。该月无医保期间时不输出。",
      "tierMode": "养老期间字段：default-percent | percent-list | amount-list | any-integer。",
      "avgWageCompYearly": "补偿金口径年度工资；与社保缴费基数使用的全口径社平工资分开维护",
      "compWageYear": "补偿金引用的工资年度，通常为劳动合同解除或终止时的上一完整年度",
      "compWageBasis": "工资口径：urban-non-private-on-duty=城镇非私营在岗职工；urban-non-private-employed=城镇非私营就业人员；urban-unit-on-duty=城镇单位在岗职工；all-employees-monthly-official=官方公布全市职工月值；full-caliber-employment=全口径就业人员；on-duty-monthly-official=官方直接公布月值",
      "compConfidence": "official=明确用于补偿金封顶；derived=官方工资数据或年值折算但未逐字说明补偿用途；reference=相关但可能存在口径差异的工资序列",
      "sourceCompUrl": "补偿金口径工资来源链接",
      "compPublishedAt": "来源网页的正式发布日期 YYYY-MM-DD；不要与文件落款日期混用",
      "compDocumentDate": "可选：官方文件落款日期 YYYY-MM-DD",
      "compUsageEvidenceUrl": "可选：明确经济补偿用途的官方答复或文件链接；与工资数值来源分开",
      "compVerifiedAt": "本次人工核验日期 YYYY-MM-DD",
      "compRemark": "口径差异、折算方式或使用限制说明",
      "medicalExtraMonthly": "医保期间投影字段/兼容字段，取自医保 period.values.medicalExtraMonthly：按比例计算后仍需另加的固定费用（元/月）；该月无医保期间时不输出。",
      "avgWageFullUsage": "可选：medical-only 表示该全口径工资仅供医保用途，不得当作养老全口径工资",
      "wageSeries": "工资序列数组；每条序列含 seriesId、wageGroup（statistics/hr-tax/medical-insurance）、basis、yearly、monthly、monthlyPrecise、monthlySourceType、usableFor、source 与 remark。seriesId 全库唯一。",
      "severanceUsage": "经济补偿用途判断：status=official-evidence/common-reference/needs-confirmation/not-applicable；adoptedSeriesId 指向默认采用的 wageSeries；evidenceUrl 仅在有明确补偿用途官方依据时填写。",
      "taxUsage": "离职补偿金个税免税用途判断：status=official-tax-standard/common-reference/needs-confirmation；exemptionMultiple 为免税倍数，exemptionAmount 仅在税务机关已公布具体额度时填写；evidenceUrl 为财税规则或税务答复链接，filingGuideUrl/filingGuideReprintUrl 为扣缴端申报指引，practiceReferenceUrls 为实务口径参考。",
      "sourcePensionUrl": "兼容投影字段：store 从养老 period.source.sourceUrl 生成，权威值在 periods[].source.sourceUrl。",
      "sourceMedicalUrl": "兼容投影字段：store 从医保 period.source.sourceUrl 生成，权威值在 periods[].source.sourceUrl；该月无医保期间时不输出。",
      "sourceDoc": "兼容投影字段：优先养老 period.source.sourceDoc，其次医保；不存在文号时为空字符串。权威值在 periods[].source.sourceDoc。",
      "publishedAt": "兼容投影字段：优先养老 period.source.publishedAt，其次医保；无发布日期时为空字符串。权威值在 periods[].source.publishedAt。",
      "verifiedAt": "兼容投影字段：优先养老 period.source.verifiedAt，其次医保。权威值在 periods[].source.verifiedAt。",
      "dataRemark": "兼容投影字段：取养老 period.remark；医保口径说明保留在医保 period.remark 与 medicalNote 中。"
    }
  },
  "records": [
    {
      "id": "beijing",
      "name": "北京",
      "province": "北京市",
      "regionCode": "110000",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "beijing-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 240133,
          "monthly": 20011.08,
          "monthlyPrecise": 20011.08,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tjj.beijing.gov.cn/hudong/xinxiang/tjj/sindex/bjah-index-dept!detail.action?originalId=AH26081801111",
            "publisher": null,
            "publishedAt": "2026-08-18",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "月值按官方年平均工资÷12折算并保留两位小数。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "beijing-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "beijing-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "beijing-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（2026年7月起执行）",
          "values": {
            "pensionMin": 7270,
            "pensionMax": 36348,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rsj.beijing.gov.cn/xxgk/2024zcwj/202608/t20260821_4831461.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "2026年7月起执行当前标准；2026年1—6月沿用2025年度标准7162—35811元，医保584.92元/月，历史记录尚未纳入期间化计算。",
          "historyNote": "2026年1—6月沿用2025年度养老基数7162—35811元；期间与数值明确但缺少该期间的逐项来源，暂不结构化为独立期间。"
        },
        {
          "periodId": "beijing-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 593.68,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ybj.beijing.gov.cn/zwgk/2024zcwj/202608/t20260824_4834004.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": "2026年1—6月医保固定额584.92元/月；执行月份与官方原文未单独核实，暂不结构化为独立期间。"
        }
      ]
    },
    {
      "id": "shanghai",
      "name": "上海",
      "province": "上海市",
      "regionCode": "310000",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "shanghai-2025-full-caliber-employment",
          "wageYear": 2025,
          "wageGroup": "hr-tax",
          "basis": "full-caliber-employment",
          "basisLabel": "全口径城镇单位就业人员平均工资",
          "yearly": null,
          "monthly": 12577,
          "monthlyPrecise": 12577,
          "monthlySourceType": "published-monthly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://rsj.sh.gov.cn/tgsgg_17341/20260818/t0035_1443203.html",
            "publisher": null,
            "publishedAt": "2026-08-18",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-22",
            "sourceLevel": "official"
          },
          "remark": "上海市人社局2026-08-18公告公布，2025年度全口径城镇单位就业人员平均工资为12577元/月，自2026-07-01起社保缴费基数上限37731元/月；上海市人社局2022-08-01便民问答明确，经济补偿封顶按本市上年度全口径城镇单位就业人员月平均工资三倍计算。"
        }
      ],
      "severanceUsage": {
        "status": "official-evidence",
        "adoptedSeriesId": "shanghai-2025-full-caliber-employment",
        "evidenceUrl": "https://rsj.sh.gov.cn/tjjbc_17536/20220804/t0035_1408709.html",
        "note": "上海市人社局明确：劳动者月工资高于本市上年度全口径城镇单位就业人员月平均工资三倍的，经济补偿基数按该全口径月平均工资三倍封顶，且年限最高不超过12年。2025年度全口径月平均工资为12577元，当前三倍封顶参考值为37731元/月；若解除时点处于新年度标准公布前，需按当时有效公布口径另行核对。",
        "verifiedAt": "2026-12-22"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "shanghai-2025-full-caliber-employment",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": "https://shanghai.chinatax.gov.cn/zcfw/zcfgk/grsds/201901/t443546.html",
        "filingGuideUrl": "https://m.thepaper.cn/newsDetail_forward_33253225",
        "filingGuideReprintUrl": "https://si12333.cn/qa/sseck.html",
        "practiceReferenceUrls": [
          "https://www.dehehantong.com/news/articles/72.html",
          "https://www.bestchoiceco.com/106314/.html",
          "http://7-dimension.com/index.php?id=972"
        ],
        "note": "上海实务申报参考采用人社部门公布的上年度全口径城镇单位就业人员平均工资，而非统计年鉴传统的城镇非私营单位就业人员平均工资。采用的2025年度全口径月平均工资12577元来自上海人社2026-08-18公告，年工资按12个月折算为150924元，3倍参考免税额为452772元；该金额是按实务常用口径折算的参考值，不是上海税务公开文件直接公布的固定免税额度。自然人电子税务局扣缴端会按页面提示的本地区年平均工资自动带出免税收入，实际税款所属期、年度参数和免税金额以扣缴端及主管税务机关口径为准，人工测算应与申报系统核对。",
        "verifiedAt": "2026-12-24"
      },
      "periods": [
        {
          "periodId": "shanghai-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（2026年7月起执行）",
          "values": {
            "pensionMin": 7546,
            "pensionMax": 37731,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rsj.sh.gov.cn/tgsgg_17341/20260818/t0035_1443203.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "2026年7月起执行当前标准；2026年1—6月沿用2025年度标准7460—37302元，全口径月平均工资12434元，历史记录尚未纳入期间化计算。",
          "historyNote": "2026年1—6月沿用2025年度养老基数7460—37302元、全口径月平均工资12434元；缺少该期间逐项来源，暂不结构化为独立期间。"
        },
        {
          "periodId": "shanghai-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 7546,
            "medicalMax": 37731,
            "medicalRate": 10,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ybj.sh.gov.cn/gfxwj/20260313/921e047144694b61b6df8ca0c5ef2cfc.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "guangzhou",
      "name": "广州",
      "province": "广东省",
      "regionCode": "440100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "guangzhou-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 171731,
          "monthly": 14310.92,
          "monthlyPrecise": 14310.92,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tjj.gz.gov.cn/zzfwzq/tjgb/content/post_10894735.html",
            "publisher": null,
            "publishedAt": "2026-07-09",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "月值按官方年平均工资÷12折算并保留两位小数。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "guangzhou-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "guangzhou-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "guangzhou-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5521,
            "pensionMax": 27603,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.gd.gov.cn/zwgk/xxgkml/bmwj/qtwj/shbz/content/mpost_4956863.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "广东养老下限2026年1-6月为5510元，2026年7月起为5521元；本记录为当前执行口径，2026上半年历史期间与当时上限待补录。",
          "historyNote": ""
        },
        {
          "periodId": "guangzhou-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 6234,
            "medicalMax": 31170,
            "medicalRate": 8,
            "medicalExtraMonthly": null,
            "medicalNote": "以个人申报工资收入为缴费基数；长期护理保险按当地规定执行"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.gz.gov.cn/zwfw/zxfw/sbfw/content/post_11143302.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "以个人申报工资收入为缴费基数；长期护理保险按当地规定执行；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "shenzhen",
      "name": "深圳",
      "province": "广东省",
      "regionCode": "440300",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "shenzhen-2025-on-duty-monthly-official",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "on-duty-monthly-official",
          "basisLabel": "官方公布在岗职工工资（税务按统计年值取整发布月值）",
          "yearly": 193881,
          "monthly": 16157,
          "monthlyPrecise": 16156.75,
          "monthlySourceType": "official-rounded-monthly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://shenzhen.chinatax.gov.cn/sztax/xwdt/ztzl/grsdsggzt/gszcwj/202609/c6b762960af44d4c855d8cd0e58646b1.shtml",
            "publisher": null,
            "publishedAt": "2026-09-01",
            "documentDate": "2026-07-31",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "深圳市统计局公布2025年城镇非私营单位在岗职工年平均工资193881元，月平均工资按年值÷12为16156.75元，税务通告取整公布为16157元；深圳市税务局据此公布解除劳动关系一次性补偿个税免税标准581643元（193881×3），自2026年7月1日税款所属期起执行。网页发布日期为2026-09-01，通告落款为2026-07-31；勿用取整月值16157×12反推年值。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "shenzhen-2025-on-duty-monthly-official",
        "evidenceUrl": null,
        "note": "主序列为官方公布在岗职工工资（税务按统计年值取整发布月值），是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "official-tax-standard",
        "adoptedSeriesId": "shenzhen-2025-on-duty-monthly-official",
        "exemptionMultiple": 3,
        "exemptionAmount": 581643,
        "evidenceUrl": "https://shenzhen.chinatax.gov.cn/sztax/xwdt/ztzl/grsdsggzt/gszcwj/202609/c6b762960af44d4c855d8cd0e58646b1.shtml",
        "note": "深圳市税务局依据2025年城镇非私营单位在岗职工年平均工资193881元，公布解除劳动关系一次性补偿收入个税免税标准581643元（193881×3），自2026年7月1日税款所属期起执行；网页发布日期2026-09-01，通告落款2026-07-31。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "shenzhen-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5521,
            "pensionMax": 27603,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.gd.gov.cn/zwgk/xxgkml/bmwj/qtwj/shbz/content/mpost_4956863.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "广东养老下限2026年1-6月为5510元，2026年7月起为5521元；本记录为当前执行口径，2026上半年历史期间与当时上限待补录。",
          "historyNote": ""
        },
        {
          "periodId": "shenzhen-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 6727,
            "medicalMax": 33633,
            "medicalRate": 8,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://hsa.sz.gov.cn/gkmlpt/content/12/12567/post_12567884.html?jump=true",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "hangzhou",
      "name": "杭州",
      "province": "浙江省",
      "regionCode": "330100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "hangzhou-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 173817,
          "monthly": 14484.75,
          "monthlyPrecise": 14484.75,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://www.hangzhou.gov.cn/col/col1229063404/art/2026/art_3374a0ffce8f43119c6b6f8fd68ae431.html",
            "publisher": null,
            "publishedAt": "2026-07-10",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工（含劳务派遣）年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "hangzhou-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "hangzhou-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "hangzhou-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5122,
            "pensionMax": 25611,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rlsbt.zj.gov.cn/col/col1229506773/art/2026/art_2b4555c11a034b9e874038cbff2f84fb.html",
            "sourceDoc": "浙人社发〔2026〕52号",
            "publishedAt": "2026-10-08",
            "documentDate": "2026-10-08",
            "verifiedAt": "2026-12-24",
            "publisher": "浙江省人力资源和社会保障厅等五部门"
          },
          "remark": "浙江省五部门2026-10-08公布：2025年度浙江省非私营和私营单位就业人员加权平均工资102446元（8537元/月），社保缴费基数下限5122元、上限25611元；文件规定自2026-01-01起按上一年度加权工资确定下限，并要求计算相关待遇、调整基数上下限。该通知含省医保局，但杭州灵活就业人员职工医保具体缴费基数和执行期以杭州市医保局、税务局年度医保数据通告为准。",
          "historyNote": ""
        },
        {
          "periodId": "hangzhou-medical-2026",
          "insuranceType": "medical",
          "effectiveFrom": "2026-01",
          "effectiveTo": "2026-12",
          "coverageStatus": "current-known",
          "label": "2026年度杭州灵活就业人员医保标准",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": 473.67,
            "medicalMin": 4986,
            "medicalMax": 4986,
            "medicalRate": 9.5,
            "medicalExtraMonthly": null,
            "medicalNote": "杭州市医保局、税务局公布：灵活就业人员医保（含生育）基数4986元/月，按9.5%缴纳，月缴473.67元；2027年1月1日起调整为5122元、486.59元。"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.hangzhou.gov.cn/col/col1229779704/art/2025/art_1f16b45e4148401d8af8acc39c909849.html",
            "sourceDoc": "杭州市医疗保障局 国家税务总局杭州市税务局关于公布2026年杭州市基本医疗保障有关数据的通告",
            "publishedAt": "2025-12-23",
            "documentDate": "2025-12-23",
            "verifiedAt": "2026-12-24",
            "publisher": "杭州市医疗保障局、国家税务总局杭州市税务局"
          },
          "remark": "杭州医保通告落款2025-12-23、公开日期2025-12-23，明确2026年数据自2026-01-01执行：99722元（2023年浙江省非私营和私营单位就业人员加权平均工资）×60%÷12=4986元，4986×9.5%=473.67元，含生育保险。浙人社发〔2026〕52号公布新工资基数后，杭州市医保局、税务局2026-12-16落款的2027年度通告明确5122元、486.59元自2027-01-01执行；未检索到杭州本级将该医保基数提前至2026年10月费款期执行的通知，因此不按台州、湖州口径推断杭州2026年10月已切换。",
          "historyNote": ""
        },
        {
          "periodId": "hangzhou-medical-2027-01",
          "insuranceType": "medical",
          "effectiveFrom": "2027-01",
          "effectiveTo": null,
          "coverageStatus": "future-known",
          "label": "2027年度杭州灵活就业人员医保标准（2027-01-01起执行）",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": 486.59,
            "medicalMin": 5122,
            "medicalMax": 5122,
            "medicalRate": 9.5,
            "medicalExtraMonthly": null,
            "medicalNote": "杭州市医保局、税务局公布：灵活就业人员医保（含生育）缴费基数5122元/月，按9.5%缴纳，月缴486.59元；自2027年1月1日起执行。"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.hangzhou.gov.cn/col/col1229779704/art/2026/art_89737410c82748b5ae9c9f7269faaa68.html",
            "sourceDoc": "杭州市医疗保障局 国家税务总局杭州市税务局关于公布2027年杭州市基本医疗保障有关数据的通告",
            "publishedAt": "2026-12-16",
            "documentDate": "2026-12-16",
            "verifiedAt": "2026-12-24",
            "publisher": "杭州市医疗保障局、国家税务总局杭州市税务局"
          },
          "remark": "杭州医保局、税务局2027年度通告落款2026-12-16、网站发布时间2026-12-24，明确依据浙人社发〔2026〕52号和杭政函〔2025〕88号，灵活就业人员医保基数5122元、9.5%、月缴486.59元，自2027-01-01执行。灵活就业人员按固定基数缴费，不使用职工个人300%上限25611元作为医保基数区间。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "chengdu",
      "name": "成都",
      "province": "四川省",
      "regionCode": "510100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "chengdu-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 131874,
          "monthly": 10989.5,
          "monthlyPrecise": 10989.5,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://cdstats.chengdu.gov.cn/cdstjj/c154738/2026-07/06/content_01a397f363af49aa974213b93aa17e2e.shtml",
            "publisher": null,
            "publishedAt": "2026-07-06",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "reference"
          },
          "remark": "成都2025年起仅公布非私营单位就业人员口径，未单列在岗职工；本值为就业人员年平均工资÷12，是否作为补偿封顶基数需按当地裁判口径确认。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "chengdu-2025-urban-non-private-employed",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位就业人员口径（可能包含劳务派遣等），未单列在岗职工；现有来源未明确用于补偿封顶，需按当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "chengdu-2025-urban-non-private-employed",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位就业人员平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "chengdu-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4699,
            "pensionMax": 23493,
            "pensionRate": 20,
            "levels": [
              60,
              80,
              100,
              150,
              200,
              250,
              300
            ],
            "tierMode": "percent-list",
            "tierValues": [
              60,
              80,
              100,
              150,
              200,
              250,
              300
            ],
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.sc.gov.cn/rst/gsgg/2026/9/7/8b8edb37d4cd43ed995a0055f46b7705.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "chengdu-medical-2026-10",
          "insuranceType": "medical",
          "effectiveFrom": "2026-10",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "医保当前执行口径（2026-10起）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 595.18,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null,
            "medicalNote": "统账结合（不含生育）口径；含生育为 645.30 元/月，单建统筹为 313.24 元/月"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://cdyb.chengdu.gov.cn/gkml/uploadfiles/1607625235320909861/1550450254195720192%E6%88%90%E5%8C%BB%E4%BF%9D%E5%8A%9E%E3%80%942026%E3%80%9514%E5%8F%B7%EF%BC%883%E9%83%A8%E9%97%A8%EF%BC%89%E5%85%B3%E4%BA%8E2026%E5%B9%B4%E5%BA%A6%E8%81%8C%E5%B7%A5%E5%8C%BB%E7%96%97%E4%BF%9D%E9%99%A9%E7%BC%B4%E8%B4%B9%E6%9C%89%E5%85%B3%E9%97%AE%E9%A2%98%E7%9A%84%E9%80%9A%E7%9F%A5.pdf",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "统账结合（不含生育）口径；含生育为 645.30 元/月，单建统筹为 313.24 元/月",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "chongqing",
      "name": "重庆",
      "province": "重庆市",
      "regionCode": "500000",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "chongqing-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 125570,
          "monthly": 10464.17,
          "monthlyPrecise": 10464.17,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.cq.gov.cn/zwgk_233/fdzdgknr/tjxx/sjzl_55471/tjgb_55472/202606/t20260618_15762815_wap.html",
            "publisher": null,
            "publishedAt": "2026-06-18",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。该值不同于已维护的社保全口径年度工资91059元，不能互相替代。"
        },
        {
          "seriesId": "chongqing-2025-full-caliber-employment",
          "wageYear": 2025,
          "wageGroup": "hr-tax",
          "basis": "full-caliber-employment",
          "basisLabel": "全口径城镇单位就业人员平均工资",
          "yearly": 91059,
          "monthly": null,
          "monthlyPrecise": null,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "pension-base"
          ],
          "source": {
            "url": "http://chongqing.chinatax.gov.cn/cqtax/xxgk/tzgg/202609/t20260920_386257.html",
            "publisher": null,
            "publishedAt": "",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "official"
          },
          "remark": "社保缴费基数核定的全口径城镇单位就业人员年平均工资；与补偿口径的城镇非私营单位在岗职工工资不同，不能互相替代。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "chongqing-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "chongqing-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "chongqing-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4553,
            "pensionMax": 22765,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "http://chongqing.chinatax.gov.cn/cqtax/xxgk/tzgg/202609/t20260920_386257.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "chongqing-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 569.25,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null,
            "medicalNote": "二档口径；一档为 258.75 元/月，长期护理保险另计"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ylbzj.cq.gov.cn/zwgk_535/zfxxgkml/zcwj_291934/gfxwj/202512/t20251218_15255273.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "二档口径；一档为 258.75 元/月，长期护理保险另计；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "wuhan",
      "name": "武汉",
      "province": "湖北省",
      "regionCode": "420100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "wuhan-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 150084,
          "monthly": 12507,
          "monthlyPrecise": 12507,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.wuhan.gov.cn/zfxxgk/fdzdgknr/qtzdgknr/hygq/202607/t20260707_2817832.shtml",
            "publisher": null,
            "publishedAt": "2026-07-07",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "采用武汉市统计局答复公布的2025年城镇非私营单位在岗职工年平均工资150084元，月值按年值÷12折算；同一答复另列非私营就业人员144289元。统计局2026年6月18日公告另列城镇单位在岗职工117095元，该序列可能包含私营单位，仅作替代统计参考；补偿封顶与个税免税适用序列仍需当地人社、税务或裁判口径确认。"
        },
        {
          "seriesId": "wuhan-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 144289,
          "monthly": 12024.08,
          "monthlyPrecise": 12024.08,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference"
          ],
          "source": {
            "url": "https://tjj.wuhan.gov.cn/zfxxgk/fdzdgknr/qtzdgknr/hygq/202607/t20260707_2817832.shtml",
            "publisher": null,
            "publishedAt": "2026-07-07",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "同一统计局答复另列2025年城镇非私营单位就业人员年平均工资144289元，未单列在岗职工；替代统计参考，未作为当前补偿主序列。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "wuhan-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工口径，但现有来源未明确其用于经济补偿封顶；需当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "wuhan-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位在岗职工平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "wuhan-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": "2026-06",
          "coverageStatus": "historical-known",
          "label": "2026年1—6月（鄂人社发〔2026〕8号）",
          "values": {
            "pensionMin": 4502,
            "pensionMax": 22512,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.hubei.gov.cn/hbfb/rdgz/202601/t20260109_5847341.shtml",
            "sourceDoc": "鄂人社发〔2026〕8号",
            "publishedAt": "2026-01-09",
            "documentDate": "2026-01-06",
            "verifiedAt": "2026-12-28",
            "publisher": "湖北省人力资源和社会保障厅、湖北省医疗保障局、国家税务总局湖北省税务局"
          },
          "remark": "湖北省政府转载消息明确：鄂人社发〔2026〕8号公布2026年1月1日至6月30日全省社会保险缴费基数月标准为7504元，个人缴费基数下限4502元、上限22512元。灵活就业人员可在上下限范围内选择缴费基数；该期间仅结构化养老缴费基数，武汉职工医保仍按武汉医保期间执行。",
          "historyNote": ""
        },
        {
          "periodId": "wuhan-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026社保年度（当前执行口径）",
          "values": {
            "pensionMin": 4552,
            "pensionMax": 22761,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.hubei.gov.cn/zfxxgk/zc/qtzdgkwj/202610/t20261008_6027858.shtml",
            "sourceDoc": "鄂人社发〔2026〕29号",
            "publishedAt": "2026-10-08",
            "documentDate": "2026-08-12",
            "verifiedAt": "2026-12-24",
            "publisher": "湖北省人力资源和社会保障厅、湖北省医疗保障局、国家税务总局湖北省税务局"
          },
          "remark": "鄂人社发〔2026〕29号明确：2026社保年度全省城镇职工基本养老保险、职工医保（含生育）、失业和工伤保险缴费基数月标准7587元，个人缴费基数下限4552元、上限22761元；文件落款2026-08-12，网站发布2026-10-08。武汉税务2026-10-10缴费提示说明新社保年度基数启用后，缴费人可按税务、人社经办指引办理基数补差，具体费款所属期、补差金额和扣款时间以征收系统为准：https://wuhan.chinatax.gov.cn/ssxc/202610/t20261010_5751319.html 。2026年1—6月养老基数4502—22512元已结构化为 wuhan-pension-2026-01 期间。",
          "historyNote": "2026年1—6月养老基数执行4502—22512元，见 wuhan-pension-2026-01；医保仍按武汉医保专项期间执行。"
        },
        {
          "periodId": "wuhan-medical-2025-10",
          "insuranceType": "medical",
          "effectiveFrom": "2025-10",
          "effectiveTo": "2026-10",
          "coverageStatus": "historical-known",
          "label": "2025社保年度武汉灵活就业医保标准（2025-10至2026-10）",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": null,
            "medicalMin": 7496,
            "medicalMax": 7496,
            "medicalRate": 4.8,
            "medicalExtraMonthly": 7,
            "medicalNote": "武汉市政府专题页公布：灵活就业人员以2025年度职工医保缴费基数7496元按4.8%缴纳基本医保费，并缴纳大额医疗保险费7元/月，合计366.81元/月。"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.wuhan.gov.cn/ztzl/ztfw/lhjyryjnsb/index.shtml",
            "sourceDoc": "武汉市人民政府门户网站“灵活就业人员缴纳社保”专题（缴费标准）",
            "publishedAt": "",
            "documentDate": "",
            "verifiedAt": "2026-12-24",
            "publisher": "武汉市人民政府门户网站"
          },
          "remark": "武汉市政府专题页明确“10月起，以2025年度职工基本医疗保险（生育保险）缴费基数为标准，按4.8%每月缴纳基本医疗保险费（7496元×4.8%）并缴纳大额医疗保险费（7元），即每人每月应缴纳366.81元”。湖北省鄂人社发〔2025〕28号明确武汉市2025社保年度缴费基数月标准7496元、下限4498元、上限22488元。该标准在2026-11新基数系统启用前沿用，因此期间结束月按新旧衔接记为2026-10；若医保经办或税务征收系统对费款所属期、补缴另有规则，以官方系统记录为准。",
          "historyNote": ""
        },
        {
          "periodId": "wuhan-medical-2026-11",
          "insuranceType": "medical",
          "effectiveFrom": "2026-11",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026社保年度武汉灵活就业医保标准（2026-11起）",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": null,
            "medicalMin": 7587,
            "medicalMax": 7587,
            "medicalRate": 4.8,
            "medicalExtraMonthly": 7,
            "medicalNote": "武汉医保官方解读：2026社保年度缴费基数7587元，灵活就业职工医保比例4.8%，基本医保364.18元，另加大额医疗保险费7元，合计371.18元/月；新基数系统启用后自动核定，无需手动选档。"
          },
          "confidence": "derived",
          "source": {
            "sourceUrl": "https://mp.weixin.qq.com/s/yJOdV4hC4sbOQGrEnseENw",
            "sourceDoc": "武汉医保：《自由职业也有稳稳医保！武汉灵活就业职工医保政策全解读》",
            "publishedAt": "2026-11-21",
            "documentDate": "",
            "verifiedAt": "2026-12-24",
            "publisher": "武汉市医疗保障局（“武汉医保”官方微信，武汉市医保局官网医保要闻同步链接）"
          },
          "remark": "武汉市医保局2026-11-21官方解读明确：2026社保年度缴费基数月标准7587元，灵活就业职工医保缴费比例固定4.8%，另收每月7元大额医疗保险费；7587×4.8%=364.176元，公布为364.18元，加7元后合计371.18元，系统启用后自动核定、无需个人选档。基数上下限的省级正式依据为鄂人社发〔2026〕29号（7587元、4552—22761元，落款2026-08-12，网站发布2026-10-08）。本次未检索到武汉医保/税务关于2026年1—10月差额补缴的专项通告，不自行推断补差安排；实际费款所属期、扣款和补差以税务及医保征收系统为准。",
          "historyNote": "2025年度标准自2025-10起为7496元×4.8%+7元=366.81元/月，已结构化为 wuhan-medical-2025-10 期间（按新旧衔接至2026-10）。"
        }
      ]
    },
    {
      "id": "xian",
      "name": "西安",
      "province": "陕西省",
      "regionCode": "610100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "xian-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 130904,
          "monthly": 10908.67,
          "monthlyPrecise": 10908.67,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tjj.xa.gov.cn/tjsj/tjsj/ndsj/2025/2084099188928344065.html",
            "publisher": null,
            "publishedAt": "2026-08-03",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "reference"
          },
          "remark": "官方公布的是城镇非私营单位就业人员年平均工资，未单列在岗职工；月值按年值÷12折算，补偿适用口径需另行确认。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "xian-2025-urban-non-private-employed",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位就业人员口径（可能包含劳务派遣等），未单列在岗职工；现有来源未明确用于补偿封顶，需按当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "xian-2025-urban-non-private-employed",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位就业人员平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "xian-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4737,
            "pensionMax": 23685,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.shaanxi.gov.cn/sy/tzgg/202608/t20260831_3672572.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "xian-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 407.2,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null,
            "medicalNote": "含每月 8 元大额医疗补助；8% 为 2026 年阶段性减征费率"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ybj.xa.gov.cn/web_files/ybj/file/2025/11/27/202511271552523919715.pdf",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "含每月 8 元大额医疗补助；8% 为 2026 年阶段性减征费率；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "suzhou",
      "name": "苏州",
      "province": "江苏省",
      "regionCode": "320500",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "suzhou-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 148364,
          "monthly": 12363.67,
          "monthlyPrecise": 12363.67,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.suzhou.gov.cn/sztjj/rdwd/202606/026a862b9d5e4acfae7e7d4d06d9d15d.shtml",
            "publisher": null,
            "publishedAt": "2026-06-25",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "suzhou-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "suzhou-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "suzhou-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5025,
            "pensionMax": 25127,
            "pensionRate": 20,
            "tierMode": "amount-list",
            "tierValues": [
              5025,
              6000,
              7000,
              8000,
              9000,
              10000,
              12000,
              14000,
              16000,
              18000,
              20000,
              25127
            ],
            "pensionCalcBase": null,
            "levelHint": "苏州官方设12个固定基数档，百分比档不完全对应；精确测算请切换「自定义基数」，输入6000、7000……25127元等官方档次金额"
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://jshrss.jiangsu.gov.cn/art/2026/10/8/art_78497_11838875.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "养老采用官方12个固定基数档；医保固定407元/月（5025×8%+5元大额医疗费用社会共济基金），来源为苏州工业园区社保和公积金管理中心2026年政策参数。",
          "historyNote": ""
        },
        {
          "periodId": "suzhou-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 407,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.sipspf.org.cn/publish/main/212/2011/20110625194015110995591/20110625194015110995591_.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "nanjing",
      "name": "南京",
      "province": "江苏省",
      "regionCode": "320100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "nanjing-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 169759,
          "monthly": 14146.58,
          "monthlyPrecise": 14146.58,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.nanjing.gov.cn/bmfw/njsj/202606/t20260625_5866021.html",
            "publisher": null,
            "publishedAt": "2026-06-25",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工（含劳务派遣）年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "nanjing-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "nanjing-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "nanjing-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5025,
            "pensionMax": 25127,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://jshrss.jiangsu.gov.cn/art/2026/10/8/art_78497_11838875.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保按基数×8%计算，并另计大病医疗救助费10元/月；两项均已纳入当前医保测算。",
          "historyNote": ""
        },
        {
          "periodId": "nanjing-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 5025,
            "medicalMax": 25127,
            "medicalRate": 8,
            "medicalExtraMonthly": 10,
            "medicalNote": "费率8%；另每月缴纳10元大病医疗救助费，已计入测算"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://jiangsu.chinatax.gov.cn/art/2025/3/5/art_8539_372078.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保按基数×8%计算，并另计大病医疗救助费10元/月；两项均已纳入当前医保测算；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "qingdao",
      "name": "青岛",
      "province": "山东省",
      "regionCode": "370200",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "qingdao-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 137371,
          "monthly": 11447.58,
          "monthlyPrecise": 11447.58,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://qdtj.qingdao.gov.cn/tongjisj/zxfbyjd/202607/t20260703_10651659.shtml",
            "publisher": null,
            "publishedAt": "2026-07-03",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工（含劳务派遣）年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "qingdao-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "qingdao-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "qingdao-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4573,
            "pensionMax": 22863,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "http://hrss.shandong.gov.cn/articles/ch00378/202608/b997b4b3-8f32-49a3-b622-b3b74bfd8bf9.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "qingdao-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 4573,
            "medicalMax": 22863,
            "medicalRate": 9,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "http://www.qingdao.gov.cn/ywdt/zwzl/zxwdpt_00/zxwdpt_31/202606/t20260608_10629499.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "changsha",
      "name": "长沙",
      "province": "湖南省",
      "regionCode": "430100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "changsha-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 130975,
          "monthly": 10914.58,
          "monthlyPrecise": 10914.58,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tjj.changsha.gov.cn/tjxx/tjsj/sjfb/202607/t20260708_12452987.html",
            "publisher": null,
            "publishedAt": "2026-07-08",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "changsha-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "changsha-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "changsha-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4106,
            "pensionMax": 20529,
            "pensionRate": 20,
            "tierMode": "any-integer",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://www.xiangtan.gov.cn/109/181/content_1453713.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "养老2026年1月起执行4106—20529元，允许选择区间内任一整数基数；医保372.22元/月自2026年10月1日起执行，含生育及15元大病保险。",
          "historyNote": ""
        },
        {
          "periodId": "changsha-medical-2026-10",
          "insuranceType": "medical",
          "effectiveFrom": "2026-10",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "医保当前执行口径（2026-10起）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 372.22,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null,
            "medicalNote": "含生育保险与每月 15 元大病保险费"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "http://ybj.changsha.gov.cn/xxgk/dtyw/202609/t20260903_12542125.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "含生育保险与每月 15 元大病保险费",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "zhengzhou",
      "name": "郑州",
      "province": "河南省",
      "regionCode": "410100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "zhengzhou-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 111465,
          "monthly": 9288.75,
          "monthlyPrecise": 9288.75,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.zhengzhou.gov.cn/tjxx/10196049.jhtml",
            "publisher": null,
            "publishedAt": "2026-08-10",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "reference"
          },
          "remark": "官方仅公布城镇非私营单位就业人员年平均工资，未单列在岗职工；月值按年值÷12折算，补偿适用口径需另行确认。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "zhengzhou-2025-urban-non-private-employed",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位就业人员口径（可能包含劳务派遣等），未单列在岗职工；现有来源未明确用于补偿封顶，需按当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "zhengzhou-2025-urban-non-private-employed",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位就业人员平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "zhengzhou-pension-2025-07",
          "insuranceType": "pension",
          "effectiveFrom": "2025-07",
          "effectiveTo": "2026-06",
          "coverageStatus": "historical-known",
          "label": "2025社保年度（2025年7月至2026年6月）",
          "values": {
            "pensionMin": 3831,
            "pensionMax": 19155,
            "pensionRate": 20,
            "levels": [
              60,
              100,
              200,
              300
            ],
            "tierMode": "percent-list",
            "tierValues": [
              60,
              100,
              200,
              300
            ],
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.henan.gov.cn/2025/09-19/3228514.html",
            "sourceDoc": "豫人社办〔2025〕67号",
            "publishedAt": "2025-09-19",
            "documentDate": "2025-09-19",
            "verifiedAt": "2026-12-24",
            "publisher": "河南省人力资源和社会保障厅、河南省医疗保障局、河南省财政厅、国家税务总局河南省税务局"
          },
          "remark": "豫人社办〔2025〕67号明确：自2025-07-01起，河南省社会保险缴费基数基准为6385元/月，下限3831元、上限19155元；因基数调整产生的差额应在2025年12月底前完成补缴。该文件覆盖职工养老、医保、失业、工伤和生育，但郑州灵活就业医保另按郑州市规定的在岗职工平均工资80%核定。",
          "historyNote": ""
        },
        {
          "periodId": "zhengzhou-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026社保年度（2026年7月起执行）",
          "values": {
            "pensionMin": 3912,
            "pensionMax": 19560,
            "pensionRate": 20,
            "levels": [
              60,
              100,
              200,
              300
            ],
            "tierMode": "percent-list",
            "tierValues": [
              60,
              100,
              200,
              300
            ],
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.henan.gov.cn/2026/10-10/3435886.html",
            "sourceDoc": "豫人社办〔2026〕62号",
            "publishedAt": "2026-10-10",
            "documentDate": "2026-09-30",
            "verifiedAt": "2026-12-24",
            "publisher": "河南省人力资源和社会保障厅、河南省医疗保障局、河南省财政厅、国家税务总局河南省税务局"
          },
          "remark": "豫人社办〔2026〕62号明确：自2026-07-01起，河南省社会保险缴费基数以6520元/月确定上下限，下限3912元、上限19560元；因基数调整产生的差额应在2026年12月底前完成补缴，期间免收滞纳金。郑州灵活就业医保的80%核定口径、生育费率和阶段性降率另见医保期间。",
          "historyNote": "2025社保年度（2025-07至2026-06）基数基准6385元、下限3831元、上限19155元，已结构化为 zhengzhou-pension-2025-07 期间。"
        },
        {
          "periodId": "zhengzhou-medical-2025-07",
          "insuranceType": "medical",
          "effectiveFrom": "2025-07",
          "effectiveTo": "2025-12",
          "coverageStatus": "historical-known",
          "label": "2025年7—12月郑州灵活就业医保（含生育）",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": null,
            "medicalMin": 5108,
            "medicalMax": 5108,
            "medicalRate": 10,
            "medicalExtraMonthly": null,
            "medicalNote": "郑州市医疗保障中心政策稿（转载）：2025社保年度社平工资6385元，灵活就业医保基数为80%即5108元；基本医保阶段性降率后9%，生育保险1%，合计按10%测算为510.8元/月。"
          },
          "confidence": "reference",
          "source": {
            "sourceUrl": "https://zz.bendibao.com/live/2025213/139293.shtm",
            "sourceDoc": "郑州市医疗保障中心《2025郑州灵活就业医保政策》（本地宝转载）；豫人社办〔2025〕67号",
            "publishedAt": "2025-09-23",
            "documentDate": "",
            "verifiedAt": "2026-12-24",
            "publisher": "郑州市医疗保障中心（本地宝转载）"
          },
          "remark": "郑州市医疗保障中心政策稿明确：灵活就业人员按上年度在岗职工月平均工资80%为基数；2024-01-01起同时参加生育保险，生育费率1%；2025-01-01至2025-12-31阶段性将灵活就业基本医保费率由10%降为9%。因此2025-07至2025-12为5108×(9%+1%)=510.80元/月。基数6385元、下限3831元、上限19155元见豫人社办〔2025〕67号；生育1%及合并实施见河南省政府转载郑州市政策说明。2026-01至2026-06是否延续降率未检索到郑州正式续期文件，不按该费率倒推。",
          "historyNote": ""
        },
        {
          "periodId": "zhengzhou-medical-2026-07",
          "insuranceType": "medical",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年7月起郑州灵活就业医保（含生育）",
          "values": {
            "medicalMode": "ratio",
            "medicalFixed": null,
            "medicalMin": 5216,
            "medicalMax": 5216,
            "medicalRate": 10,
            "medicalExtraMonthly": null,
            "medicalNote": "郑州市医疗保障中心缴费表（转载）列示：2026年7—12月医保基数5216元、月缴521.6元；按基本医保9%＋生育保险1%的净合计10%理解。另有职工大额医疗费用补充保险130元/年，未计入月缴金额。"
          },
          "confidence": "derived",
          "source": {
            "sourceUrl": "https://zz.bendibao.com/live/2025213/139303.shtm",
            "sourceDoc": "郑州市医疗保障中心2026年灵活就业养老、医疗缴费标准（本地宝转载）；豫人社办〔2026〕62号；郑政办〔2018〕3号",
            "publishedAt": "2026-11-12",
            "documentDate": "",
            "verifiedAt": "2026-12-24",
            "publisher": "郑州市医疗保障中心（本地宝转载）"
          },
          "remark": "豫人社办〔2026〕62号明确2026-07-01起全省社保基数基准6520元；《郑州市职工基本医疗保险办法》（郑政办〔2018〕3号）第九条规定灵活就业人员按本市上年度在岗职工月平均工资80%、10%费率缴费，故医保基数为6520×80%=5216元。河南省政府2024年报道明确灵活就业人员同步参加生育保险、费率1%。郑州市医疗保障中心2026-11-12转载缴费表列示2026年7—12月医保月缴521.6元，文字仍表述为基本医保阶段性降为9%、生育1%，净合计10%。本次未检索到郑州市医保局/税务局关于2026年降率续期、2026上半年差额或补差的正式文件，因此当前金额保留derived，实际以河南税务/医保征收系统为准。职工大额医疗费用补充保险为130元/年，医院转发的郑州医保待遇说明及缴费表均按年列示，不并入521.6元月缴。",
          "historyNote": "2025-07至2025-12按5108元、净10%测算为510.80元/月（降率政策明确至2025-12-31）；2026-01至2026-06降率是否延续及差额安排待郑州医保/税务原文确认；大额医疗补充保险130元/年另行缴纳。"
        }
      ]
    },
    {
      "id": "dongguan",
      "name": "东莞",
      "province": "广东省",
      "regionCode": "441900",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "dongguan-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 110803,
          "monthly": 9233.58,
          "monthlyPrecise": 9233.58,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tjj.dg.gov.cn/gkmlpt/content/4/4556/post_4556758.html",
            "publisher": null,
            "publishedAt": "2026-07-04",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "dongguan-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "dongguan-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "dongguan-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5521,
            "pensionMax": 27603,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.gd.gov.cn/zwgk/xxgkml/bmwj/qtwj/shbz/content/mpost_4956863.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "广东养老下限2026年1-6月为5510元，2026年7月起为5521元；本记录为当前执行口径，2026上半年历史期间与当时上限待补录。",
          "historyNote": ""
        },
        {
          "periodId": "dongguan-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 4775,
            "medicalMax": 27549,
            "medicalRate": 7.5,
            "medicalExtraMonthly": null,
            "medicalNote": "2026年7—12月统账结合（有个账）口径：5%+2%+大额补助0.5%；上半年同口径合计6.8%；医保按本人申报工资收入核定"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.dg.gov.cn/ylbzj/gkmlpt/content/4/4553/post_4553461.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "2026年7—12月统账结合（有个账）口径：5%+2%+大额补助0.5%；上半年同口径合计6.8%；医保按本人申报工资收入核定；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "tianjin",
      "name": "天津",
      "province": "天津市",
      "regionCode": "120000",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "tianjin-2025-all-employees-monthly-official",
          "wageYear": 2025,
          "wageGroup": "hr-tax",
          "basis": "all-employees-monthly-official",
          "basisLabel": "官方公布全市职工月平均工资",
          "yearly": 103608,
          "monthly": 8634,
          "monthlyPrecise": 8634,
          "monthlySourceType": "published-monthly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://hrss.tj.gov.cn/zhengwugongkai/zhengcezhinan/zxwjnew/202608/t20260821_7356685.html",
            "publisher": null,
            "publishedAt": "2026-08-21",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "official"
          },
          "remark": "天津市人社局2025年9月22日官方答复明确：劳动合同法第四十七条所指的上年度职工月平均工资，以市人社局、市医保局、市税务局公布的全市职工平均工资为准。2025年度全市职工年平均工资103608元、月平均工资8634元，可作为2026年经济补偿封顶参考；该答复未证明离职补偿个税免税采用同一数值，个税仍需税务依据。"
        }
      ],
      "severanceUsage": {
        "status": "official-evidence",
        "adoptedSeriesId": "tianjin-2025-all-employees-monthly-official",
        "evidenceUrl": "https://hrss.tj.gov.cn/zhengminhudong/zhengminlingjuli/index_19955.html?id=4694579",
        "note": "天津市人社局2025年9月22日官方答复明确：劳动合同法第四十七条的上年度职工月平均工资以市人社局、市医保局、市税务局公布的全市职工平均工资为准；当前全市职工月平均工资8634元可作为2026年经济补偿封顶参考。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "tianjin-2025-all-employees-monthly-official",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "天津官方答复仅明确经济补偿封顶的工资口径，未证明离职补偿金个税免税采用同一数值；个税免税仍需主管税务机关依据。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "tianjin-pension-2026-09",
          "insuranceType": "pension",
          "effectiveFrom": "2026-09",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（2026年9月起执行当前社保基数）",
          "values": {
            "pensionMin": 5180,
            "pensionMax": 25902,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.tj.gov.cn/zhengwugongkai/zhengcezhinan/zxwjnew/202608/t20260821_7356685.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "2026年1—8月养老基数5124—25620元，2026年9—12月为5180—25902元；医保当前基数5180元、费率8.5%，8.5%费率自2026年3月起执行。历史期间尚未纳入期间化计算。",
          "historyNote": ""
        },
        {
          "periodId": "tianjin-medical-2026-09",
          "insuranceType": "medical",
          "effectiveFrom": "2026-09",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "医保当前执行口径（2026-09起）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 5180,
            "medicalMax": 5180,
            "medicalRate": 8.5,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.tj.gov.cn/zwgk/szfgb/xqk/2026/12/bmgfxwj/202607/t20260703_7329216.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "dalian",
      "name": "大连",
      "province": "辽宁省",
      "regionCode": "210200",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "dalian-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 127714,
          "monthly": 10642.83,
          "monthlyPrecise": 10642.83,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://stats.dl.gov.cn/art/2026/7/9/art_3810_2522724.html",
            "publisher": null,
            "publishedAt": "2026-07-09",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "dalian-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "dalian-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "dalian-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4533,
            "pensionMax": 22665,
            "pensionRate": 20,
            "levels": [
              60,
              70,
              80,
              90,
              100,
              200,
              300
            ],
            "tierMode": "percent-list",
            "tierValues": [
              60,
              70,
              80,
              90,
              100,
              200,
              300
            ],
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.ln.gov.cn/rst/zfxx/fdzdgknr/lzyj/rstgfxwj/lrs/2026083110175583355/index.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保499.59元/月在2026年继续执行：基数8190元，基本医疗5.8%为475.02元，大额医疗费用补助0.3%为24.57元；当前官方链接为旧年度通知，2026年数值另经公开缴费资料交叉核对，官方2026直接通知链接待补。",
          "historyNote": ""
        },
        {
          "periodId": "dalian-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 499.59,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null
          },
          "confidence": "derived",
          "source": {
            "sourceUrl": "http://dalian.chinatax.gov.cn/art/2024/12/25/art_1715_634422.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "shenyang",
      "name": "沈阳",
      "province": "辽宁省",
      "regionCode": "210100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "shenyang-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 122627,
          "monthly": 10218.92,
          "monthlyPrecise": 10218.92,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.shenyang.gov.cn/sjfb/sqfx/202607/t20260716_5057852.html",
            "publisher": null,
            "publishedAt": "2026-07-16",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "shenyang-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "shenyang-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "shenyang-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4533,
            "pensionMax": 22665,
            "pensionRate": 20,
            "levels": [
              60,
              70,
              80,
              90,
              100,
              200,
              300
            ],
            "tierMode": "percent-list",
            "tierValues": [
              60,
              70,
              80,
              90,
              100,
              200,
              300
            ],
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.ln.gov.cn/rst/zfxx/fdzdgknr/lzyj/rstgfxwj/lrs/2026083110175583355/index.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保484.56元/月为2026年口径；2027-01-01起调整为514.08元/月，届时应新增生效记录而非覆盖。",
          "historyNote": ""
        },
        {
          "periodId": "shenyang-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 484.56,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.shenyang.gov.cn/zwgk/zwdt/bxgz/202603/t20260313_4999306.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "wuxi",
      "name": "无锡",
      "province": "江苏省",
      "regionCode": "320200",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "wuxi-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 147293,
          "monthly": 12274.42,
          "monthlyPrecise": 12274.42,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "http://tj.wuxi.gov.cn/doc/2026/07/08/4801556.shtml",
            "publisher": null,
            "publishedAt": "2026-07-08",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "wuxi-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "wuxi-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "wuxi-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5025,
            "pensionMax": 25127,
            "pensionRate": 20,
            "tierMode": "amount-list",
            "tierValues": [
              5025,
              6000,
              7000,
              8000,
              9000,
              10000,
              12000,
              14000,
              16000,
              18000,
              20000,
              25127
            ],
            "pensionCalcBase": null,
            "levelHint": "无锡灵活就业医保同样设多个固定基数档，百分比档不完全对应；精确测算请切换「自定义基数」输入官方档次金额"
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://jshrss.jiangsu.gov.cn/art/2026/10/8/art_78497_11838875.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "养老与医保采用12个固定基数档：2025年无锡医保官方公告确认12档结构，2026年按省官方新上下限替换首尾档；医保8%由单位7%+个人2%再降1个百分点推导，0.2%大额补助未计入。",
          "historyNote": ""
        },
        {
          "periodId": "wuxi-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 5025,
            "medicalMax": 25127,
            "medicalRate": 8,
            "medicalExtraMonthly": null,
            "medicalNote": "按单位7%+个人2%之和降1个百分点执行；大额医疗费用补助与生育保险是否由个人承担以当地核定为准。另公开列示职工大额医疗费用补助0.2%，未计入本测算。"
          },
          "confidence": "derived",
          "source": {
            "sourceUrl": "https://ylbzj.wuxi.gov.cn/doc/2026/07/27/4810249.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "按单位7%+个人2%之和降1个百分点执行；大额医疗费用补助与生育保险是否由个人承担以当地核定为准。另公开列示职工大额医疗费用补助0.2%，未计入本测算；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "foshan",
      "name": "佛山",
      "province": "广东省",
      "regionCode": "440600",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "foshan-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 125585,
          "monthly": 10465.42,
          "monthlyPrecise": 10465.42,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://www.foshan.gov.cn/gzjg/stjj/zywj/content/post_7179167.html",
            "publisher": null,
            "publishedAt": "2026-06-23",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。佛山税务失业基数公告采用取整月值10465元，补偿口径仍需按当地规则确认。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "foshan-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "foshan-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "foshan-pension-2026-07",
          "insuranceType": "pension",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5521,
            "pensionMax": 27603,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.gd.gov.cn/zwgk/xxgkml/bmwj/qtwj/shbz/content/mpost_4956863.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "广东养老下限2026年1-6月为5510元，2026年7月起为5521元；本记录为当前执行口径，2026上半年历史期间与当时上限待补录。",
          "historyNote": ""
        },
        {
          "periodId": "foshan-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 4669,
            "medicalMax": 9660,
            "medicalRate": 6.5,
            "medicalExtraMonthly": null,
            "medicalNote": "统账结合口径（4.5%+2%）；单建统筹为 4.5%"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://www.foshan.gov.cn/gzjg/fsylbzj/zwdt/tzgg/content/post_6929067.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "统账结合口径（4.5%+2%）；单建统筹为 4.5%；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "hefei",
      "name": "合肥",
      "province": "安徽省",
      "regionCode": "340100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "hefei-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 129893,
          "monthly": 10824.42,
          "monthlyPrecise": 10824.42,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://www.hefei.gov.cn/zwgk/public/content/112425515",
            "publisher": null,
            "publishedAt": "2026-06-11",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "采用同一官方公告中的2025年城镇非私营单位在岗职工年平均工资129893元，月值按年值÷12折算；公告另列非私营单位就业人员年平均工资126259元。住房公积金公告使用就业人员口径，不能直接替代补偿或个税用途；补偿封顶适用序列仍需当地人社或裁判口径确认。"
        },
        {
          "seriesId": "hefei-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 126259,
          "monthly": 10521.58,
          "monthlyPrecise": 10521.58,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "housing-fund-reference"
          ],
          "source": {
            "url": "https://www.hefei.gov.cn/zwgk/public/content/112425515",
            "publisher": null,
            "publishedAt": "2026-06-11",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "同一官方公告另列2025年城镇非私营单位就业人员年平均工资126259元，住房公积金公告使用该口径；替代统计参考，未作为当前补偿主序列。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "hefei-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工口径，但现有来源未明确其用于经济补偿封顶；需当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "hefei-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位在岗职工平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "hefei-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4354,
            "pensionMax": 21772,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://hrss.ah.gov.cn/public/6595721/80812238.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "2026年养老基数4354—21772元；医保自2026年7月起按企业费率6.4%执行，以基数下限4354元计算为278.66元/月（官方示例四舍五入为278.7元）。",
          "historyNote": ""
        },
        {
          "periodId": "hefei-medical-2026-07",
          "insuranceType": "medical",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "医保当前执行口径（2026-07起）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 278.66,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ybj.hefei.gov.cn/bshd/tyywydjyybdzpzypmljjjg/15624169.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "jinan",
      "name": "济南",
      "province": "山东省",
      "regionCode": "370100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "jinan-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 139307,
          "monthly": 11608.92,
          "monthlyPrecise": 11608.92,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://jntj.jinan.gov.cn/col/col18265/art/2026/art_efd773c4eca146a386db4931b42ffce5.html",
            "publisher": null,
            "publishedAt": "2026-07-27",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "jinan-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "jinan-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "jinan-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4573,
            "pensionMax": 22863,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "http://hrss.shandong.gov.cn/articles/ch00378/202608/b997b4b3-8f32-49a3-b622-b3b74bfd8bf9.shtml",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "jinan-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "fixed",
            "medicalFixed": 411.57,
            "medicalMin": 0,
            "medicalMax": 0,
            "medicalRate": 0,
            "medicalExtraMonthly": null,
            "medicalNote": "建立个人账户口径；不建账户为 330.11 元/月"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "http://ybj.jinan.gov.cn/col/col116777/art/2026/art_d23ae2576b954cefa27abf820b467a04.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "建立个人账户口径；不建账户为 330.11 元/月；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "fuzhou",
      "name": "福州",
      "province": "福建省",
      "regionCode": "350100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "fuzhou-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 133548,
          "monthly": 11129,
          "monthlyPrecise": 11129,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.fuzhou.gov.cn/zwgk/wjtz/202606/t20260622_5336749.htm",
            "publisher": null,
            "publishedAt": "2026-06-22",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "福州市统计局同一通告同时公布2025年城镇非私营单位就业人员年平均工资129721元和在岗职工（含劳务派遣）年平均工资133548元；当前主序列采用在岗职工口径，月值按年值÷12折算。住房公积金上限另使用就业人员129721元÷12后取整再乘3，该用途不能反推补偿或个税口径；补偿封顶与个税免税适用序列仍需当地官方确认。"
        },
        {
          "seriesId": "fuzhou-2025-urban-non-private-employed",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-employed",
          "basisLabel": "城镇非私营单位就业人员平均工资",
          "yearly": 129721,
          "monthly": 10810.08,
          "monthlyPrecise": 10810.08,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "housing-fund-reference"
          ],
          "source": {
            "url": "https://tjj.fuzhou.gov.cn/zwgk/wjtz/202606/t20260622_5336749.htm",
            "publisher": null,
            "publishedAt": "2026-06-22",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "同一通告另列2025年城镇非私营单位就业人员年平均工资129721元，住房公积金上限按该值÷12取整后×3核定；替代统计参考，未作为当前补偿主序列。"
        }
      ],
      "severanceUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "fuzhou-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工口径，但现有来源未明确其用于经济补偿封顶；需当地人社或裁判口径确认。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "needs-confirmation",
        "adoptedSeriesId": "fuzhou-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "现有来源未明确主管税务机关采用的“当地上年职工平均工资”口径（城镇非私营单位在岗职工平均工资），本序列仅作个税免税测算参考。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "fuzhou-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 4579,
            "pensionMax": 22893,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.fj.gov.cn/zw/zfxxgk/zfxxgkml/zyywgz/ldgx/202610/P020261008545863057372.pdf",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "养老2026年1月起执行4579—22893元；医保基数4579元自2026年7月1日起执行，费率10%沿用医保政策口径。",
          "historyNote": ""
        },
        {
          "periodId": "fuzhou-medical-2026-07",
          "insuranceType": "medical",
          "effectiveFrom": "2026-07",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "医保当前执行口径（2026-07起）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 4579,
            "medicalMax": 4579,
            "medicalRate": 10,
            "medicalExtraMonthly": null
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "https://ybj.fuzhou.gov.cn/zwgk/tzgg/202607/t20260701_5341143.htm",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        }
      ]
    },
    {
      "id": "nanchang",
      "name": "南昌",
      "province": "江西省",
      "regionCode": "360100",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "nanchang-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 120661,
          "monthly": 10055.08,
          "monthlyPrecise": 10055.08,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://www.nc.gov.cn/ncszf/tjfx1/202606/3e09d1cc651d4f1fa1cff0077761934a.shtml",
            "publisher": null,
            "publishedAt": "2026-06-29",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "官方表述为在岗职工年平均工资；月值按年值÷12折算。"
        },
        {
          "seriesId": "nanchang-2025-medical-full-caliber",
          "wageYear": 2025,
          "wageGroup": "medical-insurance",
          "basis": "medical-full-caliber",
          "basisLabel": "职工医保和大病保险专用全口径月平均工资",
          "yearly": null,
          "monthly": 8238,
          "monthlyPrecise": 8238,
          "monthlySourceType": "published-monthly",
          "usableFor": [
            "medical-base"
          ],
          "source": {
            "url": "https://public.ciicbj.cn/hrlib/kb/template/2026/08/20/01m0ed3n30b5pq58dn18b092j1.pdf",
            "publisher": "南昌市医疗保障局、南昌市财政局、国家税务总局南昌市税务局（第三方机构托管文件PDF）",
            "publishedAt": "2026-07-15",
            "documentDate": "2026-07-15",
            "documentNumber": "洪医保发〔2026〕25号",
            "verifiedAt": "2026-12-24",
            "sourceLevel": "official-reprint"
          },
          "remark": "职工医保和大病保险专用全口径月平均工资，仅供医保基数用途，不作为补偿封顶或个税免税口径。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "nanchang-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "nanchang-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "nanchang-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 3990,
            "pensionMax": 19947,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rst.jiangxi.gov.cn/jxsrlzyhshbzt/col/col54443/content/content_2110183414200598528.html",
            "sourceDoc": "江西省2026年度城镇职工基本养老保险、工伤保险、失业保险缴费基数上下限通知",
            "publishedAt": "2026-10-09",
            "documentDate": "2026-10-09",
            "verifiedAt": "2026-12-24",
            "publisher": "江西省人力资源和社会保障厅、江西省财政厅、国家税务总局江西省税务局"
          },
          "remark": "江西省人社厅等三部门2026-10-09公布：2026年城镇职工养老、工伤、失业保险使用的缴费基数标准为6649元，下限3990元、上限19947元；通知列示灵活就业人员60%档月缴798元等金额，并要求已缴费且低于60%档的补齐差额。南昌职工医保和大病保险使用另一套全口径工资，见医保期间，不得与养老基数混用。",
          "historyNote": ""
        },
        {
          "periodId": "nanchang-medical-2025-08",
          "insuranceType": "medical",
          "effectiveFrom": "2025-08",
          "effectiveTo": "2026-07",
          "coverageStatus": "historical-known",
          "label": "2025年南昌职工医保和大病保险基数（2025-08至2026-07）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 7912,
            "medicalMax": 7912,
            "medicalRate": 8.8,
            "medicalExtraMonthly": null,
            "medicalNote": "洪医保发〔2025〕31号公布职工医保和大病保险专用全口径月平均工资7912元；灵活就业人员基本医保（含生育）费率8.8%，按月折算约696.26元/月。大病保险0.5%另计，且南昌灵活就业医保按年一次性缴费。"
          },
          "confidence": "reference",
          "source": {
            "sourceUrl": "https://www.hrlawol.com/article/unlock?id=111078",
            "sourceDoc": "洪医保发〔2025〕31号（第三方政策库转载）",
            "publishedAt": "2025-07-17",
            "documentDate": "2025-07-17",
            "verifiedAt": "2026-12-24",
            "publisher": "南昌市医疗保障局、南昌市财政局、国家税务总局南昌市税务局（第三方政策库转载）"
          },
          "remark": "洪医保发〔2025〕31号明确：2025年南昌市职工基本医疗保险和大病保险使用的全口径城镇单位就业人员月平均工资为7912元，上限23736元、下限4747元，自2025-08-01执行。洪府办发〔2021〕15号规定灵活就业人员基本医保费率8.8%（含生育0.8%）、大病保险费率0.5%；江西省医保局2024年政策明确灵活就业人员按年一次性缴纳基本医保费。当前未取得南昌医保局政府域名同文首发页，历史基数来源为第三方政策库转载，故保留reference。",
          "historyNote": ""
        },
        {
          "periodId": "nanchang-medical-2026-08",
          "insuranceType": "medical",
          "effectiveFrom": "2026-08",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年南昌职工医保和大病保险基数（2026-08起）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 8238,
            "medicalMax": 8238,
            "medicalRate": 8.8,
            "medicalExtraMonthly": null,
            "medicalNote": "洪医保发〔2026〕25号公布职工医保和大病保险专用全口径月平均工资8238元；灵活就业人员基本医保（含生育）费率8.8%，按月折算724.94元/月。大病保险0.5%另计；南昌灵活就业基本医保按年缴费，实际金额以税务/医保核定为准。"
          },
          "confidence": "reference",
          "source": {
            "sourceUrl": "https://public.ciicbj.cn/hrlib/kb/template/2026/08/20/01m0ed3n30b5pq58dn18b092j1.pdf",
            "sourceDoc": "洪医保发〔2026〕25号（第三方机构托管文件PDF）；洪府办发〔2021〕15号；江西省医保局2026年度南昌灵活就业缴费指南",
            "publishedAt": "2026-07-15",
            "documentDate": "2026-07-15",
            "verifiedAt": "2026-12-24",
            "publisher": "南昌市医疗保障局、南昌市财政局、国家税务总局南昌市税务局（第三方托管PDF；费率和缴费方式由政府网页印证）"
          },
          "remark": "洪医保发〔2026〕25号明确2026年南昌市职工基本医疗保险和大病保险使用的全口径城镇单位就业人员月平均工资为8238元，缴费基数上限24714元、下限4943元，自2026-08-01执行；文件依据为赣医保字〔2024〕35号（第三方托管PDF：https://public.ciicbj.cn/hrlib/kb/template/2026/08/20/01m0ed3n30b5pq58dn18b092j1.pdf ）。洪府办发〔2021〕15号规定灵活就业人员按全口径平均工资作为月缴费基数、基本医保费率8.8%（含生育0.8%），并同步参加大病保险，灵活就业大病保险费率0.5%（南昌市政府原文：https://www.nc.gov.cn/ncszf/gfxwj/202102/4b67b2ccb290453db4b87163ff448c33.shtml ）。南昌市医保局2025年答复援引洪医保发〔2022〕41号称大病保险缴费方式调整为按月缴费（https://ybj.nc.gov.cn/ncylbzj/jytagk/202511/73ad6df0be184096bdbad4565bfde7fc.shtml ）。江西省医保局转载的2026年度南昌指南仍明确灵活就业人员基本医保按年一次性缴纳、不允许按月缴费（https://ybj.jiangxi.gov.cn/jxsylbzj/col/col27596/content/content_2022586937570758656.html ）。因此本页724.94元仅为8238×8.8%的月度折算，未把大病保险0.5%（若按同一月基数折算约41.19元/月）和年度征收节奏并入；2026年初按旧基数缴费后的差额、清算及大病保险实际征收方式，以南昌医保/税务系统为准。南昌长期护理保险（长护险）自2026-10-01同步实施，灵活就业人员总费率0.3%，但其中0.15%从现有职工医保缴费费率平移、0.15%从医保个人账户代扣，不能简单作为8.8%之外的新增现金费率叠加（南昌市医保局说明：https://ybj.nc.gov.cn/ncylbzj/ylxw/202612/fc2418ded3134334a116d48224e62ba1.shtml ）。未检索到南昌医保局政府域名上的洪医保发〔2026〕25号首发页，故基数文件置信度保留reference。",
          "historyNote": "2025-08至2026-07使用洪医保发〔2025〕31号公布的7912元，基本医保月度折算约696.26元；2026年度灵活就业缴费指南说明基本医保按年缴费并同步参加大病保险。"
        }
      ]
    },
    {
      "id": "ningbo",
      "name": "宁波",
      "province": "浙江省",
      "regionCode": "330200",
      "enabled": true,
      "wageSeries": [
        {
          "seriesId": "ningbo-2025-urban-non-private-on-duty",
          "wageYear": 2025,
          "wageGroup": "statistics",
          "basis": "urban-non-private-on-duty",
          "basisLabel": "城镇非私营单位在岗职工平均工资",
          "yearly": 146278,
          "monthly": 12189.83,
          "monthlyPrecise": 12189.83,
          "monthlySourceType": "divided-yearly",
          "usableFor": [
            "severance-reference",
            "tax-reference"
          ],
          "source": {
            "url": "https://tjj.ningbo.gov.cn/col/col1229042825/art/2026/art_1f5855eb72994d9e93c8deb3fa5bda64.html",
            "publisher": null,
            "publishedAt": "2026-07-13",
            "documentDate": "",
            "documentNumber": "",
            "verifiedAt": "2026-12-21",
            "sourceLevel": "derived"
          },
          "remark": "非私营单位在岗职工（含劳务派遣）年平均工资；月值按年值÷12折算。"
        }
      ],
      "severanceUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "ningbo-2025-urban-non-private-on-duty",
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，是当地经济补偿封顶的常用参考口径；是否直接采用、按年还是按月折算，以当地人社或裁判口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "taxUsage": {
        "status": "common-reference",
        "adoptedSeriesId": "ningbo-2025-urban-non-private-on-duty",
        "exemptionMultiple": 3,
        "exemptionAmount": null,
        "evidenceUrl": null,
        "note": "主序列为城镇非私营单位在岗职工平均工资，常被用作“当地上年职工平均工资”参考；实际免税额度以主管税务机关最新执行口径为准。",
        "verifiedAt": "2026-12-21"
      },
      "periods": [
        {
          "periodId": "ningbo-pension-2026-01",
          "insuranceType": "pension",
          "effectiveFrom": "2026-01",
          "effectiveTo": null,
          "coverageStatus": "current-known",
          "label": "2026年度（当前执行口径）",
          "values": {
            "pensionMin": 5122,
            "pensionMax": 25611,
            "pensionRate": 20,
            "tierMode": "default-percent",
            "tierValues": null,
            "pensionCalcBase": null
          },
          "confidence": null,
          "source": {
            "sourceUrl": "https://rlsbt.zj.gov.cn/col/col1229101513/art/2026/art_e8b496ab59834390884b8d375cff1651.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "",
          "historyNote": ""
        },
        {
          "periodId": "ningbo-medical-current",
          "insuranceType": "medical",
          "effectiveFrom": null,
          "effectiveTo": null,
          "coverageStatus": "current-snapshot",
          "label": "医保当前执行口径（起始月份待核）",
          "values": {
            "medicalMode": "ratio",
            "medicalMin": 5122,
            "medicalMax": 5122,
            "medicalRate": 10.5,
            "medicalExtraMonthly": null,
            "medicalNote": "含生育保险0.5%；灵活就业医保基数按省社平60%核定；长期护理保险另按当地规定执行"
          },
          "confidence": "official",
          "source": {
            "sourceUrl": "http://ybj.ningbo.gov.cn/art/2023/9/20/art_1229143682_58726101.html",
            "sourceDoc": "",
            "publishedAt": "",
            "verifiedAt": "2026-12-21",
            "publisher": null
          },
          "remark": "含生育保险0.5%；灵活就业医保基数按省社平60%核定；长期护理保险另按当地规定执行；医保起始月份待核，暂按当前快照维护，不作为历史期间推算依据。",
          "historyNote": ""
        }
      ]
    }
  ]
};
});
