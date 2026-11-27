const fs = require('node:fs');
const path = require('node:path');
const { walkFiles } = require('../core/utils');

/**
 * Scans Java Models (@Min/@Pattern/@NotBlank), Controllers (@RestController), Services (@PreAuthorize).
 */
function scanJavaBackend(rootDir, backendDirs) {
  const models = [];
  const controllers = [];
  const services = [];
  let rawBytes = 0;
  let fileCount = 0;

  for (const rel of backendDirs) {
    const absDir = path.resolve(rootDir, rel);
    const files = walkFiles(absDir, name => name.endsWith('.java'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      fileCount++;
      rawBytes += Buffer.byteLength(content, 'utf-8');

      const relPath = path.relative(rootDir, file).split(path.sep).join('/');
      const classMatch = content.match(/public\s+class\s+(\w+)/);
      const className = classMatch ? classMatch[1] : path.basename(file, '.java');

      if (/@RestController|@Controller|Controller\.java$/i.test(content + relPath)) {
        const baseMatch = content.match(/@RequestMapping\("([^"]+)"\)/);
        const basePath = baseMatch ? baseMatch[1] : '';
        const endpoints = [];
        const epRe = /@(GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping)(?:\("([^"]*)"\))?\s*(?:@PreAuthorize\("([^"]+)"\))?\s*public\s+[\w<>,\s]+\s+(\w+)\s*\(/g;
        let epm;
        while ((epm = epRe.exec(content)) !== null) {
          endpoints.push({
            method: epm[1].replace('Mapping', '').toUpperCase(),
            route: basePath + (epm[2] || ''),
            handler: epm[4],
            preAuthorize: epm[3] || null
          });
        }
        controllers.push({ className, path: relPath, basePath, endpoints });
      } else if (/@Service|Service\.java$/i.test(content + relPath)) {
        const rules = [];
        const authRe = /@PreAuthorize\("([^"]+)"\)\s*public\s+[\w<>,\s]+\s+(\w+)\s*\(/g;
        let am;
        while ((am = authRe.exec(content)) !== null) {
          rules.push({ method: am[2], preAuthorize: am[1] });
        }
        services.push({ className, path: relPath, rules });
      } else {
        const enums = [];
        const enumRe = /public\s+enum\s+(\w+)\s*\{([\s\S]*?)\}/g;
        let em;
        while ((em = enumRe.exec(content)) !== null) {
          enums.push({ name: em[1], values: em[2].split(',').map(s => s.trim()).filter(Boolean) });
        }
        const validations = [];
        const fieldRe = /((?:@\w+(?:\([^)]*\))?\s+)+)private\s+[\w<>]+\s+(\w+)\s*(?:=[^;]+)?;/g;
        let fm;
        while ((fm = fieldRe.exec(content)) !== null) {
          validations.push({ field: fm[2], annotations: fm[1].trim().replace(/\s+/g, ' ') });
        }
        if (enums.length > 0 || validations.length > 0) {
          models.push({ className, path: relPath, enums, validations });
        }
      }
    }
  }

  return {
    spec: {
      schema: 'java-backend-rules/v1',
      generatedAt: new Date().toISOString(),
      modelCount: models.length,
      controllerCount: controllers.length,
      serviceCount: services.length,
      models,
      controllers,
      services
    },
    rawBytes,
    fileCount
  };
}

module.exports = { scanJavaBackend };
