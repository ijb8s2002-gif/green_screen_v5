/* ============================================================
   Green Screen — weekly summary (done this week · in progress · coming up)
   One self-contained function, shared by the app (Settings → Friday summary → Preview)
   and by the Google Apps Script that emails it every Friday. Keep it free of app imports.
   ============================================================ */
export function buildWeekly(projects, workflow, settings, now) {
  now = now || new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = (s) => { const d = parse(s); return d ? WK[d.getDay()] + ' ' + MO[d.getMonth()] + ' ' + d.getDate() : ''; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const short = (n) => String(n || '').replace(/\s+Residence$/i, '');
  const STAGES = ['Appointment', 'Initial Design & Proposal', 'Ready to Present', 'Revise', 'Finalize & Process', 'Project Install', 'Backorders', 'Warranty Replacements'];
  const closed = (s) => s === 'Done' || s === 'N/A';
  const wf = workflow || [];
  const idAt = (n) => (wf[n - 1] || {}).id;
  const designers = (settings && settings.designers) || [];
  const dName = (id) => ((designers.find(d => d.id === id) || {}).name || '').split(' ')[0];

  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mon = new Date(t0); mon.setDate(t0.getDate() - ((t0.getDay() + 6) % 7));           /* this Monday */
  const nextMon = new Date(mon); nextMon.setDate(mon.getDate() + 7);
  const nextSun = new Date(mon); nextSun.setDate(mon.getDate() + 13);
  const wkStart = iso(mon), tIso = iso(t0), nmIso = iso(nextMon), nsIso = iso(nextSun);

  const items = (p) => {
    const st = p.steps || {}; const out = [];
    wf.forEach((w, i) => { const x = st[w.id] || {}; const opt = w.optional && !x.req; out.push({ n: i + 1, title: w.title, stage: w.stage, s: x.s || 'Not Started', due: x.due || '', doneAt: x.doneAt || '', seed: !!x.seed, opt }); });
    (p.custom || []).forEach(c => out.push({ n: 0, title: c.title, stage: c.stage, s: c.s || 'Not Started', due: c.due || '', doneAt: c.doneAt || '', seed: !!c.seed, opt: false }));
    return out;
  };
  const sOf = (p, n) => ((p.steps || {})[idAt(n)] || {}).s || 'Not Started';
  const active = Object.values(projects || {}).filter(p => p && !p.archived);
  const onOps = (p) => sOf(p, 25) !== 'N/A' && sOf(p, 26) !== 'N/A';
  const curStage = (its) => { for (let si = 0; si < 6; si++) if (its.some(x => x.stage === si && !x.opt && !closed(x.s))) return si; for (let si = 6; si < 8; si++) if (its.some(x => x.stage === si && !closed(x.s))) return si; return 7; };

  /* ---- done this week ---- */
  const done = []; let doneCount = 0; const sold = [], installed = [], created = [];
  active.concat(Object.values(projects || {}).filter(p => p && p.archived)).forEach(p => {
    const its = items(p);
    const d = its.filter(x => x.s === 'Done' && !x.seed && x.doneAt >= wkStart && x.doneAt <= tIso);
    if (d.length) { done.push({ p, list: d }); doneCount += d.length; }
    if (sOf(p, 22) === 'Done' && (((p.steps || {})[idAt(22)] || {}).doneAt || '') >= wkStart && !((p.steps || {})[idAt(22)] || {}).seed) sold.push(p);
    const inst = its.filter(x => x.stage === 5 && !x.opt);
    if (inst.length && inst.every(x => closed(x.s))) { const last = inst.map(x => x.doneAt).sort().pop() || ''; if (last >= wkStart && !inst.every(x => x.seed)) installed.push(p); }
    if (p.createdAt && iso(new Date(p.createdAt)) >= wkStart && !p.seedFlagged) created.push(p);
  });
  done.sort((a, b) => b.list.length - a.list.length);

  /* ---- in progress ---- */
  const installingNow = active.filter(p => onOps(p) && p.opsBucket === 'now' && curStage(items(p)) <= 5);
  const processing = active.filter(p => onOps(p) && sOf(p, 22) === 'Done' && (sOf(p, 25) !== 'Done' || sOf(p, 26) !== 'Done'));
  const inProg = [];
  active.forEach(p => items(p).forEach(x => { if (x.s === 'In Progress' && !x.opt) inProg.push({ p, x }); }));

  /* ---- coming up (next week) ---- */
  const upInstalls = active.filter(p => onOps(p) && p.opsBucket !== 'now' && p.installDate && p.installDate > tIso && p.installDate <= nsIso).sort((a, b) => a.installDate.localeCompare(b.installDate));
  const notSched = active.filter(p => onOps(p) && p.opsBucket !== 'now' && !p.installDate && sOf(p, 25) === 'Done' && sOf(p, 26) === 'Done' && curStage(items(p)) <= 5);
  const dueNext = []; const overdue = [];
  active.forEach(p => { const its = items(p); its.forEach(x => { if (closed(x.s) || x.opt || !x.due) return; if (x.due > tIso && x.due <= nsIso) dueNext.push({ p, x }); else if (x.due < tIso) overdue.push({ p, x }); }); });
  dueNext.sort((a, b) => a.x.due.localeCompare(b.x.due));
  overdue.sort((a, b) => a.x.due.localeCompare(b.x.due));
  const preLeft = (p) => { const its = items(p).filter(x => x.n >= 27 && x.n <= 33 && !x.opt); return [its.filter(x => closed(x.s)).length, its.length]; };

  /* ---- render (email-safe HTML: inline styles, tables) ---- */
  const C = { ink: '#2b2a26', muted: '#8a8273', line: '#e2d9c8', bg: '#f2ece1', card: '#fbf8f2', pine: '#3f5b45', rust: '#a4553a', ochre: '#b08a3c' };
  const h2 = (t, n) => `<tr><td style="padding:22px 0 6px;font:600 15px/1.3 -apple-system,Segoe UI,Arial,sans-serif;color:${C.ink}">${t}${n !== undefined ? ` <span style="color:${C.muted};font-weight:400">· ${n}</span>` : ''}</td></tr>`;
  const row = (left, right, sub) => `<tr><td style="padding:6px 0;border-top:1px solid ${C.line};font:14px/1.4 -apple-system,Segoe UI,Arial,sans-serif;color:${C.ink}"><table width="100%" cellpadding="0" cellspacing="0"><tr><td>${left}${sub ? `<div style="color:${C.muted};font-size:12.5px;margin-top:1px">${sub}</div>` : ''}</td><td align="right" valign="top" style="white-space:nowrap;color:${C.muted};font-size:12.5px;padding-left:12px">${right || ''}</td></tr></table></td></tr>`;
  const none = (t) => `<tr><td style="padding:6px 0;border-top:1px solid ${C.line};font:13.5px/1.4 -apple-system,Segoe UI,Arial,sans-serif;color:${C.muted}">${t}</td></tr>`;
  const b = (t) => `<b>${esc(t)}</b>`;
  const kpi = (n, l, c) => `<td width="25%" style="padding:10px 12px;background:${C.bg};border-radius:8px;font:12px -apple-system,Segoe UI,Arial,sans-serif;color:${C.muted}"><div style="font:600 22px/1.1 -apple-system,Segoe UI,Arial,sans-serif;color:${c || C.ink}">${n}</div>${l}</td>`;

  let body = '';
  body += `<tr><td><table width="100%" cellpadding="0" cellspacing="6"><tr>${kpi(doneCount, 'tasks done')}${kpi(sold.length, 'sold')}${kpi(installed.length, 'installs finished')}${kpi(upInstalls.length, 'installs coming up', upInstalls.length ? C.pine : '')}</tr></table></td></tr>`;

  body += h2('Done this week', doneCount);
  if (!done.length && !sold.length && !installed.length && !created.length) body += none('Nothing checked off yet this week.');
  [...sold.map(p => row(b(short(p.name)) + ' sold', 'Sold')), ...installed.map(p => row(b(short(p.name)) + ' install finished', 'Installed')), ...created.map(p => row(b(short(p.name)) + ' added', 'New project'))].forEach(r => body += r);
  done.slice(0, 15).forEach(({ p, list }) => { body += row(b(short(p.name)), `${list.length} task${list.length === 1 ? '' : 's'}`, list.slice(0, 6).map(x => esc(x.title)).join(' · ') + (list.length > 6 ? ` · +${list.length - 6} more` : '')); });
  if (done.length > 15) body += none(`+ ${done.length - 15} more projects`);

  body += h2('In progress');
  if (!installingNow.length && !processing.length && !inProg.length) body += none('Nothing in progress.');
  installingNow.forEach(p => { const d = p.installDate ? Math.round((t0 - parse(p.installDate)) / 864e5) + 1 : 0; body += row(b(short(p.name)) + ' · installing', d > 0 ? 'Day ' + d : '', [p.crew, dName(p.designer)].filter(Boolean).join(' · ')); });
  processing.forEach(p => { const sd = ((p.steps || {})[idAt(22)] || {}).doneAt; const age = sd ? Math.round((t0 - parse(sd)) / 864e5) : null; const left = [sOf(p, 25) !== 'Done' ? 'crewplan & pics' : '', sOf(p, 26) !== 'Done' ? 'ops email' : ''].filter(Boolean).join(' + '); body += row(b(short(p.name)) + ' · needs processing', age !== null ? `<span style="color:${age >= 5 ? C.rust : C.muted}">sold ${age}d ago</span>` : '', 'Still to do: ' + left); });
  if (inProg.length) { const by = {}; inProg.forEach(({ p, x }) => { (by[p.id] = by[p.id] || { p, l: [] }).l.push(x.title); }); Object.values(by).forEach(({ p, l }) => body += row(b(short(p.name)), 'In progress', l.map(esc).join(' · '))); }

  body += h2('Coming up next week', `${day(nmIso)} – ${day(nsIso)}`);
  if (!upInstalls.length && !dueNext.length) body += none('No installs or due dates next week.');
  upInstalls.forEach(p => { const [d, n] = preLeft(p); body += row(b(short(p.name)) + ' · install', day(p.installDate), [p.crew || 'no crew leader yet', n ? `pre-install ${d}/${n}` + (d < n ? ' ⚠' : ' ✓') : ''].filter(Boolean).join(' · ')); });
  if (dueNext.length) { const by = {}; dueNext.forEach(({ p, x }) => { (by[p.id] = by[p.id] || { p, l: [] }).l.push(x); }); Object.values(by).forEach(({ p, l }) => body += row(b(short(p.name)), `${l.length} due`, l.map(x => esc(x.title) + ` <span style="color:${C.muted}">(${day(x.due)})</span>`).join(' · '))); }
  if (notSched.length) body += row(`<span style="color:${C.ochre}">Not scheduled yet:</span> ` + notSched.map(p => esc(short(p.name))).join(', '), '');
  if (overdue.length) body += row(`<span style="color:${C.rust}">Overdue:</span> ${overdue.length} task${overdue.length === 1 ? '' : 's'}`, '', overdue.slice(0, 6).map(({ p, x }) => `${esc(short(p.name))} › ${esc(x.title)}`).join(' · ') + (overdue.length > 6 ? ` · +${overdue.length - 6} more` : ''));

  const fri = day(tIso);
  const subject = `Green Screen · week of ${MO[mon.getMonth()]} ${mon.getDate()} — ${doneCount} done, ${installingNow.length} installing, ${upInstalls.length} coming up`;
  const html = `<div style="background:${C.bg};padding:24px 12px"><table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:${C.card};border:1px solid ${C.line};border-radius:14px"><tr><td style="padding:22px 26px 26px">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr><td style="font:11px -apple-system,Segoe UI,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:${C.muted}">Green Screen · ${esc(fri)}</td></tr>
      <tr><td style="font:600 22px/1.25 -apple-system,Segoe UI,Arial,sans-serif;color:${C.ink};padding:4px 0 12px">Your week in projects</td></tr>
      ${body}
      <tr><td style="padding-top:22px;font:12px -apple-system,Segoe UI,Arial,sans-serif;color:${C.muted}">Sent automatically every Friday afternoon from Green Screen.</td></tr>
    </table></td></tr></table></div>`;
  return { subject, html, counts: { doneCount, sold: sold.length, installed: installed.length, installingNow: installingNow.length, processing: processing.length, upInstalls: upInstalls.length, dueNext: dueNext.length } };
}
