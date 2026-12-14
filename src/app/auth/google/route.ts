import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeForScript(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/[\u2028\u2029]/g, "")
    .replace(/</g, "\\u003c");
}

function htmlPage(token: string, nextPath: string) {
  const safeToken = escapeForScript(token);
  const safeNext = escapeForScript(nextPath);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>dimad — Continuing Google sign-in</title>
</head>
<body style="margin:0;background:#060911;color:#e2e8f0;font:14px Inter,system-ui,sans-serif;display:grid;min-height:100vh;place-items:center">
  <p>Finishing Google sign-in…</p>
  <script>
    try {
      sessionStorage.setItem("dimad_google_id_token", '${safeToken}');
      sessionStorage.setItem("dimad_google_next", '${safeNext}');
    } catch (err) {}
    location.replace(${JSON.stringify("/login.html?google=1")});
  </script>
</body>
</html>`;
}

function badRequest(message: string) {
  return new NextResponse(
    `<!DOCTYPE html><html><body style="font:14px sans-serif;padding:2rem">${message} <a href="/login.html">Back to login</a></body></html>`,
    { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

export async function GET() {
  return badRequest("Open Google sign-in from the login page.");
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  let credential = "";
  let state = "";

  try {
    if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      credential = String(form.get("credential") || "");
      state = String(form.get("state") || "");
    } else {
      const body = await request.text();
      const params = new URLSearchParams(body);
      credential = params.get("credential") || "";
      state = params.get("state") || "";
    }
  } catch {
    return badRequest("Google sign-in returned an empty response.");
  }

  if (!credential) return badRequest("Google sign-in did not return a credential.");

  let nextPath = "/login.html";
  try {
    if (state) {
      const parsed = JSON.parse(state);
      if (typeof parsed?.next === "string" && parsed.next.startsWith("/")) nextPath = parsed.next;
    }
  } catch {
    /* ignore bad state */
  }

  return new NextResponse(htmlPage(credential, nextPath), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
