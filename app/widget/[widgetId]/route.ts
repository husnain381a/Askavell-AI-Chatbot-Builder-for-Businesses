import { appOrigin } from "@/lib/server/env";
import { widgetInfo } from "@/lib/server/widget";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
function escape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ] ?? char,
  );
}
const bubble =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-8.7 8.1 10 10 0 0 1-3.7-.7L4 20l1.1-4a7.6 7.6 0 0 1-1.4-4.5A8.4 8.4 0 0 1 12.4 3a8.4 8.4 0 0 1 8.6 8.5Z"/><path d="M8 11.5h8m-8 3h5"/></svg>';
export async function GET(
  request: Request,
  { params }: { params: Promise<{ widgetId: string }> },
) {
  const { widgetId } = await params;
  const host = new URL(request.url).searchParams.get("origin");
  const widget = host
    ? await widgetInfo(widgetId, "widget_metadata").catch(() => null)
    : null;
  const accepted = host && widget?.origins.includes(host) ? host : null;
  const ancestors = accepted ?? "'none'";
  const csp =
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors " +
    ancestors;
  const header = {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": csp,
    "Cache-Control": "no-store",
    "Referrer-Policy": "same-origin",
    "X-Robots-Tag": "noindex",
  };
  if (!widget || !accepted)
    return new Response(
      '<!doctype html><html lang="en"><title>Support unavailable</title><p>Support chat is unavailable.</p></html>',
      { status: 404, headers: header },
    );
  const { name, greeting, theme, position } = widget.config;
  const info = escape(
    JSON.stringify({
      widgetId,
      origins: [accepted],
      origin: appOrigin(),
      greeting,
      position,
    }),
  );
  return new Response(
    "<!doctype html>" +
      '<html lang="en" data-theme="' +
      escape(theme) +
      '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
      escape(name) +
      '</title><link rel="stylesheet" href="/widget-frame.css"><script src="/widget-frame.js" defer></script></head>' +
      '<body data-widget="' +
      info +
      '"><button class="launcher" id="open" aria-label="Open support chat" aria-expanded="false" aria-controls="chat">' +
      bubble +
      "</button>" +
      '<main id="chat" hidden><header><span class="avatar">' +
      bubble +
      "</span><h1>" +
      escape(name) +
      '</h1><div class="controls"><button type="button" id="reset" aria-label="Reset chat">↻</button><button type="button" id="close" aria-label="Close support chat">×</button></div></header>' +
      '<div id="messages" class="log" role="log" aria-live="polite"><p class="greeting">' +
      escape(greeting) +
      '</p></div><p id="notice" role="status"></p>' +
      '<form id="compose"><label class="visually-hidden" for="message">Ask a question</label><textarea id="message" rows="2" maxlength="4000" required placeholder="Ask a question…"></textarea><button type="submit" id="send" aria-label="Send message">↑</button></form></main></body></html>',
    { headers: header },
  );
}
