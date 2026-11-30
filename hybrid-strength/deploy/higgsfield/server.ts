// HYBRID STRENGTH – WOMEN — one Worker:
//   /api/*                → app backend (login, data, private photos) in src/hs/hsApi.ts
//   /robots.txt, sitemap  → TanStack server routes
//   everything else       → the app (single-page React build in public/, shell below)
// Static files (public/ → dist/client) are served by the platform before this runs.
import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { applySecurityHeaders } from "./lib/security-headers.server";
import { bindings } from "./lib/bindings.server";
import { handleApi, type HsEnv } from "./hs/hsApi";
import spaHtml from "./hs/spa-index.html?raw";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

const TANSTACK_PATHS = new Set(["/robots.txt", "/sitemap.xml"]);

async function route(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    return Response.redirect(url.origin + url.pathname.replace(/\/+$/, "") + url.search, 301);
  }
  const api = await handleApi(request, bindings() as unknown as HsEnv);
  if (api) return api;
  if (TANSTACK_PATHS.has(url.pathname)) {
    const handler = await getServerEntry();
    return normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx));
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  // A missing static file must not turn into the app shell.
  if (/\.(js|css|png|jpe?g|svg|webp|ico|json|webmanifest|map|txt|woff2?)$/i.test(url.pathname)) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(spaHtml, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      return applySecurityHeaders(await route(request, env, ctx));
    } catch (error) {
      console.error(error);
      return applySecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
