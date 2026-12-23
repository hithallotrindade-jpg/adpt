const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const candidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const chromePath = candidates.find(candidate => fs.existsSync(candidate));
assert.ok(chromePath, 'Chrome is required for the responsive browser check.');

const mimeTypes = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
const server = http.createServer((request,response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const filePath = path.resolve(root, '.' + pathname);
  if (!filePath.startsWith(root)) { response.writeHead(403).end(); return; }
  fs.readFile(filePath, (error, data) => {
    if (error) { response.writeHead(404).end(); return; }
    response.writeHead(200, {'content-type':mimeTypes[path.extname(filePath)] || 'application/octet-stream'});
    response.end(data);
  });
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'adpt-responsive-'));
  const chrome = spawn(chromePath, ['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'], {stdio:'ignore'});
  try {
    const activePort = path.join(profile, 'DevToolsActivePort');
    for (let attempt=0; attempt<100 && !fs.existsSync(activePort); attempt++) await new Promise(resolve => setTimeout(resolve,100));
    assert.ok(fs.existsSync(activePort), 'Chrome DevTools did not start.');
    const devtoolsPort = Number(fs.readFileSync(activePort,'utf8').split(String.fromCharCode(10))[0].trim());
    const targets = await (await fetch(`http://127.0.0.1:${devtoolsPort}/json`)).json();
    const target = targets.find(entry => entry.type === 'page');
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject) => { socket.addEventListener('open',resolve,{once:true}); socket.addEventListener('error',reject,{once:true}); });
    let nextId = 0;
    const pending = new Map();
    const browserEvents = { consoleErrors:[], exceptions:[], requestFailures:[], httpErrors:[] };
    const requestUrls = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); return; }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        browserEvents.consoleErrors.push(message.params.args.map(arg=>arg.value ?? arg.description ?? '').join(' '));
      }
      if (message.method === 'Runtime.exceptionThrown') browserEvents.exceptions.push(message.params.exceptionDetails.text);
      if (message.method === 'Network.requestWillBeSent') requestUrls.set(message.params.requestId,message.params.request.url);
      if (message.method === 'Network.loadingFailed') browserEvents.requestFailures.push({url:requestUrls.get(message.params.requestId),error:message.params.errorText,canceled:message.params.canceled});
      if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) {
        browserEvents.httpErrors.push({url:message.params.response.url,status:message.params.response.status});
      }
    });
    const send = (method,params={}) => new Promise(resolve => { const id=++nextId; pending.set(id,resolve); socket.send(JSON.stringify({id,method,params})); });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Log.enable');
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if (result.result.exceptionDetails) throw new Error(result.result.exceptionDetails.text);
      return result.result.result.value;
    };
    await send('Page.navigate',{url:`http://127.0.0.1:${port}/index.html`});
    for (let attempt=0; attempt<60; attempt++) {
      const ready = await evaluate(`document.querySelectorAll('.product-card').length`);
      if (ready === 8) break;
      await new Promise(resolve => setTimeout(resolve,100));
    }
    const imageAudit=await evaluate(`(async()=>{const images=[...document.images];images.forEach(image=>image.loading='eager');await Promise.all(images.map(image=>new Promise(resolve=>{if(image.complete){resolve();return}const finish=()=>resolve();image.addEventListener('load',finish,{once:true});image.addEventListener('error',finish,{once:true});setTimeout(finish,15000)})));return {total:images.length,failed:images.filter(image=>!image.naturalWidth).map(image=>image.currentSrc),fallbacks:images.filter(image=>image.dataset.fallbackApplied).length}})()`);
    assert.ok(imageAudit.total>=9,'Expected the hero and eight catalog images to load.');
    assert.deepEqual(imageAudit.failed,[],'Every initial image should load or resolve through its local fallback.');
    const fallbackProbe=await evaluate(`(async()=>{const image=document.querySelector('.product-card img');image.dispatchEvent(new Event('error'));for(let i=0;i<100&&!image.complete;i++)await new Promise(resolve=>setTimeout(resolve,25));return {applied:image.dataset.fallbackApplied==='true',source:image.getAttribute('src'),loaded:image.naturalWidth>0}})()`);
    assert.equal(fallbackProbe.applied,true,'An image error should trigger the local fallback.');
    assert.equal(fallbackProbe.source,'assets/icons/product-image-fallback.svg');
    assert.equal(fallbackProbe.loaded,true,'The local fallback image should load.');
    const categoryFlow=await evaluate(`(() => {
      const navLinks=[...document.querySelectorAll('#primary-nav a')];
      navLinks.find(link=>link.textContent.trim()==='Feminino').click();
      const navSelection={active:document.querySelector('[data-category="feminino"]').getAttribute('aria-pressed'),count:document.querySelectorAll('.product-card').length};
      document.querySelector('[data-category="acessorios"]').click();
      const accessories=document.querySelectorAll('.product-card').length;
      document.querySelector('[data-category="todos"]').click();
      const search=document.querySelector('#product-search');const size=document.querySelector('#size-filter');const color=document.querySelector('#color-filter');const price=document.querySelector('#price-filter');
      search.value='Camiseta Essential';search.dispatchEvent(new Event('input',{bubbles:true}));
      size.value='M';size.dispatchEvent(new Event('change',{bubbles:true}));
      color.value='Preto';color.dispatchEvent(new Event('change',{bubbles:true}));
      price.value='0-100';price.dispatchEvent(new Event('change',{bubbles:true}));
      const filtered=[...document.querySelectorAll('.product-card')].map(card=>card.dataset.productId);
      document.querySelector('#clear-filters').click();
      return {navSelection,accessories,filtered,cleared:document.querySelectorAll('.product-card').length,search:search.value,size:size.value,color:color.value,price:price.value};
    })()`);
    assert.equal(categoryFlow.navSelection.active,'true','The navigation category should update the catalog.');
    assert.ok(categoryFlow.navSelection.count>0&&categoryFlow.navSelection.count<8);
    assert.equal(categoryFlow.accessories,2);
    assert.deepEqual(categoryFlow.filtered,['tee-essential']);
    assert.equal(categoryFlow.cleared,8);
    assert.equal(categoryFlow.search,'');
    assert.equal(categoryFlow.size,'todos');
    assert.equal(categoryFlow.color,'todas');
    assert.equal(categoryFlow.price,'todos');
    for (const width of [320,375,390,768,1024,1280,1440]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<650});
      await new Promise(resolve => setTimeout(resolve,150));
      const state = await evaluate(`({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,cards:document.querySelectorAll('.product-card').length})`);
      assert.equal(state.cards,8,`Expected eight cards at ${width}px.`);
      assert.ok(state.scrollWidth <= state.width + 1,`Horizontal overflow at ${width}px: ${state.scrollWidth}px.`);
    }
    for (const [width,height] of [[390,844],[844,390]]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      const orientation=await evaluate(`({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight})`);
      assert.ok(orientation.scrollWidth<=width+1,`Horizontal overflow in mobile orientation ${width}x${height}.`);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:375,height:844,deviceScaleFactor:1,mobile:true});
    const menuA11y=await evaluate(`(() => {
      const toggle=document.querySelector('.menu-toggle');
      const images=[...document.images].filter(image=>!image.hasAttribute('alt'));
      const unlabeled=[...document.querySelectorAll('button,input,select,textarea')].filter(el=>!el.getAttribute('aria-label')&&!el.labels?.length&&!el.textContent.trim()&&!el.querySelector('img[alt]')?.alt);
      toggle.click();
      const expanded=toggle.getAttribute('aria-expanded');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      return {expanded,closed:!document.querySelector('#primary-nav').classList.contains('is-open'),focusRestored:document.activeElement===toggle,buttonHeight:parseFloat(getComputedStyle(toggle).minHeight)||toggle.getBoundingClientRect().height,missingAlt:images.length,unlabeled:unlabeled.length};
    })()`);
    assert.equal(menuA11y.expanded,'true');
    assert.equal(menuA11y.closed,true,'Escape should close the mobile navigation.');
    assert.equal(menuA11y.focusRestored,true,'Closing the menu should return focus to its trigger.');
    assert.ok(menuA11y.buttonHeight>=44,'Menu toggle should meet the mobile touch target size.');
    assert.equal(menuA11y.missingAlt,0,'All images must provide alt text, including decorative images.');
    assert.equal(menuA11y.unlabeled,0,'Interactive controls should have accessible names.');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    const focusStyle=await evaluate(`({tag:document.activeElement.tagName,outline:getComputedStyle(document.activeElement).outlineStyle,width:getComputedStyle(document.activeElement).outlineWidth})`);
    assert.notEqual(focusStyle.outline,'none','Keyboard navigation should show a visible focus indicator.');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const reducedMotion=await evaluate(`({matches:matchMedia('(prefers-reduced-motion: reduce)').matches,scroll:getComputedStyle(document.documentElement).scrollBehavior})`);
    assert.equal(reducedMotion.matches,true);
    assert.equal(reducedMotion.scroll,'auto','Reduced-motion preference should disable smooth scrolling.');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    await evaluate(`document.querySelector('[data-open-product="tee-essential"]').click()`);
    const detail = await evaluate(`({open:document.querySelector('#product-dialog').open,guide:!!document.querySelector('.size-guide'),swatches:document.querySelectorAll('.color-swatch').length,images:document.querySelectorAll('.detail-thumb').length,overflow:document.documentElement.scrollWidth<=innerWidth+1})`);
    assert.equal(detail.open,true);
    assert.equal(detail.guide,true);
    assert.equal(detail.swatches,2);
    assert.ok(detail.images >= 2);
    assert.equal(detail.overflow,true,'Product detail should not overflow horizontally on mobile.');
    const galleryNavigation=await evaluate(`(() => {
      const main=document.querySelector('#detail-main-image');const dialog=document.querySelector('#product-dialog');const initial=main.src;
      document.querySelector('[data-gallery="next"]').click();const next=main.src;
      document.querySelector('[data-gallery="previous"]').click();const previous=main.src;
      dialog.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));const keyboardNext=main.src;
      dialog.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));const keyboardPrevious=main.src;
      return {initial,next,previous,keyboardNext,keyboardPrevious};
    })()`);
    assert.notEqual(galleryNavigation.next,galleryNavigation.initial,'Next gallery button should change the image.');
    assert.equal(galleryNavigation.previous,galleryNavigation.initial,'Previous gallery button should restore the image.');
    assert.notEqual(galleryNavigation.keyboardNext,galleryNavigation.initial,'ArrowRight should change the gallery image.');
    assert.equal(galleryNavigation.keyboardPrevious,galleryNavigation.initial,'ArrowLeft should restore the gallery image.');
    const cartState = await evaluate(`(() => {
      const main = document.querySelector('#detail-main-image');
      document.querySelector('[data-color="Preto"]').click();
      const mappedImage = main.src;
      document.querySelector('[data-size="M"]').click();
      document.querySelector('.detail-add').click();
      document.querySelector('[data-color="Off-white"]').click();
      const unchangedForUnmappedColor = main.src === mappedImage;
      document.querySelector('[data-size="G"]').click();
      document.querySelector('.detail-add').click();
      const cart = JSON.parse(localStorage.getItem('adpt-store-cart-v1'));
      return {mappedImage,unchangedForUnmappedColor,lines:cart.length,sizes:cart.map(item=>item.size),count:document.querySelector('.bag-count').textContent};
    })()`);
    assert.match(cartState.mappedImage,/photo-1789110854055-fc924935fd09/);
    assert.equal(cartState.unchangedForUnmappedColor,true);
    assert.equal(cartState.lines,2);
    assert.deepEqual(cartState.sizes,['M','G']);
    assert.equal(cartState.count,'02');
    await evaluate(`document.querySelector('#product-dialog').close(); document.querySelector('.bag-button').click()`);
    const openedCart = await evaluate(`({open:document.querySelector('#cart-dialog').open,lines:document.querySelectorAll('.cart-item').length,variants:[...document.querySelectorAll('.cart-variant')].map(item=>item.textContent),subtotal:document.querySelector('.cart-subtotal strong').textContent,total:document.querySelector('.cart-total strong').textContent,overflow:document.documentElement.scrollWidth<=innerWidth+1,imageWidth:document.querySelector('.cart-item>img').getBoundingClientRect().width,imageHeight:document.querySelector('.cart-item>img').getBoundingClientRect().height})`);
    assert.equal(openedCart.open,true);
    assert.equal(openedCart.lines,2);
    assert.match(openedCart.variants[0],/Preto.*M/);
    assert.match(openedCart.variants[1],/Off-white.*G/);
    assert.match(openedCart.subtotal,/178,00/);
    assert.equal(openedCart.total,openedCart.subtotal);
    assert.equal(openedCart.overflow,true,'Cart drawer should not overflow on mobile.');
    assert.ok(Math.abs(openedCart.imageHeight/openedCart.imageWidth-1.25)<0.05,'Cart thumbnail should keep its 4:5 aspect ratio.');
    const increased = await evaluate(`document.querySelector('[data-cart-action="increase"][data-index="0"]').click(); document.querySelector('.cart-subtotal strong').textContent`);
    assert.match(increased,/267,00/);
    await evaluate(`document.querySelector('[data-cart-action="decrease"][data-index="0"]').click()`);
    const decreased = await evaluate(`document.querySelector('.cart-subtotal strong').textContent`);
    assert.match(decreased,/178,00/);
    await send('Page.navigate',{url:`http://127.0.0.1:${port}/index.html`});
    for (let attempt=0; attempt<60; attempt++) {
      const ready = await evaluate(`document.querySelectorAll('.product-card').length`);
      if (ready === 8) break;
      await new Promise(resolve => setTimeout(resolve,100));
    }
    const restored = await evaluate(`({count:document.querySelector('.bag-count').textContent,stored:JSON.parse(localStorage.getItem('adpt-store-cart-v1')).length})`);
    assert.equal(restored.count,'02');
    assert.equal(restored.stored,2);
    await evaluate(`document.querySelector('.bag-button').click()`);
    const restoredCart = await evaluate(`({lines:document.querySelectorAll('.cart-item').length,total:document.querySelector('.cart-total strong').textContent})`);
    assert.equal(restoredCart.lines,2);
    assert.match(restoredCart.total,/178,00/);
    await evaluate(`document.querySelector('.cart-checkout').click()`);
    const checkoutBasics = await evaluate(`(() => { const dialog=document.querySelector('#checkout-dialog'); const form=dialog.querySelector('#checkout-form'); return {open:dialog.open,fields:[...form.querySelectorAll('input,textarea')].map(field=>({name:field.name,required:field.required})),overflow:document.documentElement.scrollWidth<=innerWidth+1,number:window.ADPT_CONFIG.whatsappNumber}; })()`);
    assert.equal(checkoutBasics.open,true);
    assert.equal(checkoutBasics.number,'5563992563756');
    assert.deepEqual(checkoutBasics.fields.map(field=>[field.name,field.required]),[['name',true],['phone',true],['city',true],['address',false],['notes',false]]);
    for (const width of [320,375,390,768,1024,1280,1440]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<650});
      const layout=await evaluate(`({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,dialog:document.querySelector('#checkout-dialog').getBoundingClientRect().width})`);
      assert.ok(layout.scrollWidth<=layout.width+1,`Checkout horizontal overflow at ${width}px.`);
      assert.ok(layout.dialog<=width+1,`Checkout dialog exceeds viewport at ${width}px.`);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:375,height:900,deviceScaleFactor:1,mobile:true});
    const blankValidation=await evaluate(`(() => { const form=document.querySelector('#checkout-form'); window.__openCalls=0; window.open=()=>{window.__openCalls++;window.__processing={disabled:form.querySelector('.checkout-submit').disabled,busy:form.querySelector('.checkout-submit').getAttribute('aria-busy')};return null;}; form.querySelector('.checkout-submit').click(); return {name:form.querySelector('#name-error').textContent,phone:form.querySelector('#phone-error').textContent,city:form.querySelector('#city-error').textContent,invalid:[...form.querySelectorAll('[aria-invalid=true]')].map(input=>input.name),opened:window.__openCalls}; })()`);
    assert.match(blankValidation.name,/nome completo/);
    assert.match(blankValidation.phone,/telefone com DDD/);
    assert.match(blankValidation.city,/Informe sua cidade/);
    assert.deepEqual(blankValidation.invalid,['name','phone','city']);
    assert.equal(blankValidation.opened,0);
    const whitespaceValidation=await evaluate(`(() => { const form=document.querySelector('#checkout-form'); form.elements.name.value='   '; form.elements.phone.value='12345'; form.elements.city.value='   '; form.querySelector('.checkout-submit').click(); return {name:form.querySelector('#name-error').textContent,phone:form.querySelector('#phone-error').textContent,city:form.querySelector('#city-error').textContent,opened:window.__openCalls,cart:JSON.parse(localStorage.getItem('adpt-store-cart-v1')).length}; })()`);
    assert.match(whitespaceValidation.name,/pelo menos 3 caracteres/);
    assert.match(whitespaceValidation.phone,/Telefone incompleto/);
    assert.match(whitespaceValidation.city,/Informe sua cidade/);
    assert.equal(whitespaceValidation.opened,0);
    assert.equal(whitespaceValidation.cart,2);
    const blocked=await evaluate(`(() => { const form=document.querySelector('#checkout-form'); form.elements.name.value='  Ana   Silva  '; form.elements.phone.value='(63) 99256-3756'; form.elements.city.value=' Palmas '; form.elements.address.value='Rua Teste, 10'; form.elements.notes.value='Complemento casa'; form.querySelector('.checkout-submit').click(); const link=form.querySelector('.checkout-success a'); return {calls:window.__openCalls,disabled:form.querySelector('.checkout-submit').disabled,processing:window.__processing,status:form.querySelector('.checkout-success').textContent,href:link.href,clearVisible:!form.querySelector('.checkout-clear-cart').hidden,cart:JSON.parse(localStorage.getItem('adpt-store-cart-v1')).length}; })()`);
    assert.equal(blocked.calls,1);
    assert.equal(blocked.processing.disabled,true);
    assert.equal(blocked.processing.busy,'true');
    assert.equal(blocked.disabled,false);
    assert.match(blocked.status,/bloqueou a abertura automática/);
    assert.equal(new URL(blocked.href).host,'wa.me');
    assert.equal(new URL(blocked.href).pathname,'/5563992563756');
    assert.equal(blocked.clearVisible,true);
    assert.equal(blocked.cart,2);
    const decodedMessage=new URL(blocked.href).searchParams.get('text').replace(/\u00a0/g,' ');
    for (const expected of ['Camiseta Essential','Cor: Preto | Tamanho: M','Cor: Off-white | Tamanho: G','Quantidade: 1','Unitário: R$ 89,00','Parcial: R$ 89,00','Total demonstrativo: R$ 178,00','Nome: Ana Silva','Telefone: (63) 99256-3756','Cidade: Palmas','Endereço: Rua Teste, 10','Observações: Complemento casa']) assert.ok(decodedMessage.includes(expected),`Missing WhatsApp message data: ${expected}`);
    assert.doesNotMatch(decodedMessage,/frete|taxa/i);
    const opened=await evaluate(`(() => { const form=document.querySelector('#checkout-form'); window.open=(url,target)=>{window.__openCalls++;window.__lastOpen={url,target};form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));return {opener:window};}; form.querySelector('.checkout-submit').click(); return {calls:window.__openCalls,disabled:form.querySelector('.checkout-submit').disabled,busy:form.querySelector('.checkout-submit').getAttribute('aria-busy'),status:form.querySelector('.checkout-success').textContent,clearText:form.querySelector('.checkout-clear-cart').textContent,cart:JSON.parse(localStorage.getItem('adpt-store-cart-v1')).length,storedCustomerData:localStorage.getItem('adpt-store-cart-v1').includes('Ana Silva')}; })()`);
    assert.equal(opened.calls,2,'A repeated submit during opening must not create another window.');
    assert.equal(opened.disabled,true);
    assert.equal(opened.busy,null);
    assert.match(opened.status,/envie a mensagem manualmente/);
    assert.doesNotMatch(opened.status,/pedido foi enviado/i);
    assert.match(opened.clearText,/confirmei o envio/);
    assert.equal(opened.cart,2);
    assert.equal(opened.storedCustomerData,false,'Checkout PII must not be written to localStorage.');
    await evaluate(`document.querySelector('#checkout-dialog').close()`);
    await evaluate(`document.querySelector('[data-cart-action="remove"][data-index="1"]').click()`);
    const afterRemoval = await evaluate(`({lines:document.querySelectorAll('.cart-item').length,total:document.querySelector('.cart-total strong').textContent,toast:document.querySelector('#cart-toast').textContent,count:document.querySelector('.bag-count').textContent})`);
    assert.equal(afterRemoval.lines,1);
    assert.match(afterRemoval.total,/89,00/);
    assert.equal(afterRemoval.toast,'Removido da sacola');
    assert.equal(afterRemoval.count,'01');
    await evaluate(`document.querySelector('[data-cart-action="remove"][data-index="0"]').click()`);
    const emptyCart = await evaluate(`({empty:!!document.querySelector('.cart-empty'),count:document.querySelector('.bag-count').textContent,stored:JSON.parse(localStorage.getItem('adpt-store-cart-v1')).length})`);
    assert.equal(emptyCart.empty,true);
    assert.equal(emptyCart.count,'00');
    assert.equal(emptyCart.stored,0);
    await evaluate(`localStorage.setItem('adpt-store-cart-v1',JSON.stringify([
      {productId:'tee-essential',name:'<img src=x onerror=window.__xss=true>',color:'Preto',size:'M',quantity:7,price:0.01,image:'javascript:alert(1)'},
      {productId:'tee-essential',name:'Camiseta falsa',color:'Preto',size:'M',quantity:8,price:999999,image:'invalid'},
      {productId:'tee-essential',color:'Cor inválida',size:'M',quantity:1,price:89},
      {productId:'removed-product',color:'Preto',size:'M',quantity:1,price:89},
      {productId:'tee-essential',color:'Preto',size:'M',quantity:1.5,price:89},
      {productId:'tee-essential',color:'Preto',size:'M',quantity:999999999999999999,price:89},
      {productId:'tee-essential',color:'Preto',size:'M',quantity:-2,price:89},
      {productId:'tee-essential',color:'Preto',size:'M',quantity:NaN,price:89},
      {productId:'tee-essential',color:'Preto',size:'M',quantity:Infinity,price:89}
    ]))`);
    await send('Page.navigate',{url:`http://127.0.0.1:${port}/index.html`});
    for (let attempt=0; attempt<60; attempt++) {
      const ready = await evaluate(`document.querySelectorAll('.product-card').length`);
      if (ready === 8) break;
      await new Promise(resolve => setTimeout(resolve,100));
    }
    await evaluate(`document.querySelector('.bag-button').click()`);
    const sanitized = await evaluate(`(() => { const saved=JSON.parse(localStorage.getItem('adpt-store-cart-v1')); const line=saved[0]; return {lines:saved.length,productId:line.productId,name:line.name,color:line.color,size:line.size,quantity:line.quantity,price:line.price,image:line.image,cartName:document.querySelector('.cart-item-info h3').textContent,subtotal:document.querySelector('.cart-subtotal strong').textContent,injected:!!document.querySelector('.cart-item-info img[src="x"]'),xss:window.__xss===true}; })()`);
    assert.equal(sanitized.lines,1);
    assert.equal(sanitized.productId,'tee-essential');
    assert.equal(sanitized.name,'Camiseta Essential');
    assert.equal(sanitized.color,'Preto');
    assert.equal(sanitized.size,'M');
    assert.equal(sanitized.quantity,12);
    assert.equal(sanitized.price,89);
    assert.equal(sanitized.image,'photo-1789110854055-fc924935fd09');
    assert.equal(sanitized.cartName,'Camiseta Essential');
    assert.match(sanitized.subtotal,/1\.068,00/);
    assert.equal(sanitized.injected,false);
    assert.equal(sanitized.xss,false);
    await evaluate(`document.querySelector('#cart-dialog').close();localStorage.setItem('adpt-store-cart-v1','{malformed')`);
    await send('Page.navigate',{url:`http://127.0.0.1:${port}/index.html`});
    for (let attempt=0; attempt<60; attempt++) {
      const ready = await evaluate(`document.querySelectorAll('.product-card').length`);
      if (ready === 8) break;
      await new Promise(resolve => setTimeout(resolve,100));
    }
    const corruptStorage=await evaluate(`({count:document.querySelector('.bag-count').textContent,stored:localStorage.getItem('adpt-store-cart-v1')})`);
    assert.equal(corruptStorage.count,'00');
    assert.equal(corruptStorage.stored,'[]');
    await new Promise(resolve=>setTimeout(resolve,250));
    const failedRequests=browserEvents.requestFailures.filter(request=>!request.canceled&&request.error!=='net::ERR_ABORTED');
    assert.deepEqual(failedRequests,[],'Browser requests should not fail.');
    assert.deepEqual(browserEvents.httpErrors,[],'Browser requests should not return HTTP errors.');
    assert.deepEqual(browserEvents.consoleErrors,[],'Browser console should not contain errors.');
    assert.deepEqual(browserEvents.exceptions,[],'Browser should not throw uncaught exceptions.');
    await evaluate(`document.querySelector('#product-dialog').close()`);
    socket.close();
    console.log(`PASS: browser navigation/categories/search/filters, gallery, variants, cart, checkout, WhatsApp, image loads, no HTTP/request/console errors; ${imageAudit.total} images loaded. Security data regressions also passed.`);
  } finally {
    chrome.kill();
    server.close();

  }
})().catch(error => { console.error(error); process.exitCode=1; });