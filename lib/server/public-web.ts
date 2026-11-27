import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { setTimeout as delay } from "node:timers/promises";
import type { IncomingMessage } from "node:http";
import ipaddr from "ipaddr.js";
import robotsParser from "robots-parser";
import { XMLParser } from "fast-xml-parser";
import { AppError } from "../errors";

const agent = "RAGStudioIndexer";
const userAgent = agent + "/1.0";
const webBytes = 2 * 1024 * 1024;
export function isPublicAddress(raw: string) {
  try {
    const address = ipaddr.process(raw);
    if (address.range() !== "unicast") return false;
    if (address.kind() === "ipv6")
      return (address as ipaddr.IPv6).match(ipaddr.IPv6.parse("2000::"), 3);
    return true;
  } catch {
    return false;
  }
}
export function webTarget(input: string, scope?: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new AppError("url_blocked");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    input.length > 2048 ||
    (scope && url.origin !== scope)
  )
    throw new AppError("url_blocked");
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (
    ipaddr.isValid(host)
      ? !isPublicAddress(host)
      : !host.includes(".") ||
        /(^|\.)(localhost|local|internal|home|test|invalid|example|onion)$/i.test(
          host,
        )
  )
    throw new AppError("url_blocked");
  url.hash = "";
  return url;
}
async function resolve(host: string, signal: AbortSignal) {
  const raw = host.replace(/^\[|\]$/g, "");
  const addresses = ipaddr.isValid(raw)
    ? [{ address: raw, family: ipaddr.parse(raw).kind() === "ipv6" ? 6 : 4 }]
    : await Promise.race([
        lookup(raw, { all: true }),
        delay(5000, undefined, { signal }).then(() => {
          throw new AppError("fetch_failed");
        }),
      ]);
  signal.throwIfAborted();
  if (
    !addresses.length ||
    addresses.some((entry) => !isPublicAddress(entry.address))
  )
    throw new AppError("url_blocked");
  return addresses[0];
}
function connect(
  url: URL,
  pinned: { address: string; family: number },
  signal: AbortSignal,
) {
  return new Promise<IncomingMessage>((accept, reject) => {
    const requester = url.protocol === "https:" ? https : http;
    const options: http.RequestOptions & { autoSelectFamily: boolean } = {
      agent: false,
      signal,
      autoSelectFamily: false,
      family: pinned.family,
      lookup: (_hostname, _options, callback) =>
        callback(null, pinned.address, pinned.family),
      headers: {
        "User-Agent": userAgent,
        "Accept-Encoding": "identity",
        Accept:
          "text/html,application/xhtml+xml,application/xml,text/xml,text/plain;q=0.8",
      },
    };
    const request = requester.get(url, options, accept);
    request.on("error", reject);
  });
}
async function download(
  input: string,
  scope: string | undefined,
  parent: AbortSignal,
  limit: number,
  check?: (url: URL) => Promise<void>,
) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(15_000)]);
  let url = webTarget(input, scope);
  try {
    for (let redirects = 0; redirects <= 4; redirects++) {
      if (check) await check(url);
      const pinned = await resolve(url.hostname, signal);
      const response = await connect(url, pinned, signal);
      const status = response.statusCode ?? 500;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        if (!response.headers.location || redirects === 4)
          throw new AppError("fetch_failed");
        url = webTarget(new URL(response.headers.location, url).href, scope);
        continue;
      }
      if (status === 404 || status === 410) {
        response.destroy();
        return { status, url, type: "", text: "" };
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        throw new AppError("fetch_failed");
      }
      if (
        (response.headers["content-encoding"] &&
          response.headers["content-encoding"] !== "identity") ||
        Number(response.headers["content-length"]) > limit
      ) {
        response.destroy();
        throw new AppError("size_limit");
      }
      const body: Buffer[] = [];
      let bytes = 0;
      for await (const part of response) {
        const chunk = Buffer.from(part);
        bytes += chunk.length;
        if (bytes > limit) {
          response.destroy();
          throw new AppError("size_limit");
        }
        body.push(chunk);
      }
      return {
        status,
        url,
        type: (response.headers["content-type"] ?? "")
          .toLowerCase()
          .split(";")[0],
        text: Buffer.concat(body).toString("utf8"),
      };
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(parent.aborted ? "aborted" : "fetch_failed");
  }
  throw new AppError("fetch_failed");
}
function robotsCheck(scope: string, signal: AbortSignal) {
  let rules: Promise<ReturnType<typeof robotsParser>> | undefined;
  return async (url: URL) => {
    rules ??= download(scope + "/robots.txt", scope, signal, 512_000).then(
      (result) => robotsParser(result.url.href, result.text),
    );
    if ((await rules).isAllowed(url.href, agent) === false)
      throw new AppError("robots_blocked");
  };
}
export async function getPage(input: string, signal: AbortSignal) {
  const target = webTarget(input);
  const result = await download(
    target.href,
    target.origin,
    signal,
    webBytes,
    robotsCheck(target.origin, signal),
  );
  if (result.status !== 200) throw new AppError("fetch_failed");
  if (!["text/html", "application/xhtml+xml"].includes(result.type))
    throw new AppError("unsupported_content");
  return result;
}
export async function getSitemap(input: string, signal: AbortSignal) {
  const target = webTarget(input);
  const check = robotsCheck(target.origin, signal);
  const parser = new XMLParser({
    ignoreAttributes: true,
    processEntities: false,
    parseTagValue: false,
    removeNSPrefix: true,
  });
  const seen = new Set<string>();
  const pages = new Set<string>();
  async function visit(url: string, depth: number) {
    if (depth > 1 || seen.has(url) || seen.size >= 6 || pages.size >= 50)
      return;
    seen.add(url);
    const response = await download(url, target.origin, signal, 768_000, check);
    if (
      response.status !== 200 ||
      ![
        "application/xml",
        "text/xml",
        "application/xhtml+xml",
        "application/octet-stream",
      ].includes(response.type) ||
      /<!DOCTYPE|<!ENTITY/i.test(response.text)
    )
      throw new AppError("unsupported_content");
    let parsed: {
      urlset?: { url?: { loc?: string }[] };
      sitemapindex?: { sitemap?: { loc?: string }[] };
    };
    try {
      parsed = parser.parse(response.text);
    } catch {
      throw new AppError("unsupported_content");
    }
    function allowed(value: unknown) {
      if (typeof value !== "string") return null;
      try {
        return webTarget(value, target.origin).href;
      } catch {
        return null;
      }
    }
    const list = parsed.urlset?.url;
    for (const page of (Array.isArray(list) ? list : list ? [list] : []).slice(
      0,
      200,
    )) {
      const location = allowed(page.loc);
      if (location) {
        try {
          await check(new URL(location));
          pages.add(location);
        } catch (error) {
          if (!(error instanceof AppError) || error.code !== "robots_blocked")
            throw error;
        }
      }
      if (pages.size >= 50) return;
    }
    const children = parsed.sitemapindex?.sitemap;
    for (const child of (Array.isArray(children)
      ? children
      : children
        ? [children]
        : []
    ).slice(0, 5)) {
      const location = allowed(child.loc);
      if (location) await visit(location, depth + 1);
    }
  }
  await visit(target.href, 0);
  if (!pages.size) throw new AppError("empty_content");
  return [...pages];
}
