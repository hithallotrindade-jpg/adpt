const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const suites = [
  ['Syntax: application and data', ['--check','assets/js/app.js']],
  ['Syntax: config', ['--check','assets/js/config.js']],
  ['Syntax: product data', ['--check','data/products.js']],
  ['Syntax: smoke suite', ['--check','tests/catalog-smoke.cjs']],
  ['Syntax: browser integration suite', ['--check','tests/product-responsive-check.cjs']],
  ['Catalog, SEO and static resource checks', ['tests/catalog-smoke.cjs']],
  ['Browser integration, regression and security checks', ['tests/product-responsive-check.cjs']]
];

for (const [name,args] of suites) {
  console.log(`\n=== ${name} ===`);
  const result = spawnSync(process.execPath, args, { cwd:root, stdio:'inherit' });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log('\nPASS: all ADPT test suites completed.');
