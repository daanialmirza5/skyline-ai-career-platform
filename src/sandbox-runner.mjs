// Runs untrusted student code. Started by coding.js with --experimental-permission (no fs writes, no child
// processes, no workers) and a small heap. Code additionally runs inside a fresh vm context with no require/process.
import vm from 'node:vm';

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  const { code, fn, tests } = JSON.parse(input);
  const out = { results: [], error: null };
  const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
  try {
    vm.runInContext(`${code}\n;globalThis.__fn = typeof ${fn} === 'function' ? ${fn} : undefined;`, ctx, { timeout: 1000 });
  } catch (e) {
    out.error = `Compile/load error: ${e.message}`;
    process.stdout.write(JSON.stringify(out));
    return;
  }
  if (typeof ctx.__fn !== 'function') {
    out.error = `Define a function named ${fn}.`;
    process.stdout.write(JSON.stringify(out));
    return;
  }
  const canon = (v) => JSON.stringify(v);
  for (const t of tests) {
    const t0 = performance.now();
    try {
      ctx.__args = JSON.parse(JSON.stringify(t.args));
      const got = vm.runInContext('__fn(...__args)', ctx, { timeout: 1000 });
      const plain = JSON.parse(JSON.stringify(got === undefined ? null : got));
      out.results.push({ pass: canon(plain) === canon(t.expected), got: plain, expected: t.expected, args: t.args, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      out.results.push({ pass: false, error: String(e.message || e).slice(0, 200), expected: t.expected, args: t.args, ms: Math.round(performance.now() - t0) });
    }
  }
  process.stdout.write(JSON.stringify(out));
});
