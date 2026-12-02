import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { run } from "node:test";

const baseline = JSON.parse(await readFile(new URL("../tests/regression-baseline.json", import.meta.url)));
const cases = new Map(baseline.map(({ id, scenario, expected }) => [
  id,
  { id, scenario, expected, status: "Blocked", actual: "The test did not run." },
]));
const errors = [];

for await (const event of run({
  files: [fileURLToPath(new URL("../tests/profile-loading.test.mjs", import.meta.url))],
  testNamePatterns: [/^\[RC4-\d+\]/],
})) {
  if (event.type !== "test:pass" && event.type !== "test:fail") continue;
  const { name, skip, todo, details } = event.data;
  if (name === "test file:") continue;
  const id = /^\[(RC4-\d+)\]/.exec(name)?.[1];
  const result = cases.get(id);
  const error = details?.error?.cause ?? details?.error;
  if (!result) {
    if (event.type === "test:fail" || id) errors.push(error?.message ?? name);
    continue;
  }
  if (skip || todo) {
    result.actual = typeof (skip || todo) === "string" ? skip || todo : "The test was skipped.";
  } else if (event.type === "test:fail") {
    result.status = "Fail";
    result.actual = error?.message ?? "An assertion failed.";
  } else {
    result.status = "Pass";
    result.actual = "All baseline assertions passed.";
  }
}

const results = [...cases.values()];
const totals = Object.fromEntries(["Pass", "Fail", "Blocked"].map(
  status => [status, results.filter(result => result.status === status).length],
));
const commit = process.env.GITHUB_SHA || process.env.VERCEL_GIT_COMMIT_SHA || null;

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ commit, totals, cases: results, errors }, null, 2));
} else {
  if (commit) console.log(`Commit ${commit}`);
  for (const { id, scenario, expected, status, actual } of results) {
    console.log(`${status.padEnd(7)} ${id}  ${scenario}\n        Expected: ${expected}\n        Observed: ${actual}`);
  }
  for (const error of errors) console.error(error);
  console.log(`\n${totals.Pass} passed, ${totals.Fail} failed, ${totals.Blocked} blocked`);
}

if (totals.Fail || totals.Blocked || errors.length) process.exitCode = 1;
