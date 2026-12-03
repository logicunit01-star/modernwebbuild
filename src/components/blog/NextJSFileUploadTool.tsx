"use client";

import React, { useState, useMemo } from "react";
import {
  UploadCloud,
  Calculator,
  Code2,
  ShieldCheck,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
} from "lucide-react";

type ActiveTab = "calculator" | "policy-generator" | "security-audit";

const MIME_OPTIONS = [
  { mime: "image/jpeg", ext: "jpg", label: "JPEG (.jpg)" },
  { mime: "image/png", ext: "png", label: "PNG (.png)" },
  { mime: "image/webp", ext: "webp", label: "WebP (.webp)" },
  { mime: "application/pdf", ext: "pdf", label: "PDF (.pdf)" },
];

const SECURITY_CHECKS = [
  {
    id: "auth_presign",
    title: "Authenticate session before issuing presigned URLs",
    description: "Verify user identity inside app/api/upload/route.ts before signing S3 PUT requests.",
    weight: 15,
    critical: true,
  },
  {
    id: "uuid_keys",
    title: "Use random UUID object keys instead of client filenames",
    description: "Prevents path traversal attacks and accidental overwrites inside S3 buckets.",
    weight: 15,
    critical: true,
  },
  {
    id: "magic_bytes",
    title: "Verify magic bytes / file signature beyond browser Content-Type",
    description: "Inspect actual binary file headers or scan risky documents before delivery.",
    weight: 15,
    critical: true,
  },
  {
    id: "private_bucket",
    title: "Keep S3 bucket private by default (Block Public Access ON)",
    description: "Serve authorized assets through CloudFront signed URLs or controlled endpoints.",
    weight: 15,
    critical: true,
  },
  {
    id: "strict_cors",
    title: "Restrict S3 CORS AllowedOrigins to production domain",
    description: "Remove localhost origins and allow only required HTTP methods (PUT) and headers.",
    weight: 10,
    critical: false,
  },
  {
    id: "short_expiry",
    title: "Enforce short presigned URL expirations (30-120 seconds)",
    description: "Minimizes exposure window if a temporary upload URL is intercepted.",
    weight: 10,
    critical: false,
  },
  {
    id: "body_limit",
    title: "Enforce server-side max file size limits",
    description: "Cap Next.js bodySizeLimit for Server Actions or enforce signed Content-Length policies.",
    weight: 10,
    critical: false,
  },
  {
    id: "db_verify",
    title: "Verify S3 upload completion before saving PostgreSQL metadata",
    description: "Store fileKey rather than hardcoded URLs in Prisma UploadedFile records.",
    weight: 10,
    critical: false,
  },
];

