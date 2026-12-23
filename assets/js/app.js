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
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !primaryNav?.classList.contains('is-open')) return;
  primaryNav.classList.remove('is-open');
  menuToggle?.setAttribute('aria-expanded','false');
  menuToggle?.setAttribute('aria-label','Abrir menu');
  menuToggle?.focus();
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
const imageUrl = (id, width = 640, quality = 72) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=${quality}`;

// Sacola: restauração canônica, persistência, contador e renderização.
function normalizeCart(saved) {
  if (!Array.isArray(saved)) return [];
  const normalized = [];
  for (const line of saved) {
    if (!line || typeof line !== 'object' || Array.isArray(line)
      || typeof line.productId !== 'string' || typeof line.color !== 'string' || typeof line.size !== 'string'
      || !Number.isSafeInteger(line.quantity) || line.quantity < 1) continue;
    const product = products.find(item => item.id === line.productId);
    if (!product || !Array.isArray(product.colors) || !product.colors.includes(line.color)
      || !Array.isArray(product.sizes) || !product.sizes.includes(line.size)
      || !Number.isSafeInteger(product.stock) || product.stock < 1
      || !Number.isFinite(product.price) || product.price <= 0 || typeof product.image !== 'string') continue;
    const price = isValidSale(product) ? product.salePrice : product.price;
    if (!Number.isFinite(price) || price <= 0) continue;
    const mappedImage = product.colorImages?.[line.color];
    const image = typeof mappedImage === 'string' && product.gallery?.includes(mappedImage) ? mappedImage : product.image;
    const key = `${product.id}\u0000${line.color}\u0000${line.size}`;
    const existing = normalized.find(item => item.key === key);
    if (existing) existing.quantity = Math.min(product.stock, existing.quantity + Math.min(line.quantity, product.stock));
    else normalized.push({ key, productId:product.id, name:product.name, color:line.color, size:line.size, quantity:Math.min(line.quantity,product.stock), price, image });
  }
  return normalized.map(({key,...item}) => item);
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const restored = normalizeCart(parsed);
    if (!Array.isArray(parsed) || JSON.stringify(parsed) !== JSON.stringify(restored)) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(restored));
    }
    return restored;
  } catch {
    try { localStorage.setItem(CART_STORAGE_KEY, '[]'); } catch { /* A sacola vazia continua disponível nesta sessão. */ }
    return [];
  }
}

function saveCart() {
  cart = normalizeCart(cart);
  try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); } catch { /* A sacola segue disponível durante esta sessão. */ }
}

function updateBagCount() {
  const count = cart.reduce((sum,item) => sum + item.quantity, 0);
  const counter = document.querySelector('.bag-count');
  const bagButton = document.querySelector('.bag-button');
  if (counter) counter.textContent = String(count).padStart(2,'0');
  bagButton?.setAttribute('aria-label', `Sacola ${String(count).padStart(2,'0')} itens`);
}

function showCartToast(message = 'Adicionado à sacola') {
  const toast = document.querySelector('#cart-toast');
  if (!toast) return;
  clearTimeout(cartToastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add('is-visible');
  cartToastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.hidden = true;
  }, 3000);
}
function renderCart() {
  if (!cartDialog) return;
  cart = normalizeCart(cart);
  const itemCount = cart.reduce((sum,item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum,item) => sum + item.price * item.quantity, 0);
  cartDialog.innerHTML = `<div class="cart-panel"><header class="cart-header"><div><p class="cart-kicker">ADPT / SUA SELEÇÃO</p><h2 id="cart-title">SACOLA <span class="cart-count" aria-live="polite">(${itemCount})</span></h2></div><button class="cart-close" type="button" aria-label="Fechar sacola">×</button></header>
    ${cart.length ? `<div class="cart-items" role="list" aria-label="Itens da sacola">${cart.map((item,index) => `<article class="cart-item" role="listitem" aria-label="${item.name}, cor ${item.color}, tamanho ${item.size}">
      <img src="${imageUrl(item.image,400,68)}" width="400" height="500" alt="${item.name}, cor ${item.color}" loading="lazy" decoding="async">
      <div class="cart-item-info"><p class="cart-item-category">PEÇA DEMONSTRATIVA</p><h3>${item.name}</h3><p class="cart-variant"><span class="cart-variant-label">Cor</span> ${item.color}<span aria-hidden="true">·</span><span class="cart-variant-label">Tamanho</span> ${item.size}</p>
        <div class="cart-item-pricing"><span>Unitário <strong>${money(item.price)}</strong></span><span>Subtotal <strong>${money(item.price * item.quantity)}</strong></span></div>
        <div class="cart-line-actions"><div class="quantity-control" role="group" aria-label="Quantidade de ${item.name}, ${item.color}, tamanho ${item.size}"><button type="button" data-cart-action="decrease" data-index="${index}" aria-label="Diminuir quantidade de ${item.name}"><span aria-hidden="true">−</span></button><output aria-live="polite">${item.quantity}</output><button type="button" data-cart-action="increase" data-index="${index}" aria-label="Aumentar quantidade de ${item.name}"><span aria-hidden="true">+</span></button></div><button class="cart-remove" type="button" data-cart-action="remove" data-index="${index}" aria-label="Remover ${item.name}, ${item.color}, tamanho ${item.size}">Remover</button></div>
      </div></article>`).join('')}</div><footer class="cart-footer"><div class="cart-subtotal"><span>Subtotal</span><strong>${money(subtotal)}</strong></div><div class="cart-total"><span>Total</span><strong>${money(subtotal)}</strong></div><p>O total não inclui frete. Valores demonstrativos; a loja confirma os detalhes no atendimento.</p><button class="button button-lime cart-checkout" type="button">Ir para checkout <span aria-hidden="true">↗</span></button><button class="button cart-continue" type="button"><span>Continuar comprando</span><span aria-hidden="true">←</span></button></footer>` : `<div class="cart-empty"><span class="cart-empty-icon" aria-hidden="true">∅</span><p class="cart-empty-kicker">ADPT / SUA SELEÇÃO</p><h3>SUA SACOLA ESTÁ VAZIA</h3><p>Explore a seleção demonstrativa e escolha uma peça para começar.</p><button class="button button-lime cart-continue" type="button"><span>Explorar coleção</span><span aria-hidden="true">↗</span></button></div>`}</div>`;
  registerImageFallbacks(cartDialog);
  cartDialog.querySelector('.cart-close').addEventListener('click', () => cartDialog.close());
  cartDialog.querySelectorAll('.cart-continue').forEach(button => button.addEventListener('click', () => { cartDialog.close(); const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; document.querySelector('#catalogo')?.scrollIntoView({behavior}); }));
  cartDialog.querySelector('.cart-checkout')?.addEventListener('click', () => { cartDialog.close(); openCheckout(); });
  cartDialog.querySelectorAll('[data-cart-action]').forEach(button => button.addEventListener('click', () => {
    const index = Number(button.dataset.index);
    const item = cart[index];
    if (!item) return;
    const wasRemoved = button.dataset.cartAction === 'remove';
    if (wasRemoved) cart.splice(index,1);
    if (button.dataset.cartAction === 'decrease') item.quantity = Math.max(1,item.quantity-1);
    if (button.dataset.cartAction === 'increase') {
      const product = products.find(entry => entry.id === item.productId);
      if (product) item.quantity = Math.min(product.stock,item.quantity+1);
      else cart.splice(index,1);
    }
    saveCart(); updateBagCount(); renderCart();
    if (wasRemoved) showCartToast('Removido da sacola');
  }));
}
// Checkout e montagem da solicitação para WhatsApp.
function openCheckout() {
  if (!cartDialog || !checkoutDialog) return;
  cart = normalizeCart(cart);
  if (!cart.length) { renderCart(); cartDialog.showModal(); return; }
  checkoutDialog.innerHTML = `<div class="checkout-shell"><header class="checkout-header"><div><p class="cart-kicker">ADPT / FINALIZAÇÃO</p><h2 id="checkout-title">SEUS DADOS.</h2></div><button class="checkout-close" type="button" aria-label="Fechar finalização">×</button></header>
    <div class="checkout-layout"><form id="checkout-form" class="checkout-form" novalidate><p class="checkout-intro">Preencha seus dados para identificar o pedido. A loja confirmará os detalhes pelo atendimento.</p>
      <label>Nome completo <span>*</span><input name="name" autocomplete="name" required placeholder="Como podemos chamar você?" aria-describedby="name-error"><span class="checkout-field-error" id="name-error" role="alert" hidden></span></label>
      <label>Telefone <span>*</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="(00) 00000-0000" aria-describedby="phone-help phone-error"><small id="phone-help">Informe um telefone com DDD.</small><span class="checkout-field-error" id="phone-error" role="alert" hidden></span></label>
      <label>Cidade <span>*</span><input name="city" autocomplete="address-level2" required placeholder="Sua cidade" aria-describedby="city-error"><span class="checkout-field-error" id="city-error" role="alert" hidden></span></label>
      <label>Endereço de entrega <small>(se necessário)</small><textarea name="address" autocomplete="street-address" rows="2" placeholder="Rua, número e bairro"></textarea></label>
      <label>Complemento ou observações <small>(opcional)</small><textarea name="notes" rows="2" placeholder="Apartamento, referência ou outra observação"></textarea></label>
      <p class="checkout-error" role="alert" hidden></p><p class="checkout-success" role="status" aria-live="polite" hidden></p><button class="button button-lime checkout-submit" type="submit">Finalizar pedido pelo WhatsApp <span>↗</span></button><button class="checkout-clear-cart" type="button" hidden>Já confirmei o envio no WhatsApp — limpar a sacola</button>
      <p class="checkout-disclaimer">O pedido só será considerado enviado quando você confirmar o envio da mensagem no WhatsApp. A loja ainda precisa confirmar os detalhes.</p>
    </form><aside class="checkout-summary" aria-label="Resumo do pedido"><h3>RESUMO DO PEDIDO <span>${cart.reduce((sum,item) => sum + item.quantity,0)} ITENS</span></h3><div class="checkout-lines">${cart.map(item => `<article><img src="${imageUrl(item.image,180,65)}" width="180" height="225" alt="" loading="lazy" decoding="async"><div><strong>${item.name}</strong><span>${item.color} · ${item.size} · qtd. ${item.quantity}</span></div><b>${money(item.price * item.quantity)}</b></article>`).join('')}</div><div class="checkout-sum-row"><span>Subtotal</span><strong>${money(cart.reduce((sum,item) => sum + item.price * item.quantity,0))}</strong></div><div class="checkout-sum-row checkout-grand-total"><span>Total</span><strong>${money(cart.reduce((sum,item) => sum + item.price * item.quantity,0))}</strong></div><p>Valores demonstrativos. Frete não calculado nesta etapa.</p></aside></div></div>`;
  registerImageFallbacks(checkoutDialog);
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
  const submitButton = form.querySelector('.checkout-submit');
  let submissionInProgress = false;
  let whatsappOpened = false;
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submissionInProgress || whatsappOpened) return;
    const error = form.querySelector('.checkout-error');
    const success = form.querySelector('.checkout-success');
    error.hidden = true;
    success.hidden = true;

    const normalizedName = form.elements.name.value.trim().replace(/\s+/g,' ');
    const normalizedCity = form.elements.city.value.trim().replace(/\s+/g,' ');
    const phone = form.elements.phone.value.replace(/\D/g,'');
    const fieldErrors = {
      name: normalizedName.length < 3 ? 'Informe seu nome completo com pelo menos 3 caracteres.' : '',
      phone: phone.length === 0 ? 'Informe seu telefone com DDD.'
        : phone.length < 10 ? 'Telefone incompleto. Informe DDD e número.'
        : phone.length > 13 ? 'Use no máximo 13 dígitos, incluindo o código do país.' : '',
      city: normalizedCity.length === 0 ? 'Informe sua cidade.' : ''
    };
    Object.entries(fieldErrors).forEach(([fieldName,message]) => {
      const field = form.elements[fieldName];
      const fieldError = form.querySelector(`#${fieldName}-error`);
      field.setAttribute('aria-invalid',String(Boolean(message)));
      fieldError.textContent = message;
      fieldError.hidden = !message;
    });
    const firstInvalid = Object.keys(fieldErrors).find(fieldName => fieldErrors[fieldName]);
    if (firstInvalid) {
      form.elements[firstInvalid].focus();
      return;
    }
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
      name: normalizedName,
      phone: form.elements.phone.value.trim(),
      city: normalizedCity,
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
    submissionInProgress = true;
    submitButton.disabled = true;
    submitButton.setAttribute('aria-busy','true');
    submitButton.textContent = 'Abrindo WhatsApp…';
    let whatsappWindow = null;
    try { whatsappWindow = window.open(whatsappUrl, '_blank'); } catch { /* O link alternativo continua disponível. */ }
    submissionInProgress = false;
    submitButton.removeAttribute('aria-busy');

    success.replaceChildren();
    const fallbackLink = document.createElement('a');
    fallbackLink.href = whatsappUrl;
    fallbackLink.target = '_blank';
    fallbackLink.rel = 'noopener noreferrer';
    fallbackLink.textContent = 'Abrir WhatsApp com a mensagem pronta.';
    if (whatsappWindow) {
      try { whatsappWindow.opener = null; } catch { /* A navegação continua sem depender do acesso à janela externa. */ }
      whatsappOpened = true;
      success.append(document.createTextNode('O WhatsApp foi aberto com a mensagem pronta. Confira os dados e envie a mensagem manualmente; o pedido depende da confirmação da loja. '));
      submitButton.textContent = 'WhatsApp aberto — confira e envie';
    } else {
      submitButton.disabled = false;
      submitButton.innerHTML = '<span>Finalizar pedido pelo WhatsApp</span><span aria-hidden="true">↗</span>';
      success.append(document.createTextNode('O navegador bloqueou a abertura automática. Use o link abaixo para abrir o WhatsApp e enviar a mensagem manualmente. '));
    }
    success.append(fallbackLink);
    success.hidden = false;
    clearCartButton.hidden = false;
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

