---
title: "File Uploads in Next.js: A Complete Developer Guide"
slug: "file-uploads-nextjs-s3"
description: "Learn how to build secure file uploads in Next.js using TypeScript, validation, Amazon S3, and presigned URLs with practical examples."
publishedAt: "2026-12-03T12:00:00+00:00"
updatedAt: "2026-12-03T12:00:00+00:00"
category: "Web Architecture"
featuredImage: "/images/articles/file-uploads-nextjs-s3/featured.webp"
wordCount: 3650
readingTime: "14 min read"
tags: ["Next.js", "Amazon S3", "File Uploads", "Web Architecture", "Backend Development"]
faqs:
  - question: "How do I upload files in Next.js?"
    answer: "You can upload files using Server Actions, Route Handlers, or direct-to-cloud object storage. For production apps handling images, PDFs, or larger assets, the recommended pattern is to generate a short-lived presigned URL on your Next.js server and upload directly from the browser to Amazon S3."
  - question: "Can Next.js upload images directly to Amazon S3?"
    answer: "Yes. Your Next.js Route Handler authenticates the user, validates the requested file metadata, and signs a temporary S3 PutObjectCommand URL using @aws-sdk/s3-request-presigner. The browser then sends a direct HTTP PUT upload to S3 without ever exposing AWS credentials."
  - question: "Should I use Server Actions or API Routes for file uploads?"
    answer: "Use Server Actions for simple, form-based uploads under Next.js body size limits (1 MB default). Use Route Handlers when you need custom HTTP endpoints, streaming multipart forms, or when issuing presigned URLs for direct-to-cloud uploads."
  - question: "Where should I store uploaded files in a Next.js application?"
    answer: "For production deployments—especially serverless or edge platforms without persistent local disks—store uploaded files in durable object storage such as Amazon S3, Cloudflare R2, or a managed media pipeline, while saving only the file key and metadata in PostgreSQL."
  - question: "How do I limit file size in Next.js?"
    answer: "Check file.size in your React UI for instant user feedback, then enforce strict size limits on the server via Zod schemas, signed S3 ContentLength constraints, and experimental.serverActions.bodySizeLimit in next.config.ts."
  - question: "Are presigned URLs secure?"
    answer: "Presigned URLs grant time-limited permission to perform one specific storage action (such as PUT to a single UUID key). Generate them only after verifying user authentication and authorization, set short expirations (30-120 seconds), and never log them unnecessarily."
  - question: "Can I save uploaded file URLs in PostgreSQL?"
    answer: "Yes. Use Prisma ORM to persist fileName, fileKey, contentType, size, and userId inside PostgreSQL. Storing the storage object key (such as uploads/uuid.webp) rather than a hardcoded full URL makes migrating CDNs or domains effortless later."
  - question: "Can I upload multiple files in Next.js?"
    answer: "Yes. Extend your upload component to iterate over selected files, enforce per-file size and MIME validation, issue separate presigned URLs (or parallel uploads with capped concurrency), and track individual upload progress and errors."
---

<h1 class="wp-block-heading">How to Build File Uploads in Next.js: Server Actions, Validation, and Cloud Storage</h1>

<p class="wp-block-paragraph">A user updates their profile and wants to upload a new avatar. An ecommerce administrator adds product photography. A customer uploads an invoice or verification PDF.</p>

<p class="wp-block-paragraph">These workflows appear effortless from the browser, yet building production-grade file uploads introduces serious architectural and security challenges.</p>

<p class="wp-block-paragraph">Your application must accept files safely, validate payloads before accepting untrusted bytes, prevent oversized denial-of-service uploads, isolate storage keys, and persist database references reliably.</p>

<p class="wp-block-paragraph">In this complete implementation tutorial, you will build a scalable, production-hardened upload pipeline using:</p>

<ul class="wp-block-list">
  <li><strong>Next.js App Router</strong> (Route Handlers &amp; Server Actions)</li>
  <li><strong>TypeScript &amp; React</strong> client upload UI</li>
  <li><strong>Amazon S3</strong> &amp; the AWS SDK v3 for JavaScript</li>
  <li><strong>Presigned URLs</strong> for direct-to-cloud uploads</li>
  <li><strong>Zod validation</strong> &amp; PostgreSQL metadata storage with Prisma ORM</li>
