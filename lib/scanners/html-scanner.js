const fs = require('node:fs');
const path = require('node:path');
const { walkFiles, parseAttributes } = require('../core/utils');

/**
 * Loads flat JSON i18n dictionary files (e.g., messages_vi.json) for label resolution.
 */
function loadI18nMaps(rootDir, searchDirs) {
  const merged = {};
  for (const rel of searchDirs) {
    const base = path.resolve(rootDir, rel);
    const files = walkFiles(base, name => /^messages.*\.json$/i.test(name));
    for (const f of files) {
      try {
        Object.assign(merged, JSON.parse(fs.readFileSync(f, 'utf-8')));
      } catch (_) {}
    }
  }
  return merged;
}

/**
 * Scans HTML / XHTML dialogs (standard HTML, JSF, PrimeFaces, Thymeleaf).
 */
function scanHtmlDialogs(rootDir, uiDirs, i18nMap = {}) {
  const dialogs = [];
  let rawBytes = 0;
  let fileCount = 0;

  for (const rel of uiDirs) {
    const absDir = path.resolve(rootDir, rel);
    const files = walkFiles(absDir, name => /\.(html|xhtml)$/i.test(name));
    for (const file of files) {
      // Skip shell/layout wrapper files unless they declare data-ui-dialog
      const content = fs.readFileSync(file, 'utf-8');
      const relPath = path.relative(rootDir, file).split(path.sep).join('/');
      const hasDialogMarker = /data-ui-dialog=|<h:form|<p:|<form\b/i.test(content);
      if (!hasDialogMarker) continue;

      fileCount++;
      rawBytes += Buffer.byteLength(content, 'utf-8');

      const fallbackName = path.basename(file).replace(/\.(html|xhtml)$/i, '');
      const dlgMatch = content.match(/data-ui-dialog="([^"]+)"/);
      const modMatch = content.match(/data-ui-module="([^"]+)"/);
      const titleMatch = content.match(/<h1[^>]*class="view-title"[^>]*>([\s\S]*?)<\/h1>/);
      const name = dlgMatch ? dlgMatch[1] : fallbackName;
      const moduleName = modMatch ? modMatch[1] : path.basename(path.dirname(file));
      const viewTitle = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim() : null;

      const components = [];
      const tagRe = /<(input|select|textarea|button|div|p:inputText|p:inputNumber|p:commandButton|p:selectOneMenu|p:selectBooleanCheckbox|p:calendar|p:dataTable)\b([\s\S]*?)>/gi;
      let m;
      while ((m = tagRe.exec(content)) !== null) {
        const htmlTag = m[1];
        const attrs = parseAttributes(m[2]);
        if (htmlTag.toLowerCase() === 'div' && !attrs['data-ui-type']) continue;
        if (!attrs.id && !attrs['data-ui-type'] && !attrs.widgetVar && !attrs['data-testid']) continue;

        const i18nKey = attrs['data-i18n-key'] || null;
        const resolvedLabel = (i18nKey && i18nMap[i18nKey]) || attrs.placeholder || attrs.value || null;
        const lookahead = content.slice(m.index, Math.min(content.length, m.index + m[0].length + 350));
        const required = attrs['data-validate-required'] === 'true'
          || attrs.required === 'true'
          || /\brequired\b/.test(m[2])
          || /class="field-error|<p:message\b/.test(lookahead);

        components.push({
          id: attrs.id || attrs['data-testid'] || attrs.widgetVar || null,
          type: attrs['data-ui-type'] || htmlTag,
          tag: htmlTag,
          i18nKey,
          label: resolvedLabel,
          binding: attrs['data-binding'] || null,
          action: attrs['data-action'] || attrs.actionListener || null,
          required
        });
      }

      if (components.length > 0) {
        dialogs.push({
          name,
          module: moduleName,
          viewTitle,
          path: relPath,
          componentCount: components.length,
          components
        });
      }
    }
  }

  return { dialogs, rawBytes, fileCount };
}

module.exports = {
  loadI18nMaps,
  scanHtmlDialogs
};
