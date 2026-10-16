// Fails the build if a server-only module reached the mobile bundle, or if the expected shared
// sources are missing (so an empty scan cannot pass). Pure functions; scripts/build.mjs runs them.
"use strict";

const DENY = [
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?drizzle-orm\//, "drizzle-orm"],
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?postgres\//, "postgres"],
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?pg\//, "pg"],
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?server-only\//, "server-only"],
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?@supabase\/ssr\//, "@supabase/ssr"],
  [/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?next\//, "next"],
  [/node_modules\/@smartpantry\/(?:database|api)\//, "@smartpantry/database or @smartpantry/api"],
  [/(?:^|\/)packages\/(?:database|api)\//, "packages/database or packages/api"],
  [/(?:^|\/)node:/, "node: module"],
];

const REQUIRE = [
  /(?:^|\/)packages\/domain\/src\/index\.ts$/,
  /(?:^|\/)packages\/domain\/src\/format\.ts$/,
];

/** @param {{ sources?: string[] }} map a source map */
function checkSourceMap(map, label) {
  const problems = [];
  const sources = Array.isArray(map.sources) ? map.sources : [];
  if (sources.length === 0) problems.push(`${label}: the source map lists no modules`);
  for (const source of sources) {
    for (const [pattern, name] of DENY) {
      if (pattern.test(source))
        problems.push(`${label}: server-only module in the bundle (${name}): ${source}`);
    }
  }
  for (const pattern of REQUIRE) {
    if (!sources.some((s) => pattern.test(s))) {
      problems.push(`${label}: expected shared source missing (${pattern})`);
    }
  }
  return problems;
}

module.exports = { checkSourceMap, DENY };
