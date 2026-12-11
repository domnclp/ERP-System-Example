// Copies Claude's skills into Codex's folder (~/.agents/skills) so both read the same files.
// Run after Claude's plugins update: npm run skills:sync
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const home = homedir();
const codex = join(home, ".agents", "skills");
const installed = JSON.parse(readFileSync(join(home, ".claude", "plugins", "installed_plugins.json"), "utf8")).plugins;
const pluginRoot = (id) => installed[id][0].installPath;

const matt = pluginRoot("skills-for-real-engineers@anthropic-plugin-directory");
const ponytail = pluginRoot("ponytail@ponytail");
const mattGroups = ["engineering", "productivity", "misc", "in-progress", "deprecated"];
const mattSkill = (name) => {
  const dir = mattGroups.map((g) => join(matt, "skills", g, name)).find(existsSync);
  if (!dir) throw new Error(`Matt Pocock skill not found: ${name}`);
  return dir;
};

const KEEP = {
  ...Object.fromEntries(
    ["teach", "research", "grill-with-docs", "grilling", "domain-modeling", "to-questionnaire", "to-spec",
      "to-tickets", "triage", "prototype", "codebase-design", "implement", "tdd", "diagnosing-bugs",
      "resolving-merge-conflicts", "wizard", "handoff", "improve-codebase-architecture", "writing-for-agents"]
      .map((n) => [n, mattSkill(n)]),
  ),
  ...Object.fromEntries(
    ["ponytail", "ponytail-review", "ponytail-audit", "ponytail-debt"].map((n) => [n, join(ponytail, "skills", n)]),
  ),
  "vercel-react-best-practices": join(home, ".claude", "spares", "vercel-react-best-practices"),
  "vercel-composition-patterns": join(home, ".claude", "spares", "vercel-composition-patterns"),
  "frontend-design": join(home, ".claude", "plugins", "marketplaces", "claude-plugins-official", "plugins", "frontend-design", "skills", "frontend-design"),
  "web-design-guidelines": join(home, ".claude", "skills", "web-design-guidelines"),
  "emil-design-eng": join(home, ".claude", "skills", "emil-design-eng"),
  "modern-web-guidance": join(pluginRoot("modern-web-guidance@googlechrome"), "skills", "modern-web-guidance"),
};

// Extras and duplicates Claude doesn't use; removed so Codex can't drift from the workflow.
const REMOVE = ["ui-ux-pro-max", "unslop", "webapp-testing", "code-review", "grill-me", "context7-mcp", "claude-md-improver",
  "setup-matt-pocock-skills", "context-engineering-collection", "ask-matt", "wait-what", "deploy-checklist",
  "doc-coauthoring", "find-skills", "humanizer", "design-taste-frontend"];

for (const name of REMOVE) rmSync(join(codex, name), { recursive: true, force: true });

for (const [name, from] of Object.entries(KEEP)) {
  if (!existsSync(join(from, "SKILL.md"))) throw new Error(`No SKILL.md for ${name} at ${from}`);
  const to = join(codex, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

for (const name of Object.keys(KEEP)) {
  if (!existsSync(join(codex, name, "SKILL.md"))) throw new Error(`Sync failed for ${name}`);
}
for (const name of REMOVE) {
  if (existsSync(join(codex, name))) throw new Error(`Still present: ${name}`);
}
console.log(`Synced ${Object.keys(KEEP).length} skills to ${codex}; removed ${REMOVE.length} extras.`);
