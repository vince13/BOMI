#!/usr/bin/env node
/** Creates or updates a GitHub issue when the scheduled hosted health probe fails. */
import { readFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
if (!token || !repo) {
  console.error('GITHUB_TOKEN and GITHUB_REPOSITORY are required');
  process.exit(1);
}
let result;
try {
  result = JSON.parse(readFileSync('monitor-result.json', 'utf8'));
} catch {
  console.error('monitor-result.json is missing or invalid');
  process.exit(1);
}
if (result.ok) process.exit(0);
const failed = result.results.filter((r) => !r.ok);
const title = '[OPS ALERT] BOMI hosted health check failing';
const body = [
  `Hosted health monitor failure at ${result.checkedAt}.`,
  '',
  ...failed.map((r) => `- **${r.id}**: HTTP ${r.httpStatus ?? '-'} ${r.error ?? 'validation_failed'} (${r.durationMs} ms)`),
  '',
  'Review BOMI Render logs, Vercel deployment status, and Supabase project status. The scheduled probe retries every 10 minutes and will update this issue while the failure persists.',
].join('\n');
const headers = {
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'content-type': 'application/json',
};
const issuesRes = await fetch(`https://api.github.com/repos/${repo}/issues?state=open&per_page=100`, { headers });
if (!issuesRes.ok) {
  console.error(`Could not list issues: HTTP ${issuesRes.status}`);
  process.exit(1);
}
const issues = await issuesRes.json();
const existing = Array.isArray(issues) ? issues.find((i) => i.title === title && !i.pull_request) : null;
const url = existing ? `https://api.github.com/repos/${repo}/issues/${existing.number}/comments` : `https://api.github.com/repos/${repo}/issues`;
const response = await fetch(url, {
  method: 'POST',
  headers,
  body: JSON.stringify(existing ? { body } : { title, body }),
});
if (!response.ok) {
  console.error(`Could not write alert issue: HTTP ${response.status}`);
  process.exit(1);
}
const written = await response.json();
console.log(JSON.stringify({ alertIssue: existing ? existing.number : written.number, updated: Boolean(existing) }));
