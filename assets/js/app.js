// Navegação principal e menu mobile.
const menuToggle = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('#primary-nav');

menuToggle?.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Abrir menu' : 'Fechar menu');
  primaryNav?.classList.toggle('is-open', !isOpen);
});

primaryNav?.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    const link = event.target.closest('a');
    const filterMap = { Feminino: 'feminino', Masculino: 'masculino', Acessórios: 'acessorios', Novidades: 'novidades' };
    if (filterMap[link.textContent.trim()]) setCategory(filterMap[link.textContent.trim()]);
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle?.setAttribute('aria-label', 'Abrir menu');
    primaryNav.classList.remove('is-open');
  }
});

// Elementos e utilitários compartilhados pelo catálogo e pela sacola.
const products = window.ADPT_PRODUCTS ?? [];
const grid = document.querySelector('#product-grid');
const categoryButtons = [...document.querySelectorAll('.category-chip')];
const searchInput = document.querySelector('#product-search');
const sizeFilter = document.querySelector('#size-filter');
const colorFilter = document.querySelector('#color-filter');
const priceFilter = document.querySelector('#price-filter');
const sortFilter = document.querySelector('#sort-filter');
const resultsCount = document.querySelector('#results-count');
const emptyState = document.querySelector('#empty-state');
let productDialog = document.querySelector('#product-dialog');
let cartDialog = document.querySelector('#cart-dialog');
let checkoutDialog = document.querySelector('#checkout-dialog');
const CART_STORAGE_KEY = 'adpt-store-cart-v1';
let cart = loadCart();
let selectedCategory = 'todos';
let cartToastTimer;

