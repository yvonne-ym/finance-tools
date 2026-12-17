/*!
 * 全站通用数据来源折叠面板
 * 浏览器：window.FinanceTools.SourcePanel
 * 用法：FinanceTools.SourcePanel.render('#panel', { rows: [...], notes: [...] });
 */
(function (global) {
  'use strict';

  var FinanceTools = global.FinanceTools || (global.FinanceTools = {});
  var STYLE_ID = 'ft-source-panel-style';

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ft-source-slot { grid-column: 1 / -1; min-width: 0; }',
      '.ft-source-panel {',
      '  margin: 0;',
      '  border: 1px solid var(--color-border, #e2e8f0);',
      '  border-radius: var(--radius, 10px);',
      '  background: #fff;',
      '  overflow: hidden;',
      '}',
      '.ft-source-panel > summary {',
      '  display: flex;',
      '  align-items: center;',
      '  padding: 9px 12px;',
      '  font-size: 13px;',
      '  font-weight: 600;',
      '  color: var(--color-primary, #2b579a);',
      '  cursor: pointer;',
      '  user-select: none;',
      '  list-style: none;',
      '}',
      '.ft-source-panel > summary::-webkit-details-marker { display: none; }',
      '.ft-source-panel > summary::before {',
      '  content: "▸";',
      '  display: inline-block;',
      '  margin-right: 8px;',
      '  transition: transform .2s ease;',
      '}',
      '.ft-source-panel[open] > summary::before { transform: rotate(90deg); }',
      '.ft-source-body { padding: 0 12px 12px; font-size: 12.5px; line-height: 1.75; color: #666; }',
      '.ft-source-row {',
      '  display: grid;',
      '  grid-template-columns: 88px minmax(0, 1fr);',
      '  gap: 10px;',
      '  padding: 3px 0;',
      '}',
      '.ft-source-label { color: #8a94a6; }',
      '.ft-source-value { min-width: 0; color: var(--color-text, #1f2937); word-break: break-word; }',
      '.ft-source-value a {',
      '  color: var(--color-primary, #2b579a);',
      '  text-decoration: underline;',
      '  word-break: break-all;',
      '}',
      '.ft-source-note {',
      '  margin-top: 8px;',
      '  padding-top: 8px;',
      '  border-top: 1px dashed var(--color-border, #e2e8f0);',
      '  color: #666;',
      '}',
      '@media (max-width: 640px) {',
      '  .ft-source-row { grid-template-columns: 1fr; gap: 2px; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function isSafeUrl(url) {
    return typeof url === 'string' && /^https?:\/\/\S+$/.test(url);
  }

  function createRow(row) {
    var wrap = document.createElement('div');
    wrap.className = 'ft-source-row';

    var label = document.createElement('span');
    label.className = 'ft-source-label';
    label.textContent = row.label || '';

    var value = document.createElement('span');
    value.className = 'ft-source-value';

    if (isSafeUrl(row.href)) {
      var link = document.createElement('a');
      link.href = row.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = row.value || row.href;
      value.appendChild(link);
    } else {
      value.textContent = row.value || '未记录';
    }

    wrap.appendChild(label);
    wrap.appendChild(value);
    return wrap;
  }

  function appendNote(body, note) {
    if (!note) return;
    var el = document.createElement('div');
    el.className = 'ft-source-note';
    el.textContent = note;
    body.appendChild(el);
  }

  function resolveTarget(target) {
    if (!target) return null;
    if (typeof target === 'string') return document.querySelector(target);
    return target.nodeType === 1 ? target : null;
  }

  function render(target, options) {
    var host = resolveTarget(target);
    if (!host) return null;

    options = options || {};
    injectStyle();
    host.textContent = '';

    var panel = document.createElement('details');
    panel.className = 'ft-source-panel';
    if (options.open) panel.open = true;

    var summary = document.createElement('summary');
    summary.textContent = options.summary || '数据来源与更新时间';

    var body = document.createElement('div');
    body.className = 'ft-source-body';

    (options.rows || []).forEach(function (row) {
      if (row) body.appendChild(createRow(row));
    });

    (options.notes || []).forEach(function (note) {
      appendNote(body, note);
    });

    panel.appendChild(summary);
    panel.appendChild(body);
    host.appendChild(panel);
    return panel;
  }

  FinanceTools.SourcePanel = {
    render: render,
    isSafeUrl: isSafeUrl
  };
})(typeof window !== 'undefined' ? window : globalThis);
