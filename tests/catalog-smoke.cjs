const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class ElementStub {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.hidden = false;
    this.handlers = {};
    this.attributes = {};
    this.classList = { toggle() {}, remove() {}, add() {} };
  }
  addEventListener(name, callback) { this.handlers[name] = callback; }
  querySelectorAll() { return []; }
  fire(name = 'click') { this.handlers[name]?.({ target: this }); }
  setAttribute(name, value) { this.attributes[name] = value; }
}

const context = {
  window: {},
  Intl,
  console,
  localStorage: { getItem: () => null, setItem() {} }
};
vm.runInNewContext(fs.readFileSync('data/products.js', 'utf8'), context);

const categoryButtons = ['todos','feminino','masculino','camisetas','calcas','bermudas','moletons','jaquetas','acessorios','novidades']
  .map(category => new ElementStub({ category }));
const grid = new ElementStub();
const results = new ElementStub();
const empty = new ElementStub();
const search = new ElementStub();
const size = new ElementStub();
const color = new ElementStub();
const price = new ElementStub();
const sort = new ElementStub();
const clear = new ElementStub();
const clearEmpty = new ElementStub();
const bagCount = new ElementStub();
const bagButton = new ElementStub();
size.value = 'todos'; color.value = 'todas'; price.value = 'todos'; sort.value = 'destaques';

const elements = {
  '.menu-toggle': null, '#primary-nav': null, '#product-grid': grid,
  '#product-search': search, '#size-filter': size, '#color-filter': color,
  '#price-filter': price, '#sort-filter': sort, '#results-count': results,
  '#empty-state': empty, '#product-dialog': null, '#cart-dialog': null,
  '#checkout-dialog': null, '#clear-filters': clear,
  '[data-clear-empty]': clearEmpty, '.bag-count': bagCount,
  '.bag-button': bagButton
};
context.document = {
  addEventListener() {},
  querySelector: selector => elements[selector] ?? null,
  querySelectorAll: selector => selector === '.category-chip' ? categoryButtons : []
};
vm.runInNewContext(fs.readFileSync('assets/js/app.js', 'utf8'), context);

