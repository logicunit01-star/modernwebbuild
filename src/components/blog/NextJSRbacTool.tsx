"use client";

import React, { useState, useMemo } from "react";
import {
  Shield,
  Lock,
  CheckCircle2,
  XCircle,
  KeyRound,
  Code2,
  Copy,
  Check,
  AlertTriangle,
  Users,
  Activity,
} from "lucide-react";

type RoleName = "ADMIN" | "MANAGER" | "USER";
type PermissionKey =
  | "dashboard:view"
  | "reports:view"
  | "products:manage"
  | "users:manage"
  | "settings:manage"
  | "profile:view";

type ActiveTab = "simulator" | "codegen" | "audit";

const PERMISSIONS: { key: PermissionKey; label: string; sensitivity: "low" | "medium" | "high" }[] = [
  { key: "dashboard:view", label: "View Dashboard", sensitivity: "low" },
  { key: "profile:view", label: "View Own Profile", sensitivity: "low" },
  { key: "reports:view", label: "View Analytics Reports", sensitivity: "medium" },
  { key: "products:manage", label: "Manage Products (Create/Edit)", sensitivity: "medium" },
  { key: "users:manage", label: "Manage Users & Roles", sensitivity: "high" },
  { key: "settings:manage", label: "Modify App Settings", sensitivity: "high" },
];

const INITIAL_MATRIX: Record<RoleName, Record<PermissionKey, boolean>> = {
  ADMIN: {
    "dashboard:view": true,
    "profile:view": true,
    "reports:view": true,
    "products:manage": true,
    "users:manage": true,
    "settings:manage": true,
  },
  MANAGER: {
    "dashboard:view": true,
    "profile:view": true,
    "reports:view": true,
    "products:manage": true,
    "users:manage": false,
    "settings:manage": false,
  },
  USER: {
    "dashboard:view": true,
    "profile:view": true,
    "reports:view": false,
    "products:manage": false,
    "users:manage": false,
    "settings:manage": false,
  },
};

const TARGET_ACTIONS: {
  id: string;
  label: string;
  surface: string;
  requiredPerm: PermissionKey;
  requiresOwnership?: boolean;
}[] = [
  {
    id: "admin_page",
    label: "Visit /dashboard/admin (Admin Page)",
    surface: "Server Component",
    requiredPerm: "users:manage",
  },
  {
    id: "create_product",
    label: "Call createProduct() (Create Item)",
    surface: "Server Action",
    requiredPerm: "products:manage",
  },
  {
    id: "reports_page",
    label: "Visit /dashboard/reports (Reports)",
    surface: "Server Component",
    requiredPerm: "reports:view",
  },
  {
    id: "api_users",
    label: "GET /api/admin/users (List Users)",
    surface: "Route Handler",
    requiredPerm: "users:manage",
  },
  {
    id: "own_project",
    label: "GET /api/projects/[id] (Record Access)",
    surface: "Prisma Scoped Query",
    requiredPerm: "dashboard:view",
    requiresOwnership: true,
  },
];

const RBAC_AUDIT_ITEMS = [
  {
    id: "server_enforce",
    title: "Enforce permissions on server (never rely on hiding UI buttons)",
    desc: "Guard Server Pages, Server Actions, and Route Handlers independently.",
    weight: 20,
    critical: true,
  },
  {
    id: "trusted_session",
    title: "Read user role from trusted server session or PostgreSQL",
    desc: "Never accept a browser-supplied role or userId JSON field.",
    weight: 20,
    critical: true,
  },
  {
    id: "least_privilege",
    title: "Assign least-privileged default role (@default(USER))",
    desc: "New signups never receive elevated privileges automatically.",
    weight: 15,
    critical: true,
  },
  {
    id: "record_ownership",
    title: "Scope Prisma queries by ownerId or organization/tenantId",
    desc: "Prevent BOLA/IDOR by filtering database records inside where clauses.",
    weight: 15,
    critical: true,
  },
  {
    id: "central_policy",
    title: "Centralize rolePermissions inside lib/auth/permissions.ts",
    desc: "Import 'server-only' and eliminate duplicated role conditionals.",
    weight: 10,
    critical: false,
  },
  {
    id: "http_codes",
    title: "Return accurate 401 vs 403 HTTP codes without stack traces",
    desc: "Distinguish unauthenticated requests (401) from forbidden roles (403).",
    weight: 10,
    critical: false,
  },
  {
    id: "role_revocation",
    title: "Revalidate / query fresh DB roles after user demotion",
    desc: "Ensure stale JWTs cannot retain revoked ADMIN permissions.",
    weight: 10,
    critical: false,
  },
];

