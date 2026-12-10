# mtslu

PWA para controlar produção, vendas, gastos e o acerto 50/50 de um pequeno negócio de impressão 3D com dois sócios.
Feita para iPhone, funciona também no computador.

<img src="docs/inicio.png" alt="Ecrã inicial no modo demo" width="320">

## O que faz

- Produtos com custo (filamento, energia, embalagem) e margem
- Vendas por fases: imprimir, enviar, concluir
- Estoque de filamento e embalagens, descontado automaticamente
- Gastos, retorno do investimento e acerto 50/50 entre os sócios

**Stack:** React, TypeScript, Vite, Supabase (Postgres + RLS) e Cloudflare Workers.

## Testar sem conta

```sh
cd app
npm install
VITE_SUPABASE_URL=https://demo.supabase.co VITE_SUPABASE_ANON_KEY=demo npm run dev
```

Abra http://localhost:5173/?demo. Os dados são falsos e ficam só na memória.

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