</ul>

<figure class="my-8">
  <img 
    src="/images/articles/file-uploads-nextjs-s3/nextjs-file-upload-s3-cloud-storage.webp" 
    alt="How to build secure file uploads in Next.js using Amazon S3 and presigned URLs" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Modern Next.js file upload architecture: Client dropzone requests a signed upload capability from Next.js, uploads bytes directly to private Amazon S3 storage, and persists object keys in PostgreSQL.
  </figcaption>
</figure>

<h2 class="wp-block-heading" id="what-you-will-build">What You Will Build</h2>

<p class="wp-block-paragraph">By the end of this guide, you will have an end-to-end file upload workflow that:</p>

<ol class="wp-block-list">
  <li>Allows users to select an image in a responsive React client component.</li>
  <li>Requests upload permission and sends metadata to your Next.js server.</li>
  <li>Validates file names, sizes, and MIME types on the server with Zod.</li>
  <li>Generates a temporary, single-use Amazon S3 presigned URL.</li>
  <li>Streams the file directly from the browser to S3 (zero file bytes hit your Next.js server).</li>
  <li>Returns the verified storage key so your backend can save the file record in PostgreSQL.</li>
</ol>

<h2 class="wp-block-heading" id="understand-how-file-uploads-work">1. Understand How File Uploads Work in Next.js</h2>

<p class="wp-block-paragraph">Before writing code, understand the critical difference between routing bytes through your Node/serverless backend versus uploading directly to object storage.</p>

<p class="wp-block-paragraph">A <strong>traditional server upload</strong> forces every megabyte through your Next.js server memory and bandwidth limits. A <strong>direct-to-cloud presigned upload</strong> decouples authorization from data transfer: your server signs a temporary permission URL, and the browser sends the file payload straight to Amazon S3.</p>

<figure class="my-8">
  <img 
    src="/images/articles/file-uploads-nextjs-s3/nextjs-traditional-vs-direct-s3-upload.webp" 
    alt="Comparison of traditional and direct-to-cloud file upload architecture in Next.js" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Traditional server-buffered uploads hit serverless body limits quickly, whereas direct S3 presigned URLs offload 100% of file bandwidth directly to AWS infrastructure.
  </figcaption>
</figure>

<h3 class="wp-block-heading" id="which-upload-approach-should-you-choose">Which Upload Approach Should You Choose?</h3>

<figure class="my-8">
  <img 
    src="/images/articles/file-uploads-nextjs-s3/nextjs-upload-method-comparison.webp" 
    alt="Comparison of Next.js file upload methods for different application requirements" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Upload Method Tradeoffs: Server Actions work well for lightweight forms (&lt;1–2 MB), while Direct S3 Presigned uploads scale to gigabytes without consuming Next.js server memory.
  </figcaption>
</figure>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Approach</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Best For</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Main Architectural Consideration</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-semibold">Server Action</td>
        <td class="p-3">Small form avatars &amp; lightweight attachments</td>
        <td class="p-3">Subject to Next.js 1 MB default request body limit</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">Route Handler</td>
        <td class="p-3">Custom HTTP endpoints &amp; third-party webhooks</td>
        <td class="p-3">Application server handles incoming multipart bytes</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold text-emerald-700">Direct S3 Upload</td>
        <td class="p-3">Larger images, PDFs, videos &amp; production scale</td>
        <td class="p-3">Requires S3 bucket, IAM least-privilege &amp; CORS setup</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">Managed Upload Service</td>
        <td class="p-3">Automated image cropping &amp; hosted dropzones</td>
        <td class="p-3">Vendor pricing &amp; feature lock-in</td>
      </tr>
    </tbody>
  </table>
</figure>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-blue-600 rounded-r-lg text-sm text-slate-700">
  <strong>App Router Architecture:</strong> To design clean boundaries between interactive client upload dropzones and server-only AWS SDK code, review our guide on <a href="/blog/react-server-vs-client-components" class="text-blue-600 font-medium hover:underline">React Server Components vs Client Components in Next.js</a>.
