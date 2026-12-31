/**
 * Static self-review for the booth project. It does not replace `npm install &&
 * npm run build` on the booth machine — it cannot type-check, because that
 * needs the installed @types packages. It does catch the failure modes that
 * actually produce blank screens: syntax errors, imports pointing at files that
 * do not exist, missing frame artwork, and secrets leaking into the frontend.
 *
 *   node tools/verify-project.mjs
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const require = createRequire(pathToFileURL(join(ROOT, 'package.json')));

const problems = [];
const notes = [];
const fail = (message) => problems.push(message);

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

/* 1. TypeScript / TSX syntax ------------------------------------------- */
let ts = null;
try {
  ts = require('typescript');
} catch {
  notes.push('typescript not resolvable here — syntax check skipped.');
}

const sources = [...walk(join(ROOT, 'frontend', 'src')), ...walk(join(ROOT, 'server', 'src'))].filter(
  (file) => ['.ts', '.tsx'].includes(extname(file))
);

if (ts) {
  for (const file of sources) {
    const text = readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const diagnostics = source.parseDiagnostics ?? [];
    for (const diagnostic of diagnostics) {
      const { line, character } = source.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
      fail(`syntax ${file.replace(ROOT, '.')}:${line + 1}:${character + 1} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`);
    }
  }
  notes.push(`parsed ${sources.length} TypeScript files`);
}

/* 2. Relative import graph --------------------------------------------- */
const IMPORT_RE = /(?:from|import)\s+['"](\.[^'"]+)['"]/g;
let importCount = 0;

for (const file of sources) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(IMPORT_RE)) {
    importCount += 1;
    const target = resolve(dirname(file), match[1]);
    const candidates = [
      target,
      `${target}.ts`,
      `${target}.tsx`,
      `${target}.js`,
      join(target, 'index.ts'),
      join(target, 'index.tsx')
    ];
    if (!candidates.some((candidate) => existsSync(candidate) && statSync(candidate).isFile())) {
      fail(`missing import ${match[1]} from ${file.replace(ROOT, '.')}`);
    }
  }
}
notes.push(`resolved ${importCount} relative imports`);

/* 3. Frame artwork referenced by borders.ts ---------------------------- */
const bordersFile = join(ROOT, 'frontend', 'src', 'data', 'borders.ts');
const borderSources = [...readFileSync(bordersFile, 'utf8').matchAll(/src:\s*'([^']+)'/g)].map((m) => m[1]);
for (const src of borderSources) {
  const asset = join(ROOT, 'frontend', 'public', src);
  if (!existsSync(asset)) fail(`frame artwork missing: frontend/public/${src}`);
}
if (borderSources.length < 8) fail(`expected at least 8 frames, found ${borderSources.length}`);
notes.push(`${borderSources.length} frames present`);

/* 4. No secrets in the frontend ---------------------------------------- */
const SECRET_KEYS = [
  'RESEND_API_KEY',
  'SENDGRID_API_KEY',
  'SMTP_PASS',
  'WHATSAPP_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'ADMIN_PIN'
];
for (const file of walk(join(ROOT, 'frontend'))) {
  if (!['.ts', '.tsx', '.html', '.css'].includes(extname(file))) continue;
  const text = readFileSync(file, 'utf8');
  for (const key of SECRET_KEYS) {
    if (text.includes(key)) fail(`secret name ${key} appears in ${file.replace(ROOT, '.')}`);
  }
}
notes.push('frontend contains no secret variable names');

/* 5. JSON files parse --------------------------------------------------- */
for (const file of ['package.json', 'frontend/package.json', 'frontend/tsconfig.json', 'server/package.json', 'server/tsconfig.json', 'electron/package.json']) {
  const full = join(ROOT, file);
  if (!existsSync(full)) {
    fail(`missing ${file}`);
    continue;
  }
  try {
    JSON.parse(readFileSync(full, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  } catch (error) {
    fail(`invalid JSON in ${file}: ${error.message}`);
  }
}

/* 6. Required files ----------------------------------------------------- */
const REQUIRED = [
  'server/.env.example',
  'server/scripts/print-photo.ps1',
  'frontend/index.html',
  'frontend/src/main.tsx',
  'frontend/src/App.tsx',
  'frontend/src/styles.css',
  'electron/main.js',
  'README.md',
  '.gitignore'
];
for (const file of REQUIRED) {
  if (!existsSync(join(ROOT, file))) fail(`missing required file ${file}`);
}

/* 7. Every .env.example key is read by config.ts ------------------------ */
const envKeys = readFileSync(join(ROOT, 'server', '.env.example'), 'utf8')
  .split('\n')
  .filter((line) => /^[A-Z0-9_]+=/.test(line))
  .map((line) => line.split('=')[0]);
const configText = readFileSync(join(ROOT, 'server', 'src', 'config.ts'), 'utf8');
for (const key of envKeys) {
  if (!configText.includes(key)) fail(`.env.example defines ${key} but config.ts never reads it`);
}
notes.push(`${envKeys.length} environment variables wired to config.ts`);

/* ---------------------------------------------------------------------- */
console.log('Checks passed:');
for (const note of notes) console.log(`  - ${note}`);

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s) found:`);
  for (const problem of problems) console.error(`  ! ${problem}`);
  process.exit(1);
}
console.log('\nStatic verification passed. Run `npm install && npm run build` on the booth machine for full type checking.');
