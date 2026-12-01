"use client";

import React, { useState, useMemo } from "react";
import {
  Database,
  Code2,
  ShieldCheck,
  Activity,
  Copy,
  Check,
  CheckCircle2,
  Terminal,
} from "lucide-react";

type ActiveTab = "pool-calculator" | "schema-studio" | "readiness-audit";

interface SchemaField {
  id: string;
  name: string;
  prismaType: string;
  attributes: string;
  tsType: string;
  enabled: boolean;
  locked?: boolean;
}

interface PresetConfig {
  label: string;
  modelName: string;
  fields: SchemaField[];
}

const PRESETS: Record<string, PresetConfig> = {
  product: {
    label: "Ecommerce Product",
    modelName: "Product",
    fields: [
      { id: "id", name: "id", prismaType: "Int", attributes: "@id @default(autoincrement())", tsType: "number", enabled: true, locked: true },
      { id: "name", name: "name", prismaType: "String", attributes: "", tsType: "string", enabled: true, locked: true },
      { id: "description", name: "description", prismaType: "String?", attributes: "", tsType: "string | null", enabled: true },
      { id: "price", name: "price", prismaType: "Decimal", attributes: "@db.Decimal(10, 2)", tsType: "number", enabled: true },
      { id: "stock", name: "stock", prismaType: "Int", attributes: "@default(0)", tsType: "number", enabled: true },
      { id: "published", name: "isActive", prismaType: "Boolean", attributes: "@default(true)", tsType: "boolean", enabled: false },
      { id: "timestamps", name: "createdAt / updatedAt", prismaType: "DateTime", attributes: "@default(now()) / @updatedAt", tsType: "Date", enabled: true },
    ],
  },
  order: {
    label: "User & Order Relation",
    modelName: "Order",
    fields: [
      { id: "id", name: "id", prismaType: "Int", attributes: "@id @default(autoincrement())", tsType: "number", enabled: true, locked: true },
      { id: "orderNumber", name: "orderNumber", prismaType: "String", attributes: "@unique", tsType: "string", enabled: true, locked: true },
      { id: "total", name: "total", prismaType: "Decimal", attributes: "@db.Decimal(10, 2)", tsType: "number", enabled: true },
      { id: "status", name: "status", prismaType: "String", attributes: '@default("PENDING")', tsType: "string", enabled: true },
      { id: "userId", name: "userId", prismaType: "Int", attributes: "relation(fields: [userId], references: [id])", tsType: "number", enabled: true },
      { id: "timestamps", name: "createdAt / updatedAt", prismaType: "DateTime", attributes: "@default(now()) / @updatedAt", tsType: "Date", enabled: true },
    ],
  },
  post: {
    label: "CMS Article",
    modelName: "Article",
    fields: [
      { id: "id", name: "id", prismaType: "Int", attributes: "@id @default(autoincrement())", tsType: "number", enabled: true, locked: true },
      { id: "title", name: "title", prismaType: "String", attributes: "", tsType: "string", enabled: true, locked: true },
      { id: "slug", name: "slug", prismaType: "String", attributes: "@unique", tsType: "string", enabled: true },
      { id: "content", name: "content", prismaType: "String", attributes: "@db.Text", tsType: "string", enabled: true },
      { id: "published", name: "published", prismaType: "Boolean", attributes: "@default(false)", tsType: "boolean", enabled: true },
      { id: "timestamps", name: "createdAt / updatedAt", prismaType: "DateTime", attributes: "@default(now()) / @updatedAt", tsType: "Date", enabled: true },
    ],
  },
};

const AUDIT_CHECKS = [
  {
    id: "env_isolation",
    title: "DATABASE_URL kept strictly server-side",
    description: "No NEXT_PUBLIC_ prefix; .env added to .gitignore.",
    weight: 20,
    critical: true,
  },
  {
    id: "singleton",
    title: "globalThis PrismaClient singleton configured (lib/prisma.ts)",
    description: "Prevents connection exhaustion during Next.js hot reloads.",
    weight: 15,
    critical: true,
  },
  {
    id: "pooling",
    title: "Connection pooling / PgBouncer configured for serverless",
    description: "Caps connection_limit and uses pooled URL in production.",
    weight: 15,
    critical: false,
  },
  {
    id: "migrations",
    title: "Production uses `prisma migrate deploy` (never migrate dev)",
    description: "Versioned SQL migrations committed cleanly to Git.",
    weight: 15,
    critical: false,
  },
  {
    id: "validation",
    title: "Server Actions & Route Handlers validate input at runtime",
    description: "Rejects malformed types and negative numbers before hitting Prisma.",
    weight: 15,
    critical: true,
  },
  {
    id: "decimal",
    title: "Financial fields use PostgreSQL Decimal instead of Float",
    description: "Avoids IEEE-754 floating-point rounding bugs in prices and totals.",
    weight: 10,
    critical: false,
  },
  {
    id: "pagination",
    title: "List queries enforce pagination (`take` / `skip` or cursor)",
    description: "Prevents unbounded memory spikes on large tables.",
    weight: 10,
    critical: false,
  },
];

