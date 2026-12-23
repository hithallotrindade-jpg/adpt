# ADPT — loja demonstrativa

## Sobre o projeto

ADPT é uma vitrine demonstrativa de moda urbana. O projeto apresenta uma experiência de compra no navegador, da descoberta dos produtos ao preparo de um pedido para revisão e envio manual pelo WhatsApp.

## Objetivo

Construir e validar uma experiência de e-commerce responsiva para a marca ADPT, incluindo catálogo, detalhes de produtos, variantes, sacola e checkout demonstrativo, sem simular serviços comerciais que não estão configurados.

## Tecnologias

- HTML semântico
- CSS
- JavaScript sem framework
- `localStorage` para persistência local da sacola
- Node.js para executar as verificações automatizadas
- GitHub Pages como destino estático previsto

Não há etapa de compilação nem dependências de pacote necessárias para abrir a loja.

## Estrutura

```text
adpt-store/
├── index.html
├── README.md
├── robots.txt
├── sitemap.xml
├── assets/
│   ├── css/
│   │   ├── base.css
│   │   ├── catalog.css
│   │   ├── product-detail.css
│   │   ├── cart.css
│   │   ├── checkout.css
│   │   ├── feedback.css
│   │   └── responsive.css
│   ├── icons/
│   │   ├── adpt-favicon.svg
│   │   └── product-image-fallback.svg
│   └── js/
│       ├── app.js
│       └── config.js
├── data/
│   └── products.js
└── tests/
    ├── catalog-smoke.cjs
    ├── product-responsive-check.cjs
    ├── run-all.cjs
    └── evidence/
        ├── etapa9-carrinho-antes.png
        └── etapa9-carrinho-depois.png
```

## Funcionalidades

- Vitrine com busca, categorias, filtros e ordenação
- Detalhes demonstrativos, galeria e seleção de cores e tamanhos
- Sacola com variantes, quantidades, remoção e persistência no navegador
- Checkout demonstrativo com validação dos campos
- Preparação de mensagem do pedido e abertura do WhatsApp para envio manual
- Layout responsivo e favicon da ADPT
- Metadados básicos para compartilhamento, sitemap e robots

## Execução local

É possível abrir `index.html` diretamente, mas um servidor local é recomendado para reproduzir o comportamento de uma hospedagem estática.

Com Python:

```sh
python -m http.server 8000
```

Abra <http://localhost:8000/> no navegador. Também é possível usar qualquer servidor HTTP estático apontado para a pasta raiz do projeto.

## Configuração do WhatsApp

O número comercial usado pelo checkout está em `assets/js/config.js`, na propriedade `whatsappNumber`, em formato internacional composto apenas por dígitos. Para trocar o destino, altere somente essa configuração e valide o fluxo do checkout. O site prepara a mensagem e direciona o cliente ao WhatsApp; o cliente ainda precisa revisar e enviar a mensagem.

## Produtos demonstrativos

Os oito produtos e suas imagens, variantes, preços e quantidades são dados de demonstração em `data/products.js`. Eles não representam catálogo comercial, preço vigente ou estoque real. As fotografias são servidas pelo Unsplash e dependem de conexão externa; a interface inclui um fallback visual para imagens indisponíveis.

## Limitações

- O projeto é estático e não possui backend, conta de usuário ou autenticação.
- A sacola é armazenada apenas no navegador atual e não é sincronizada entre dispositivos.
- Não há pagamento, frete, taxas, reserva ou validação de estoque compartilhado.
- O pedido só é encaminhado quando o cliente abre o WhatsApp e envia a mensagem.
- A publicação prevista é em `/adpt/` no GitHub Pages; os caminhos internos usam URLs relativas à raiz do projeto.
- O endereço de contato exibido no rodapé é demonstrativo e precisa ser substituído por um canal oficial antes de uso comercial.

## Testes

Com Node.js instalado, execute todas as verificações disponíveis:

```sh
node tests/run-all.cjs
```

O comando verifica sintaxe JavaScript, catálogo, recursos estáticos, fluxos no navegador e regressões de segurança. Para executar apenas o teste de catálogo:

```sh
node tests/catalog-smoke.cjs
```
