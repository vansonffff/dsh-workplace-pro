/** 为既有 vm 组件夹具拼接模块原文；生产构建仍由 tsdown 解析真实 ESM 图。 */
import { readFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
export function profileSource() {
  const modules = ['tokens', 'select', 'styles', 'templates', 'copy', 'helpers', 'mentions', 'section', 'skills', 'subagents', 'injection', 'prompt-presets', 'runtime'];
  const body = modules.map(name => readFileSync(new URL(`src/client/profile/${name}.js`, root), 'utf8')
    .replace(/^import .*;\n/gm, '').replace(/^export \{[^\n]*\};\n/gm, '')).join('\n');
  const remote = readFileSync(new URL('typert.remote-client.js', root), 'utf8')
    .replace(/^export default .*;\n/gm, '').replace(/^export /gm, '');
  const index = readFileSync(new URL('src/client/profile/index.js', root), 'utf8');
  const exports = [...index.matchAll(/export \{([^}]+)\}/g)].map(match => match[1]).join(', ');
  return `import { Children, useCallback, useEffect, useMemo, useRef, useState, Component } from 'react';\nimport { createPortal } from 'react-dom';\nimport { jsx, jsxs, Fragment } from 'react/jsx-runtime';\n${remote}\n${body}\nexport {${exports}};\n`;
}
