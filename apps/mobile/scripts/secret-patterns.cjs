// The named, repeatable secret scan for Task 012 (pattern set recorded in the task file).
// Run: node apps/mobile/scripts/secret-scan.mjs [paths...]   (default: the mobile app and the web bearer files)
"use strict";

const PATTERNS = [
  ["JWT-shaped token", /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/],
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]{8,}/],
  ["Supabase publishable key literal", /sb_publishable_[A-Za-z0-9_-]{8,}/],
  ["service role", /service_role\s*["':=]\s*["'][A-Za-z0-9._-]{20,}/],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["AWS access key", /AKIA[0-9A-Z]{16}/],
  [
    "API key assignment",
    /(api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_\-/+=]{24,}["']/i,
  ],
  ["Google OAuth client secret", /GOCSPX-[A-Za-z0-9_-]{10,}/],
  ["Apple key id or team id literal", /\b(APPLE_(TEAM|KEY)_ID|AuthKey_[A-Z0-9]{10})\b/],
  [
    "real-looking email",
    /[A-Za-z0-9._%+-]+@(?!example\.test\b|privaterelay\.appleid\.com\b|example\.com\b)[A-Za-z0-9.-]+\.(com|org|net|io|dev)\b/,
  ],
];

/** @returns {string[]} one line per finding, never including the matched text itself */
function scanText(file, text) {
  const findings = [];
  text.split("\n").forEach((line, i) => {
    for (const [name, re] of PATTERNS) {
      if (re.test(line)) findings.push(`${file}:${i + 1}: ${name}`);
    }
  });
  return findings;
}

module.exports = { PATTERNS, scanText };
