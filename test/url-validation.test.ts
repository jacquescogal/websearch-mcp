import assert from "node:assert/strict";
import { test } from "node:test";

import { UrlValidationError, validateCrawlUrl } from "../src/search/url-validation.js";

test("validateCrawlUrl accepts normalized public HTTP and HTTPS URLs", () => {
  assert.deepEqual(validateCrawlUrl(" https://Example.COM/path?q=1 "), {
    url: "https://example.com/path?q=1"
  });
  assert.deepEqual(validateCrawlUrl("http://example.org"), {
    url: "http://example.org/"
  });
  assert.deepEqual(validateCrawlUrl("https://93.184.216.34/page"), {
    url: "https://93.184.216.34/page"
  });
});

test("validateCrawlUrl rejects non-web, malformed, credentialed, and internal URLs", () => {
  const rejected = [
    "",
    "not a url",
    "ftp://example.com/file",
    "file:///etc/passwd",
    "https://user:pass@example.com",
    "http://localhost:8080",
    "http://service.local/path",
    "http://intranet",
    "http://127.0.0.1",
    "http://10.0.0.7",
    "http://172.16.0.1",
    "http://192.168.1.20",
    "http://169.254.1.1",
    "http://[::1]/",
    "http://[fc00::1]/"
  ];

  for (const value of rejected) {
    assert.throws(() => validateCrawlUrl(value), UrlValidationError, value);
  }
});