const money = value => new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' }).format(value);
const imageUrl = id => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=720&q=78`;

// Sacola: leitura, persistência, contador e renderização.
function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(item => item && typeof item.productId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0 && Number.isFinite(item.price)) : [];
  } catch { return []; }
}

function saveCart() {
  try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); } catch { /* A sacola segue disponível durante esta sessão. */ }
}

function updateBagCount() {
  const count = cart.reduce((sum,item) => sum + item.quantity, 0);
  const counter = document.querySelector('.bag-count');
  const bagButton = document.querySelector('.bag-button');
  if (counter) counter.textContent = String(count).padStart(2,'0');
  bagButton?.setAttribute('aria-label', `Sacola, ${count} ${count === 1 ? 'item' : 'itens'}`);
}

function showCartToast() {
  const toast = document.querySelector('#cart-toast');
  if (!toast) return;
  clearTimeout(cartToastTimer);
  toast.textContent = 'Adicionado à sacola';
  toast.hidden = false;
  toast.classList.add('is-visible');
  cartToastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.hidden = true;
  }, 3000);
}

function renderCart() {
  if (!cartDialog) return;
  const subtotal = cart.reduce((sum,item) => sum + item.price * item.quantity, 0);
  cartDialog.innerHTML = `<div class="cart-panel"><header class="cart-header"><div><p class="cart-kicker">ADPT / SUA SELEÇÃO</p><h2 id="cart-title">SACOLA <span>(${cart.reduce((sum,item) => sum + item.quantity,0)})</span></h2></div><button class="cart-close" type="button" aria-label="Fechar sacola">×</button></header>
    ${cart.length ? `<div class="cart-items">${cart.map((item,index) => `<article class="cart-item"><img src="${imageUrl(item.image)}" alt="${item.name}" loading="lazy"><div class="cart-item-info"><p class="cart-item-category">PEÇA DEMONSTRATIVA</p><h3>${item.name}</h3><p class="cart-variant">Cor: ${item.color} <span>·</span> Tam.: ${item.size}</p><strong>${money(item.price)}</strong><div class="cart-line-actions"><div class="quantity-control"><button type="button" data-cart-action="decrease" data-index="${index}" aria-label="Diminuir quantidade de ${item.name}">−</button><output>${item.quantity}</output><button type="button" data-cart-action="increase" data-index="${index}" aria-label="Aumentar quantidade de ${item.name}">+</button></div><button class="cart-remove" type="button" data-cart-action="remove" data-index="${index}">Remover</button></div></div></article>`).join('')}</div><footer class="cart-footer"><div class="cart-subtotal"><span>Subtotal</span><strong>${money(subtotal)}</strong></div><div class="cart-total"><span>Total</span><strong>${money(subtotal)}</strong></div><p>Sem frete calculado nesta etapa. Entrega e confirmação do pedido serão tratadas no atendimento.</p><button class="button button-lime cart-checkout" type="button">Ir para identificação <span>↗</span></button><button class="cart-continue" type="button">Continuar comprando</button></footer>` : `<div class="cart-empty"><span>∅</span><h3>SUA SACOLA ESTÁ VAZIA</h3><p>Explore a seleção demonstrativa e escolha uma peça para começar.</p><button class="button button-lime cart-continue" type="button">Explorar coleção <span>↗</span></button></div>`}</div>`;
  cartDialog.querySelector('.cart-close').addEventListener('click', () => cartDialog.close());
  cartDialog.querySelectorAll('.cart-continue').forEach(button => button.addEventListener('click', () => { cartDialog.close(); document.querySelector('#catalogo')?.scrollIntoView({behavior:'smooth'}); }));
  cartDialog.querySelector('.cart-checkout')?.addEventListener('click', () => { cartDialog.close(); openCheckout(); });
  cartDialog.querySelectorAll('[data-cart-action]').forEach(button => button.addEventListener('click', () => {
    const index = Number(button.dataset.index);
    const item = cart[index];
    if (!item) return;
    if (button.dataset.cartAction === 'remove') cart.splice(index,1);
    if (button.dataset.cartAction === 'decrease') item.quantity = Math.max(1,item.quantity-1);
    if (button.dataset.cartAction === 'increase') {
      const product = products.find(entry => entry.id === item.productId);
      const max = product?.stock ?? 99;
      item.quantity = Math.min(max,item.quantity+1);
    }
    saveCart(); updateBagCount(); renderCart();
  }));
}

// Checkout e montagem da solicitação para WhatsApp.
function openCheckout() {
  if (!cartDialog || !checkoutDialog) return;
  if (!cart.length) { renderCart(); cartDialog.showModal(); return; }
  checkoutDialog.innerHTML = `<div class="checkout-shell"><header class="checkout-header"><div><p class="cart-kicker">ADPT / FINALIZAÇÃO</p><h2 id="checkout-title">SEUS DADOS.</h2></div><button class="checkout-close" type="button" aria-label="Fechar finalização">×</button></header>
    <div class="checkout-layout"><form id="checkout-form" class="checkout-form" novalidate><p class="checkout-intro">Preencha seus dados para identificar o pedido. A loja confirmará os detalhes pelo atendimento.</p>
      <label>Nome completo <span>*</span><input name="name" autocomplete="name" required minlength="3" placeholder="Como podemos chamar você?"></label>
      <label>Telefone <span>*</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="(00) 00000-0000" aria-describedby="phone-help"><small id="phone-help">Informe um telefone com DDD.</small></label>
      <label>Cidade <span>*</span><input name="city" autocomplete="address-level2" required placeholder="Sua cidade"></label>
      <label>Endereço de entrega <small>(se necessário)</small><textarea name="address" autocomplete="street-address" rows="2" placeholder="Rua, número e bairro"></textarea></label>
      <label>Complemento ou observações <small>(opcional)</small><textarea name="notes" rows="2" placeholder="Apartamento, referência ou outra observação"></textarea></label>
      <p class="checkout-error" role="alert" hidden></p><p class="checkout-success" role="status" hidden></p><button class="button button-lime checkout-submit" type="submit">Finalizar pedido pelo WhatsApp <span>↗</span></button><button class="checkout-clear-cart" type="button" hidden>Já enviei a mensagem — limpar a sacola</button>
      <p class="checkout-disclaimer">Este passo não confirma uma compra nem processa pagamento. O pedido depende da confirmação da loja.</p>
    </form><aside class="checkout-summary" aria-label="Resumo do pedido"><h3>RESUMO DO PEDIDO <span>${cart.reduce((sum,item) => sum + item.quantity,0)} ITENS</span></h3><div class="checkout-lines">${cart.map(item => `<article><img src="${imageUrl(item.image)}" alt=""><div><strong>${item.name}</strong><span>${item.color} · ${item.size} · qtd. ${item.quantity}</span></div><b>${money(item.price * item.quantity)}</b></article>`).join('')}</div><div class="checkout-sum-row"><span>Subtotal</span><strong>${money(cart.reduce((sum,item) => sum + item.price * item.quantity,0))}</strong></div><div class="checkout-sum-row checkout-grand-total"><span>Total</span><strong>${money(cart.reduce((sum,item) => sum + item.price * item.quantity,0))}</strong></div><p>Valores demonstrativos. Frete será alinhado com a loja.</p></aside></div></div>`;
  checkoutDialog.showModal();
  checkoutDialog.querySelector('.checkout-close').addEventListener('click', () => checkoutDialog.close());
  const clearCartButton = checkoutDialog.querySelector('.checkout-clear-cart');
  clearCartButton.addEventListener('click', () => {
    cart = [];
    saveCart();
    updateBagCount();
    checkoutDialog.close();
    renderCart();
    cartDialog.showModal();
  });
  const form = checkoutDialog.querySelector('#checkout-form');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const error = form.querySelector('.checkout-error');
    const success = form.querySelector('.checkout-success');
    const phone = form.elements.phone.value.replace(/\D/g,'');
    const invalid = !form.reportValidity() || phone.length < 10 || phone.length > 13;
    if (invalid) {
      error.textContent = phone.length < 10 || phone.length > 13 ? 'Confira o telefone e informe o DDD.' : 'Confira os campos obrigatórios.';
      error.hidden = false;
      success.hidden = true;
      return;
    }
    error.hidden = true;
    success.replaceChildren();
    const whatsappNumber = String(window.ADPT_CONFIG?.whatsappNumber ?? '').replace(/\D/g,'');
    if (!whatsappNumber) {
      success.textContent = 'Os dados foram validados, mas o WhatsApp comercial ainda não está configurado. O pedido não foi enviado.';
      success.hidden = false;
      return;
    }
    if (whatsappNumber.length < 8 || whatsappNumber.length > 15) {
      success.textContent = 'A configuração do WhatsApp precisa conter de 8 a 15 dígitos no formato internacional. O pedido não foi enviado.';
      success.hidden = false;
      return;
    }
    const customer = {
      name: form.elements.name.value.trim(),
      phone: form.elements.phone.value.trim(),
      city: form.elements.city.value.trim(),
      address: form.elements.address.value.trim(),
      notes: form.elements.notes.value.trim()
    };
    const subtotal = cart.reduce((sum,item) => sum + item.price * item.quantity,0);
    const lines = cart.map(item => `• ${item.name}\n  Cor: ${item.color} | Tamanho: ${item.size}\n  Quantidade: ${item.quantity} | Unitário: ${money(item.price)} | Parcial: ${money(item.price * item.quantity)}`);
    const message = [
      'Olá! Gostaria de consultar este pedido demonstrativo da ADPT:',
      '',
      ...lines,
      '',
      `Total demonstrativo: ${money(subtotal)}`,
      '',
      'Dados para atendimento:',
      `Nome: ${customer.name}`,
      `Telefone: ${customer.phone}`,
      `Cidade: ${customer.city}`,
      ...(customer.address ? [`Endereço: ${customer.address}`] : []),
      ...(customer.notes ? [`Observações: ${customer.notes}`] : []),
      '',
      'Entendo que o pedido depende da confirmação da loja pelo atendimento.'
    ].join('\n');
    const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    success.append(document.createTextNode('Abrindo o WhatsApp para você enviar a solicitação. O pedido só será confirmado pela loja após o atendimento. '));
    const fallbackLink = document.createElement('a');
    fallbackLink.href = whatsappUrl;
    fallbackLink.target = '_blank';
    fallbackLink.rel = 'noopener noreferrer';
    fallbackLink.textContent = 'Se o WhatsApp não abrir, toque aqui.';
    success.append(fallbackLink);
    success.hidden = false;
    clearCartButton.hidden = false;
    const whatsappWindow = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    if (whatsappWindow) whatsappWindow.opener = null;
  });
}

document.querySelector('.bag-button')?.addEventListener('click', () => {
  renderCart();
  if (!cartDialog.open) cartDialog.showModal();
});

// Catálogo: filtros, busca, ordenação e estado vazio.
function setCategory(category) {
  selectedCategory = category;
  categoryButtons.forEach(button => {
    const active = button.dataset.category === category;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  renderProducts();
}

function categoryMatches(product) {
  if (selectedCategory === 'todos') return true;
  if (selectedCategory === 'feminino') return ['feminino','unissex'].includes(product.department);
  if (selectedCategory === 'masculino') return ['masculino','unissex'].includes(product.department);
  if (selectedCategory === 'acessorios') return product.department === 'acessorios';
  if (selectedCategory === 'novidades') return product.isNew;
  return product.category.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'') === selectedCategory;
}

function renderProducts() {
  if (!grid) return;
  let visible = products.filter(product => {
    const query = searchInput?.value.trim().toLocaleLowerCase('pt-BR') ?? '';
    const normalizedName = product.name.toLocaleLowerCase('pt-BR');
    const priceRange = priceFilter?.value ?? 'todos';
    const [minimum, maximum] = priceRange === 'todos' ? [0, Infinity] : priceRange.split('-').map(Number);
    return categoryMatches(product) && normalizedName.includes(query)
      && (sizeFilter?.value === 'todos' || product.sizes.includes(sizeFilter.value))
      && (colorFilter?.value === 'todas' || product.colors.includes(colorFilter.value))
      && product.price >= minimum && product.price <= maximum;
  });
  const sort = sortFilter?.value;
  if (sort === 'menor-preco') visible.sort((a,b) => a.price-b.price);
  if (sort === 'maior-preco') visible.sort((a,b) => b.price-a.price);
  if (sort === 'novidades') visible.sort((a,b) => b.date.localeCompare(a.date));
  if (sort === 'destaques') visible.sort((a,b) => Number(b.featured)-Number(a.featured));

  resultsCount.textContent = `${visible.length} ${visible.length === 1 ? 'peça encontrada' : 'peças encontradas'}`;
  emptyState.hidden = visible.length > 0;
  grid.hidden = visible.length === 0;
  grid.innerHTML = visible.map(product => `<article class="product-card" data-product-id="${product.id}">
    <button class="product-open" type="button" data-open-product="${product.id}" aria-label="Ver ${product.name}"><span class="product-image-wrap"><img src="${imageUrl(product.image)}" alt="${product.alt}" loading="lazy"><span class="product-tag">${product.isNew ? 'NOVIDADE' : product.featured ? 'ADPT SELECT' : product.category.toUpperCase()}</span><span class="demo-stamp">DEMO</span></span></button>
    <div class="product-info"><div><p class="product-category">${product.category} / ${product.colors.length} CORES</p><h3>${product.name}</h3></div><span class="product-price">${money(product.price)}</span></div>
    <button class="product-name-button" type="button" data-open-product="${product.id}">Ver produto ↗</button>
    <p class="product-variants">${product.colors.join(' · ')} <span>—</span> ${product.sizes.join(' / ')}</p>
  </article>`).join('');
}

// Detalhe do produto: galeria, cores, tamanhos e inclusão na sacola.
function showProduct(productId) {
  const product = products.find(item => item.id === productId);
  if (!product || !productDialog) return;
  const galleryImages = [...new Set([...(product.gallery ?? [product.image]), ...Object.values(product.colorImages ?? {})])];
  const freshDialog = productDialog.cloneNode(false);
  productDialog.replaceWith(freshDialog);
  productDialog = freshDialog;
  productDialog.innerHTML = `<button class="dialog-close" type="button" aria-label="Fechar detalhes">×</button>
    <div class="detail-layout"><div class="detail-gallery"><figure class="detail-main-image"><img id="detail-main-image" src="${imageUrl(product.image)}&w=1100" alt="${product.alt}" fetchpriority="high"></figure><div class="detail-thumbnails" aria-label="Imagens do produto">${galleryImages.map((image,index) => `<button class="detail-thumb${image === product.image ? ' is-current' : ''}" type="button" data-image="${image}" aria-label="Ver imagem ${index + 1} de ${product.name}"><img src="${imageUrl(image)}&w=180" alt="" loading="lazy"></button>`).join('')}</div></div>
    <div class="detail-copy"><p class="detail-kicker">${product.category.toUpperCase()} / PEÇA DEMONSTRATIVA</p><h2 id="detail-title">${product.name}</h2><p class="detail-price">${money(product.price)}</p><p class="detail-description">Uma peça versátil da seleção demonstrativa ADPT. Disponibilidade, cores e tamanhos são ilustrativos.</p><p class="detail-availability"><span></span> Estoque demonstrativo: ${product.stock} unidades</p>
    <fieldset class="variant-field"><legend>Cor <span data-selected-color>Selecione uma cor</span></legend><div class="variant-options">${product.colors.map(color => `<button type="button" class="variant-option color-option" data-color="${color}" aria-pressed="false">${color}</button>`).join('')}</div></fieldset>
    <fieldset class="variant-field"><legend>Tamanho <span data-selected-size>Selecione um tamanho</span></legend><div class="variant-options size-options">${product.sizes.map(size => `<button type="button" class="variant-option" data-size="${size}" aria-pressed="false">${size}</button>`).join('')}</div></fieldset>
    <div class="quantity-row"><span>Quantidade</span><div class="quantity-control"><button type="button" data-quantity="minus" aria-label="Diminuir quantidade">−</button><output data-quantity-value>1</output><button type="button" data-quantity="plus" aria-label="Aumentar quantidade">+</button></div></div>
    <p class="variant-error" role="alert" hidden>Escolha uma cor e um tamanho antes de adicionar.</p><button class="button button-lime detail-add" type="button">Adicionar à sacola <span>↗</span></button><p class="detail-note">Produto demonstrativo. O pedido depende da confirmação da loja.</p><div class="related-products"><p>VOCÊ TAMBÉM PODE GOSTAR</p><div>${products.filter(item => item.id !== product.id && item.category === product.category).slice(0,2).map(item => `<button type="button" data-related-product="${item.id}"><img src="${imageUrl(item.image)}&w=180" alt=""><span>${item.name}</span><small>${money(item.price)}</small></button>`).join('') || products.filter(item => item.id !== product.id).slice(0,2).map(item => `<button type="button" data-related-product="${item.id}"><img src="${imageUrl(item.image)}&w=180" alt=""><span>${item.name}</span><small>${money(item.price)}</small></button>`).join('')}</div></div></div></div>`;
  productDialog.showModal();
  let selectedColor = '';
  let selectedSize = '';
  let quantity = 1;
  productDialog.querySelector('.dialog-close').addEventListener('click', () => productDialog.close());
  productDialog.addEventListener('click', event => {
    if (event.target === productDialog) productDialog.close();
    const thumb = event.target.closest('[data-image]');
    if (thumb) {
      productDialog.querySelector('#detail-main-image').src = `${imageUrl(thumb.dataset.image)}&w=1100`;
      productDialog.querySelectorAll('.detail-thumb').forEach(button => button.classList.toggle('is-current', button === thumb));
    }
    const colorButton = event.target.closest('[data-color]');
    if (colorButton) {
      selectedColor = colorButton.dataset.color;
      productDialog.querySelector('[data-selected-color]').textContent = selectedColor;
      productDialog.querySelectorAll('[data-color]').forEach(button => { button.classList.toggle('is-selected', button === colorButton); button.setAttribute('aria-pressed', String(button === colorButton)); });
      const colorImage = product.colorImages?.[selectedColor];
      if (colorImage) {
        productDialog.querySelector('#detail-main-image').src = `${imageUrl(colorImage)}&w=1100`;
        productDialog.querySelectorAll('.detail-thumb').forEach(button => button.classList.toggle('is-current', button.dataset.image === colorImage));
      }
      if (selectedSize) productDialog.querySelector('.variant-error').hidden = true;
    }
    const sizeButton = event.target.closest('[data-size]');
    if (sizeButton) {
      selectedSize = sizeButton.dataset.size;
      productDialog.querySelector('[data-selected-size]').textContent = selectedSize;
      productDialog.querySelectorAll('[data-size]').forEach(button => { button.classList.toggle('is-selected', button === sizeButton); button.setAttribute('aria-pressed', String(button === sizeButton)); });
      if (selectedColor) productDialog.querySelector('.variant-error').hidden = true;
    }
    const quantityButton = event.target.closest('[data-quantity]');
    if (quantityButton) {
      quantity = Math.max(1, Math.min(product.stock, quantity + (quantityButton.dataset.quantity === 'plus' ? 1 : -1)));
      productDialog.querySelector('[data-quantity-value]').textContent = quantity;
    }
    const related = event.target.closest('[data-related-product]');
    if (related) showProduct(related.dataset.relatedProduct);
    if (event.target.closest('.detail-add')) {
      const error = productDialog.querySelector('.variant-error');
      if (!selectedColor || !selectedSize) { error.hidden = false; return; }
      const line = { productId:product.id, name:product.name, color:selectedColor, size:selectedSize, quantity, price:product.price, image:product.image };
      const existing = cart.find(item => item.productId === line.productId && item.color === line.color && item.size === line.size);
      if (existing) existing.quantity = Math.min(product.stock, existing.quantity + line.quantity); else cart.push(line);
      saveCart();
      error.hidden = true;
      showCartToast();
      selectedColor = '';
      selectedSize = '';
      productDialog.querySelector('[data-selected-color]').textContent = 'Selecione uma cor';
      productDialog.querySelector('[data-selected-size]').textContent = 'Selecione um tamanho';
      productDialog.querySelectorAll('[data-color], [data-size]').forEach(button => {
        button.classList.remove('is-selected');
        button.setAttribute('aria-pressed', 'false');
      });
      const addButton = productDialog.querySelector('.detail-add');
      addButton.innerHTML = 'Adicionar à sacola <span>↗</span>';
      updateBagCount();
    }
  });
}

grid?.addEventListener('click', event => {
  const trigger = event.target.closest('[data-open-product]');
  if (trigger) showProduct(trigger.dataset.openProduct);
});

categoryButtons.forEach(button => button.addEventListener('click', () => setCategory(button.dataset.category)));
[searchInput,sizeFilter,colorFilter,priceFilter,sortFilter].forEach(control => control?.addEventListener(control === searchInput ? 'input' : 'change', renderProducts));

function clearFilters() {
  searchInput.value = '';
  sizeFilter.value = 'todos';
  colorFilter.value = 'todas';
  priceFilter.value = 'todos';
  sortFilter.value = 'destaques';
  setCategory('todos');
}

document.querySelector('#clear-filters')?.addEventListener('click', clearFilters);
document.querySelector('[data-clear-empty]')?.addEventListener('click', clearFilters);
updateBagCount();
renderProducts();
