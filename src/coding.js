// Machine-test problems + a sandboxed grader. Student code runs in a separate Node process started with the
// Node permission model (no file writes, no child processes, no workers, read access only to the runner),
// a 64 MB heap and a hard timeout — the same contract Judge0 provides in production (JUDGE0_URL).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { rng } from './util.js';

const P = (id, title, level, pattern, statement, signature, tests) => ({ id, title, level, pattern, statement, signature, fn: 'solve', tests });
export const PROBLEMS = [
  P('two-sum', 'Two Sum', 'easy', 'Hashing', 'Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`, in ascending order. Exactly one answer exists.', 'function solve(nums, target)',
    [[[2, 7, 11, 15], 9, [0, 1]], [[3, 2, 4], 6, [1, 2]], [[3, 3], 6, [0, 1]], [[-1, -2, -3, -4, -5], -8, [2, 4]], [[1, 5, 9, 14, 20], 23, [2, 3]], [[0, 4, 3, 0], 0, [0, 3]]].map(([a, b, e], i) => ({ args: [a, b], expected: e, hidden: i >= 2 }))),
  P('valid-parentheses', 'Valid Brackets', 'easy', 'Stack', 'Given a string `s` of the characters ()[]{}, return true if every bracket is closed by the same type in the correct order.', 'function solve(s)',
    [['()[]{}', true], ['(]', false], ['([{}])', true], ['((', false], ['', true], ['{[]}()', true], ['([)]', false]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
  P('first-unique', 'First Unique Character', 'easy', 'Hashing', 'Return the index of the first non-repeating character in string `s`, or -1 if there is none.', 'function solve(s)',
    [['leetcode', 0], ['loveleetcode', 2], ['aabb', -1], ['z', 0], ['abcabd', 2]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
  P('max-subarray', 'Maximum Subarray Sum', 'medium', 'Dynamic programming (Kadane)', 'Return the largest sum of any non-empty contiguous subarray of `nums`.', 'function solve(nums)',
    [[[-2, 1, -3, 4, -1, 2, 1, -5, 4], 6], [[1], 1], [[5, 4, -1, 7, 8], 23], [[-3, -1, -2], -1], [[2, -1, 2, -1, 2], 4]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
  P('longest-unique', 'Longest Substring Without Repeats', 'medium', 'Sliding window', 'Return the length of the longest substring of `s` with no repeating characters.', 'function solve(s)',
    [['abcabcbb', 3], ['bbbbb', 1], ['pwwkew', 3], ['', 0], ['dvdf', 3], ['abba', 2]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
  P('merge-intervals', 'Merge Intervals', 'medium', 'Sorting', 'Given an array of `[start, end]` intervals, merge all overlapping intervals and return them sorted by start.', 'function solve(intervals)',
    [[[[1, 3], [2, 6], [8, 10], [15, 18]], [[1, 6], [8, 10], [15, 18]]], [[[1, 4], [4, 5]], [[1, 5]]], [[[5, 7], [1, 2]], [[1, 2], [5, 7]]], [[[1, 10], [2, 3], [4, 5]], [[1, 10]]]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
  P('count-islands', 'Number of Islands', 'medium', 'Graph BFS/DFS', 'Given a grid of "1" (land) and "0" (water), return the number of islands (4-directionally connected land).', 'function solve(grid)',
    [[[['1', '1', '0'], ['0', '1', '0'], ['0', '0', '1']], 2], [[['1', '0', '1'], ['0', '1', '0'], ['1', '0', '1']], 5], [[['0']], 0], [[['1', '1'], ['1', '1']], 1]].map(([a, e], i) => ({ args: [a], expected: e, hidden: i >= 2 }))),
];
export const PROBLEM_MAP = Object.fromEntries(PROBLEMS.map((p) => [p.id, p]));

/** One easy + one medium problem per student seed, from the built-in bank plus the college's own problems. */
export function machinePaper(seed, custom = []) {
  const R = rng(`code:${seed}`);
  const pool = [...PROBLEMS, ...custom];
  const easy = R.pick(pool.filter((p) => p.level === 'easy'));
  const med = R.pick(pool.filter((p) => p.level !== 'easy' && p.id !== easy.id));
  const chosen = [easy, med];
  return {
    paper: chosen.map((p) => ({
      id: p.id, title: p.title, level: p.level, pattern: p.pattern, statement: p.statement, signature: p.signature,
      samples: p.tests.filter((t) => !t.hidden).map((t) => ({ args: t.args, expected: t.expected })), hiddenCount: p.tests.filter((t) => t.hidden).length,
      starter: `${p.signature} {\n  // write your solution here\n}\n`,
    })),
    // snapshot of every test at start time → grading is reproducible even if the bank changes later
    key: Object.fromEntries(chosen.map((p) => [p.id, { title: p.title, pattern: p.pattern, fn: p.fn || 'solve', tests: p.tests }])),
  };
}

/** Validate an officer-authored problem. */
export function validateProblem(b) {
  const title = String(b.title || '').trim(), statement = String(b.statement || '').trim();
  const signature = String(b.signature || '').trim();
  if (title.length < 3 || statement.length < 20) throw new Error('Add a title and a clear problem statement.');
  if (!/^function\s+solve\s*\([^)]*\)$/.test(signature)) throw new Error('Signature must look like: function solve(nums, target)');
  let tests = b.tests;
  if (typeof tests === 'string') { try { tests = JSON.parse(tests); } catch { throw new Error('Tests must be valid JSON.'); } }
  if (!Array.isArray(tests) || tests.length < 3) throw new Error('Add at least 3 tests: [{"args":[...],"expected":...,"hidden":false}]');
  tests = tests.map((t) => { if (!Array.isArray(t.args) || !('expected' in t)) throw new Error('Each test needs "args" (array) and "expected".'); return { args: t.args, expected: t.expected, hidden: !!t.hidden }; });
  if (!tests.some((t) => !t.hidden) || !tests.some((t) => t.hidden)) throw new Error('Include at least one sample (hidden:false) and one hidden test.');
  return { title, statement, signature, level: ['easy', 'medium', 'hard'].includes(b.level) ? b.level : 'medium', pattern: String(b.pattern || 'Custom').slice(0, 40), tests };
}

/** Grade against snapshot tests: 10 marks proportional to tests passed. */
export async function gradeWithTests(problemId, spec, code) {
  const run = await runSandboxed(code, spec.fn || 'solve', spec.tests.map((t) => ({ args: t.args, expected: t.expected })));
  const results = (run.results || []).map((r, i) => ({ ...r, hidden: spec.tests[i]?.hidden }));
  const passed = results.filter((r) => r.pass).length;
  return {
    problemId, title: spec.title, pattern: spec.pattern, passed, total: spec.tests.length, marks: Math.round((passed / spec.tests.length) * 100) / 10,
    error: run.error || null, timedOut: !!run.timedOut, ms: run.ms, results: results.map((r) => (r.hidden ? { pass: r.pass, hidden: true, ms: r.ms } : r)),
  };
}

const RUNNER = join(dirname(fileURLToPath(import.meta.url)), 'sandbox-runner.mjs');

/** Run code against tests in an isolated process. Resolves { results, error, timedOut, ms }. */
export function runSandboxed(code, fn, tests, { timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, ['--experimental-permission', `--allow-fs-read=${RUNNER}`, '--max-old-space-size=64', '--disable-warning=ExperimentalWarning', RUNNER], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve({ ms: Date.now() - t0, ...r }); };
    const timer = setTimeout(() => { child.kill('SIGKILL'); finish({ results: [], timedOut: true, error: `Time limit exceeded (${timeoutMs} ms)` }); }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; if (out.length > 200000) child.kill('SIGKILL'); });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', () => {
      try { finish(JSON.parse(out)); } catch { finish({ results: [], error: (err || 'Runner crashed').split('\n').slice(0, 4).join('\n') }); }
    });
    child.stdin.end(JSON.stringify({ code: String(code).slice(0, 20000), fn, tests }));
  });
}

/** Grade a submission: 10 marks per problem, proportional to tests passed (samples + hidden). */
export async function gradeProblem(problemId, code) {
  const p = PROBLEM_MAP[problemId];
  return gradeWithTests(problemId, { title: p.title, pattern: p.pattern, fn: p.fn, tests: p.tests }, code);
}
