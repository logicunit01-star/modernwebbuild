---
title: "Connect PostgreSQL to Next.js Using Prisma ORM"
slug: "connect-postgresql-nextjs-prisma"
description: "Learn how to connect PostgreSQL to Next.js with Prisma ORM, configure your database, create models, run migrations, and build CRUD operations."
publishedAt: "2026-12-01T12:00:00+00:00"
updatedAt: "2026-12-01T12:00:00+00:00"
category: "Web Architecture"
featuredImage: "/images/articles/connect-postgresql-nextjs-prisma/featured.webp"
wordCount: 3380
readingTime: "14 min read"
tags: ["Next.js", "PostgreSQL", "Prisma ORM", "Web Architecture", "Backend Development"]
faqs:
  - question: "Can Next.js connect directly to PostgreSQL?"
    answer: "Yes. Next.js server-side code (Server Components, Server Actions, and Route Handlers) can connect directly to PostgreSQL using a database driver or an ORM such as Prisma. Database credentials and query logic must always remain on the server."
  - question: "Is Prisma required to use PostgreSQL with Next.js?"
    answer: "No. Prisma is optional. You can use the node-postgres (pg) driver directly, SQL query builders, Drizzle ORM, or other tools. Prisma is widely preferred because it provides declarative schema management, versioned SQL migrations, and end-to-end TypeScript autocomplete."
  - question: "Can I use Prisma inside a Next.js Server Component?"
    answer: "Yes. Because React Server Components execute exclusively on the server, they can await Prisma database queries directly without building an extra REST API endpoint for read operations."
  - question: "Should I use Server Actions or API Routes for database operations?"
    answer: "Both work well depending on the use case. Server Actions are ideal for integrated form submissions and UI mutations inside the Next.js App Router. Route Handlers are better when you need standard HTTP endpoints for external clients, webhooks, or mobile applications."
  - question: "Is PostgreSQL good for ecommerce applications?"
    answer: "Yes. PostgreSQL supports ACID transactions, relational foreign keys, composite indexing, strict data constraints, and complex reporting queries, making it an ideal database for ecommerce platforms, orders, and financial records."
  - question: "Can PostgreSQL store data permanently?"
    answer: "Yes. PostgreSQL writes data persistently to disk. Records remain intact after users close their browsers or your Next.js server restarts, provided your managed database volume is maintained and backed up."
  - question: "How do I update my database schema safely?"
    answer: "Edit your prisma/schema.prisma models and generate a migration locally with `npx prisma migrate dev --name update_schema`. For production deployments, apply committed migrations safely using `npx prisma migrate deploy`."
---

<h1 class="wp-block-heading">How to Connect PostgreSQL to Next.js Using Prisma ORM</h1>

<p class="wp-block-paragraph">Building a Next.js application becomes significantly more useful when it can store, retrieve, update, and delete real data.</p>

<p class="wp-block-paragraph">You might be building a blog, SaaS dashboard, ecommerce storefront, booking platform, admin panel, or customer management portal. Eventually, your frontend needs a reliable database to persist users, products, orders, payments, and application settings.</p>

<p class="wp-block-paragraph"><strong>PostgreSQL</strong> is one of the industry's most dependable relational databases for production applications, while <strong>Prisma ORM</strong> gives your Next.js codebase end-to-end TypeScript safety, declarative schema management, and automated migrations.</p>

<p class="wp-block-paragraph">In this complete implementation tutorial, you will learn how to connect PostgreSQL to a Next.js App Router project using Prisma ORM, configure your adapter, create models, run database migrations, prevent serverless connection exhaustion, and build full CRUD operations.</p>

<figure class="my-8">
  <img 
    src="/images/articles/connect-postgresql-nextjs-prisma/nextjs-postgresql-prisma-architecture.webp" 
    alt="Connecting PostgreSQL to Next.js with Prisma ORM: Three-tier architecture showing App Router, Prisma Client singleton, and PostgreSQL" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Full-stack Next.js database pipeline: Server Components, Server Actions, and Route Handlers communicate securely with PostgreSQL through a typed Prisma Client singleton.
  </figcaption>
