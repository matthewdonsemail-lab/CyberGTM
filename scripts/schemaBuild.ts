// Reads schema.yaml and writes what is generated from it: src/generated/plays.blood and docs/schema.md.
//   bun scripts/schemaBuild.ts           write them
//   bun scripts/schemaBuild.ts --check   fail when either is out of date
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const spec = Bun.YAML.parse(readFileSync(join(root, "schema.yaml"), "utf8")) as {
  version: number;
  enums: Record<string, string[]>;
  tables: Record<string, { columns: Record<string, { type: string; pk?: boolean; autoincrement?: boolean; unique?: boolean; enum?: string; ref?: string; default?: string | number }>; primary_key?: string[]; unique?: string[][] }>;
  indexes?: string[];
  mcp?: { log_tools?: Record<string, { required: string[]; props: Record<string, string> }> };
};

const SQL: Record<string, string> = { text: "TEXT", integer: "INTEGER", real: "REAL", boolean: "INTEGER" };
const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;
const rawOrText = (v: string | number) => {
  const s = String(v);
  return /^-?\d/.test(s) || s.startsWith("'") || s === "NULL" ? s : quote(s);
};

function column(name: string, c: NonNullable<(typeof spec.tables)["x"]["columns"]["x"]>): string {
  const parts = [`  ${name} ${SQL[c.type] ?? "TEXT"}`];
  if (c.pk && c.autoincrement) parts.push("PRIMARY KEY AUTOINCREMENT");
  else if (c.pk) parts.push("PRIMARY KEY");
  if (c.default === undefined) if (!c.pk) parts.push("NOT NULL");
  if (c.unique) parts.push("UNIQUE");
  if (c.enum) parts.push(`CHECK(${name} IN (${spec.enums[c.enum].map(quote).join(", ")}))`);
  if (c.ref) { const [t, col] = c.ref.split("."); parts.push(`REFERENCES ${t}(${col})`); }
  if (c.default !== undefined) parts.push(`DEFAULT ${rawOrText(c.default)}`);
  return parts.join(" ");
}

function createTable(name: string, t: (typeof spec.tables)["x"]): string {
  const lines = Object.entries(t.columns).map(([n, c]) => column(n, c));
  if (t.primary_key) lines.push(`  PRIMARY KEY(${t.primary_key.join(", ")})`);
  for (const u of t.unique ?? []) lines.push(`  UNIQUE(${u.join(", ")})`);
  return `CREATE TABLE ${name}(\n${lines.join(",\n")}\n);`;
}

const ddl = [...Object.entries(spec.tables).map(([n, t]) => createTable(n, t)), ...(spec.indexes ?? [])].map((x) => x.replace(/;\s*$/, "")).join(";\n") + ";";

const blood = `// Written by scripts/schemaBuild.ts from schema.yaml. Do not edit by hand.
namespace cybergtm.generated

/// The plays tables: campaigns, their steps, their searches, runs, the queue, the step log, sequences.
pub const PLAYS_DDL: str = """
${ddl}
"""
`;

const md = [
  "# The schema",
  "",
  "Written by `bun run schema:build` from `schema.yaml`. Do not edit by hand.",
  "",
  ...Object.entries(spec.tables).flatMap(([name, t]) => [
    `## ${name}`,
    "",
    "| column | type | notes |",
    "| --- | --- | --- |",
    ...Object.entries(t.columns).map(([n, c]) => `| ${n} | ${c.type} | ${[c.pk && "primary key", c.enum && `one of ${spec.enums[c.enum].join(", ")}`, c.ref && `ref ${c.ref}`, c.default !== undefined && `default ${c.default}`].filter(Boolean).join("; ")} |`),
    ...(t.primary_key ? ["", `Primary key: ${t.primary_key.join(", ")}`] : []),
    "",
  ]),
  "## Enums",
  "",
  ...Object.entries(spec.enums).map(([n, v]) => `- **${n}**: ${v.join(", ")}`),
  "",
].join("\n");

const snake = (n: string) => n.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()).toUpperCase();
const logTools = Object.keys(spec.mcp?.log_tools ?? {});
const toolsBlood = `// Written by scripts/schemaBuild.ts from schema.yaml. Do not edit by hand.
namespace cybergtm.generated

// The log MCP tools CyberGTM calls, one constant each.
` + logTools.map((n) => `pub const TOOL_${snake(n)}: str = ${JSON.stringify(n)}`).join("\n") + "\n";
const out: [string, string][] = [
  [join(root, "src/generated/log_tools.blood"), toolsBlood],
  [join(root, "src/generated/plays.blood"), blood],
  [join(root, "docs/schema.md"), md],
];

if (process.argv.includes("--check")) {
  let ok = true;
  for (const [file, want] of out) {
    const have = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (have !== want) {
      console.error(`out of date: ${file} — run bun run schema:build`);
      ok = false;
    }
  }
  if (!ok) process.exit(1);
  console.log("schema: in step with schema.yaml");
} else {
  mkdirSync(join(root, "docs"), { recursive: true });
  for (const [file, text] of out) writeFileSync(file, text);
  console.log(`schema: wrote ${out.length} files from schema.yaml (${Object.keys(spec.tables).length} tables)`);
}