</div>

<h2 class="wp-block-heading" id="step-2-create-nextjs-app">2. Create a Next.js Application</h2>

<p class="wp-block-paragraph">Scaffold a new Next.js App Router project with TypeScript and Tailwind CSS:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npx create-next-app@latest nextjs-file-upload
cd nextjs-file-upload
npm run dev</code></pre>

<p class="wp-block-paragraph">Verify the development server loads cleanly at <code>http://localhost:3000</code>.</p>

<h2 class="wp-block-heading" id="step-3-create-s3-bucket">3. Create and Configure Your Amazon S3 Bucket</h2>

<p class="wp-block-paragraph">Create a private S3 bucket inside the AWS Console (for example, <code>my-nextjs-uploads</code> in <code>us-east-1</code>) and provision an IAM identity with restricted <code>s3:PutObject</code> and <code>s3:GetObject</code> permissions scoped strictly to that bucket.</p>

<h3 class="wp-block-heading" id="configure-bucket-access-and-cors">Configure Private Access &amp; Bucket CORS</h3>

<p class="wp-block-paragraph">Keep <strong>Block All Public Access</strong> enabled by default. Never open an entire bucket to anonymous public writes. Instead, deliver authorized files safely via CloudFront signed URLs or authenticated backend downloads.</p>

<p class="wp-block-paragraph">Because the browser sends a direct <code>PUT</code> upload to S3, configure your S3 bucket CORS policy to permit your application origin:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>[
  {
    "AllowedHeaders": ["Content-Type", "Content-Length"],
    "AllowedMethods": ["PUT"],
    "AllowedOrigins": ["http://localhost:3000"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]</code></pre>

<p class="wp-block-paragraph">In production, replace <code>http://localhost:3000</code> with your live HTTPS domain. Note that CORS restricts browser origins only—it never replaces server-side authentication.</p>

<h2 class="wp-block-heading" id="step-4-and-5-install-packages-and-env">4 &amp; 5. Install AWS SDK Packages &amp; Configure Environment Variables</h2>

<p class="wp-block-paragraph">Install the modular AWS SDK v3 client, the presigned URL generator, and Zod for strict input schema validation:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner zod</code></pre>

<p class="wp-block-paragraph">Add your AWS configuration to <code>.env.local</code> in your project root:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>AWS_REGION="us-east-1"
AWS_S3_BUCKET="my-nextjs-uploads"
AWS_ACCESS_KEY_ID="your-access-key"
AWS_SECRET_ACCESS_KEY="your-secret-key"</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-red-600 rounded-r-lg text-sm text-slate-700">
  <strong>Credential Isolation Warning:</strong> Never prefix AWS credentials with <code>NEXT_PUBLIC_</code>, and confirm <code>.env.local</code> is ignored by Git. For production deployments, prefer short-lived IAM roles over static access keys.
</div>

<h2 class="wp-block-heading" id="step-6-and-7-s3-client-and-presigned-endpoint">6 &amp; 7. Create the S3 Client &amp; Secure Upload URL Endpoint</h2>

<p class="wp-block-paragraph">First, instantiate a reusable S3 client module in <code>lib/s3.ts</code>:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// lib/s3.ts
import { S3Client } from "@aws-sdk/client-s3";

export const s3 = new S3Client({
  region: process.env.AWS_REGION,
});</code></pre>

<figure class="my-8">
  <img 
    src="/images/articles/file-uploads-nextjs-s3/nextjs-s3-presigned-url-workflow.webp" 
    alt="Next.js file upload workflow using S3 presigned URLs" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Presigned URL sequence: The Next.js Route Handler authenticates and validates metadata with Zod, issues a 60-second signed PUT URL, and lets the browser stream directly to S3.
  </figcaption>
</figure>

<p class="wp-block-paragraph">Next, build the Route Handler at <code>app/api/upload/route.ts</code> to validate metadata, map safe file extensions, generate a random UUID object key, and return a short-lived signed URL:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/api/upload/route.ts
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import { z } from "zod";
import { s3 } from "@/lib/s3";

const uploadSchema = z.object({
  fileName: z.string().min(1).max(150),
  contentType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
  ]),
});