</figure>

<h2 class="wp-block-heading" id="what-you-will-build">What You Will Build</h2>

<p class="wp-block-paragraph">By following this guide, you will architect a clean, full-stack product management application that can:</p>

<ul class="wp-block-list">
  <li>Connect Next.js securely to a PostgreSQL database using <code>@prisma/adapter-pg</code>.</li>
  <li>Define structured database models and relational tables in <code>prisma/schema.prisma</code>.</li>
  <li>Run version-controlled PostgreSQL schema migrations.</li>
  <li>Retrieve products directly inside React Server Components without an extra API hop.</li>
  <li>Validate inputs and insert records through Next.js Server Actions.</li>
  <li>Perform complete Create, Read, Update, Delete (CRUD), filtering, and pagination queries.</li>
</ul>

<h2 class="wp-block-heading" id="why-use-postgresql-with-nextjs">Why Use PostgreSQL With Next.js?</h2>

<p class="wp-block-paragraph">Next.js supports unified full-stack development, allowing your UI components and backend database access to live side-by-side in one cohesive TypeScript repository.</p>

<p class="wp-block-paragraph">PostgreSQL excels whenever your application relies on structured data, strict constraints, ACID transactions, multi-table relationships, filtering, and analytics reporting. For example, a typical ecommerce application manages multiple interrelated entities:</p>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Table</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Stored Data &amp; Responsibility</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-mono font-semibold text-indigo-700">Users</td>
        <td class="p-3">Customer profiles, authentication identities, and permissions</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold text-indigo-700">Products</td>
        <td class="p-3">Product names, SKUs, pricing, inventory counts, and descriptions</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold text-indigo-700">Orders</td>
        <td class="p-3">Customer purchase records, timestamps, and order totals</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold text-indigo-700">OrderItems</td>
        <td class="p-3">Line items linking specific products and quantities to each order</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold text-indigo-700">Payments</td>
        <td class="p-3">Verified transaction references, payment statuses, and settlement amounts</td>
      </tr>
    </tbody>
  </table>
</figure>

<h3 class="wp-block-heading" id="what-prisma-orm-does">What Prisma ORM Does</h3>

<p class="wp-block-paragraph">Prisma eliminates brittle, hand-written SQL strings across your frontend and backend boundary by giving you:</p>

<ul class="wp-block-list">
  <li><strong>Declarative Data Modeling:</strong> Define tables, columns, indexes, and foreign keys in one readable schema file.</li>
  <li><strong>Type-Safe Queries:</strong> Auto-generated TypeScript types ensure your editor catches misspelled column names at compile time.</li>
  <li><strong>Automated Migrations:</strong> Track schema evolution cleanly in version control.</li>
  <li><strong>Intuitive Relational Syntax:</strong> Load nested parent/child records with <code>include</code> instead of complex manual SQL joins.</li>
</ul>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// Type-safe query generated automatically from your PostgreSQL schema
const products = await prisma.product.findMany();</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-blue-600 rounded-r-lg text-sm text-slate-700">
  <strong>Architecture Context:</strong> To understand why database queries belong inside Server Components rather than browser-bundled hooks, read our guide on <a href="/blog/react-server-vs-client-components" class="text-blue-600 font-medium hover:underline">React Server Components vs Client Components in Next.js: When to Use Each</a>.
</div>

<h2 class="wp-block-heading" id="step-1-create-nextjs-app">Step 1: Create a Next.js Application</h2>

<p class="wp-block-paragraph">Initialize a fresh Next.js application configured with TypeScript, Tailwind CSS, and the App Router:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npx create-next-app@latest nextjs-postgres-app</code></pre>

<p class="wp-block-paragraph">Select these recommended setup prompts:</p>

