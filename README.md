# mtslu

PWA para controlar produção, vendas, gastos e o acerto 50/50 de um pequeno negócio de impressão 3D com dois sócios.
Feita para iPhone, funciona também no computador.

## O que faz

- Produtos com custo (filamento, energia, embalagem) e margem, filtráveis por cor e tempo de impressão
- Vendas por fases (imprimir, enviar, concluir), com código do pedido, prazo de envio e QR code do envio
- Calendário com prazos, atrasos e lembretes (dias úteis sem os feriados de Portugal)
- Estoque de filamento e embalagens descontado sozinho, com previsão de consumo e comparação de preços entre lojas
- Gastos por categoria e por mês, retorno do investimento e acerto 50/50 entre os sócios
- Notas e lembretes partilhados e uma lista de ideias de produtos para ver depois

## Telas

Capturas do modo demo, com dados falsos.

| Início | Produtos | Imprimir |
|---|---|---|
| <img src="docs/telas/inicio.png" width="240" alt="Início"> | <img src="docs/telas/produtos.png" width="240" alt="Produtos"> | <img src="docs/telas/imprimir.png" width="240" alt="Imprimir"> |
| **Vender** | **Calendário** | **Filamento** |
| <img src="docs/telas/vendas.png" width="240" alt="Vender"> | <img src="docs/telas/calendario.png" width="240" alt="Calendário"> | <img src="docs/telas/filamentos.png" width="240" alt="Filamento"> |
| **Análise** | **Gastos** | **Configurações** |
| <img src="docs/telas/analise.png" width="240" alt="Análise"> | <img src="docs/telas/gastos.png" width="240" alt="Gastos"> | <img src="docs/telas/config.png" width="240" alt="Configurações"> |

**Stack:** React, TypeScript, Vite, Supabase (Postgres + RLS) e Cloudflare Workers.

## Testar sem conta

```sh
cd app
npm install
VITE_SUPABASE_URL=https://demo.supabase.co VITE_SUPABASE_ANON_KEY=demo npm run dev
```

Abra http://localhost:5173/?demo. Os dados são falsos e ficam só na memória.

Testes: `npm test` (unitários) e `npm run test:e2e` (uma venda de ponta a ponta no modo demo, com Playwright).

## Usar com o seu Supabase

1. Crie um projeto no [Supabase](https://supabase.com) e **desligue o cadastro de novos usuários**.
2. No SQL Editor, rode os arquivos de `supabase/migrations/` por ordem.
3. Crie os dois usuários em Authentication e adicione cada um como sócio:
   ```sql
   insert into public.profiles (id, name) values ('<id do usuário>', '<nome>');
   ```
4. `cp app/.env.example app/.env.local`, preencha a URL e a publishable key, e rode `npm run dev`.

Para publicar: `npm run build && npx wrangler deploy`, dentro de `app/`.

## Créditos

O menu e o fundo animado são adaptados de componentes do [React Bits](https://reactbits.dev), que têm licença própria (MIT + Commons Clause).

## Licença

[MIT](LICENSE)
