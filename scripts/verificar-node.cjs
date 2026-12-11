// Ejecuta los casos existentes con Node cuando Jest no inicia por dependencias nativas.
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const fromRoot = (...parts) => path.join(root, ...parts);
const dep = (name) => require.resolve(name, { paths: [root] });
const ts = require(dep('typescript'));
const original = require.extensions['.js'];
const cargar = (mod, file) => {
  const relative = path.relative(root, file).split(path.sep).join('/');
  if (!relative.startsWith('src/') && !relative.startsWith('tests/')) return original(mod, file);
  let source = fs.readFileSync(file, 'utf8');
  // Conserva el orden de los mocks que Jest normalmente eleva antes de los imports.
  if (relative === 'tests/viewmodel/app.test.tsx') {
    source = source.replace(/import \{ (AppViewModelProvider, useAppViewModel|useCartViewModel) \} from ('[^']+');/g, 'const { $1 } = require($2);');
  }
  const result = ts.transpileModule(source, { fileName: file, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React,
    esModuleInterop: true,
  } });
  mod._compile(result.outputText, file);
};
require.extensions['.ts'] = cargar;
require.extensions['.tsx'] = cargar;
const { test, describe, beforeEach, afterEach } = require('node:test');
Object.assign(global, {
  test, describe, beforeEach, afterEach, expect: require(dep('expect')).expect,
  jest: { mock(name, factory) {
    const file = require.resolve(fromRoot('tests', 'viewmodel', name));
    require.cache[file] = { id: file, filename: file, loaded: true, exports: factory() };
  } },
});
for (const file of ['model/cobro.test.ts', 'model/producto.test.ts', 'model/usuarios.test.ts', 'model/venta.test.ts', 'repository/datos.test.ts', 'viewmodel/app.test.tsx']) {
  require(fromRoot('tests', file));
}
