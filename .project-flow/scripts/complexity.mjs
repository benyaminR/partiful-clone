// The complexity scan of the TypeScript files a Unit changed, with ESLint's core complexity rules
// layered on the repo's own eslint.config.js. Only these rules count, so ordinary lint errors
// (which the gate already catches) never trigger the simplify step.
// Usage: node complexity.mjs <run-branch>             prints true or false: are there findings?
//        node complexity.mjs <run-branch> --report    prints the findings as markdown
// A scan that fails (no ESLint yet, no config) prints false: simplify is skipped, never the Unit.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const SCOPE = /^(apps|packages)\/[^/]+\/(src|app)\/.+\.tsx?$/
const TEST_FILE = /\.(test|spec)\.tsx?$|\/__tests__\//
const RULES = {
  complexity: ['error', 10],
  'max-depth': ['error', 4],
  'max-params': ['error', 4],
  'max-nested-callbacks': ['error', 3],
  'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
}

const [runBranch, flag] = process.argv.slice(2)
const isReport = flag === '--report'
if (!runBranch) {
  console.error('usage: node complexity.mjs <run-branch> [--report]')
  process.exit(2)
}
const root = process.cwd()

/** ESLint's JSON report, from output that pnpm may have wrapped in other lines. */
function readEslintReport(stdout) {
  const start = stdout.indexOf('[')
  const end = stdout.lastIndexOf(']')
  if (start === -1 || end < start) throw new Error(`ESLint printed no JSON report:\n${stdout.slice(-600)}`)
  return JSON.parse(stdout.slice(start, end + 1))
}

function scan(files) {
  const ruleArgs = Object.entries(RULES).flatMap(([rule, setting]) => ['--rule', JSON.stringify({ [rule]: setting })])
  const result = spawnSync('pnpm', ['exec', 'eslint', '--format', 'json', '--no-warn-ignored', ...ruleArgs, ...files], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return readEslintReport(result.stdout ?? '').flatMap((file) => (file.messages ?? [])
    .filter((message) => message.ruleId in RULES)
    .map((message) => ({ file: file.filePath, line: message.line ?? 0, rule: message.ruleId, message: message.message })))
}

function formatFindings(findings) {
  const byFile = Map.groupBy(findings, (f) => f.file.startsWith(`${root}/`) ? f.file.slice(root.length + 1) : f.file)
  return [...byFile].map(([file, list]) => [`### ${file}`, ...list.map((f) => `- line ${f.line} — ${f.rule}: ${f.message}`)].join('\n')).join('\n\n')
}

let findings
try {
  const changed = execFileSync('git', ['diff', '--name-only', `${runBranch}...HEAD`], { encoding: 'utf8' })
    .split('\n').filter((file) => file && existsSync(file) && SCOPE.test(file) && !TEST_FILE.test(file))
  findings = changed.length ? scan(changed) : []
} catch (err) {
  console.error(`complexity scan failed: ${err.message}`)
  console.log(isReport ? 'The scan failed, so the findings are unknown.' : 'false')
  process.exit(0)
}
if (isReport) console.log(findings.length ? formatFindings(findings) : 'No findings.')
else {
  console.error(`${findings.length} complexity finding${findings.length === 1 ? '' : 's'}`)
  console.log(findings.length ? 'true' : 'false')
}
