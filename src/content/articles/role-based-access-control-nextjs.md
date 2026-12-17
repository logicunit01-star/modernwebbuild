---
title: "Role-Based Access Control in Next.js: Complete Guide"
slug: "role-based-access-control-nextjs"
description: "Learn how to implement role-based access control in Next.js using TypeScript, Prisma, server-side authorization, and secure permissions."
publishedAt: "2026-12-17T12:00:00+00:00"
updatedAt: "2026-12-17T12:00:00+00:00"
category: "Web Architecture"
featuredImage: "/images/articles/role-based-access-control-nextjs/featured.webp"
wordCount: 3850
readingTime: "14 min read"
tags: ["Next.js", "RBAC", "Authorization", "Web Architecture", "Application Security"]
faqs:
  - question: "What is RBAC in Next.js?"
    answer: "RBAC stands for Role-Based Access Control. It is an authorization model that assigns granular permissions to defined roles such as ADMIN, MANAGER, and USER. In Next.js, RBAC is enforced on the server via session verification, centralized permission helpers, Server Components, Server Actions, and Route Handlers."
  - question: "How do I protect an admin page in Next.js?"
    answer: "Verify the authenticated user's session and role directly inside the server-side page component or data-access layer using a helper like requirePermission('users:manage'). Never rely solely on hiding navigation links in the frontend."
  - question: "Can I implement RBAC with Prisma ORM?"
    answer: "Yes. You can define a Role enum directly on your Prisma User model or model dedicated Role and Permission tables for dynamic policies. Prisma allows retrieving the user's live database role and scoping queries to ownership or tenant boundaries."
  - question: "What is the difference between RBAC and authentication?"
    answer: "Authentication (AuthN) verifies who a user is through login credentials and session tokens, returning 401 on failure. Authorization and RBAC (AuthZ) control what that authenticated user can see or execute based on assigned roles and permissions, returning 403 on failure."
  - question: "Should I store user roles in a database or JWT?"
    answer: "Both work when designed carefully. Storing and querying roles in PostgreSQL ensures immediate enforcement when an administrator demotes a user or revokes permissions, whereas JWT claims offer lower lookup latency but require careful short expiry or session invalidation strategies."
  - question: "Can Next.js Middleware protect admin routes?"
    answer: "Next.js Middleware can perform fast preliminary route checks and redirects based on signed session cookies, but it should never be your only authorization gate. Sensitive data fetches, Server Actions, and API routes must always enforce permissions close to the database."
  - question: "How do I restrict users to their own records?"
    answer: "Include the verified server session's user.id, ownerId, or organizationId directly inside your Prisma database where clause (for example: prisma.project.findFirst({ where: { id: projectId, ownerId: user.id } })). This prevents BOLA/IDOR exploits from URL ID tampering."
  - question: "Is RBAC enough for a multi-tenant SaaS application?"
    answer: "Not by itself. Multi-tenant SaaS systems typically combine RBAC with tenant isolation, organization membership checks, and Attribute-Based Access Control (ABAC) rules so a manager in Tenant A can never access Tenant B's records."
---

<h1 class="wp-block-heading">How to Implement Role-Based Access Control (RBAC) in Next.js</h1>

<p class="wp-block-paragraph">Imagine you are building an enterprise web application with three distinct user tiers:</p>

<ul class="wp-block-list">
  <li><strong>Admin:</strong> Can manage team members, modify system settings, and access all administrative routes.</li>
  <li><strong>Manager:</strong> Can create products, inspect operational analytics, and manage catalog items.</li>
  <li><strong>User:</strong> Can view their personal dashboard and manage their own profile information.</li>
</ul>

<p class="wp-block-paragraph">All three accounts can sign in successfully—yet allowing a standard user to open <code>/dashboard/admin</code> or invoke administrative mutations would trigger an immediate security breach.</p>

