import { performance } from 'node:perf_hooks';

const BASE_URL = process.env.LOAD_TEST_URL || 'http://localhost:3000';
const ENDPOINTS = [
  { path: '/', weight: 30 },
  { path: '/gallery', weight: 15 },
  { path: '/login', weight: 20 },
  { path: '/register', weight: 10 },
  { path: '/api/health', weight: 25 },
];

function pickEndpoint() {
  const r = Math.random() * 100;
  let acc = 0;
  for (const ep of ENDPOINTS) {
    acc += ep.weight;
    if (r <= acc) return ep.path;
  }
  return '/';
}

function summarize(name, latencies, okCount, errCount, statusCounts, durationMs) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const pct = (p) => {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return Math.round(sorted[idx]);
  };
  const total = okCount + errCount;
  const rps = durationMs > 0 ? ((total / durationMs) * 1000).toFixed(1) : '0.0';
  const errPct = total > 0 ? ((errCount / total) * 100).toFixed(2) : '0.00';

  console.log(`\n=== ${name} ===`);
  console.log(`Duration: ${(durationMs / 1000).toFixed(2)}s | Total: ${total} | OK: ${okCount} | Errors: ${errCount} (${errPct}%) | RPS: ${rps}`);
  console.log(`Latency (ms) -> min: ${pct(0)} | p50: ${pct(50)} | p95: ${pct(95)} | p99: ${pct(99)} | max: ${pct(100)}`);
  console.log(`Status codes:`, statusCounts);
}

async function hitOnce(path) {
  const start = performance.now();
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${BASE_URL}${path}`, {
      signal: controller.signal,
      headers: { 'x-load-test': '1' },
    });
    await res.arrayBuffer();
    clearTimeout(t);
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      ms: performance.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      status: err?.name === 'AbortError' ? 'TIMEOUT' : 'NET_ERR',
      ms: performance.now() - start,
    };
  }
}

async function runConcurrencyPhase(name, concurrency, durationMs) {
  const latencies = [];
  const statusCounts = {};
  let okCount = 0;
  let errCount = 0;

  const endAt = performance.now() + durationMs;
  const start = performance.now();

  const workers = Array.from({ length: concurrency }, async () => {
    while (performance.now() < endAt) {
      const result = await hitOnce(pickEndpoint());
      latencies.push(result.ms);
      statusCounts[result.status] = (statusCounts[result.status] || 0) + 1;
      if (result.ok) okCount += 1;
      else errCount += 1;
    }
  });

  await Promise.all(workers);
  summarize(name, latencies, okCount, errCount, statusCounts, performance.now() - start);
  return { okCount, errCount };
}

async function runSpike(name, burstSize) {
  const latencies = [];
  const statusCounts = {};
  let okCount = 0;
  let errCount = 0;

  const start = performance.now();
  const tasks = Array.from({ length: burstSize }, async (_, i) => {
    const path = i % 3 === 0 ? '/' : i % 3 === 1 ? '/login' : '/api/health';
    const result = await hitOnce(path);
    latencies.push(result.ms);
    statusCounts[result.status] = (statusCounts[result.status] || 0) + 1;
    if (result.ok) okCount += 1;
    else errCount += 1;
  });

  await Promise.all(tasks);
  summarize(name, latencies, okCount, errCount, statusCounts, performance.now() - start);
  return { okCount, errCount };
}

async function main() {
  console.log(`Starting 300-user Performance, Stress, and Spike Test against ${BASE_URL}...`);
  await hitOnce('/api/health');
  await hitOnce('/');

  const p1 = await runConcurrencyPhase('1. Performance Test (50 concurrent VUs, 6s)', 50, 6000);
  const p2 = await runConcurrencyPhase('2a. Stress Ramp (150 concurrent VUs, 6s)', 150, 6000);
  const p3 = await runConcurrencyPhase('2b. Stress Peak (300 concurrent VUs, 6s)', 300, 6000);
  const p4 = await runSpike('3. Spike Test (300 simultaneous requests)', 300);

  const totalErrors = p1.errCount + p2.errCount + p3.errCount + p4.errCount;
  if (totalErrors > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