assert.equal(results.textContent, '8 peças encontradas');
assert.equal((grid.innerHTML.match(/<article class="product-card"/g) || []).length, 8);
assert.equal(new Set(context.window.ADPT_PRODUCTS.map(product => product.id)).size, 8);
assert.ok(context.window.ADPT_PRODUCTS.every(product => product.colors.length && product.sizes.length && product.stock > 0));
assert.ok(context.window.ADPT_PRODUCTS.every(product => product.gallery.length >= 1));
assert.ok(context.window.ADPT_PRODUCTS.every(product => Object.entries(product.colorImages).every(([color,image]) => product.colors.includes(color) && product.gallery.includes(image))));
assert.ok(context.window.ADPT_PRODUCTS.every(product => new Set(product.gallery).size === product.gallery.length));
assert.ok(context.window.ADPT_PRODUCTS.every(product => !Object.hasOwn(product,'salePrice')));
assert.ok(context.window.ADPT_PRODUCTS.every(product => product.gallery.every(image => typeof image === 'string' && image.startsWith('photo-'))));
assert.ok(context.window.ADPT_PRODUCTS.every(product => !Object.hasOwn(product, 'salePrice')), 'No promotional prices should be invented');
categoryButtons.find(button => button.dataset.category === 'acessorios').fire();
assert.equal(results.textContent, '2 peças encontradas');
size.value = 'U'; size.fire('change');
assert.equal(results.textContent, '2 peças encontradas');
categoryButtons.find(button => button.dataset.category === 'todos').fire();
size.value = 'todos'; size.fire('change');
price.value = '0-100'; price.fire('change');
assert.equal(results.textContent, '2 peças encontradas');
price.value = 'todos'; color.value = 'Preto'; color.fire('change');
assert.equal(results.textContent, '7 peças encontradas');
color.value = 'todas'; color.fire('change');
categoryButtons.find(button => button.dataset.category === 'novidades').fire();
assert.equal(results.textContent, '3 peças encontradas');
search.value = 'sem resultado'; search.fire('input');
assert.equal(results.textContent, '0 peças encontradas');
assert.equal(empty.hidden, false);
clear.fire();
assert.equal(results.textContent, '8 peças encontradas');
assert.equal(bagCount.textContent, '00');
sort.value = 'menor-preco'; sort.fire('change');
assert.ok(grid.innerHTML.indexOf('Boné ADPT') < grid.innerHTML.indexOf('Camiseta Essential'));
sort.value = 'maior-preco'; sort.fire('change');
assert.ok(grid.innerHTML.indexOf('Jaqueta Street') < grid.innerHTML.indexOf('Moletom Signature'));
const essential = context.window.ADPT_PRODUCTS.find(product => product.id === 'tee-essential');
essential.salePrice = 50;
search.value = 'Camiseta Essential'; search.fire('input');
assert.match(grid.innerHTML, /product-tag-sale/);
assert.match(grid.innerHTML, /product-price-original/);
assert.match(grid.innerHTML, /R\$\s?50,00/);
essential.salePrice = essential.price;
search.fire('input');
assert.doesNotMatch(grid.innerHTML, /product-tag-sale/);
delete essential.salePrice;
search.value = ''; search.fire('input');
const appSource = fs.readFileSync('assets/js/app.js', 'utf8');
const catalogCss = fs.readFileSync('assets/css/catalog.css', 'utf8');
const detailCss = fs.readFileSync('assets/css/product-detail.css', 'utf8');
const fallbackImage = fs.readFileSync('assets/icons/product-image-fallback.svg', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const config = fs.readFileSync('assets/js/config.js', 'utf8');
const robots = fs.readFileSync('robots.txt', 'utf8');
const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
for (const [, reference] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (/^(https?:|#|mailto:)/.test(reference)) continue;
  assert.ok(fs.existsSync(reference.split('?')[0]), `Missing local reference: ${reference}`);
}
assert.match(appSource, /CART_STORAGE_KEY/);
assert.match(appSource, /function isValidSale\(product\)/);
assert.match(appSource, /product\.salePrice < product\.price/);
assert.match(appSource, /product-tag-sale/);
assert.match(appSource, /function registerImageFallbacks\(root\)/);
assert.match(appSource, /assets\/icons\/product-image-fallback\.svg/);
assert.match(appSource, /data-gallery/);
assert.match(appSource, /ArrowLeft/);
assert.match(appSource, /touchstart/);
assert.match(appSource, /size-guide/);
assert.match(appSource, /aria-label="Cor \$\{color\}"/);
assert.match(catalogCss, /aspect-ratio:4\/5/);
assert.match(detailCss, /min-height:48px/);
assert.match(fallbackImage, /Imagem de produto indisponível/);
assert.match(appSource, /normalizedName = form\.elements\.name\.value\.trim\(\)/);
assert.match(appSource, /fieldErrors =/);
assert.match(appSource, /submissionInProgress \|\| whatsappOpened/);
assert.match(appSource, /O navegador bloqueou a abertura automática/);
assert.match(appSource, /clearCartButton\.hidden = false/);
assert.match(appSource, /https:\/\/wa\.me\//);
assert.match(appSource, /encodeURIComponent\(message\)/);
assert.match(appSource, /Já confirmei o envio no WhatsApp — limpar a sacola/);
assert.match(appSource, /cart = \[\];\s*saveCart\(\)/);
assert.match(appSource, /selectedColor = '';\s*selectedSize = ''/);
assert.match(appSource, /function showCartToast\(/);
assert.match(appSource, /}, 3000\)/);
assert.match(html, /id="product-dialog"/);
assert.match(html, /id="cart-dialog"/);
assert.match(html, /id="checkout-dialog"/);
assert.match(html, /id="cart-toast"/);
assert.match(config, /whatsappNumber:\s*'\d{8,15}'/);
assert.match(html, /<title>ADPT — Moda urbana e contemporânea<\/title>/);
assert.match(html, /<link rel="canonical" href="https:\/\/hithallotrindade-jpg\.github\.io\/adpt\/">/);
assert.match(html, /property="og:title"/);
assert.match(html, /property="og:description"/);
assert.match(html, /application\/ld\+json/);
assert.match(html, /"@type":"WebSite"/);
assert.match(html, /srcset="/);
assert.match(html, /sizes="100vw"/);
assert.match(robots, /Sitemap: https:\/\/hithallotrindade-jpg\.github\.io\/adpt\/sitemap\.xml/);
assert.match(sitemap, /<loc>https:\/\/hithallotrindade-jpg\.github\.io\/adpt\/<\/loc>/);
assert.doesNotMatch(sitemap, /<(?:product|item|price)\b/i);
console.log('PASS: catálogo, SEO, sitemap/robots, metadados sociais, schema WebSite, imagens responsivas, filtros e verificações estruturais.')