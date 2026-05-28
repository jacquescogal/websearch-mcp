export class UrlValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlValidationError";
  }
}

export function validateCrawlUrl(input: string): { url: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new UrlValidationError("URL is required");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UrlValidationError("URL must be an absolute HTTP or HTTPS URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UrlValidationError("URL must use http or https");
  }

  if (parsed.username || parsed.password) {
    throw new UrlValidationError("URL must not include credentials");
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) {
    throw new UrlValidationError("URL must include a hostname");
  }

  if (isBlockedHostname(hostname)) {
    throw new UrlValidationError("URL hostname is not allowed");
  }

  parsed.hostname = hostname;
  return { url: parsed.toString() };
}

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
}

function isBlockedHostname(hostname: string): boolean {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    return true;
  }

  if (isBlockedIpv4(hostname) || isBlockedIpv6(hostname)) {
    return true;
  }

  if (!isIpv4(hostname) && !hostname.includes(".")) {
    return true;
  }

  return false;
}

function isBlockedIpv4(hostname: string): boolean {
  if (!isIpv4(hostname)) {
    return false;
  }

  const [a = 0, b = 0] = hostname.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => {
      if (!/^\d+$/.test(part)) {
        return false;
      }
      const value = Number(part);
      return value >= 0 && value <= 255 && String(value) === part;
    })
  );
}

function isBlockedIpv6(hostname: string): boolean {
  if (!hostname.includes(":")) {
    return false;
  }

  const compact = hostname.toLowerCase();
  return (
    compact === "::" ||
    compact === "::1" ||
    compact.startsWith("fc") ||
    compact.startsWith("fd") ||
    compact.startsWith("fe80:")
  );
}