export function NextJSPrismaTool() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("pool-calculator");

  // Tab 1: Connection Pool Calculator state
  const [concurrentInstances, setConcurrentInstances] = useState<number>(12);
  const [poolLimitPerInstance, setPoolLimitPerInstance] = useState<number>(5);
  const [avgQueryMs, setAvgQueryMs] = useState<number>(35);
  const [dbMaxConnections, setDbMaxConnections] = useState<number>(100);
  const [usePgBouncer, setUsePgBouncer] = useState<boolean>(true);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  // Tab 2: Schema & CRUD Generator state
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>("product");
  const [customFields, setCustomFields] = useState<SchemaField[]>(PRESETS.product.fields);
  const [copiedSchema, setCopiedSchema] = useState<boolean>(false);
  const [copiedAction, setCopiedAction] = useState<boolean>(false);

  // Tab 3: Readiness Audit state
  const [checkedAudit, setCheckedAudit] = useState<Record<string, boolean>>({
    env_isolation: true,
    singleton: true,
    migrations: true,
  });

  // Pool Calculator Math
  const poolMetrics = useMemo(() => {
    const rawConnectionsNeeded = concurrentInstances * poolLimitPerInstance;
    const effectiveConnections = usePgBouncer
      ? Math.min(rawConnectionsNeeded, Math.max(10, Math.ceil(rawConnectionsNeeded * 0.28)))
      : rawConnectionsNeeded;

    const utilizationPct = Math.round((effectiveConnections / dbMaxConnections) * 100);
    const estThroughputQps = Math.round(
      (effectiveConnections * 1000) / Math.max(5, avgQueryMs)
    );
    // Direct PostgreSQL backend process memory ~7.5 MB per active connection
    const estPostgresRamMb = Math.round(effectiveConnections * 7.5);

    let status: "healthy" | "warning" | "critical" = "healthy";
    let statusLabel = "Healthy Headroom";
    let statusDesc =
      "Your PostgreSQL connection ceiling comfortably handles peak serverless concurrency.";

    if (utilizationPct >= 95) {
      status = "critical";
      statusLabel = "Connection Exhaustion Risk (Error 53300)";
      statusDesc =
        "Peak serverless lambdas will exceed max_connections and drop incoming Next.js queries. Enable PgBouncer transaction pooling or lower connection_limit.";
    } else if (utilizationPct >= 70) {
      status = "warning";
      statusLabel = "High Utilization — Enable Pooling";
      statusDesc =
        "Traffic spikes or slow queries could saturate your connection slots. Consider setting connection_limit=1-3 per serverless instance with PgBouncer.";
    }

    const recommendedUrl = usePgBouncer
      ? `postgresql://USER:PASSWORD@HOST:6543/DATABASE?pgbouncer=true&connection_limit=${poolLimitPerInstance}&pool_timeout=15`
      : `postgresql://USER:PASSWORD@HOST:5432/DATABASE?connection_limit=${poolLimitPerInstance}&pool_timeout=15`;

    return {
      rawConnectionsNeeded,
      effectiveConnections,
      utilizationPct,
      estThroughputQps,
      estPostgresRamMb,
      status,
      statusLabel,
      statusDesc,
      recommendedUrl,
    };
  }, [concurrentInstances, poolLimitPerInstance, avgQueryMs, dbMaxConnections, usePgBouncer]);

  const handlePresetChange = (key: string) => {
    setSelectedPresetKey(key);
    setCustomFields(PRESETS[key].fields.map((f) => ({ ...f })));
  };

  const toggleField = (fieldId: string) => {
    setCustomFields((prev) =>
      prev.map((f) => (f.id === fieldId && !f.locked ? { ...f, enabled: !f.enabled } : f))
    );
  };

  // Generated Schema & Action Snippets
  const preset = PRESETS[selectedPresetKey];
  const modelName = preset.modelName;
  const camelModel = modelName.charAt(0).toLowerCase() + modelName.slice(1);

  const generatedSchema = useMemo(() => {
    const lines: string[] = [
      `generator client {`,
      `  provider = "prisma-client"`,
      `  output   = "../app/generated/prisma"`,
      `}`,
      ``,
      `datasource db {`,
      `  provider = "postgresql"`,
      `}`,
      ``,
      `model ${modelName} {`,
    ];

    customFields
      .filter((f) => f.enabled)
      .forEach((f) => {
        if (f.id === "timestamps") {
          lines.push(`  createdAt   DateTime @default(now())`);
          lines.push(`  updatedAt   DateTime @updatedAt`);
        } else if (f.id === "userId") {
          lines.push(`  userId      Int`);
          lines.push(`  user        User     @relation(fields: [userId], references: [id])`);
        } else {
          const padName = f.name.padEnd(12, " ");
          const attr = f.attributes ? ` ${f.attributes}` : "";
          lines.push(`  ${padName}${f.prismaType}${attr}`);
        }
      });

    lines.push(`}`);
    return lines.join("\n");
  }, [modelName, customFields]);

  const generatedAction = useMemo(() => {
    const enabledFields = customFields.filter(
      (f) => f.enabled && f.id !== "id" && f.id !== "timestamps"
    );

    const extractions = enabledFields
      .map((f) => {
        if (f.prismaType.includes("Int") || f.prismaType.includes("Decimal") || f.prismaType.includes("Float")) {
          return `  const ${f.name} = Number(formData.get("${f.name}"));`;
        }
        if (f.prismaType.includes("Boolean")) {
          return `  const ${f.name} = formData.get("${f.name}") === "true";`;
        }
        return `  const ${f.name} = String(formData.get("${f.name}") ?? "").trim();`;
      })
      .join("\n");

    const dataAssigns = enabledFields
      .map((f) => {
        if (f.prismaType.endsWith("?")) {
          return `      ${f.name}: ${f.name} || null,`;
        }
        return `      ${f.name},`;
      })
      .join("\n");

    return `// src/app/actions/${camelModel}.ts
"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function create${modelName}(formData: FormData) {
${extractions}

  // Server-side validation before hitting PostgreSQL
  const primaryVal = ${enabledFields[0]?.name || "true"};
  if (!primaryVal) {
    throw new Error("Missing required ${modelName} fields");
  }

  await prisma.${camelModel}.create({
    data: {
${dataAssigns}
    },
  });

  revalidatePath("/");
}`;
  }, [modelName, camelModel, customFields]);

  const auditScore = useMemo(() => {
    return AUDIT_CHECKS.reduce((acc, item) => (checkedAudit[item.id] ? acc + item.weight : acc), 0);
  }, [checkedAudit]);

  const copyText = (text: string, setter: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  return (
    <section
      className="my-12 rounded-2xl border border-slate-800 bg-slate-950 p-6 md:p-8 text-slate-100 shadow-2xl relative overflow-hidden"
      aria-label="PostgreSQL & Prisma Architecture Studio for Next.js"
    >
      {/* Ambient Accent Glows */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-indigo-600/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-emerald-600/10 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800/80 gap-4 relative z-10">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 mb-3">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>Interactive Database Studio • Next.js + Prisma 7 + PostgreSQL</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            PostgreSQL Pool Calculator &amp; Prisma Schema Studio
          </h2>
          <p className="text-slate-400 text-sm mt-1 max-w-2xl">
            Size your serverless PostgreSQL connection limits to prevent exhaustion errors, generate type-safe Prisma schemas + Server Actions, and audit production readiness.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 text-xs text-slate-300 bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl self-start md:self-auto">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>100% Client-Side</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800/80 mt-6 text-sm overflow-x-auto relative z-10">
        <button
          onClick={() => setActiveTab("pool-calculator")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "pool-calculator"
              ? "border-indigo-500 text-indigo-400 bg-indigo-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>1. Connection Pool Calculator</span>
        </button>

        <button
          onClick={() => setActiveTab("schema-studio")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "schema-studio"
              ? "border-indigo-500 text-indigo-400 bg-indigo-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>2. Prisma Schema &amp; CRUD Generator</span>
        </button>

        <button
          onClick={() => setActiveTab("readiness-audit")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "readiness-audit"
              ? "border-indigo-500 text-indigo-400 bg-indigo-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>3. Production Audit ({auditScore}%)</span>
        </button>
      </div>

      {/* TAB 1: CONNECTION POOL CALCULATOR */}
      {activeTab === "pool-calculator" && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 relative z-10">
          {/* Controls */}
          <div className="lg:col-span-6 space-y-6">
            <div>
              <label className="flex justify-between text-sm font-semibold text-white mb-2">
                <span>Concurrent Next.js Server / Lambda Instances</span>
                <span className="px-2.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-500/30 font-mono text-xs">
                  {concurrentInstances} instances
                </span>
              </label>
              <input
                type="range"
                min="1"
                max="50"
                step="1"
                value={concurrentInstances}
                onChange={(e) => setConcurrentInstances(Number(e.target.value))}
                className="w-full accent-indigo-500 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-1">
                <span>1 (Single Container)</span>
                <span>25 (Moderate Traffic)</span>
                <span>50 (Peak Spike)</span>
              </div>
            </div>

            <div>
              <label className="flex justify-between text-sm font-semibold text-white mb-2">
                <span>Prisma <code>connection_limit</code> per Instance</span>
                <span className="px-2.5 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-500/30 font-mono text-xs">
                  {poolLimitPerInstance} conns
                </span>
              </label>
              <input
                type="range"
                min="1"
                max="20"
                step="1"
                value={poolLimitPerInstance}
                onChange={(e) => setPoolLimitPerInstance(Number(e.target.value))}
                className="w-full accent-indigo-500 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-1">
                <span>1 (Recommended Serverless)</span>
                <span>10 (Default)</span>
                <span>20 (Heavy Node)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  PostgreSQL <code>max_connections</code>
                </label>
                <select
                  value={dbMaxConnections}
                  onChange={(e) => setDbMaxConnections(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value={20}>20 (Starter / Free Tier)</option>
                  <option value={60}>60 (Small Managed DB)</option>
                  <option value={100}>100 (Standard Postgres Default)</option>
                  <option value={250}>250 (Dedicated Production)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Average Query Latency
                </label>
                <select
                  value={avgQueryMs}
                  onChange={(e) => setAvgQueryMs(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value={10}>10 ms (Indexed Read)</option>
                  <option value={35}>35 ms (Typical Join)</option>
                  <option value={120}>120 ms (Complex Write / Analytics)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between p-4 rounded-xl border border-slate-800 bg-slate-900/60 cursor-pointer hover:border-indigo-500/40 transition select-none">
              <div className="pr-4">
                <span className="text-sm font-semibold text-white block">
                  Enable Transaction Pooling (PgBouncer / Neon / Supavisor)
                </span>
                <span className="text-xs text-slate-400">
                  Multiplexes serverless Next.js requests over reusable PostgreSQL connections.
                </span>
              </div>
              <input
                type="checkbox"
                checked={usePgBouncer}
                onChange={(e) => setUsePgBouncer(e.target.checked)}
                className="w-4 h-4 accent-indigo-500"
              />
            </label>
          </div>

          {/* Metrics & Recommended Connection String */}
          <div className="lg:col-span-6 space-y-5">
            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/90 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Pool Saturation Diagnostics
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                    poolMetrics.status === "healthy"
                      ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
                      : poolMetrics.status === "warning"
                      ? "bg-amber-950/60 border-amber-500/40 text-amber-300"
                      : "bg-red-950/60 border-red-500/40 text-red-300"
                  }`}
                >
                  {poolMetrics.statusLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Active DB Connections
                  </span>
                  <span className="text-2xl font-mono font-bold text-white">
                    {poolMetrics.effectiveConnections}
                    <span className="text-xs text-slate-500 font-normal"> / {dbMaxConnections}</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Max Throughput Capacity
                  </span>
                  <span className="text-2xl font-mono font-bold text-indigo-300">
                    ~{poolMetrics.estThroughputQps}{" "}
                    <span className="text-xs text-slate-400 font-sans">QPS</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    DB Pool Utilization
                  </span>
                  <span
                    className={`text-2xl font-mono font-bold ${
                      poolMetrics.utilizationPct >= 95
                        ? "text-red-400"
                        : poolMetrics.utilizationPct >= 70
                        ? "text-amber-300"
                        : "text-emerald-400"
                    }`}
                  >
                    {poolMetrics.utilizationPct}%
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Est. Postgres Backend RAM
                  </span>
                  <span className="text-2xl font-mono font-bold text-slate-200">
                    ~{poolMetrics.estPostgresRamMb}{" "}
                    <span className="text-xs text-slate-400 font-sans">MB</span>
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/70 p-3.5 rounded-lg border border-slate-800">
                {poolMetrics.statusDesc}
              </p>

              {/* Generated Connection String */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                    <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Recommended <code>DATABASE_URL</code> Parameters</span>
                  </span>
                  <button
                    onClick={() => copyText(poolMetrics.recommendedUrl, setCopiedUrl)}
                    className="flex items-center space-x-1 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-[11px] font-semibold text-white transition"
                  >
                    {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? "Copied" : "Copy URL"}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-emerald-300 font-mono overflow-x-auto">
                  <code>DATABASE_URL=&quot;{poolMetrics.recommendedUrl}&quot;</code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRISMA SCHEMA & CRUD GENERATOR */}
      {activeTab === "schema-studio" && (
        <div className="mt-8 space-y-6 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {Object.entries(PRESETS).map(([key, item]) => (
                <button
                  key={key}
                  onClick={() => handlePresetChange(key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
                    selectedPresetKey === key
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Field Toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {customFields.map((field) => (
              <button
                key={field.id}
                type="button"
                disabled={field.locked}
                onClick={() => toggleField(field.id)}
                className={`p-2.5 rounded-lg border text-left text-xs transition flex items-center justify-between ${
                  field.enabled
                    ? "bg-indigo-950/40 border-indigo-500/50 text-white"
                    : "bg-slate-900/50 border-slate-800 text-slate-500"
                } ${field.locked ? "opacity-75 cursor-not-allowed" : "cursor-pointer hover:border-indigo-400"}`}
              >
                <span className="font-mono truncate">{field.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 ml-1">
                  {field.prismaType}
                </span>
              </button>
            ))}
          </div>

          {/* Code Output Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* prisma/schema.prisma */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 font-mono">
                  prisma/schema.prisma
                </span>
                <button
                  onClick={() => copyText(generatedSchema, setCopiedSchema)}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white transition"
                >
                  {copiedSchema ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSchema ? "Copied" : "Copy Schema"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-sky-300 font-mono overflow-x-auto h-72 leading-relaxed">
                <code>{generatedSchema}</code>
              </pre>
            </div>

            {/* Next.js Server Action */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 font-mono">
                  src/app/actions/{camelModel}.ts
                </span>
                <button
                  onClick={() => copyText(generatedAction, setCopiedAction)}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white transition"
                >
                  {copiedAction ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedAction ? "Copied" : "Copy Action"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-emerald-300 font-mono overflow-x-auto h-72 leading-relaxed">
                <code>{generatedAction}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRODUCTION AUDIT CHECKLIST */}
      {activeTab === "readiness-audit" && (
        <div className="mt-8 space-y-6 relative z-10">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">
                Deployment Readiness Scorecard
              </h3>
              <p className="text-xs text-slate-400">
                Verify these architectural safeguards before running <code>npx prisma migrate deploy</code> in production.
              </p>
            </div>
            <div className="flex items-center space-x-3">
              <div className="text-3xl font-mono font-extrabold text-white">
                {auditScore}%
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  auditScore >= 85
                    ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
                    : auditScore >= 55
                    ? "bg-amber-950/60 border-amber-500/40 text-amber-300"
                    : "bg-red-950/60 border-red-500/40 text-red-300"
                }`}
              >
                {auditScore >= 85 ? "Production Ready" : auditScore >= 55 ? "Needs Hardening" : "At Risk"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {AUDIT_CHECKS.map((item) => {
              const checked = !!checkedAudit[item.id];
              return (
                <div
                  key={item.id}
                  onClick={() =>
                    setCheckedAudit((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className={`p-4 rounded-xl border cursor-pointer transition flex items-start space-x-3 select-none ${
                    checked
                      ? "bg-emerald-950/25 border-emerald-500/50"
                      : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="mt-0.5 flex-shrink-0">
                    {checked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <div className="w-5 h-5 rounded-full border border-slate-600 bg-slate-800" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {item.title}
                      </span>
                      {item.critical && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                          CRITICAL
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
