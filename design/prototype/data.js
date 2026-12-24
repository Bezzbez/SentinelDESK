// Sample data. Every count shown in the prototype is calculated from these lists.
const TODAY = '2026-12-24';
const day = md => (md.startsWith('12') ? '2026-' : '2027-') + md;

const PEOPLE = [
  ['Mara Lindqvist', 'mara', 'Admin', 'Platform', 'Today', 'Active'],
  ['Tomas Adeyemi', 'tomas', 'Manager', 'Product', 'Today', 'Active'],
  ['Ines Carvalho', 'ines', 'Manager', 'Security', 'Today', 'Active'],
  ['Jun Park', 'jun', 'Member', 'Engineering', 'Today', 'Active'],
  ['Priya Nair', 'priya', 'Member', 'Engineering', 'Today', 'Active'],
  ['Leo Brandt', 'leo', 'Member', 'Design', '21 Dec', 'Active'],
  ['Sofia Reyes', 'sofia', 'Member', 'Engineering', '3 Nov', 'Suspended'],
].map(([name, mail, role, team, seen, state]) => ({ name, mail: mail + '@halden.example', role, team, seen, state }));

// task: title, owner, start, due, status
const PROJECTS = [
  { name: 'Customer portal 2.4', about: 'Account pages, billing history and faster search', lead: 'Tomas Adeyemi', tasks: [
    ['Account overview page', 'Leo Brandt', '12-01', '12-11', 'Done'],
    ['Billing history API', 'Jun Park', '12-07', '12-21', 'Done'],
    ['Escape profile fields', 'Priya Nair', '12-21', '01-05', 'In progress'],
    ['Revoke old sessions', 'Jun Park', '12-20', '12-29', 'In review'],
    ['Search index rebuild', 'Priya Nair', '12-16', '01-08', 'In progress'],
    ['Release checklist', 'Tomas Adeyemi', '01-11', '01-22', 'To do']] },
  { name: 'Tenant isolation', about: 'Every query scoped to one organization', lead: 'Ines Carvalho', tasks: [
    ['Map unscoped queries', 'Jun Park', '12-02', '12-14', 'Done'],
    ['Scope the Reports API', 'Priya Nair', '12-10', '12-22', 'In progress'],
    ['Cross-tenant test suite', 'Jun Park', '12-21', '01-15', 'In progress'],
    ['Independent retest', 'Ines Carvalho', '01-18', '01-29', 'To do']] },
  { name: 'Mobile refresh', about: 'Phone layouts for tasks and approvals', lead: 'Leo Brandt', tasks: [
    ['Navigation study', 'Leo Brandt', '12-09', '12-18', 'Done'],
    ['Task list on phones', 'Leo Brandt', '12-18', '01-12', 'In review'],
    ['Offline drafts', 'Jun Park', '01-13', '02-10', 'To do']] },
  { name: 'Audit trail export', about: 'Signed monthly exports for compliance', lead: 'Mara Lindqvist', tasks: [
    ['Export format', 'Priya Nair', '12-14', '12-23', 'Done'],
    ['Signing service', 'Jun Park', '12-28', '01-20', 'To do'],
    ['Admin export screen', 'Leo Brandt', '01-14', '02-04', 'To do']] },
  { name: 'Evidence storage', about: 'Access-controlled files for security findings', lead: 'Ines Carvalho', tasks: [
    ['Storage threat model', 'Ines Carvalho', '12-04', '12-17', 'Done'],
    ['File type checks', 'Priya Nair', '12-15', '12-23', 'In review'],
    ['Download permissions', 'Jun Park', '01-04', '01-25', 'To do'],
    ['Retention rules', 'Mara Lindqvist', '01-25', '02-19', 'To do']] },
  { name: 'Team onboarding', about: 'Invitations, first steps and role guides', lead: 'Tomas Adeyemi', tasks: [
    ['Invitation emails', 'Priya Nair', '12-08', '12-19', 'Done'],
    ['Sign-in email limits', 'Priya Nair', '12-22', '01-08', 'In progress'],
    ['First-week checklist', 'Leo Brandt', '12-17', '01-06', 'In progress'],
    ['Role guides', 'Tomas Adeyemi', '01-07', '01-27', 'To do']] },
].map(p => {
  const o = { ...p, slug: p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), archived: false };
  o.tasks = p.tasks.map(([title, who, a, b, status]) => ({ title, who, start: day(a), due: day(b), status, p: o }));
  return o;
});

const SEVERITY = ['Critical', 'High', 'Medium', 'Low'];
const COLOR = { Critical: '#ff6b6b', High: '#ff9f5a', Medium: '#f5d063', Low: '#9fb3d1' };
const FLOW = ['Open', 'In progress', 'Retest', 'Closed'];