<p class="wp-block-paragraph"><strong>Authentication</strong> proves who a user is. <strong>Authorization</strong> determines what that user is permitted to access or mutate. In this complete guide, you will learn how to implement production-grade Role-Based Access Control (RBAC) in Next.js using TypeScript, Prisma ORM, Server Components, Server Actions, and Route Handlers.</p>

<figure class="my-8">
  <img 
    src="/images/articles/role-based-access-control-nextjs/nextjs-role-based-access-control-rbac.webp" 
    alt="Role-based access control architecture in a Next.js application showing admin, manager, and user permissions" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Centralized Next.js RBAC architecture: Authenticated server sessions flow through a centralized permission layer backed by PostgreSQL roles to protect pages, actions, and API endpoints.
  </figcaption>
</figure>

<h2 class="wp-block-heading" id="what-you-will-build">What You Will Build</h2>

<p class="wp-block-paragraph">In this architecture tutorial, we implement a clean, extensible three-role permission system:</p>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Role</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Granted Capabilities</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-mono font-bold text-emerald-700">ADMIN</td>
        <td class="p-3">Manage users, products, reports, settings, dashboard, and profile</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-bold text-sky-700">MANAGER</td>
        <td class="p-3">View reports, manage products, view dashboard, and view own profile</td>
      </tr>
      <tr>
        <td class="p-3 font-mono font-bold text-violet-700">USER</td>
        <td class="p-3">View personal dashboard and view own profile only</td>
      </tr>
    </tbody>
  </table>
</figure>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-amber-500 rounded-r-lg text-sm text-slate-700">
  <strong>Architectural Prerequisite:</strong> RBAC handles <em>authorization</em> and assumes your app already verifies logins and HTTP-only session cookies via a trusted authentication provider. RBAC never replaces login, password hashing, or session validation.
</div>

<h2 class="wp-block-heading" id="what-is-rbac">1. What Is Role-Based Access Control (RBAC)?</h2>

<p class="wp-block-paragraph">Role-Based Access Control assigns granular permissions to logical roles rather than managing individual exceptions for every single user account. Instead of littering routes with fragile conditional chains, you declare roles once and verify permissions consistently on the server.</p>

<figure class="my-8">
  <img 
    src="/images/articles/role-based-access-control-nextjs/rbac-authentication-vs-authorization.webp" 
    alt="Difference between authentication and authorization in a Next.js application" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Authentication vs. Authorization: Authentication establishes identity (HTTP 401 on failure), while Authorization verifies role permissions and record ownership (HTTP 403 on failure).
  </figcaption>
</figure>

<figure class="my-8">
  <img 
    src="/images/articles/role-based-access-control-nextjs/nextjs-rbac-architecture-workflow.webp" 
    alt="Role-based access control workflow in Next.js" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    End-to-end Next.js RBAC execution lifecycle: User login creates a verified session, the server looks up the user's trusted PostgreSQL role, checks permissions, and grants or denies access.
  </figcaption>
</figure>

<h2 class="wp-block-heading" id="step-2-and-3-create-app-and-design-permissions">2 &amp; 3. Create the Next.js App &amp; Design Your Role Matrix</h2>

<p class="wp-block-paragraph">Initialize a TypeScript App Router project if you are starting fresh:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npx create-next-app@latest nextjs-rbac-app
cd nextjs-rbac-app
npm run dev</code></pre>

<p class="wp-block-paragraph">Before touching database tables, design your permission matrix independently of role strings. Checking <code>can(user.role, "products:manage")</code> rather than hardcoding <code>user.role === "ADMIN" || user.role === "MANAGER"</code> makes introducing new roles trivial later.</p>

<figure class="my-8">
  <img 
    src="/images/articles/role-based-access-control-nextjs/rbac-role-permission-matrix.webp" 
    alt="Admin manager and user role permission comparison" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Granular Role-to-Permission Matrix separating administrative user/settings controls from operational catalog and reporting permissions.
  </figcaption>
</figure>

<h2 class="wp-block-heading" id="step-4-define-roles-in-postgresql-prisma">4. Define User Roles in PostgreSQL With Prisma ORM</h2>