export async function POST(request: NextRequest) {
  try {
    // Authenticate and authorize the user before issuing upload URLs:
    // const user = await requireUser();

    const body = await request.json();
    const result = uploadSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: "Invalid upload information" },
        { status: 400 }
      );
    }

    const { contentType } = result.data;
    const bucket = process.env.AWS_S3_BUCKET;

    if (!bucket) {
      return NextResponse.json(
        { error: "Storage is not configured" },
        { status: 500 }
      );
    }

    const extensionMap = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    } as const;

    const extension = extensionMap[contentType];
    const fileKey = `uploads/\${randomUUID()}.\${extension}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: fileKey,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 60 });

    return NextResponse.json({ uploadUrl, fileKey });
  } catch (error) {
    console.error("Upload URL generation failed", error);
    return NextResponse.json(
      { error: "Unable to prepare file upload" },
      { status: 500 }
    );
  }
}</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-emerald-600 rounded-r-lg text-sm text-slate-700">
  <strong>Route Handler Hardening &amp; RBAC:</strong> Always enforce session authentication, rate limiting, and Zod parsing on public API endpoints. Explore <a href="/blog/secure-nextjs-api-routes" class="text-emerald-700 font-semibold hover:underline">Secure API Development in Next.js</a> and restrict which user roles can issue presigned S3 upload URLs in <a href="/blog/role-based-access-control-nextjs" class="text-emerald-700 font-semibold hover:underline">Role-Based Access Control (RBAC) in Next.js</a>.
</div>

<!-- FILE_UPLOAD_TOOL -->

<h2 class="wp-block-heading" id="step-8-and-9-build-file-upload-component">8 &amp; 9. Build and Display the File Upload Client Component</h2>

<p class="wp-block-paragraph">Create a Client Component at <code>app/components/FileUpload.tsx</code> to select an image, request a presigned URL from Next.js, and upload the binary directly to Amazon S3:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/components/FileUpload.tsx
"use client";

import { useState } from "react";

export default function FileUpload() {
  const [file, setFile] = useState&lt;File | null&gt;(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleUpload() {
    if (!file) {
      setMessage("Please select an image.");
      return;
    }

    if (file.size &gt; 5 * 1024 * 1024) {
      setMessage("Maximum file size is 5 MB.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      // Step 1: Request temporary presigned upload URL
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
        }),
      });

      if (!response.ok) {
        throw new Error("Could not prepare upload.");
      }

      const { uploadUrl, fileKey } = await response.json();

      // Step 2: Upload bytes directly to Amazon S3
      const uploadResponse = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error("File upload failed.");
      }

      setMessage(`Upload successful. File key: \${fileKey}`);
      setFile(null);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    &lt;div className="mx-auto max-w-lg space-y-4 rounded-xl border p-6"&gt;
      &lt;h2 className="text-xl font-semibold"&gt;Upload an Image&lt;/h2&gt;
      &lt;input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) =&gt; setFile(event.target.files?.[0] ?? null)}
      /&gt;
      {file &amp;&amp; (
        &lt;p className="text-sm text-gray-600"&gt;Selected: {file.name}&lt;/p&gt;
      )}
      &lt;button
        onClick={handleUpload}
        disabled={!file || loading}
        className="rounded-lg bg-black px-5 py-3 text-white disabled:opacity-50"
      &gt;
        {loading ? "Uploading..." : "Upload File"}
      &lt;/button&gt;
      {message &amp;&amp; (
        &lt;p role="status" className="break-words text-sm"&gt;{message}&lt;/p&gt;
      )}
    &lt;/div&gt;
  );
}</code></pre>

<p class="wp-block-paragraph">Render the component inside <code>app/page.tsx</code> to verify your S3 integration end to end:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/page.tsx
import FileUpload from "@/app/components/FileUpload";

export default function Home() {
  return (
    &lt;main className="min-h-screen p-8"&gt;
      &lt;FileUpload /&gt;
    &lt;/main&gt;
  );
}</code></pre>

<h2 class="wp-block-heading" id="step-10-validate-uploaded-files">10. Validate Uploaded Files Properly</h2>

<p class="wp-block-paragraph">Never rely exclusively on browser attributes like <code>accept</code> or <code>file.type</code>. Attackers can forge <code>Content-Type</code> headers or rename executable scripts to <code>avatar.jpg</code>.</p>

<figure class="my-8">
  <img 
    src="/images/articles/file-uploads-nextjs-s3/nextjs-file-upload-security-validation.webp" 
    alt="File upload security validation checklist for Next.js applications" 
    width="1200" 
    height="675" 
    class="rounded-xl border border-gray-200 shadow-sm w-full h-auto" 
  />
  <figcaption class="text-xs text-gray-500 text-center mt-2">
    Defense-in-depth upload validation: Combine authenticated session checks, strict MIME allowlists, UUID keys, magic-byte signature verification, and private bucket delivery.
  </figcaption>
</figure>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Validation Layer</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Why It Matters</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-semibold">File Size Enforcement</td>
        <td class="p-3">Prevents storage billing spikes and denial-of-service memory exhaustion</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">Extension &amp; MIME Allowlist</td>
        <td class="p-3">Rejects dangerous types like SVG/HTML scripts or executable binaries</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">File Signature (Magic Bytes)</td>
        <td class="p-3">Verifies the true binary header of stored objects rather than client claims</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">User Authorization</td>
        <td class="p-3">Ensures only logged-in users with active rights can request signed URLs</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">UUID Storage Keys</td>
        <td class="p-3">Eliminates path traversal and colliding filenames inside S3</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">Malware Scanning</td>
        <td class="p-3">Detects malicious PDFs or Office macros before other users download files</td>
      </tr>
    </tbody>
  </table>
</figure>

<h2 class="wp-block-heading" id="step-11-save-metadata-in-postgresql">11. Save Uploaded File Metadata in PostgreSQL</h2>

<p class="wp-block-paragraph">Uploading an asset to S3 does not link it to a user or product in your application. Persist the verified object key inside PostgreSQL using Prisma ORM:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// prisma/schema.prisma
model UploadedFile {
  id          Int      @id @default(autoincrement())
  fileName    String
  fileKey     String   @unique
  contentType String
  size        Int
  createdAt   DateTime @default(now())
}</code></pre>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>await prisma.uploadedFile.create({
  data: {
    fileName: verifiedFileName,
    fileKey,
    contentType: verifiedContentType,
    size: verifiedFileSize,
  },
});</code></pre>

<div class="my-6 p-4 bg-slate-50 border-l-4 border-indigo-600 rounded-r-lg text-sm text-slate-700">
  <strong>Database Setup Guide:</strong> Need help configuring PostgreSQL, Prisma 7 adapters, migrations, and connection pooling in Next.js? Follow our tutorial on <a href="/blog/connect-postgresql-nextjs-prisma" class="text-indigo-700 font-semibold hover:underline">Connecting PostgreSQL to Next.js with Prisma ORM</a>.
</div>

<p class="wp-block-paragraph"><strong>Why Store the File Key Instead of Full URLs?</strong> Storing <code>uploads/8a6b4c2e-example.webp</code> allows you to swap CDNs, storage providers, or signed delivery domains anytime without rewriting historical rows in PostgreSQL.</p>

<h2 class="wp-block-heading" id="step-12-server-actions-for-small-uploads">12. When Should You Use Server Actions Instead?</h2>

<p class="wp-block-paragraph">Server Actions are convenient when lightweight files (like profile avatars under 1–2 MB) accompany standard form submissions:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// app/actions.ts
"use server";

export async function uploadFile(formData: FormData) {
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Please select a valid file.");
  }

  if (file.size &gt; 1024 * 1024) {
    throw new Error("File exceeds the allowed size.");
  }

  // Authenticate user, verify file signature bytes, and write to object storage.
}</code></pre>

<p class="wp-block-paragraph">Because Next.js Server Actions cap payloads at <strong>1 MB by default</strong>, adjust <code>bodySizeLimit</code> inside <code>next.config.ts</code> only when justified—or use direct S3 uploads for larger assets:</p>

<pre class="bg-gray-900 text-gray-100 p-4 rounded-xl overflow-x-auto text-sm my-4 font-mono"><code>// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;</code></pre>

<h2 class="wp-block-heading" id="step-13-14-and-15-ux-troubleshooting-and-multipart">13–16. Upload UX, Troubleshooting &amp; Multipart Uploads</h2>

<ul class="wp-block-list">
  <li><strong>Real-Time Progress &amp; Previews:</strong> Use <code>XMLHttpRequest</code> for byte-level upload progress bars and <code>URL.createObjectURL(file)</code> for instant thumbnail previews (remembering to call <code>URL.revokeObjectURL</code> on cleanup).</li>
  <li><strong>S3 Multipart Uploads:</strong> For high-resolution videos or files exceeding 100 MB, split uploads into independent chunks using S3 Multipart Upload APIs so unstable mobile networks can retry failed chunks cleanly.</li>
  <li><strong>Performance &amp; Core Web Vitals:</strong> Serve uploaded images through optimized delivery pipelines and responsive dimensions so user-generated media never hurts LCP or CLS. See <a href="/blog/core-web-vitals-nextjs-optimization" class="text-blue-600 font-medium hover:underline">Core Web Vitals optimization for Next.js</a> and <a href="/blog/integrate-payment-system-in-website" class="text-blue-600 font-medium hover:underline">Integrating payment gateways into websites</a> when building paid digital asset or ecommerce stores.</li>
</ul>

<h3 class="wp-block-heading" id="common-upload-problems">Common File Upload Problems &amp; Fixes</h3>

<figure class="wp-block-table is-style-stripes my-6 overflow-x-auto">
  <table class="has-fixed-layout min-w-full text-sm">
    <thead class="bg-slate-100 text-slate-800">
      <tr>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Problem</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Likely Root Cause</th>
        <th class="has-text-align-left p-3 font-semibold" data-align="left">Resolution</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-slate-200">
      <tr>
        <td class="p-3 font-semibold text-red-700">403 Forbidden</td>
        <td class="p-3">Expired presigned URL or missing IAM PutObject policy</td>
        <td class="p-3">Inspect IAM policy permissions and refresh signed URL</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold text-red-700">CORS Error</td>
        <td class="p-3">S3 bucket policy blocks website origin or PUT method</td>
        <td class="p-3">Add origin, PUT method, and Content-Type to S3 CORS rules</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold text-amber-700">SignatureDoesNotMatch</td>
        <td class="p-3">Client PUT headers differ from signed PutObjectCommand</td>
        <td class="p-3">Ensure exact Content-Type match between client fetch and presigner</td>
      </tr>
      <tr>
        <td class="p-3 font-semibold">413 Payload Too Large</td>
        <td class="p-3">Buffered upload exceeds serverless body limits</td>
        <td class="p-3">Switch to direct-to-S3 presigned URLs or multipart upload</td>
      </tr>
    </tbody>
  </table>
</figure>

<h2 class="wp-block-heading" id="conclusion">Conclusion &amp; Official Documentation</h2>

<p class="wp-block-paragraph">Building secure file uploads in Next.js requires pairing clean frontend UX with strict server-side authorization, Zod metadata parsing, direct-to-cloud S3 presigned URLs, and persistent PostgreSQL object tracking.</p>

<ul class="wp-block-list">
  <li><a href="https://nextjs.org/docs/app/guides/forms" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Next.js Forms and Server Actions</a></li>
  <li><a href="https://nextjs.org/docs/app/getting-started/route-handlers" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Next.js Route Handlers Documentation</a></li>
  <li><a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Amazon S3 Presigned URLs User Guide</a></li>
  <li><a href="https://www.prisma.io/docs/orm" target="_blank" rel="noopener noreferrer" class="text-blue-600 hover:underline">Prisma ORM Documentation</a></li>
</ul>
