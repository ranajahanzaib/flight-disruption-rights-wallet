import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const data = JSON.parse(
  readFileSync(resolve(root, "data/airports/airports.json"), "utf8"),
);
const quote = (v) => "'" + String(v ?? "").replaceAll("'", "''") + "'";
const rows = data.airports.map(
  (a) =>
    "(" +
    [a.iata, a.icao, a.name, a.city, a.country]
      .map(quote)
      .concat([a.lat, a.lon, quote(data.source), quote(data.retrievedAt)])
      .join(",") +
    ")",
);
let sql = "";
for (let i = 0; i < rows.length; i += 100)
  sql +=
    "INSERT OR REPLACE INTO airports (iata,icao,name,city,country,latitude,longitude,source,retrieved_at) VALUES " +
    rows.slice(i, i + 100).join(",") +
    ";\n";
const dir = resolve(root, "apps/api/.wrangler/seed");
mkdirSync(dir, { recursive: true });
const file = resolve(dir, "airports.sql");
writeFileSync(file, sql);
const result = spawnSync(
  "pnpm",
  [
    "exec",
    "wrangler",
    "d1",
    "execute",
    "rights-wallet",
    "--local",
    "--file",
    file,
  ],
  { cwd: resolve(root, "apps/api"), stdio: "inherit", env: process.env },
);
process.exit(result.status ?? 1);