<p class="wp-block-paragraph">Model your <code>Role</code> enum directly inside <code>prisma/schema.prisma</code> and default new signups to the least-privileged <code>USER</code> tier so elevated access can never be granted accidentally:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// prisma/schema.prisma
enum Role {
  ADMIN
  MANAGER
  USER
}

model User {
  id        String   @id @default(cuid())
  name      String
  email     String   @unique
  role      Role     @default(USER)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}</code></pre>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npx prisma migrate dev --name add_user_roles
npx prisma generate</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-indigo-600 rounded-r-lg text-sm text-slate-700">
  <strong>Database Connection Setup:</strong> Need step-by-step instructions on configuring PostgreSQL adapters, schema migrations, and a <code>globalThis</code> Prisma singleton in Next.js? Follow our guide on <a href="/blog/connect-postgresql-nextjs-prisma" class="text-indigo-700 font-semibold hover:underline">Connecting PostgreSQL to Next.js with Prisma ORM</a>.
</div>

<h2 class="wp-block-heading" id="step-5-centralized-permission-system">5. Create a Centralized Permission Module</h2>

<p class="wp-block-paragraph">Define roles, typed permission strings, and your single-source-of-truth <code>can()</code> helper inside <code>lib/auth/permissions.ts</code> using <code>import "server-only"</code>:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// lib/auth/permissions.ts
import "server-only";

export type Role = "ADMIN" | "MANAGER" | "USER";

export type Permission =
  | "dashboard:view"
  | "reports:view"
  | "products:manage"
  | "users:manage"
  | "settings:manage"
  | "profile:view";