export function NextJSRbacTool() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("simulator");
  const [matrix, setMatrix] = useState<Record<RoleName, Record<PermissionKey, boolean>>>(INITIAL_MATRIX);

  // Simulator controls
  const [simAuthenticated, setSimAuthenticated] = useState<boolean>(true);
  const [simRole, setSimRole] = useState<RoleName>("MANAGER");
  const [simTargetId, setSimTargetId] = useState<string>("create_product");
  const [simIsOwner, setSimIsOwner] = useState<boolean>(false);

  // Codegen & Audit state
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [checkedAudit, setCheckedAudit] = useState<Record<string, boolean>>({
    server_enforce: true,
    trusted_session: true,
    least_privilege: true,
  });

  const togglePermission = (role: RoleName, perm: PermissionKey) => {
    setMatrix((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [perm]: !prev[role][perm],
      },
    }));
  };

  // Evaluate simulated request
  const simResult = useMemo(() => {
    const target = TARGET_ACTIONS.find((t) => t.id === simTargetId) ?? TARGET_ACTIONS[0];
    if (!simAuthenticated) {
      return {
        status: 401,
        allowed: false,
        title: "401 UNAUTHORIZED — Authentication Required",
        reason: "requireUser() rejected the request because no valid server-side session was found. Redirect to /login or return 401 JSON.",
        target,
      };
    }

    const hasRolePerm = matrix[simRole][target.requiredPerm];
    if (!hasRolePerm) {
      return {
        status: 403,
        allowed: false,
        title: `403 FORBIDDEN — Missing "${target.requiredPerm}" Permission`,
        reason: `User is authenticated as ${simRole}, so AuthN passed—but can("${simRole}", "${target.requiredPerm}") returned false inside requirePermission().`,
        target,
      };
    }

    if (target.requiresOwnership && !simIsOwner && simRole !== "ADMIN") {
      return {
        status: 403,
        allowed: false,
        title: "403 / 404 DENIED — Object-Level Ownership Failed (BOLA Prevention)",
        reason: `Even with "${target.requiredPerm}", prisma.project.findFirst({ where: { id, ownerId: user.id } }) returned null because this user does not own the target record.`,
        target,
      };
    }

    return {
      status: 200,
      allowed: true,
      title: `200 ALLOWED — Access Granted (${target.surface})`,
      reason: `Session verified, can("${simRole}", "${target.requiredPerm}") passed${
        target.requiresOwnership ? " and record ownership matched" : ""
      }. Protected operation executed cleanly on the server.`,
      target,
    };
  }, [simAuthenticated, simRole, simTargetId, simIsOwner, matrix]);

  // Least Privilege Posture Metric
  const privilegeMetrics = useMemo(() => {
    const userHighRisk = matrix.USER["users:manage"] || matrix.USER["settings:manage"] || matrix.USER["products:manage"];
    const managerAdminRisk = matrix.MANAGER["users:manage"] || matrix.MANAGER["settings:manage"];
    let warnings = 0;
    if (userHighRisk) warnings += 1;
    if (managerAdminRisk) warnings += 1;
    if (!matrix.ADMIN["users:manage"]) warnings += 1;

    return {
      userHighRisk,
      managerAdminRisk,
      status: warnings === 0 ? "Least-Privilege Healthy" : `${warnings} Policy Risk(s) Detected`,
    };
  }, [matrix]);

  // Dynamic TypeScript Code Generation
  const generatedPermissionsCode = useMemo(() => {
    const formatPerms = (role: RoleName) =>
      PERMISSIONS.filter((p) => matrix[role][p.key])
        .map((p) => `    "${p.key}",`)
        .join("\n");

    return `// lib/auth/permissions.ts
import "server-only";

export type Role = "ADMIN" | "MANAGER" | "USER";

export type Permission =
  | "dashboard:view"
  | "reports:view"
  | "products:manage"
  | "users:manage"
  | "settings:manage"
  | "profile:view";

const rolePermissions: Record<Role, Permission[]> = {
  ADMIN: [
${formatPerms("ADMIN")}
  ],
  MANAGER: [
${formatPerms("MANAGER")}
  ],
  USER: [
${formatPerms("USER")}
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return rolePermissions[role]?.includes(permission) ?? false;
}`;
  }, [matrix]);

  const auditScore = useMemo(() => {
    return RBAC_AUDIT_ITEMS.reduce(
      (total, item) => (checkedAudit[item.id] ? total + item.weight : total),
      0
    );
  }, [checkedAudit]);

  const copyPermissions = () => {
    navigator.clipboard.writeText(generatedPermissionsCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <section
      className="my-12 rounded-2xl border border-slate-800 bg-slate-950 p-6 md:p-8 text-slate-100 shadow-2xl relative overflow-hidden"
      aria-label="Next.js RBAC Permission Matrix & Access Simulator"
    >
      {/* Decorative Glows */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-violet-600/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-emerald-600/10 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800/80 gap-4 relative z-10">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-violet-500/10 text-violet-400 border border-violet-500/20 mb-3">
            <Shield className="w-3.5 h-3.5 text-violet-400" />
            <span>Interactive Authorization Studio • Next.js + Prisma RBAC</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            RBAC Policy Matrix &amp; Access Control Simulator
          </h2>
          <p className="text-slate-400 text-sm mt-1 max-w-2xl">
            Configure role permissions interactively, simulate real-world access checks across Pages, Server Actions, and Prisma queries, and export your centralized <code>permissions.ts</code> module.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 text-xs text-slate-300 bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl self-start md:self-auto">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>100% Client-Side</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800/80 mt-6 text-sm overflow-x-auto relative z-10">
        <button
          onClick={() => setActiveTab("simulator")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "simulator"
              ? "border-violet-500 text-violet-400 bg-violet-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>1. Interactive Matrix &amp; Simulator</span>
        </button>

        <button
          onClick={() => setActiveTab("codegen")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "codegen"
              ? "border-violet-500 text-violet-400 bg-violet-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>2. Export permissions.ts</span>
        </button>

        <button
          onClick={() => setActiveTab("audit")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "audit"
              ? "border-violet-500 text-violet-400 bg-violet-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>3. Production RBAC Audit ({auditScore}%)</span>
        </button>
      </div>

      {/* TAB 1: MATRIX + SIMULATOR */}
      {activeTab === "simulator" && (
        <div className="mt-8 space-y-8 relative z-10">
          {/* Interactive Permission Matrix */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                <Users className="w-4 h-4 text-violet-400" />
                <span>Step 1: Click Cells to Customize Role Permissions</span>
              </h3>
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                  privilegeMetrics.status === "Least-Privilege Healthy"
                    ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-300"
                    : "bg-amber-950/50 border-amber-500/40 text-amber-300"
                }`}
              >
                {privilegeMetrics.status}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
              <table className="min-w-full text-xs text-left">
                <thead className="bg-slate-900 text-slate-300 border-b border-slate-800">
                  <tr>
                    <th className="p-3.5 font-semibold">Permission Key</th>
                    <th className="p-3.5 text-center font-bold text-emerald-400">ADMIN</th>
                    <th className="p-3.5 text-center font-bold text-sky-400">MANAGER</th>
                    <th className="p-3.5 text-center font-bold text-violet-400">USER</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {PERMISSIONS.map((perm) => (
                    <tr key={perm.key} className="hover:bg-slate-800/30 transition">
                      <td className="p-3.5">
                        <div className="font-mono font-semibold text-white">{perm.key}</div>
                        <div className="text-[11px] text-slate-400">{perm.label}</div>
                      </td>
                      {(["ADMIN", "MANAGER", "USER"] as RoleName[]).map((role) => {
                        const allowed = matrix[role][perm.key];
                        return (
                          <td key={role} className="p-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => togglePermission(role, perm.key)}
                              className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg font-semibold border transition cursor-pointer ${
                                allowed
                                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
                                  : "bg-slate-950 border-slate-700 text-slate-500 hover:border-slate-500"
                              }`}
                            >
                              {allowed ? "Allow" : "Deny"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(privilegeMetrics.userHighRisk || privilegeMetrics.managerAdminRisk) && (
              <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Least-Privilege Alert:</strong> Standard <code>USER</code> or <code>MANAGER</code> roles currently hold elevated administrative privileges (such as <code>users:manage</code> or <code>settings:manage</code>). Review to prevent privilege escalation.
                </span>
              </div>
            )}
          </div>

          {/* Live Access Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 rounded-xl border border-slate-800 bg-slate-900/80">
            <div className="lg:col-span-6 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-2">
                <Lock className="w-4 h-4 text-sky-400" />
                <span>Step 2: Simulate Server Request</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1.5">
                    Session Status
                  </label>
                  <button
                    type="button"
                    onClick={() => setSimAuthenticated(!simAuthenticated)}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-semibold border transition text-left ${
                      simAuthenticated
                        ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
                        : "bg-red-950/40 border-red-500/40 text-red-300"
                    }`}
                  >
                    {simAuthenticated ? "Logged In (Valid Session)" : "Logged Out (No Cookie)"}
                  </button>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-400 block mb-1.5">
                    Trusted DB User Role
                  </label>
                  <select
                    value={simRole}
                    disabled={!simAuthenticated}
                    onChange={(e) => setSimRole(e.target.value as RoleName)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white disabled:opacity-50"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="MANAGER">MANAGER</option>
                    <option value="USER">USER</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1.5">
                  Target Next.js Resource / Entry Point
                </label>
                <select
                  value={simTargetId}
                  onChange={(e) => setSimTargetId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {TARGET_ACTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} [{t.surface}]
                    </option>
                  ))}
                </select>
              </div>

              {simTargetId === "own_project" && (
                <label className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer text-xs select-none">
                  <span className="text-slate-300">
                    Does <code>user.id</code> match <code>project.ownerId</code>?
                  </span>
                  <input
                    type="checkbox"
                    checked={simIsOwner}
                    onChange={(e) => setSimIsOwner(e.target.checked)}
                    className="w-4 h-4 accent-violet-500"
                  />
                </label>
              )}
            </div>

            {/* Simulator Result Card */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div
                className={`p-5 rounded-xl border space-y-3 ${
                  simResult.allowed
                    ? "bg-emerald-950/30 border-emerald-500/50"
                    : "bg-red-950/30 border-red-500/50"
                }`}
              >
                <div className="flex items-center space-x-2">
                  {simResult.allowed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                  )}
                  <span
                    className={`font-bold text-sm ${
                      simResult.allowed ? "text-emerald-300" : "text-red-300"
                    }`}
                  >
                    {simResult.title}
                  </span>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">{simResult.reason}</p>

                <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>Required: {simResult.target.requiredPerm}</span>
                  <span>Surface: {simResult.target.surface}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CODE GENERATOR */}
      {activeTab === "codegen" && (
        <div className="mt-8 space-y-4 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">
                Generated <code>lib/auth/permissions.ts</code>
              </h3>
              <p className="text-xs text-slate-400">
                Reflects your live role-permission matrix from Tab 1, protected with Next.js <code>&quot;server-only&quot;</code>.
              </p>
            </div>
            <button
              onClick={copyPermissions}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition self-start sm:self-auto"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? "Copied TypeScript!" : "Copy permissions.ts"}</span>
            </button>
          </div>

          <pre className="p-5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-sky-300 font-mono overflow-x-auto leading-relaxed max-h-[420px]">
            <code>{generatedPermissionsCode}</code>
          </pre>
        </div>
      )}

      {/* TAB 3: PRODUCTION AUDIT */}
      {activeTab === "audit" && (
        <div className="mt-8 space-y-6 relative z-10">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">
                Production RBAC Security Readiness
              </h3>
              <p className="text-xs text-slate-400">
                Verify server-side session checks, record ownership filters, and role revocation before deploying.
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <span className="text-3xl font-mono font-extrabold text-white">
                {auditScore}%
              </span>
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
            {RBAC_AUDIT_ITEMS.map((item) => {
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
                      <span className="text-sm font-semibold text-white">{item.title}</span>
                      {item.critical && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                          CRITICAL
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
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
