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
  querySelector: selector => elements[selector] ?? null,
  querySelectorAll: selector => selector === '.category-chip' ? categoryButtons : []
};
vm.runInNewContext(fs.readFileSync('assets/js/app.js', 'utf8'), context);

assert.equal(results.textContent, '8 peças encontradas');
assert.equal((grid.innerHTML.match(/<article class="product-card"/g) || []).length, 8);
assert.equal(new Set(context.window.ADPT_PRODUCTS.map(product => product.id)).size, 8);
assert.ok(context.window.ADPT_PRODUCTS.every(product => product.colors.length && product.sizes.length && product.stock > 0));
assert.ok(context.window.ADPT_PRODUCTS.every(product => product.gallery.length >= 2 && product.colors.every(color => product.colorImages[color])));
assert.ok(context.window.ADPT_PRODUCTS.every(product => new Set(product.gallery).size === product.gallery.length));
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
const appSource = fs.readFileSync('assets/js/app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const config = fs.readFileSync('assets/js/config.js', 'utf8');
for (const [, reference] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (/^(https?:|#|mailto:)/.test(reference)) continue;
  assert.ok(fs.existsSync(reference.split('?')[0]), `Missing local reference: ${reference}`);
}
assert.match(appSource, /CART_STORAGE_KEY/);
assert.match(appSource, /reportValidity\(\)/);
assert.match(appSource, /https:\/\/wa\.me\//);
assert.match(appSource, /encodeURIComponent\(message\)/);
assert.match(appSource, /Já enviei a mensagem — limpar a sacola/);
assert.match(appSource, /cart = \[\];\s*saveCart\(\)/);
assert.match(appSource, /addButton\.innerHTML = 'Adicionar à sacola/);
assert.match(appSource, /selectedColor = '';\s*selectedSize = ''/);
assert.match(appSource, /function showCartToast\(\)/);
assert.match(appSource, /}, 3000\)/);
assert.match(html, /id="product-dialog"/);
assert.match(html, /id="cart-dialog"/);
assert.match(html, /id="checkout-dialog"/);
assert.match(html, /id="cart-toast"/);
assert.match(config, /whatsappNumber:\s*'\d{8,15}'/);
console.log('PASS: catálogo, filtros de categoria/tamanho/preço/cor/novidades, busca, limpeza, dados de variantes e verificações estruturais do carrinho/checkout/WhatsApp.');
