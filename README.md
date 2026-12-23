# ADPT Store

Loja demonstrativa de moda construída com HTML, CSS e JavaScript, sem etapa de compilação.

## Estrutura

```text
adpt-store/
├── index.html
├── README.md
├── assets/
│   ├── css/
│   │   ├── base.css
│   │   ├── catalog.css
│   │   ├── product-detail.css
│   │   ├── cart.css
│   │   ├── checkout.css
│   │   ├── feedback.css
│   │   └── responsive.css
│   └── js/
│       ├── app.js
│       └── config.js
├── data/
│   └── products.js
└── tests/
    └── catalog-smoke.cjs
```

## Executar localmente

Abra `index.html` no navegador ou inicie um servidor estático na raiz do projeto:

```sh
python -m http.server 8000
```

Depois, abra `http://localhost:8000`.

## WhatsApp

O número comercial é configurado em `assets/js/config.js`, no formato internacional com apenas dígitos. O checkout abre o WhatsApp com a mensagem preenchida; a confirmação do pedido depende da loja.

## Verificação

Execute o smoke test do catálogo com:

```sh
node tests/catalog-smoke.cjs
```

Os produtos, imagens, preços e estoques são demonstrativos. As fotografias são carregadas do Unsplash.
