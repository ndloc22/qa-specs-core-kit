const fs = require('node:fs');
const path = require('node:path');
const { walkFiles, parseAttributes } = require('../core/utils');

function parseBpmnXml(filePath, rootDir) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relPath = path.relative(rootDir, filePath).split(path.sep).join('/');
  const procMatch = content.match(/<(?:bpmn:)?process\b([\s\S]*?)>/i);
  const procAttrs = procMatch ? parseAttributes(procMatch[1]) : {};
  const procName = procAttrs.name || procAttrs.id || path.basename(filePath, path.extname(filePath));

  const roles = new Set();
  const tasks = [];
  const transitions = [];

  // Extract lanes as roles if present
  const laneRe = /<(?:bpmn:)?lane\b([\s\S]*?)>/gi;
  let lm;
  while ((lm = laneRe.exec(content)) !== null) {
    const la = parseAttributes(lm[1]);
    if (la.name) roles.add(la.name.trim());
  }

  // Extract UserTask / ServiceTask
  const taskRe = /<(?:bpmn:)?(userTask|serviceTask)\b([\s\S]*?)(?:\/>|>([\s\S]*?)<\/(?:bpmn:)?\1>)/gi;
  let tm;
  while ((tm = taskRe.exec(content)) !== null) {
    const tagType = tm[1];
    const attrs = parseAttributes(tm[2]);
    const role = attrs['camunda:assignee'] || attrs['ivy:role'] || attrs.responsibleRole || null;
    if (role) roles.add(role);
    tasks.push({
      id: attrs.id || null,
      type: tagType === 'userTask' ? 'UserTask' : 'ServiceTask',
      name: attrs.name || attrs.id || null,
      dialog: attrs['camunda:formKey'] || attrs['ivy:dialog'] || attrs.dialog || null,
      responsibleRole: role
    });
  }

  // Extract SequenceFlows with conditions
  const flowRe = /<(?:bpmn:)?sequenceFlow\b([\s\S]*?)(?:\/>|>([\s\S]*?)<\/(?:bpmn:)?sequenceFlow>)/gi;
  let fm;
  while ((fm = flowRe.exec(content)) !== null) {
    const attrs = parseAttributes(fm[1]);
    const body = fm[2] || '';
    const condMatch = body.match(/<(?:bpmn:)?conditionExpression[^>]*>([\s\S]*?)<\/(?:bpmn:)?conditionExpression>/i);
    if (condMatch || attrs.name) {
      transitions.push({
        id: attrs.id || null,
        name: attrs.name || `${attrs.sourceRef || ''} -> ${attrs.targetRef || ''}`.trim(),
        conditions: condMatch ? condMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : null
      });
    }
  }

  return {
    name: procName,
    format: 'bpmn-xml',
    path: relPath,
    dataClass: null,
    tasks,
    transitions,
    roles: Array.from(roles).sort()
  };
}

/**
 * Scans JSON workflows, legacy *.flow.dsl, and BPMN 2.0 XML (*.bpmn) into unified state_machine spec.
 */
function scanWorkflows(rootDir, workflowDirs) {
  const processes = [];
  const allRoles = new Set();
  let rawBytes = 0;
  let fileCount = 0;

  for (const rel of workflowDirs) {
    const absDir = path.resolve(rootDir, rel);
    const files = walkFiles(absDir, name => /\.(json|dsl|bpmn|xml)$/i.test(name));

    for (const f of files) {
      const content = fs.readFileSync(f, 'utf-8');
      const relPath = path.relative(rootDir, f).split(path.sep).join('/');

      if (f.endsWith('.json')) {
        try {
          const obj = JSON.parse(content);
          if (!Array.isArray(obj.processes)) continue;
          fileCount++;
          rawBytes += Buffer.byteLength(content, 'utf-8');
          for (const p of obj.processes) {
            (p.roles || []).forEach(r => allRoles.add(r));
            processes.push({
              name: p.name,
              format: 'workflow-json',
              path: relPath,
              dataClass: p.dataClass || null,
              tasks: p.tasks || [],
              transitions: p.transitions || [],
              roles: (p.roles || []).slice().sort()
            });
          }
        } catch (_) {}
      } else if (f.endsWith('.dsl')) {
        fileCount++;
        rawBytes += Buffer.byteLength(content, 'utf-8');
        let current = null;
        for (const rawLine of content.split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('[')) continue;
          if (line.startsWith('@Process ')) {
            current = {
              name: line.slice('@Process '.length).trim(),
              format: 'legacy-flow-dsl',
              path: relPath,
              dataClass: null,
              tasks: [],
              transitions: [],
              roles: []
            };
            processes.push(current);
          } else if (line.startsWith('Task ') && current) {
            const nameMatch = line.match(/name='([^']+)'/);
            const dlgMatch = line.match(/dialog=([^\s|]+)/);
            const roleMatch = line.match(/role=([^\s|]+)/);
            const taskId = line.split('|')[0].replace('Task', '').trim();
            const role = roleMatch ? roleMatch[1] : null;
            if (role) {
              allRoles.add(role);
              if (!current.roles.includes(role)) current.roles.push(role);
            }
            current.tasks.push({
              id: taskId,
              type: 'UserTask',
              name: nameMatch ? nameMatch[1] : taskId,
              dialog: dlgMatch ? dlgMatch[1] : null,
              responsibleRole: role
            });
          } else if (line.startsWith('Gateway ') && current) {
            const condMatch = line.match(/cond="([^"]+)"/);
            const gwId = line.split('|')[0].replace('Gateway', '').trim();
            current.transitions.push({
              id: gwId,
              name: gwId,
              conditions: condMatch ? condMatch[1] : null
            });
          }
        }
      } else if (/\.(bpmn|xml)$/i.test(f) && /<(?:bpmn:)?process\b/i.test(content)) {
        fileCount++;
        rawBytes += Buffer.byteLength(content, 'utf-8');
        const proc = parseBpmnXml(f, rootDir);
        proc.roles.forEach(r => allRoles.add(r));
        processes.push(proc);
      }
    }
  }

  processes.sort((a, b) => a.name.localeCompare(b.name));
  const taskCount = processes.reduce((s, p) => s + p.tasks.length, 0);
  const transitionCount = processes.reduce((s, p) => s + p.transitions.length, 0);

  return {
    spec: {
      schema: 'state-machine/v1',
      generatedAt: new Date().toISOString(),
      processCount: processes.length,
      taskCount,
      transitionCount,
      roles: Array.from(allRoles).sort(),
      processes
    },
    rawBytes,
    fileCount
  };
}

module.exports = { scanWorkflows };