<ul class="wp-block-list">
  <li><strong>TypeScript:</strong> Yes</li>
  <li><strong>ESLint:</strong> Yes</li>
  <li><strong>Tailwind CSS:</strong> Yes</li>
  <li><strong>App Router:</strong> Yes</li>
  <li><strong>Import alias:</strong> <code>@/*</code></li>
</ul>

<p class="wp-block-paragraph">Move into the workspace and verify the local server starts cleanly:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>cd nextjs-postgres-app
npm run dev</code></pre>

<p class="wp-block-paragraph">Open <code>http://localhost:3000</code> in your browser to confirm Next.js is running.</p>

<h2 class="wp-block-heading" id="step-2-create-postgresql-database">Step 2: Create a PostgreSQL Database</h2>

<p class="wp-block-paragraph">Before installing Prisma, provision a PostgreSQL instance. You can run PostgreSQL locally via Docker or Postgres.app, or use a managed cloud provider (such as Neon, Supabase, Railway, or AWS RDS).</p>

<p class="wp-block-paragraph">Retrieve your database connection string. A standard PostgreSQL URI follows this structure:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>DATABASE_URL="postgresql://username:password@localhost:5432/my_database"</code></pre>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Component</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Description</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-mono font-semibold">username</td>
        <td class="p-3">PostgreSQL role or database user</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">password</td>
        <td class="p-3">Secret password for authentication</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">localhost</td>
        <td class="p-3">Database host address or cloud endpoint</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">5432</td>
        <td class="p-3">Default PostgreSQL network port (often 6543 when using PgBouncer)</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">my_database</td>
        <td class="p-3">Target database name</td>
      </tr>
    </tbody>
  </table>
</figure>

<h3 class="wp-block-heading" id="create-environment-file">Create the Environment File</h3>

<p class="wp-block-paragraph">Add your connection string to <code>.env</code> in the project root:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>DATABASE_URL="postgresql://username:password@localhost:5432/my_database"</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-red-600 rounded-r-lg text-sm text-slate-700">
  <strong>Security Warning:</strong> Never expose <code>DATABASE_URL</code> in frontend code, public Git repositories, or client-prefixed variables like <code>NEXT_PUBLIC_DATABASE_URL</code>. Confirm that <code>.env</code> is listed inside your <code>.gitignore</code> file.
</div>

<h2 class="wp-block-heading" id="step-3-install-prisma-orm">Step 3: Install Prisma ORM</h2>

<p class="wp-block-paragraph">Install the Prisma CLI, Prisma Client, the official PostgreSQL driver adapter (<code>@prisma/adapter-pg</code>), <code>pg</code>, and <code>dotenv</code>:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npm install prisma @prisma/client @prisma/adapter-pg pg dotenv
npm install -D @types/pg</code></pre>

<p class="wp-block-paragraph">Initialize Prisma in your Next.js workspace:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npx prisma init</code></pre>

<p class="wp-block-paragraph">Your directory layout should now include the <code>prisma/</code> folder and configuration file:</p>

<pre class="bg-slate-900 text-slate-100 p-4 rounded-xl font-mono text-xs my-4 leading-relaxed"><code>nextjs-postgres-app/
│
├── app/
│   ├── page.tsx
│   ├── layout.tsx
│   └── api/
│
├── prisma/
│   └── schema.prisma
│
├── prisma.config.ts
├── .env
├── package.json
└── tsconfig.json</code></pre>

<h2 class="wp-block-heading" id="step-4-configure-prisma-schema">Step 4: Configure the Prisma Schema</h2>

<p class="wp-block-paragraph">Open <code>prisma/schema.prisma</code> and define the PostgreSQL provider alongside your initial <code>Product</code> model:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// prisma/schema.prisma
generator client {
  provider = "prisma-client"
  output   = "../app/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model Product {
  id          Int      @id @default(autoincrement())
  name        String
  description String?
  price       Float
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}</code></pre>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Field</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Purpose</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-mono font-semibold">id</td>
        <td class="p-3">Auto-incrementing integer primary key (<code>@id @default(autoincrement())</code>)</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">name</td>
        <td class="p-3">Required product title string</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">description</td>
        <td class="p-3">Optional nullable text field (denoted by <code>?</code>)</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">price</td>
        <td class="p-3">Numeric price column (use <code>Decimal</code> for production financial accuracy)</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">createdAt</td>
        <td class="p-3">Timestamp automatically recorded at row insertion</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-semibold">updatedAt</td>
        <td class="p-3">Timestamp automatically refreshed whenever the row is modified</td>
      </tr>
    </tbody>
  </table>
</figure>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-amber-500 rounded-r-lg text-sm text-slate-700">
  <strong>Production Monetary Tip:</strong> While <code>Float</code> works nicely for quick prototypes, production ecommerce or SaaS billing systems should use PostgreSQL <code>Decimal</code> (<code>@db.Decimal(10, 2)</code>) or integer cents to eliminate IEEE-754 floating-point rounding drift.
</div>

<h2 class="wp-block-heading" id="step-5-configure-database-connection">Step 5: Configure Prisma Database Connection</h2>

<p class="wp-block-paragraph">In Prisma ORM 7, connection string configuration lives cleanly inside <code>prisma.config.ts</code> at the project root:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});</code></pre>

<p class="wp-block-paragraph">This keeps credentials decoupled from source code and ensures Prisma CLI tools read directly from your environment variables.</p>

<h2 class="wp-block-heading" id="step-6-and-7-generate-and-migrate">Step 6 &amp; 7: Generate Prisma Client &amp; Run Migrations</h2>

<p class="wp-block-paragraph">Generate the strongly-typed client from your schema definition, then run your first migration to apply the tables inside PostgreSQL:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code># 1. Generate TypeScript client in app/generated/prisma
npx prisma generate

# 2. Create and apply initial PostgreSQL table migration
npx prisma migrate dev --name init</code></pre>

<figure class="my-8">
  <img 
    src="/images/articles/connect-postgresql-nextjs-prisma/prisma-migration-type-generation-lifecycle.webp" 
    alt="Prisma ORM Migration and Type Generation Lifecycle in Next.js: Schema definition, client generation, dev migrations, and production deploy" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Prisma Schema &amp; Migration Lifecycle: Keep schema changes version-controlled in Git with <code>migrate dev</code> locally, and apply cleanly in CI/CD with <code>migrate deploy</code>.
  </figcaption>
</figure>

<p class="wp-block-paragraph">Whenever you add new fields—for example, adding a <code>stock</code> column—update <code>prisma/schema.prisma</code> and generate a new migration:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>model Product {
  id          Int      @id @default(autoincrement())
  name        String
  description String?
  price       Float
  stock       Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

# Create migration SQL file and regenerate client
npx prisma migrate dev --name add_product_stock</code></pre>

<h2 class="wp-block-heading" id="step-8-create-reusable-prisma-client">Step 8: Create a Reusable Prisma Client Singleton</h2>

<p class="wp-block-paragraph"><strong>Never instantiate a fresh <code>new PrismaClient()</code> inside every Next.js route or server component.</strong> During local development, Next.js hot module reloading re-evaluates files repeatedly, quickly exhausting PostgreSQL's <code>max_connections</code> limit.</p>

<p class="wp-block-paragraph">Create a shared singleton adapter in <code>lib/prisma.ts</code>:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// lib/prisma.ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/app/generated/prisma/client";

const connectionString = process.env.DATABASE_URL!;

const adapter = new PrismaPg({
  connectionString,
});

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}</code></pre>

<figure class="my-8">
  <img 
    src="/images/articles/connect-postgresql-nextjs-prisma/prisma-client-singleton-connection-pooling.webp" 
    alt="Why Reuse Prisma Client: Anti-pattern of multiple instances causing Error 53300 vs globalThis singleton pattern in Next.js" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Caching the PrismaClient instance on <code>globalThis</code> prevents PostgreSQL Error 53300 ("too many clients already") during Next.js hot reloads.
  </figcaption>
</figure>

<!-- PRISMA_POSTGRES_TOOL -->

<div class="my-6 p-4 bg-slate-50 border-l-4 border-amber-500 rounded-r-lg text-sm text-slate-700">
  <strong>Storing User Files &amp; Product Images:</strong> Never store large binary images inside PostgreSQL bytea columns. Instead, upload assets directly to Amazon S3 and persist only the storage key inside Prisma—learn how in our guide on <a href="/blog/file-uploads-nextjs-s3" class="text-amber-700 font-semibold hover:underline">How to Build File Uploads in Next.js: Server Actions, Validation, and Cloud Storage</a>.
</div>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-violet-600 rounded-r-lg text-sm text-slate-700">
  <strong>Role-Based Database Permissions:</strong> Once PostgreSQL and Prisma are connected, protect multi-user apps by modeling <code>Role</code> enums and scoping records by ownership—learn how in <a href="/blog/role-based-access-control-nextjs" class="text-violet-700 font-semibold hover:underline">How to Implement Role-Based Access Control (RBAC) in Next.js</a>.
</div>

<h2 class="wp-block-heading" id="step-9-and-10-server-components-and-actions">Step 9, 10 &amp; 11: Fetch &amp; Create Products With Server Components and Server Actions</h2>

<p class="wp-block-paragraph">Next.js App Router lets you read PostgreSQL records directly inside an <code>async</code> Server Component, and mutate records cleanly using a <code>"use server"</code> Server Action.</p>

<figure class="my-8">
  <img 
    src="/images/articles/connect-postgresql-nextjs-prisma/nextjs-server-actions-prisma-crud-flow.webp" 
    alt="Next.js Server Actions and Prisma CRUD Mutation Lifecycle: Form submission, server validation, Prisma insert, PostgreSQL commit, and revalidatePath" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    End-to-end mutation loop: A form submission triggers a Server Action that validates data, writes to PostgreSQL via Prisma, and revalidates the UI cache seamlessly.
  </figcaption>
</figure>

<h3 class="wp-block-heading" id="create-server-action">1. Define the Server Action (<code>app/actions.ts</code>)</h3>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/actions.ts
"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function createProduct(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const rawPrice = formData.get("price");
  const price = Number(rawPrice);

  if (!name || !Number.isFinite(price) || price &lt;= 0) {
    throw new Error("Invalid product information");
  }

  await prisma.product.create({
    data: {
      name,
      description: description || null,
      price,
    },
  });

  revalidatePath("/");
}</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-emerald-600 rounded-r-lg text-sm text-slate-700">
  <strong>Security Note on Server Actions:</strong> Remember that every exported Server Action is a public HTTP endpoint under the hood. Always validate input schemas (e.g. with Zod) and check user authorization inside sensitive mutations. Learn more in <a href="/blog/secure-nextjs-api-routes" class="text-emerald-700 font-semibold hover:underline">How to Build Secure APIs in Next.js: Authentication, Validation, and Rate Limiting</a>.
</div>

<h3 class="wp-block-heading" id="build-page-form-and-list">2. Fetch &amp; Render Products in <code>app/page.tsx</code></h3>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/page.tsx
import { prisma } from "@/lib/prisma";
import { createProduct } from "@/app/actions";

export default async function Home() {
  const products = await prisma.product.findMany({
    orderBy: {
      createdAt: "desc",
    },
  });

  return (
    &lt;main className="mx-auto max-w-4xl p-8"&gt;
      &lt;h1 className="mb-8 text-3xl font-bold"&gt;Product Management&lt;/h1&gt;

      &lt;form action={createProduct} className="mb-8 space-y-4 rounded-lg border p-6"&gt;
        &lt;input
          name="name"
          placeholder="Product name"
          required
          className="w-full rounded border p-3"
        /&gt;
        &lt;input
          name="description"
          placeholder="Product description"
          className="w-full rounded border p-3"
        /&gt;
        &lt;input
          name="price"
          type="number"
          step="0.01"
          min="0.01"
          placeholder="Product price"
          required
          className="w-full rounded border p-3"
        /&gt;
        &lt;button
          type="submit"
          className="rounded bg-black px-5 py-3 text-white hover:bg-gray-800 transition"
        &gt;
          Add Product
        &lt;/button&gt;
      &lt;/form&gt;

      &lt;section className="space-y-4"&gt;
        {products.map((product) =&gt; (
          &lt;article key={product.id} className="rounded-lg border p-4 shadow-sm"&gt;
            &lt;h2 className="text-lg font-semibold"&gt;{product.name}&lt;/h2&gt;
            &lt;p className="text-gray-600"&gt;{product.description}&lt;/p&gt;
            &lt;p className="mt-2 font-bold font-mono"&gt;\${product.price.toFixed(2)}&lt;/p&gt;
          &lt;/article&gt;
        ))}
      &lt;/section&gt;
    &lt;/main&gt;
  );
}</code></pre>

<h2 class="wp-block-heading" id="step-12-and-13-crud-filtering-and-pagination">Step 12 &amp; 13: CRUD Operations, Filtering &amp; Pagination</h2>

<p class="wp-block-paragraph">Prisma Client exposes expressive, strongly-typed methods for all four CRUD primitives:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// Create
const created = await prisma.product.create({
  data: { name: "Mechanical Keyboard", description: "Tactile switches", price: 79.99 },
});

// Read All
const allProducts = await prisma.product.findMany();

// Read One
const singleProduct = await prisma.product.findUnique({ where: { id: 1 } });

// Update
const updated = await prisma.product.update({
  where: { id: 1 },
  data: { price: 89.99 },
});

// Delete
await prisma.product.delete({ where: { id: 1 } });</code></pre>

<p class="wp-block-paragraph">For large production catalogs, always apply case-insensitive filtering and pagination (<code>take</code> / <code>skip</code> or cursor-based pagination for deep pages) to protect TTFB and memory limits:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>const pageProducts = await prisma.product.findMany({
  where: {
    name: {
      contains: "keyboard",
      mode: "insensitive",
    },
  },
  orderBy: { createdAt: "desc" },
  take: 20,
  skip: 0,
});</code></pre>

<h2 class="wp-block-heading" id="step-14-database-relationships">Step 14: Modeling Database Relationships</h2>

<p class="wp-block-paragraph">Real-world web applications connect related entities using foreign keys. Below is a relational <code>User</code> and <code>Order</code> schema in Prisma:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>model User {
  id        Int      @id @default(autoincrement())
  name      String
  email     String   @unique
  orders    Order[]
  createdAt DateTime @default(now())
}

model Order {
  id        Int      @id @default(autoincrement())
  total     Float
  userId    Int
  user      User     @relation(fields: [userId], references: [id])
  createdAt DateTime @default(now())
}</code></pre>

<figure class="my-8">
  <img 
    src="/images/articles/connect-postgresql-nextjs-prisma/postgresql-ecommerce-relational-schema-erd.webp" 
    alt="Relational PostgreSQL Schema Entity Relationship Diagram in Prisma ORM showing User, Order, OrderItem, Product, and Payment tables" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Relational PostgreSQL modeling: Defining foreign keys lets Prisma load nested records safely with <code>include: &#123; orders: true &#125;</code>.
  </figcaption>
</figure>

<p class="wp-block-paragraph">Querying a customer alongside their complete order history requires a single <code>include</code> option:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>const userWithOrders = await prisma.user.findUnique({
  where: { id: 1 },
  include: { orders: true },
});</code></pre>

<h2 class="wp-block-heading" id="step-15-and-16-error-handling-and-deployment">Step 15 &amp; 16: Error Handling &amp; Production Deployment</h2>

<p class="wp-block-paragraph">Always wrap mutations in structured <code>try / catch</code> blocks so raw PostgreSQL constraint errors never leak stack traces or table names to end users:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>try {
  await prisma.product.create({
    data: { name: "Laptop", price: 1200 },
  });
} catch (error) {
  console.error("Failed to create product:", error);
  throw new Error("Unable to save the product");
}</code></pre>

<h3 class="wp-block-heading" id="production-deployment-checklist">Pre-Deployment Verification</h3>

<ul class="wp-block-list">
  <li>Set <code>DATABASE_URL</code> securely in your hosting provider's server environment variables.</li>
  <li>Run <code>npx prisma migrate deploy</code> in CI/CD—never run <code>prisma migrate dev</code> against production.</li>
  <li>Configure connection pooling (such as PgBouncer, Neon Pooled endpoints, or Prisma Accelerate) to prevent serverless lambda connection exhaustion.</li>
  <li>Enforce server-side session checks before running any destructive mutations.</li>
</ul>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-blue-600 rounded-r-lg text-sm text-slate-700">
  <strong>Database Infrastructure Planning:</strong> Estimating managed PostgreSQL tiers, connection poolers, and hosting budgets? Review our breakdown on <a href="/blog/website-infrastructure-costs" class="text-blue-600 font-medium hover:underline">Website Infrastructure Costs Explained</a> and optimize backend TTFB in <a href="/blog/core-web-vitals-nextjs-optimization" class="text-blue-600 font-medium hover:underline">Core Web Vitals for Next.js</a>.
</div>

<h2 class="wp-block-heading" id="common-mistakes">6 Common Mistakes When Connecting PostgreSQL to Next.js</h2>

<ol class="wp-block-list">
  <li><strong>Exposing Credentials:</strong> Prefixing your connection string with <code>NEXT_PUBLIC_DATABASE_URL</code> bundles your database password into client JavaScript.</li>
  <li><strong>Instantiating Multiple Prisma Clients:</strong> Skipping the <code>globalThis</code> singleton pattern causes rapid connection pool exhaustion during local development.</li>
  <li><strong>Importing Prisma Into Client Components:</strong> Never import <code>@/lib/prisma</code> inside any file marked <code>"use client"</code>.</li>
  <li><strong>Skipping Migration Files:</strong> Editing production database columns manually creates schema drift between your TypeScript client and live tables.</li>
  <li><strong>Ignoring Input Validation:</strong> Unchecked form payloads can trigger type errors, negative balances, or unexpected SQL constraint crashes.</li>
  <li><strong>Ignoring Serverless Connection Limits:</strong> Traffic bursts across edge or serverless functions can open hundreds of parallel sockets unless pooled properly.</li>
</ol>

<h2 class="wp-block-heading" id="postgresql-vs-other-databases">PostgreSQL vs Other Database Options for Next.js</h2>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Database</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Best For</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-semibold text-indigo-700">PostgreSQL</td>
        <td class="p-3">Structured full-stack apps, complex relationships, reporting, transactions, production SaaS &amp; ecommerce</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">MySQL</td>
        <td class="p-3">Traditional web applications and existing MySQL-backed systems</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">SQLite</td>
        <td class="p-3">Local prototyping, lightweight embedded apps, single-node utilities</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">MongoDB</td>
        <td class="p-3">Unstructured document payloads and rapidly shifting schema shapes</td>
      </tr>
    </tbody>
  </table>
</figure>

<h2 class="wp-block-heading" id="conclusion">Conclusion</h2>

<p class="wp-block-paragraph">Connecting PostgreSQL to Next.js with Prisma ORM gives your engineering team a resilient, type-safe foundation for persistent data. By pairing React Server Components for direct server reads, Server Actions for validated mutations, and a singleton Prisma Client backed by proper connection pooling, you can scale full-stack Next.js applications confidently from prototype to production.</p>
