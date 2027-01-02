#!/usr/bin/env node
/** Scheduled hosted health probe (non-secret, read-only). Writes job summary + monitor-result.json. */
import { writeFileSync, appendFileSync } from 'node:fs';

const API = process.env.BOMI_API_BASE ?? 'https://bomi-gtxf.onrender.com';
const WEB = process.env.BOMI_WEB_BASE ?? 'https://bomi-murex.vercel.app';
const DSAMS = process.env.DSAMS_BASE ?? 'https://dsamsovenandtable.com';
const TIMEOUT_MS = Number(process.env.MONITOR_TIMEOUT_MS ?? 20000);

const checks = [
  {
    id: 'bomi-api.health',
    url: `${API}/health`,
    async validate(res, body) {
      return res.status === 200 && body?.status === 'ok' && body?.service === 'bomi-server';
    },
  },
  {
    id: 'bomi-api.operational',
    url: `${API}/health/operational`,
    async validate(res, body) {
      return res.status === 200 && body?.kind === 'operational' && body?.status === 'ok' && body?.dependencies?.database?.state === 'ok';
    },
  },
  {
    id: 'bomi-api.dependencies',
    url: `${API}/health/dependencies`,
    async validate(res, body) {
      return res.status === 200 && body?.status === 'ok' && body?.checks?.database?.state === 'ok';
    },
  },
  {
    id: 'bomi-web.health',
    url: `${WEB}/api/health`,
    async validate(res, body) {
      return res.status === 200 && body?.status === 'ok';
    },
  },
  {
    id: 'd-sams.home',
    url: `${DSAMS}/`,
    async validate(res) {
      return res.status === 200;
    },
  },
  {
    id: 'd-sams.storefront-status',
    url: `${DSAMS}/api/storefront/status`,
    async validate(res, body) {
      return res.status === 200 && body?.configured === true && body?.connected === true && body?.state === 'connected' && body?.catalogueHealth === 'healthy';
    },
  },
];

const results = [];
for (const check of checks) {
  const started = Date.now();
  let ok = false;
  let status = null;
  let error = null;
  try {
    const res = await fetch(check.url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status;
    const contentType = res.headers.get('content-type') ?? '';
    let body = null;
    if (contentType.includes('json')) {
      body = await res.json().catch(() => null);
    } else {
      await res.text().catch(() => '');
    }
    ok = await check.validate(res, body);
  } catch (e) {
    error = e instanceof Error ? e.name : 'probe_failed';
  }
  results.push({ id: check.id, ok: Boolean(ok), httpStatus: status, durationMs: Date.now() - started, error });
}

const payload = { checkedAt: new Date().toISOString(), ok: results.every((r) => r.ok), results };
writeFileSync('monitor-result.json', JSON.stringify(payload, null, 2));

const lines = [
  '# BOMI Hosted Health Monitor',
  '',
  `Checked at: ${payload.checkedAt}`,
  '',
  '| Check | Result | HTTP | Duration ms | Error |',
  '| --- | --- | --- | --- | --- |',
  ...results.map((r) => `| ${r.id} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.httpStatus ?? '-'} | ${r.durationMs} | ${r.error ?? '-'} |`),
  '',
];
const summary = lines.join('\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
if (!payload.ok) process.exitCode = 1;
