// Node 原生类型擦除拒绝 node_modules 中的 .ts；仅为本包的 Host 源码接入显式擦除。
// 必须先加载本模块，再用动态 import 加载 TS，静态模块图会在钩子注册之前解析。
import { registerHooks, stripTypeScriptTypes } from 'node:module';

// 仅静默 Node 24+ 调用 stripTypeScriptTypes 时触发的 ExperimentalWarning 噪音，保留其它警告与真实错误。
const originalEmit = process.emit;
if (!originalEmit.__studymateStripWarningFiltered) {
  const filteredEmit = function filteredEmit(event, ...args) {
    if (event === 'warning') {
      const warning = args[0];
      const name = typeof warning === 'object' && warning !== null ? warning.name : args[1];
      const msg = typeof warning === 'string' ? warning : String(warning?.message || warning || '');
      if (name === 'ExperimentalWarning' && /stripTypeScriptTypes/i.test(msg)) {
        return false;
      }
    }
    return originalEmit.apply(this, [event, ...args]);
  };
  filteredEmit.__studymateStripWarningFiltered = true;
  process.emit = filteredEmit;
}

const plugin = new URL('../dsh-plugin.ts', import.meta.url).href;
const library = new URL('../../lib/', import.meta.url).href;

registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith('file:')) return nextLoad(url, context);
    const file = new URL(url);
    file.search = '';
    file.hash = '';
    const ownLibrary = file.href.startsWith(library)
      && !file.href.slice(library.length).split('/').includes('node_modules');
    if (!file.pathname.endsWith('.ts') || (file.href !== plugin && !ownLibrary)) {
      return nextLoad(url, context);
    }
    // 保留默认加载器的文件读取与模块 URL，只把本包 TS 作为擦除后的 ESM 交给 Node。
    const loaded = nextLoad(url, { ...context, format: 'module' });
    return {
      ...loaded,
      format: 'module',
      source: stripTypeScriptTypes(Buffer.from(loaded.source).toString('utf8'), { sourceUrl: url }),
    };
  },
});