const rolePermissions: Record&lt;Role, Permission[]&gt; = {
  ADMIN: [
    "dashboard:view",
    "reports:view",
    "products:manage",
    "users:manage",
    "settings:manage",
    "profile:view",
  ],
  MANAGER: [
    "dashboard:view",
    "reports:view",
    "products:manage",
    "profile:view",
  ],
  USER: [
    "dashboard:view",
    "profile:view",
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return rolePermissions[role]?.includes(permission) ?? false;
}</code></pre>

<!-- RBAC_ARCHITECT_TOOL -->

<h2 class="wp-block-heading" id="step-6-connect-authorization-to-session">6. Connect Authorization to Your Authentication Session</h2>

<p class="wp-block-paragraph">Your permission layer must verify the server-side session and fetch the user's current role directly from PostgreSQL—never from a client-supplied JSON field or query string:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// lib/auth/session.ts
import "server-only";
import { getSession } from "@/lib/auth-provider";

export async function requireUser() {
  const session = await getSession();

  if (!session?.user?.id) {
    throw new Error("UNAUTHENTICATED");
  }

  return { id: session.user.id };
}</code></pre>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// lib/auth/authorize.ts
import "server-only";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { can, type Permission, type Role } from "@/lib/auth/permissions";

export async function getCurrentUser() {
  const sessionUser = await requireUser();

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  return user;
}

export async function requirePermission(permission: Permission) {
  const user = await getCurrentUser();

  if (!can(user.role as Role, permission)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}</code></pre>

<p class="wp-block-paragraph"><strong>Why Fetch the Role From PostgreSQL?</strong> Querying the live role from your database guarantees that if an administrator demotes a manager or revokes access, the change applies immediately without waiting for stale JWT sessions to expire.</p>

<h2 class="wp-block-heading" id="step-7-and-8-protect-pages-and-hide-ui">7 &amp; 8. Protect Next.js Dashboard Pages &amp; Interface Links</h2>

<p class="wp-block-paragraph">Guard every Server Component page with <code>requirePermission()</code> at the top of the component:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/dashboard/admin/page.tsx
import { requirePermission } from "@/lib/auth/authorize";

export default async function AdminPage() {
  const user = await requirePermission("users:manage");

  return (
    &lt;main className="p-8"&gt;
      &lt;h1 className="text-2xl font-bold"&gt;Admin Dashboard&lt;/h1&gt;
      &lt;p&gt;Welcome, {user.name}. You can manage application users.&lt;/p&gt;
    &lt;/main&gt;
  );
}</code></pre>

<p class="wp-block-paragraph">Inside your navigation bar Server Component, conditionally hide links users cannot access for cleaner UX—while keeping server enforcement active:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/components/DashboardNavigation.tsx
import { getCurrentUser } from "@/lib/auth/authorize";
import { can, type Role } from "@/lib/auth/permissions";

export default async function DashboardNavigation() {
  const user = await getCurrentUser();
  const role = user.role as Role;

  return (
    &lt;nav className="flex gap-4 p-4 border-b"&gt;
      &lt;a href="/dashboard"&gt;Dashboard&lt;/a&gt;
      {can(role, "reports:view") &amp;&amp; &lt;a href="/dashboard/reports"&gt;Reports&lt;/a&gt;}
      {can(role, "products:manage") &amp;&amp; &lt;a href="/dashboard/products"&gt;Manage Products&lt;/a&gt;}
      {can(role, "users:manage") &amp;&amp; &lt;a href="/dashboard/admin"&gt;Manage Users&lt;/a&gt;}
    &lt;/nav&gt;
  );
}</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-blue-600 rounded-r-lg text-sm text-slate-700">
  <strong>Server vs. Client Security Boundaries:</strong> Remember why <code>"server-only"</code> permission checks stay safely inside React Server Components—read our complete architecture guide on <a href="/blog/react-server-vs-client-components" class="text-blue-600 font-medium hover:underline">React Server Components vs Client Components in Next.js</a>.
</div>

<h2 class="wp-block-heading" id="step-9-and-10-secure-server-actions-and-api-routes">9 &amp; 10. Protect Server Actions &amp; API Route Handlers</h2>

<p class="wp-block-paragraph">Hiding buttons in React never stops a direct HTTP request. Independently verify permissions inside every sensitive Server Action and Route Handler before executing mutations or returning private data.</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/actions/products.ts
"use server";

import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/authorize";
import { revalidatePath } from "next/cache";

export async function createProduct(formData: FormData) {
  await requirePermission("products:manage");

  const name = String(formData.get("name") ?? "").trim();
  const price = Number(formData.get("price"));

  if (!name || !Number.isFinite(price) || price &lt;= 0) {
    throw new Error("INVALID_PRODUCT_DATA");
  }

  await prisma.product.create({
    data: { name, price },
  });

  revalidatePath("/dashboard/products");
}</code></pre>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/api/admin/users/route.ts
import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/authorize";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requirePermission("users:manage");

    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true },
    });

    return NextResponse.json({ users });
  } catch (error) {
    if (error instanceof Error &amp;&amp; error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error &amp;&amp; error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-emerald-600 rounded-r-lg text-sm text-slate-700">
  <strong>Complete API Security &amp; Presigned Uploads:</strong> Pair your RBAC helpers with Zod payload validation and rate limiting in <a href="/blog/secure-nextjs-api-routes" class="text-emerald-700 font-semibold hover:underline">Secure API Development in Next.js</a>, and enforce authorization before issuing AWS S3 upload URLs in <a href="/blog/file-uploads-nextjs-s3" class="text-emerald-700 font-semibold hover:underline">File Uploads in Next.js using Amazon S3</a>.
</div>

<h2 class="wp-block-heading" id="step-11-protect-database-records">11. Protect Individual Database Records (BOLA / Ownership Checks)</h2>

<p class="wp-block-paragraph">Even when two users share the same <code>USER</code> role, one user must never read or edit another customer's records by swapping an ID in the URL.</p>

<figure class="my-8">
  <img 
    src="/images/articles/role-based-access-control-nextjs/rbac-secure-data-access-ownership.webp" 
    alt="Server-side authorization and record ownership verification in Next.js" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Record-level ownership enforcement: Combine RBAC permissions with ownerId or team membership conditions inside PostgreSQL Prisma queries to eliminate BOLA/IDOR vulnerabilities.
  </figcaption>
</figure>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// ✅ Scoped Ownership + Team Membership Query
const project = await prisma.project.findFirst({
  where: {
    id: projectId,
    OR: [
      { ownerId: user.id },
      { team: { members: { some: { userId: user.id } } } },
    ],
  },
});</code></pre>

<h2 class="wp-block-heading" id="step-12-and-13-rbac-vs-abac">12 &amp; 13. Role-Based vs Permission-Based vs ABAC</h2>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Model</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">How Decisions Are Evaluated</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Best Use Case</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-semibold">RBAC (Roles &amp; Permissions)</td>
        <td class="p-3">Evaluates assigned role capabilities via <code>can(role, perm)</code></td>
        <td class="p-3">Dashboards, admin panels, ecommerce ops, standard SaaS tiers</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">ABAC (Attribute-Based)</td>
        <td class="p-3">Evaluates user, resource, tenant, and contextual attributes</td>
        <td class="p-3">Multi-branch enterprises, multi-tenant orgs, branch-scoped managers</td>
      </tr>
    </tbody>
  </table>
</figure>

<h2 class="wp-block-heading" id="step-14-15-and-16-mistakes-and-testing">14–16. Common RBAC Mistakes &amp; Verification Matrix</h2>

<ul class="wp-block-list">
  <li><strong>Only Hiding UI Buttons:</strong> Direct POST requests bypass React UI rendering; enforce checks on the server.</li>
  <li><strong>Trusting Client Role Payloads:</strong> Attackers can forge <code>{"role": "ADMIN"}</code> inside HTTP JSON bodies.</li>
  <li><strong>Skipping Record Ownership Filters:</strong> Always scope multi-user queries by <code>ownerId</code> or <code>organizationId</code>.</li>
  <li><strong>Forgetting Role Revocation:</strong> Verify live roles in PostgreSQL so demoted admins lose access immediately.</li>
</ul>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Authorization Test Case</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Expected Server Result</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3">Unauthenticated visitor opens <code>/dashboard</code></td>
        <td class="p-3 font-semibold text-amber-700">Redirect to login or HTTP 401</td>
      </tr>
      <tr>
        <td class="p-3"><code>USER</code> or <code>MANAGER</code> opens <code>/dashboard/admin</code></td>
        <td class="p-3 font-semibold text-red-700">Denied (HTTP 403)</td>
      </tr>
      <tr>
        <td class="p-3"><code>MANAGER</code> invokes <code>createProduct()</code> Server Action</td>
        <td class="p-3 font-semibold text-emerald-700">Allowed (Mutates DB &amp; revalidates)</td>
      </tr>
      <tr>
        <td class="p-3"><code>USER</code> requests <code>GET /api/admin/users</code> via curl</td>
        <td class="p-3 font-semibold text-red-700">HTTP 403 Forbidden</td>
      </tr>
      <tr>
        <td class="p-3"><code>USER</code> queries another user's private project ID</td>
        <td class="p-3 font-semibold text-red-700">Denied / Empty scoped result</td>
      </tr>
    </tbody>
  </table>
</figure>

<h2 class="wp-block-heading" id="conclusion-and-references">Conclusion &amp; Official Documentation</h2>

<p class="wp-block-paragraph">Implementing Role-Based Access Control in Next.js protects multi-user SaaS applications, administrative dashboards, and ecommerce portals by pairing server-verified sessions with PostgreSQL role enums, centralized permission helpers, and ownership-scoped Prisma queries.</p>

<ul class="wp-block-list">
  <li><a href="https://nextjs.org/docs/app/guides/authentication" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Next.js Authentication Guide</a></li>
  <li><a href="https://nextjs.org/docs/app/guides/data-security" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Next.js Data Security Best Practices</a></li>
  <li><a href="https://www.prisma.io/docs/orm" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Prisma ORM Documentation</a></li>
  <li><a href="https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">OWASP Authorization Cheat Sheet</a></li>
</ul>