function isValidSale(product) {
  return Number.isFinite(product.salePrice) && product.salePrice > 0
    && Number.isFinite(product.price) && product.salePrice < product.price;
}

function priceMarkup(product, detail = false) {
  const priceClass = detail ? 'detail-price' : 'product-price';
  if (!isValidSale(product)) return `<span class="${priceClass}">${money(product.price)}</span>`;
  return `<span class="product-price-original">${money(product.price)}</span><span class="${priceClass} product-price-sale">${money(product.salePrice)}</span>`;
}

function colorToken(color) {
  return ({'Preto':'#17191c','Grafite':'#55585b','Off-white':'#f0f0e9','Verde oliva':'#737657','Areia':'#c8b89c'})[color] ?? '#888';
}

function registerImageFallbacks(root) {
  root?.querySelectorAll('img').forEach(image => {
    if (image.dataset.fallbackReady) return;
    image.dataset.fallbackReady = 'true';
    image.addEventListener('error', () => {
      if (image.dataset.fallbackApplied) return;
      image.dataset.fallbackApplied = 'true';
      image.src = 'assets/icons/product-image-fallback.svg';
      image.alt ||= 'Imagem demonstrativa indisponível';
    }, { once:true });
  });
}

function renderProducts() {
  if (!grid) return;
  let visible = products.filter(product => {
    const query = searchInput?.value.trim().toLocaleLowerCase('pt-BR') ?? '';
    const normalizedName = product.name.toLocaleLowerCase('pt-BR');
    const priceRange = priceFilter?.value ?? 'todos';
    const [minimum, maximum] = priceRange === 'todos' ? [0, Infinity] : priceRange.split('-').map(Number);
    const effectivePrice = isValidSale(product) ? product.salePrice : product.price;
    return categoryMatches(product) && normalizedName.includes(query)
      && (sizeFilter?.value === 'todos' || product.sizes.includes(sizeFilter.value))
      && (colorFilter?.value === 'todas' || product.colors.includes(colorFilter.value))
      && effectivePrice >= minimum && effectivePrice <= maximum;
  });
  const sort = sortFilter?.value;
  if (sort === 'menor-preco') visible.sort((a,b) => (isValidSale(a) ? a.salePrice : a.price)-(isValidSale(b) ? b.salePrice : b.price));
  if (sort === 'maior-preco') visible.sort((a,b) => (isValidSale(b) ? b.salePrice : b.price)-(isValidSale(a) ? a.salePrice : a.price));
  if (sort === 'novidades') visible.sort((a,b) => b.date.localeCompare(a.date));
  if (sort === 'destaques') visible.sort((a,b) => Number(b.featured)-Number(a.featured));

  resultsCount.textContent = `${visible.length} ${visible.length === 1 ? 'peça encontrada' : 'peças encontradas'}`;
  emptyState.hidden = visible.length > 0;
  grid.hidden = visible.length === 0;
  grid.innerHTML = visible.map(product => {
    const sale = isValidSale(product);
    const tag = sale ? '<span class="product-tag product-tag-sale">OFERTA</span>'
      : product.isNew ? '<span class="product-tag product-tag-new">NOVIDADE</span>'
      : product.featured ? '<span class="product-tag product-tag-featured">ADPT SELECT</span>' : '';
    return `<article class="product-card" data-product-id="${product.id}">
      <button class="product-open" type="button" data-open-product="${product.id}"><span class="product-image-wrap"><img src="${imageUrl(product.image,640,68)}" srcset="${imageUrl(product.image,320,62)} 320w, ${imageUrl(product.image,480,66)} 480w, ${imageUrl(product.image,640,68)} 640w" sizes="(max-width: 650px) 44vw, (max-width: 850px) 45vw, 21vw" width="640" height="800" alt="${product.alt}" loading="lazy" decoding="async">${tag}</span></button>
      <div class="product-info"><div><p class="product-category">${product.category}</p><h3>${product.name}</h3></div><div class="product-price-group">${priceMarkup(product)}</div></div>
      <button class="product-name-button" type="button" data-open-product="${product.id}">Ver produto ↗</button>
      <p class="product-variants"><span class="variant-summary">${product.colors.join(' · ')}</span> <span aria-hidden="true">—</span> ${product.sizes.join(' / ')}</p>
    </article>`;
  }).join('');
  registerImageFallbacks(grid);
}
// Detalhe do produto: galeria, cores, tamanhos e inclusão na sacola.
function showProduct(productId) {
  const product = products.find(item => item.id === productId);
  if (!product || !productDialog) return;
  const galleryImages = [...new Set([product.image, ...(product.gallery ?? []), ...Object.values(product.colorImages ?? {})])];
  const freshDialog = productDialog.cloneNode(false);
  productDialog.replaceWith(freshDialog);
  productDialog = freshDialog;
  const sizeGuideText = ['Calças','Bermudas'].includes(product.category)
    ? 'Use uma peça semelhante como referência e compare a cintura, o quadril e o comprimento. As medidas comerciais deste produto não foram cadastradas.'
    : product.category === 'Acessórios'
      ? 'O tamanho U é apenas uma referência demonstrativa. Medidas reais do acessório não foram cadastradas.'
      : 'Use uma peça semelhante como referência e compare a largura do tórax e o comprimento. As medidas comerciais deste produto não foram cadastradas.';
  const relatedProducts = products.filter(item => item.id !== product.id && item.category === product.category).slice(0,2);
  const related = relatedProducts.length ? relatedProducts : products.filter(item => item.id !== product.id).slice(0,2);
  productDialog.innerHTML = `<button class="dialog-close" type="button" aria-label="Fechar detalhes">×</button>
    <div class="detail-layout"><div class="detail-gallery"><figure class="detail-main-image" aria-label="Galeria de imagens de ${product.name}"><img id="detail-main-image" src="${imageUrl(product.image,1100,78)}" width="1100" height="1375" alt="${product.alt}" fetchpriority="high" decoding="async"><div class="detail-gallery-controls"><button class="gallery-nav" type="button" data-gallery="previous" aria-label="Imagem anterior">‹</button><button class="gallery-nav" type="button" data-gallery="next" aria-label="Próxima imagem">›</button></div></figure><div class="detail-thumbnails" aria-label="Imagens do produto">${galleryImages.map((image,index) => `<button class="detail-thumb${image === product.image ? ' is-current' : ''}" type="button" data-image-index="${index}" aria-label="Ver imagem ${index + 1} de ${product.name}"><img src="${imageUrl(image,180,65)}" width="180" height="225" alt="" loading="lazy" decoding="async"></button>`).join('')}</div></div>
    <div class="detail-copy"><p class="detail-kicker">${product.category.toUpperCase()} / PEÇA DEMONSTRATIVA</p><h2 id="detail-title">${product.name}</h2><div class="detail-price-group">${priceMarkup(product,true)}</div><p class="detail-description">Uma peça versátil da seleção demonstrativa ADPT. Disponibilidade, cores e tamanhos são ilustrativos.</p><p class="detail-availability"><span></span> Estoque demonstrativo: ${product.stock} unidades</p>
    <fieldset class="variant-field"><legend>Cor <span data-selected-color>Selecione uma cor</span></legend><div class="variant-options">${product.colors.map(color => `<button type="button" class="variant-option color-option" data-color="${color}" aria-label="Cor ${color}" title="${color}" aria-pressed="false"><span class="color-swatch" aria-hidden="true" style="--swatch-color:${colorToken(color)}"></span><span>${color}</span></button>`).join('')}</div></fieldset>
    <fieldset class="variant-field"><legend>Tamanho <span data-selected-size>Selecione um tamanho</span></legend><div class="variant-options size-options">${product.sizes.map(size => `<button type="button" class="variant-option" data-size="${size}" aria-pressed="false">${size}</button>`).join('')}</div></fieldset>
    <details class="size-guide"><summary>Guia de tamanhos demonstrativo</summary><p>${sizeGuideText}</p><p><strong>As referências são ilustrativas e não representam medidas confirmadas pela loja.</strong></p></details>
    <div class="quantity-row"><span>Quantidade</span><div class="quantity-control"><button type="button" data-quantity="minus" aria-label="Diminuir quantidade">−</button><output data-quantity-value>1</output><button type="button" data-quantity="plus" aria-label="Aumentar quantidade">+</button></div></div>
    <p class="variant-error" role="alert" hidden>Escolha uma cor e um tamanho antes de adicionar.</p><button class="button button-lime detail-add" type="button">Adicionar à sacola <span>↗</span></button><p class="detail-note">Produto demonstrativo. O pedido depende da confirmação da loja.</p><div class="related-products"><p>VOCÊ TAMBÉM PODE GOSTAR</p><div>${related.map(item => `<button type="button" data-related-product="${item.id}"><img src="${imageUrl(item.image,180,65)}" width="180" height="225" alt="" loading="lazy" decoding="async"><span>${item.name}</span><small>${money(item.price)}</small></button>`).join('')}</div></div></div></div>`;
  productDialog.showModal();
  registerImageFallbacks(productDialog);
  let selectedColor = '';
  let selectedSize = '';
  let quantity = 1;
  let galleryIndex = Math.max(0, galleryImages.indexOf(product.image));
  const setGalleryImage = index => {
    galleryIndex = (index + galleryImages.length) % galleryImages.length;
    const id = galleryImages[galleryIndex];
    const mainImage = productDialog.querySelector('#detail-main-image');
    mainImage.src = imageUrl(id,1100,78);
    productDialog.querySelectorAll('.detail-thumb').forEach((button,i) => button.classList.toggle('is-current', i === galleryIndex));
  };
  productDialog.querySelectorAll('.gallery-nav').forEach(button => { button.disabled = galleryImages.length < 2; });
  productDialog.querySelector('.dialog-close').addEventListener('click', () => productDialog.close());
  productDialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); setGalleryImage(galleryIndex - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); setGalleryImage(galleryIndex + 1); }
  });
  const figure = productDialog.querySelector('.detail-main-image');
  let touchStartX = null;
  figure.addEventListener('touchstart', event => { touchStartX = event.changedTouches[0]?.clientX ?? null; }, {passive:true});
  figure.addEventListener('touchend', event => {
    if (touchStartX === null) return;
    const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 40) setGalleryImage(galleryIndex + (delta < 0 ? 1 : -1));
    touchStartX = null;
  }, {passive:true});
  productDialog.addEventListener('click', event => {
    if (event.target === productDialog) productDialog.close();
    const thumb = event.target.closest('[data-image-index]');
    if (thumb) setGalleryImage(Number(thumb.dataset.imageIndex));
    const galleryButton = event.target.closest('[data-gallery]');
    if (galleryButton) setGalleryImage(galleryIndex + (galleryButton.dataset.gallery === 'next' ? 1 : -1));
    const colorButton = event.target.closest('[data-color]');
    if (colorButton) {
      selectedColor = colorButton.dataset.color;
      productDialog.querySelector('[data-selected-color]').textContent = selectedColor;
      productDialog.querySelectorAll('[data-color]').forEach(button => { button.classList.toggle('is-selected', button === colorButton); button.setAttribute('aria-pressed', String(button === colorButton)); });
      const colorImage = product.colorImages?.[selectedColor];
      if (colorImage && galleryImages.includes(colorImage)) setGalleryImage(galleryImages.indexOf(colorImage));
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
    const relatedButton = event.target.closest('[data-related-product]');
    if (relatedButton) showProduct(relatedButton.dataset.relatedProduct);
    if (event.target.closest('.detail-add')) {
      const error = productDialog.querySelector('.variant-error');
      if (!selectedColor || !selectedSize) { error.hidden = false; return; }
      const line = { productId:product.id, name:product.name, color:selectedColor, size:selectedSize, quantity, price:isValidSale(product) ? product.salePrice : product.price, image:product.colorImages?.[selectedColor] ?? product.image };
      const existing = cart.find(item => item.productId === line.productId && item.color === line.color && item.size === line.size);
      if (existing) existing.quantity = Math.min(product.stock, existing.quantity + line.quantity); else cart.push(line);
      saveCart();
      error.hidden = true;
      showCartToast();
      selectedColor = '';
      selectedSize = '';
      productDialog.querySelector('[data-selected-color]').textContent = 'Selecione uma cor';
      productDialog.querySelector('[data-selected-size]').textContent = 'Selecione um tamanho';
      productDialog.querySelectorAll('[data-color], [data-size]').forEach(button => { button.classList.remove('is-selected'); button.setAttribute('aria-pressed', 'false'); });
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
renderProducts()