// finding: title, severity, status, owner, due, OWASP ASVS 5.0 chapter, fix
const TREE = [
  { name: 'Portal review', targets: [
    { name: 'Customer portal', kind: 'web', findings: [
      ['Stored script in profile names', 'High', 'In progress', 'Priya Nair', '01-05', 'V1 Encoding and Sanitization', 'Encode names on output and reject markup on input.'],
      ['Missing frame protection', 'Low', 'Closed', 'Leo Brandt', '12-18', 'V3 Web Frontend Security', 'Send a frame-ancestors policy on every page.'],
      ['Verbose error pages', 'Low', 'Open', 'Jun Park', '01-19', 'V16 Security Logging and Error Handling', 'Show a generic message and log the details on the server.']] },
    { name: 'Sign-in service', kind: 'key', findings: [
      ['Session survives a password change', 'High', 'Retest', 'Jun Park', '12-29', 'V7 Session Management', 'Revoke every other session when the password changes.'],
      ['No limit on reset requests', 'Medium', 'In progress', 'Priya Nair', '01-08', 'V6 Authentication', 'Limit requests per account and per address.']] }] },
  { name: 'Tenant isolation test', targets: [
    { name: 'Reports API', kind: 'server', findings: [
      ['Reports readable across organizations', 'Critical', 'In progress', 'Priya Nair', '12-28', 'V8 Authorization', 'Scope the query to the caller\'s organization and return 404 otherwise.'],
      ['Export link never expires', 'Medium', 'Open', 'Jun Park', '01-14', 'V14 Data Protection', 'Expire links after 15 minutes and tie them to the session.']] },
    { name: 'Projects API', kind: 'server', findings: [
      ['Member can archive a project', 'High', 'Open', 'Jun Park', '01-04', 'V8 Authorization', 'Check the archive permission on the server.'],
      ['Unbounded page size', 'Low', 'Closed', 'Jun Park', '12-16', 'V4 API and Web Service', 'Cap page size at 100 records.'],
      ['Task status accepts any value', 'Medium', 'Retest', 'Priya Nair', '12-30', 'V2 Validation and Business Logic', 'Accept only the allowed status changes.']] }] },
  { name: 'Release 2.4 check', targets: [
    { name: 'File service', kind: 'disk', findings: [
      ['File type trusted from the browser', 'High', 'In progress', 'Priya Nair', '01-06', 'V5 File Handling', 'Detect the type from the file contents.'],
      ['Uploads served from the app domain', 'Medium', 'Open', 'Jun Park', '01-21', 'V5 File Handling', 'Serve files from a separate domain as downloads.']] },
    { name: 'Admin console', kind: 'console', findings: [
      ['Role change missing from audit log', 'Medium', 'Closed', 'Mara Lindqvist', '12-24', 'V16 Security Logging and Error Handling', 'Write the audit record in the same transaction.'],
      ['Default settings expose version', 'Low', 'Open', 'Leo Brandt', '01-26', 'V13 Configuration', 'Remove version headers in production.']] }] },
];
const FINDINGS = [];
TREE.forEach((a, ai) => a.targets.forEach((t, ti) => t.findings.forEach(([title, sev, status, who, due, asvs, fix]) =>
  FINDINGS.push({ id: 'SD-' + (101 + FINDINGS.length), title, sev, status, who, due: day(due), asvs, fix, a: ai, t: ti, assessment: a.name, target: t.name }))));

const SYSTEMS = TREE.flatMap(a => a.targets.map(t => ({ name: t.name, kind: t.kind })));

// The link between the two halves of the product: which task fixes which finding.
// SD-103, SD-108 and SD-114 have no task yet.
const FIXED_BY = {
  'SD-101': 'Escape profile fields', 'SD-102': 'Account overview page', 'SD-104': 'Revoke old sessions', 'SD-105': 'Sign-in email limits',
  'SD-106': 'Scope the Reports API', 'SD-107': 'Signing service', 'SD-109': 'Map unscoped queries', 'SD-110': 'Cross-tenant test suite',
  'SD-111': 'File type checks', 'SD-112': 'Download permissions', 'SD-113': 'Export format',
};
FINDINGS.forEach(f => { f.task = PROJECTS.flatMap(p => p.tasks).find(t => t.title === FIXED_BY[f.id]) || null; f.retests = []; });

// Retest records: tester, result, date, note
[['SD-102', 'Ines Carvalho', 'Failed', '12-16', 'Header missing on the billing pages.'],
 ['SD-102', 'Ines Carvalho', 'Passed', '12-18', 'Header present on all 14 pages checked.'],
 ['SD-109', 'Ines Carvalho', 'Passed', '12-16', 'Requests for 500 records return 100.'],
 ['SD-113', 'Ines Carvalho', 'Passed', '12-24', 'Changed three roles; all three records appeared.'],
].forEach(([id, who, result, d, note]) => FINDINGS.find(f => f.id === id).retests.push({ who, result, date: day(d), note }));

const LOG = [
  ['Priya Nair', 'linked SD-106 to Scope the Reports API', 'Today, 16:42'],
  ['Mara Lindqvist', 'suspended Sofia Reyes', 'Today, 15:10'],
  ['Jun Park', 'sent SD-104 to retest', 'Today, 14:27'],
  ['Tomas Adeyemi', 'moved Release checklist to 11 January', 'Today, 11:05'],
  ['Ines Carvalho', 'passed the retest of SD-113', 'Today, 09:38'],
];