export function NextJSFileUploadTool() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("calculator");

  // Tab 1: Upload Cost, Limit & Method Calculator
  const [monthlyUploads, setMonthlyUploads] = useState<number>(25000);
  const [avgFileSizeMb, setAvgFileSizeMb] = useState<number>(3.5);
  const [viewsPerFile, setViewsPerFile] = useState<number>(20);
  const [hostingTarget, setHostingTarget] = useState<"vercel" | "cloudflare" | "vps">("vercel");

  // Tab 2: Presigned Policy & CORS Generator
  const [selectedMimes, setSelectedMimes] = useState<string[]>([
    "image/jpeg",
    "image/png",
    "image/webp",
  ]);
  const [maxUploadMb, setMaxUploadMb] = useState<number>(5);
  const [expiresInSec, setExpiresInSec] = useState<number>(60);
  const [allowedOrigin, setAllowedOrigin] = useState<string>("https://modernwebbuild.com");
  const [copiedRoute, setCopiedRoute] = useState<boolean>(false);
  const [copiedCors, setCopiedCors] = useState<boolean>(false);

  // Tab 3: Security Audit Checklist
  const [checkedSecurity, setCheckedSecurity] = useState<Record<string, boolean>>({
    auth_presign: true,
    uuid_keys: true,
    private_bucket: true,
    short_expiry: true,
  });

  // Tab 1 Calculations
  const metrics = useMemo(() => {
    const monthlyStorageAddedGb = (monthlyUploads * avgFileSizeMb) / 1024;
    const totalDownloadsGb = monthlyStorageAddedGb * viewsPerFile;
    // S3 Standard approx $0.023 / GB-month storage; S3 direct egress approx $0.09 / GB vs CloudFront approx $0.085 / GB (with 1 TB free tier)
    const monthlyS3StorageCost = monthlyStorageAddedGb * 0.023;
    const directS3EgressCost = Math.max(0, totalDownloadsGb - 100) * 0.09;
    const cdnCachedEgressCost = Math.max(0, totalDownloadsGb - 1024) * 0.085;

    let serverActionOk = true;
    let bodyLimitNote = "Fits within default 1 MB Server Action limit.";
    if (avgFileSizeMb > 100) {
      serverActionOk = false;
      bodyLimitNote = "Far exceeds serverless request limits. Multipart S3 upload required.";
    } else if (avgFileSizeMb > 4.5 && hostingTarget === "vercel") {
      serverActionOk = false;
      bodyLimitNote = "Exceeds Vercel serverless 4.5 MB payload cap. Direct S3 Presigned PUT required.";
    } else if (avgFileSizeMb > 1) {
      serverActionOk = false;
      bodyLimitNote = "Exceeds default 1 MB Next.js Server Action limit without bodySizeLimit override.";
    }

    let recommendedArch = "Server Action (Small Forms)";
    let archColor = "text-sky-300 bg-sky-950/60 border-sky-500/40";
    if (avgFileSizeMb >= 100) {
      recommendedArch = "S3 Multipart Direct Upload";
      archColor = "text-amber-300 bg-amber-950/60 border-amber-500/40";
    } else if (avgFileSizeMb > 1 || monthlyUploads >= 5000) {
      recommendedArch = "Direct S3 Presigned URL PUT";
      archColor = "text-emerald-300 bg-emerald-950/60 border-emerald-500/40";
    }

    return {
      monthlyStorageAddedGb: monthlyStorageAddedGb.toFixed(1),
      totalDownloadsGb: totalDownloadsGb.toFixed(1),
      monthlyS3StorageCost: monthlyS3StorageCost.toFixed(2),
      directS3EgressCost: directS3EgressCost.toFixed(2),
      cdnCachedEgressCost: cdnCachedEgressCost.toFixed(2),
      serverActionOk,
      bodyLimitNote,
      recommendedArch,
      archColor,
    };
  }, [monthlyUploads, avgFileSizeMb, viewsPerFile, hostingTarget]);

  const toggleMime = (mime: string) => {
    setSelectedMimes((prev) => {
      if (prev.includes(mime)) {
        return prev.length > 1 ? prev.filter((m) => m !== mime) : prev;
      }
      return [...prev, mime];
    });
  };

  // Tab 2 Generated Route Handler & CORS
  const generatedRouteCode = useMemo(() => {
    const mimeList = selectedMimes.map((m) => `    "${m}",`).join("\n");
    const extLines = MIME_OPTIONS.filter((o) => selectedMimes.includes(o.mime))
      .map((o) => `      "${o.mime}": "${o.ext}",`)
      .join("\n");

    return `// app/api/upload/route.ts
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { z } from "zod";
import { s3 } from "@/lib/s3";

const MAX_FILE_BYTES = ${maxUploadMb} * 1024 * 1024;

const uploadSchema = z.object({
  fileName: z.string().min(1).max(150),
  fileSize: z.number().int().positive().max(MAX_FILE_BYTES),
  contentType: z.enum([
${mimeList}
  ]),
});

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user session here before issuing URL
    const body = await request.json();
    const parsed = uploadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid file metadata or size limit exceeded" }, { status: 400 });
    }

    const { contentType, fileSize } = parsed.data;
    const bucket = process.env.AWS_S3_BUCKET!;

    const extensionMap: Record<string, string> = {
${extLines}
    };

    const fileKey = \`uploads/\${randomUUID()}.\${extensionMap[contentType]}\`;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: fileKey,
      ContentType: contentType,
      ContentLength: fileSize,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: ${expiresInSec} });
    return NextResponse.json({ uploadUrl, fileKey });
  } catch (error) {
    console.error("Presigned URL generation failed:", error);
    return NextResponse.json({ error: "Unable to prepare upload" }, { status: 500 });
  }
}`;
  }, [selectedMimes, maxUploadMb, expiresInSec]);

  const generatedCorsJson = useMemo(() => {
    const cleanOrigin = allowedOrigin.trim() || "https://modernwebbuild.com";
    return JSON.stringify(
      [
        {
          AllowedHeaders: ["Content-Type", "Content-Length"],
          AllowedMethods: ["PUT"],
          AllowedOrigins: [cleanOrigin],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3000,
        },
      ],
      null,
      2
    );
  }, [allowedOrigin]);

  const auditScore = useMemo(() => {
    return SECURITY_CHECKS.reduce(
      (sum, check) => (checkedSecurity[check.id] ? sum + check.weight : sum),
      0
    );
  }, [checkedSecurity]);

  const copySnippet = (text: string, setter: (val: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  return (
    <section
      className="my-12 rounded-2xl border border-slate-800 bg-slate-950 p-6 md:p-8 text-slate-100 shadow-2xl relative overflow-hidden"
      aria-label="Next.js File Upload Architect & S3 Cost Calculator"
    >
      {/* Background Glows */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800/80 gap-4 relative z-10">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 mb-3">
            <UploadCloud className="w-3.5 h-3.5 text-amber-400" />
            <span>Interactive Upload Studio • Next.js + AWS S3</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            Next.js File Upload Architect &amp; S3 Cost Calculator
          </h2>
          <p className="text-slate-400 text-sm mt-1 max-w-2xl">
            Determine the optimal Next.js upload pattern for your payload sizes, project monthly AWS S3 storage &amp; CloudFront bandwidth costs, and generate hardened presigned URL code.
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
          onClick={() => setActiveTab("calculator")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "calculator"
              ? "border-amber-500 text-amber-400 bg-amber-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>1. S3 Cost &amp; Architecture Calculator</span>
        </button>

        <button
          onClick={() => setActiveTab("policy-generator")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "policy-generator"
              ? "border-amber-500 text-amber-400 bg-amber-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>2. Presigned URL &amp; CORS Generator</span>
        </button>

        <button
          onClick={() => setActiveTab("security-audit")}
          className={`flex items-center space-x-2 px-4 py-3 font-semibold border-b-2 transition-all whitespace-nowrap ${
            activeTab === "security-audit"
              ? "border-amber-500 text-amber-400 bg-amber-500/5"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>3. Upload Security Audit ({auditScore}%)</span>
        </button>
      </div>

      {/* TAB 1: CALCULATOR */}
      {activeTab === "calculator" && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 relative z-10">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <label className="flex justify-between text-sm font-semibold text-white mb-2">
                <span>Average File Size</span>
                <span className="px-2.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/30 font-mono text-xs">
                  {avgFileSizeMb} MB
                </span>
              </label>
              <input
                type="range"
                min="0.2"
                max="150"
                step="0.2"
                value={avgFileSizeMb}
                onChange={(e) => setAvgFileSizeMb(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-1">
                <span>0.2 MB (Avatar)</span>
                <span>5 MB (Image/PDF)</span>
                <span>150 MB (Video)</span>
              </div>
            </div>

            <div>
              <label className="flex justify-between text-sm font-semibold text-white mb-2">
                <span>Monthly Uploaded Files</span>
                <span className="px-2.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-500/30 font-mono text-xs">
                  {monthlyUploads.toLocaleString()} files/mo
                </span>
              </label>
              <input
                type="range"
                min="500"
                max="200000"
                step="500"
                value={monthlyUploads}
                onChange={(e) => setMonthlyUploads(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-1">
                <span>500</span>
                <span>100,000</span>
                <span>200,000</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Average Views / Downloads per File
                </label>
                <select
                  value={viewsPerFile}
                  onChange={(e) => setViewsPerFile(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value={2}>2x (Private Invoices)</option>
                  <option value={20}>20x (User Avatars / Docs)</option>
                  <option value={150}>150x (Ecommerce Catalog)</option>
                  <option value={500}>500x (High-Traffic Media)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-2">
                  Next.js Hosting Body Cap
                </label>
                <select
                  value={hostingTarget}
                  onChange={(e) =>
                    setHostingTarget(e.target.value as "vercel" | "cloudflare" | "vps")
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="vercel">Vercel Serverless (4.5 MB cap)</option>
                  <option value="cloudflare">Cloudflare Workers / Pages</option>
                  <option value="vps">Dedicated Node Container</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/90 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Recommended Upload Architecture
                </span>
                <span className={`text-xs font-bold px-3 py-1 rounded-full border ${metrics.archColor}`}>
                  {metrics.recommendedArch}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Monthly Storage Added
                  </span>
                  <span className="text-2xl font-mono font-bold text-white">
                    {metrics.monthlyStorageAddedGb}{" "}
                    <span className="text-xs text-slate-400 font-sans">GB/mo</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Monthly Delivery Transfer
                  </span>
                  <span className="text-2xl font-mono font-bold text-amber-300">
                    {metrics.totalDownloadsGb}{" "}
                    <span className="text-xs text-slate-400 font-sans">GB</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Est. S3 Storage Cost
                  </span>
                  <span className="text-2xl font-mono font-bold text-emerald-400">
                    \${metrics.monthlyS3StorageCost}
                    <span className="text-xs text-slate-400 font-sans">/mo</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    CloudFront vs Direct S3 Egress
                  </span>
                  <span className="text-lg font-mono font-bold text-sky-300">
                    \${metrics.cdnCachedEgressCost}{" "}
                    <span className="text-[11px] text-slate-500 line-through">
                      \${metrics.directS3EgressCost}
                    </span>
                  </span>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border text-xs flex items-start space-x-2.5 ${
                  metrics.serverActionOk
                    ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-200"
                    : "bg-amber-950/30 border-amber-500/30 text-amber-200"
                }`}
              >
                {metrics.serverActionOk ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                )}
                <span>
                  <strong>Server Action Feasibility:</strong> {metrics.bodyLimitNote}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRESIGNED URL & CORS GENERATOR */}
      {activeTab === "policy-generator" && (
        <div className="mt-8 space-y-6 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-2">
                Allowed MIME Formats
              </label>
              <div className="grid grid-cols-2 gap-2">
                {MIME_OPTIONS.map((opt) => {
                  const active = selectedMimes.includes(opt.mime);
                  return (
                    <button
                      key={opt.mime}
                      type="button"
                      onClick={() => toggleMime(opt.mime)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition ${
                        active
                          ? "bg-amber-600/20 border-amber-500 text-amber-300"
                          : "bg-slate-900 border-slate-800 text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Max File Size (MB)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxUploadMb}
                  onChange={(e) => setMaxUploadMb(Math.max(1, Number(e.target.value)))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">
                  Presigned URL Expiry (Seconds)
                </label>
                <select
                  value={expiresInSec}
                  onChange={(e) => setExpiresInSec(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value={30}>30 seconds (Strict)</option>
                  <option value={60}>60 seconds (Recommended)</option>
                  <option value={120}>120 seconds (Slow Networks)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                CORS Allowed Origin
              </label>
              <input
                type="text"
                value={allowedOrigin}
                onChange={(e) => setAllowedOrigin(e.target.value)}
                placeholder="https://yourdomain.com"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white mb-2"
              />
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Always lock <code>AllowedOrigins</code> to your production domain and restrict <code>AllowedMethods</code> to <code>PUT</code>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono text-slate-200">
                  app/api/upload/route.ts
                </span>
                <button
                  onClick={() => copySnippet(generatedRouteCode, setCopiedRoute)}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white transition"
                >
                  {copiedRoute ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedRoute ? "Copied" : "Copy Handler"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-sky-300 font-mono overflow-x-auto h-72 leading-relaxed">
                <code>{generatedRouteCode}</code>
              </pre>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono text-slate-200">
                  AWS S3 Bucket CORS Policy (JSON)
                </span>
                <button
                  onClick={() => copySnippet(generatedCorsJson, setCopiedCors)}
                  className="flex items-center space-x-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white transition"
                >
                  {copiedCors ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCors ? "Copied" : "Copy CORS"}</span>
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs text-emerald-300 font-mono overflow-x-auto h-72 leading-relaxed">
                <code>{generatedCorsJson}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SECURITY AUDIT */}
      {activeTab === "security-audit" && (
        <div className="mt-8 space-y-6 relative z-10">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <HardDrive className="w-6 h-6 text-amber-400" />
              <div>
                <h3 className="text-lg font-bold text-white">
                  Upload Security Hardening Scorecard
                </h3>
                <p className="text-xs text-slate-400">
                  Audit authentication, presigned keys, bucket privacy, and MIME signature checks before launch.
                </p>
              </div>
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
                {auditScore >= 85 ? "Production Ready" : auditScore >= 55 ? "Needs Review" : "Vulnerable"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {SECURITY_CHECKS.map((item) => {
              const checked = !!checkedSecurity[item.id];
              return (
                <div
                  key={item.id}
                  onClick={() =>
                    setCheckedSecurity((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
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
