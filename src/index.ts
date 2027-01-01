import { handleApi } from "./api";
import { handleMcp } from "./mcp";
import { Env, HubError, json } from "./util";

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function secure(response: Response): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) return secure(await handleMcp(request, env, url));
      if (url.pathname.startsWith("/api/")) return secure(await handleApi(request, env, url));
      return secure(await env.ASSETS.fetch(request));
    } catch (err) {
      if (err instanceof HubError) return secure(json({ error: err.message }, err.status));
      console.error("unhandled", err);
      return secure(json({ error: "Something went wrong on the hub's side." }, 500));
    }
  },
} satisfies ExportedHandler<Env>;
