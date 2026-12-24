{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nice = d => { const [, m, x] = d.split('-').map(Number); return x + ' ' + MON[m - 1]; };
  const num = d => { const [y, m, x] = d.split('-').map(Number); return Date.UTC(y, m - 1, x) / 864e5; };
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let ME = 'Mara Lindqvist';
  const role = () => PEOPLE.find(p => p.name === ME).role, manages = () => role() !== 'Member', owns = x => x.who === ME;

  /* Rules */
  const open = f => f.status !== 'Closed';
  const late = t => t.status !== 'Done' && t.due < TODAY;
  const over = t => num(TODAY) - num(t.due);
  const rank = (a, b) => SEVERITY.indexOf(a.sev) - SEVERITY.indexOf(b.sev) || a.due.localeCompare(b.due);
  const ofTask = t => FINDINGS.filter(f => f.task === t);
  const ofProject = p => FINDINGS.filter(f => f.task?.p === p).sort(rank);
  const blockers = p => ofProject(p).filter(f => open(f) && f.sev === 'Critical');
  // Days by which a finding is due before the task that fixes it ends.
  const gap = f => open(f) && f.task && f.task.status !== 'Done' && f.due < f.task.due ? num(f.task.due) - num(f.due) : 0;
  const clashes = () => FINDINGS.filter(f => gap(f)).sort(rank);
  const strict = f => f.sev === 'Critical' || f.sev === 'High';
  const state = p => p.archived ? 'Archived' : blockers(p).length ? 'Blocked' : p.tasks.some(late) || ofProject(p).some(f => gap(f)) ? 'At risk' : 'On track';
  const active = () => PROJECTS.filter(p => !p.archived);

  /* Shared pieces */
  const ico = n => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const iso = (n, c) => `<svg class="iso" aria-hidden="true" style="color:${c}"><use href="#x-${n}"/></svg>`;
  const av = n => `<i class="av" title="${esc(n)}">${n.split(' ').map(w => w[0]).join('')}</i>`;
  const sev = s => `<b class="sev" style="--c:${COLOR[s]}">${s}</b>`;
  const tag = p => { const s = state(p); return `<span class="state ${s.replace(' ', '-').toLowerCase()}">${s}</span>`; };
  const due = t => late(t) ? `<span class="late">${ico('clock')}${many(over(t), 'day')} late</span>` : `Due ${nice(t.due)}`;
  const link = f => `<a class="chip" href="#${f.id.toLowerCase()}" style="--c:${COLOR[f.sev]}">${f.id}</a>`;
  const sevBar = list => `<div class="mix">${SEVERITY.map(s => { const n = list.filter(f => f.sev === s).length; return n ? `<span style="flex:${n};--c:${COLOR[s]}"></span>` : ''; }).join('')}</div><p class="key">${SEVERITY.map(s => `<span style="--c:${COLOR[s]}">${list.filter(f => f.sev === s).length} ${s.toLowerCase()}</span>`).join('')}</p>`;
  const log = n => `<ul class="log">${LOG.slice(0, n).map(([who, what, at]) => `<li>${av(who)}<p><b>${esc(who)}</b> ${esc(what)}<small>${at}</small></p></li>`).join('')}</ul>`;
  const steps = f => `<ol class="steps">${FLOW.map((s, i) => `<li class="${i <= FLOW.indexOf(f.status) ? 'on' : ''}"${s === f.status ? ' aria-current="step"' : ''}>${s}</li>`).join('')}</ol>`;
  const empty = (img, h, p, btn = '') => `<div class="empty"><img src="assets/${img}.webp" width="560" height="${img === 'folder' ? 515 : 488}" alt=""><h2>${h}</h2><p>${p}</p>${btn}</div>`;
  const CLEAR = t => `<button class="btn quiet" type="button" data-clear>${t}</button>`;
  // Project, task, finding, system: the line that joins the two halves of the product.
  const chain = (f, live = true) => {
    const s = SYSTEMS.find(x => x.name === f.target), at = (href, body) => live ? `<a href="${href}">${body}</a>` : `<div>${body}</div>`;
    const node = (n, c, k, v) => `${iso(n, c)}<span><small>${k}</small>${esc(v)}</span>`;
    return `<div class="fit"><div class="chain">${f.task ? at('#project-' + f.task.p.slug, node('project', '#38bdf8', 'Project', f.task.p.name)) + at('#project-' + f.task.p.slug, node('task', '#7cc9f3', 'Task', f.task.title)) : `<div class="none">${node('task', '#6f84a8', 'Task', 'Not planned yet')}</div>`}${at('#' + f.id.toLowerCase(), node('finding', COLOR[f.sev], f.sev + ' finding', f.id))}${at(open(f) ? '#map-' + f.id.toLowerCase() : '#map', node(s.kind, '#a78bfa', 'System', f.target))}</div></div>`;
  };
  // The task as a bar, the finding's due date as a crystal, the shortfall hatched.
  const gapBar = (f, end) => {
    const a = num(TODAY), z = num(end || f.task.due) + 1 - a, x = d => Math.max(0, (num(d) + 1 - a) / z * 100), l = Math.max(0, (num(f.task.start) - a) / z * 100);
    return `<div class="gap" role="img" aria-label="Finding due ${nice(f.due)}, task ends ${nice(f.task.due)}" style="--c:${COLOR[f.sev]}"><s style="left:${l}%;width:${x(f.task.due) - l}%"></s><i class="short" style="left:${x(f.due)}%;width:${x(f.task.due) - x(f.due)}%"></i><b style="left:${x(f.due)}%"></b></div>`;
  };
  const finish = t => { t.status = 'Done'; record(`completed ${t.title}`); };
  const say = t => { $('say').textContent = t; $('say').className = 'on'; clearTimeout(say.t); say.t = setTimeout(() => $('say').className = '', 4500); };
  const record = what => LOG.unshift([ME, what, 'Just now']);

  /* Landing */
  function home() {
    const soon = active().flatMap(p => p.tasks).filter(t => t.status !== 'Done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 3);
    $('h-work').innerHTML = `<ul>${soon.map(t => `<li>${av(t.who)}<p><b>${esc(t.title)}</b><small>${esc(t.p.name)}. ${due(t)}</small></p></li>`).join('')}</ul>`;
    const f = FINDINGS.filter(f => f.task).sort(rank)[0];
    $('h-chain').innerHTML = `<h3>${esc(f.title)}</h3>${chain(f, false)}`;
    const r = FINDINGS.find(f => f.id === 'SD-102');
    $('h-proof').innerHTML = `<h3>${esc(r.title)}</h3>${proof(r)}`;
  }

  /* Command center */
  function attention() {
    const seen = new Set(), out = [], o = FINDINGS.filter(open).sort(rank);
    const act = f => !f.task ? 'Plan the fix' : f.status === 'Retest' ? 'Record the retest' : 'Open finding';
    const add = (f, why) => { if (!seen.has(f)) { seen.add(f); out.push({ f, title: f.title, why, href: '#' + f.id.toLowerCase(), act: act(f), color: COLOR[f.sev], kind: f.sev }); } };
    const lateNote = t => t && late(t) ? ` ${t.title} is ${many(over(t), 'day')} late.` : '';
    o.filter(f => f.sev === 'Critical').forEach(f => add(f, (f.task ? `Blocks ${f.task.p.name}.` : 'No task plans the fix.') + lateNote(f.task)));
    active().flatMap(p => p.tasks).filter(late).sort((a, b) => a.due.localeCompare(b.due)).forEach(t => {
      const f = ofTask(t).filter(open).sort(rank)[0];
      if (f) add(f, `${lateNote(t).trim()} It belongs to ${t.p.name}.`);
      else out.push({ title: t.title, why: `${many(over(t), 'day')} late in ${t.p.name}, owned by ${t.who}.`, href: '#project-' + t.p.slug, act: 'Open project', color: '#7cc9f3', kind: 'Late task' });
    });
    o.filter(f => f.sev === 'High' && !f.task).forEach(f => add(f, 'No task plans the fix.'));
    o.filter(f => f.status === 'Retest').forEach(f => add(f, `Fixed by ${f.who}. Someone else has to retest it by ${nice(f.due)}.`));
    return out;
  }
  function command() {
    const [top, ...rest] = attention(), o = FINDINGS.filter(open), cl = clashes(), last = cl.map(f => f.task.due).sort().pop();
    const dates = !cl.length ? '' : `<section class="clash frame"><h2>${cl.length === 1 ? '1 finding is' : cl.length + ' findings are'} due before the task that fixes ${cl.length === 1 ? 'it' : 'them'} ends</h2><ul>${cl.map(f => `<li>${sev(f.sev)}<p><b>${esc(f.title)}</b><small>Due ${nice(f.due)}. ${esc(f.task.title)} ends ${nice(f.task.due)}.</small></p><div>${gapBar(f, last)}<small>${many(gap(f), 'day')} short</small></div><a class="btn quiet" href="#${f.id.toLowerCase()}">Fix the dates</a></li>`).join('')}</ul></section>`;
    $('c-now').innerHTML = !top ? dates || empty('panels', 'Nothing needs attention today', 'No late tasks, critical findings or waiting retests.') :
      `<article class="lead frame"><p class="meta"><b class="sev" style="--c:${top.color}">${top.kind}</b>${top.f ? `<span>${top.f.id}, ${top.f.status.toLowerCase()}, due ${nice(top.f.due)}</span>` : ''}</p><h2>${esc(top.title)}</h2><p>${esc(top.why)}</p>${top.f ? chain(top.f) : ''}<p class="row"><a class="btn" href="${top.href}">${top.act}</a>${top.f ? `<a class="btn quiet" href="#map-${top.f.id.toLowerCase()}">See it on the map</a>` : ''}</p></article>${dates}
      ${rest.length ? `<ul class="todo">${rest.map(i => `<li><b class="sev" style="--c:${i.color}">${i.kind}</b><p><b>${esc(i.title)}</b><small>${esc(i.why)}</small></p><a class="btn quiet" href="${i.href}">${i.act}</a></li>`).join('')}</ul>` : ''}`;
    $('c-side').innerHTML = `<h2>Active projects</h2><ul class="prog">${active().sort((a, b) => ['Blocked', 'At risk', 'On track'].indexOf(state(a)) - ['Blocked', 'At risk', 'On track'].indexOf(state(b))).map(p => { const n = p.tasks.filter(t => t.status === 'Done').length; return `<li><p><a href="#project-${p.slug}">${esc(p.name)}</a>${tag(p)}</p><div class="track" role="img" aria-label="${n} of ${p.tasks.length} tasks done"><span style="width:${n / p.tasks.length * 100}%"></span></div></li>`; }).join('')}</ul>
      <h2>${many(o.length, 'open finding')}</h2>${sevBar(o)}<h2>Audit trail</h2>${log(4)}`;
  }

  /* Projects */
  let tab = 'Active', layout = 'cards';
  function projects() {
    const q = $('p-q').value.trim().toLowerCase(), of = t => PROJECTS.filter(p => p.archived === (t === 'Archived'));
    const list = of(tab).filter(p => !q || [p.name, p.about, p.lead, ...p.tasks.map(t => t.who + t.title)].join(' ').toLowerCase().includes(q));
    const stuck = of('Active').filter(p => state(p) === 'Blocked').length, lates = of('Active').flatMap(p => p.tasks).filter(late).length;
    $('p-count').textContent = `${stuck} blocked, ${many(lates, 'late task')}`;
    $('p-tabs').innerHTML = ['Active', 'Archived'].map(t => `<button type="button" data-tab="${t}" aria-pressed="${t === tab}">${t} ${of(t).length}</button>`).join('');
    $('p-cards').setAttribute('aria-pressed', layout === 'cards'); $('p-time').setAttribute('aria-pressed', layout === 'time');
    const shelf = tab === 'Active' && !q && !of('Archived').length ? `<aside class="shelf"><img src="assets/folder.webp" width="560" height="515" alt=""><div><h2>The archive is empty</h2><p>Finished projects move here with their tasks, findings and audit history. You can archive a project once its findings are closed.</p></div></aside>` : '';
    $('p-out').innerHTML = !list.length ? (q ? empty('folder', 'No matching projects', 'Try another name or person.', CLEAR('Clear the search')) : empty('folder', 'No archived projects', 'Projects you archive are kept here.', CLEAR('Show active projects')))
      : (layout === 'cards' ? `<div class="cards">${list.map(card).join('')}</div>` : timeline(list)) + shelf;
  }
  function card(p) {
    const done = p.tasks.filter(t => t.status === 'Done').length, o = ofProject(p).filter(open), b = blockers(p), l = p.tasks.filter(late)[0], next = p.tasks.find(t => t.status !== 'Done'), cl = o.find(f => gap(f));
    const who = [...new Set([p.lead, ...p.tasks.map(t => t.who)])];
    const note = b.length ? `<p class="block" style="--c:${COLOR.Critical}">${many(b.length, 'critical finding')} ${b.length === 1 ? 'blocks' : 'block'} this project</p>` : o.length ? `<p class="block soft" style="--c:${COLOR[o[0].sev]}">${many(o.length, 'open finding')}, highest is ${o[0].sev.toLowerCase()}</p>` : `<p class="block ok">No open findings</p>`;
    return `<article class="card"><header><h2><a href="#project-${p.slug}">${esc(p.name)}</a></h2>${tag(p)}</header><p>${esc(p.about)}</p>${note}
      <div class="cells" role="img" aria-label="${done} of ${p.tasks.length} tasks done">${p.tasks.map(t => `<span class="${t.status.replace(' ', '-').toLowerCase()}"></span>`).join('')}</div>
      <dl><div><dt>Tasks done</dt><dd>${done} of ${p.tasks.length}</dd></div><div><dt>Finishes</dt><dd>${nice(p.tasks.map(t => t.due).sort().pop())}</dd></div></dl>
      <footer><p>${l ? `<span class="late">${ico('clock')}${esc(l.title)}</span>` : cl ? `<span class="late">${ico('gap')}${cl.id} is ${many(gap(cl), 'day')} short</span>` : next ? `Next: ${esc(next.title)}` : 'All tasks done'}</p><div class="crowd">${who.map(av).join('')}</div></footer></article>`;
  }
  function timeline(list, names = true) {
    const a = num('2026-12-01'), span = num('2027-03-01') - a, x = d => (num(d) - a) / span * 100, now = `<u style="left:${x(TODAY)}%"></u>`;
    return `<p class="legend"><span class="done">Done</span><span class="in-progress">In progress</span><span class="in-review">In review</span><span class="to-do">To do</span></p>
    <div class="scroll frame" tabindex="0" role="region" aria-label="Project timeline"><div class="time">
      <div class="tr th"><div class="name">Task</div><div class="lane">${[['2026-12-01', 'December'], ['2027-01-01', 'January'], ['2027-02-01', 'February']].map(([d, n]) => `<span style="left:${x(d)}%">${n}</span>`).join('')}<em style="left:${x(TODAY)}%">24 Dec</em></div></div>
      ${list.map(p => (names ? `<div class="tr grp"><div class="name"><a href="#project-${p.slug}">${esc(p.name)}</a></div><div class="lane">${now}</div></div>` : '') + p.tasks.map(t => { const l = x(t.start), w = (num(t.due) - num(t.start) + 1) / span * 100, o = ofTask(t).filter(open).sort(rank); return `<div class="tr"><div class="name">${esc(t.title)}<small>${esc(t.who)}</small></div><div class="lane">${now}<s class="${t.status.replace(' ', '-').toLowerCase()}" style="left:${l}%;width:${w}%" title="${esc(t.title)}: ${t.status}"></s>${o.filter(f => gap(f)).map(f => { const g = (num(f.due) + 1 - a) / span * 100; return `<i class="short" style="left:${g}%;width:${l + w - g}%"></i><b class="mark" style="left:${g}%;--c:${COLOR[f.sev]}" title="${f.id} is due ${nice(f.due)}"></b>`; }).join('')}<small style="left:calc(${l + w}% + 8px)">${late(t) ? due(t) : nice(t.due)}${o.map(f => link(f) + (gap(f) ? `<span class="gapn">${many(gap(f), 'day')} short</span>` : '')).join('')}</small></div></div>`; }).join('')).join('')}
    </div></div>`;
  }
  function project(slug) {
    const p = PROJECTS.find(p => p.slug === slug); if (!p) return location.replace('#projects');
    const fs = ofProject(p), o = fs.filter(open), b = blockers(p), who = [...new Set([p.lead, ...p.tasks.map(t => t.who)])], todo = p.tasks.filter(t => t.status !== 'Done');
    $('v-project').dataset.slug = slug;
    $('v-project').innerHTML = `<a class="back" href="#projects">All projects</a>
      <header class="head"><div><h1>${esc(p.name)}</h1><p>${esc(p.about)}. Led by ${esc(p.lead)}.</p></div>${tag(p)}</header>
      ${b.map(f => `<div class="stop frame"><div>${sev(f.sev)}<h2><a href="#${f.id.toLowerCase()}">${esc(f.title)}</a></h2><p>This project can't finish until ${f.id} passes a retest.</p></div>${chain(f)}</div>`).join('')}
      <h2 class="sub">Tasks</h2>${timeline([p], false)}
      <div class="two"><div>${todo.length ? `<h2 class="sub">Open tasks</h2><ul class="rows">${todo.map(t => { const w = ofTask(t).filter(open); return `<li><div>${av(t.who)}<p><b>${esc(t.title)}</b><small>${esc(t.who)}, ${t.status.toLowerCase()}. ${late(t) ? many(over(t), 'day') + ' late' : 'Due ' + nice(t.due)}</small></p>${w.length ? `<span class="wait">Closes with ${w.map(link).join('')}</span>` : manages() || owns(t) ? `<button class="btn quiet" type="button" data-done="${p.tasks.indexOf(t)}">Mark done</button>` : ''}</div></li>`; }).join('')}</ul>` : ''}
      <h2 class="sub">Findings these tasks fix</h2>${fs.length ? `<ul class="rows">${fs.map(f => `<li><a href="#${f.id.toLowerCase()}">${sev(f.sev)}<p><b>${esc(f.title)}</b><small>${f.id}, fixed by ${esc(f.task.title)}</small></p><span>${f.status}</span></a></li>`).join('')}</ul>` : `<div class="shelf"><img src="assets/panels.webp" width="560" height="488" alt=""><div><h2>No findings linked</h2><p>When testing finds a problem in this project, it will show here next to the task that fixes it.</p></div></div>`}</div>
      <div><h2 class="sub">People</h2><ul class="rows">${who.map(n => { const x = PEOPLE.find(y => y.name === n); return `<li><div>${av(n)}<p><b>${esc(n)}</b><small>${n === p.lead ? 'Project lead' : x.team}</small></p></div></li>`; }).join('')}</ul></div></div>
      <div class="foot"><button class="btn quiet" type="button" data-archive="${p.slug}" ${!p.archived && o.length || !manages() ? 'disabled' : ''}>${p.archived ? 'Restore project' : 'Archive project'}</button>${!manages() ? '<p>Only managers and admins can archive projects.</p>' : !p.archived && o.length ? `<p>Close its ${many(o.length, 'open finding')} before archiving.</p>` : ''}</div>`;
  }

  /* Findings */
  let sevOn = '';
  function findings() {
    const q = $('f-q').value.trim().toLowerCase(), s = $('f-s').value;
    $('f-sev').innerHTML = SEVERITY.map(v => { const l = FINDINGS.filter(f => f.sev === v); return `<button type="button" data-sev="${v}" aria-pressed="${sevOn === v}" style="--c:${COLOR[v]}"><b>${l.filter(open).length}</b><span>${v}<small>open, of ${l.length} found</small></span></button>`; }).join('');
    const list = FINDINGS.filter(f => (!sevOn || f.sev === sevOn) && (s === 'All statuses' || f.status === s) && (!q || [f.id, f.title, f.target, f.who, f.task?.p.name, f.task?.title].join(' ').toLowerCase().includes(q))).sort(rank);
    $('f-out').innerHTML = list.length ? `<table class="stack"><thead><tr><th>Severity</th><th>Finding</th><th>Fixed by</th><th>Owner</th><th>Status</th><th>Due</th></tr></thead><tbody>${list.map(f => `<tr><td data-l="Severity">${sev(f.sev)}</td><td data-l="Finding"><a href="#${f.id.toLowerCase()}">${esc(f.title)}</a><small>${f.id}, ${esc(f.target)}</small></td><td data-l="Fixed by">${f.task ? `<a href="#project-${f.task.p.slug}">${esc(f.task.title)}</a><small>${esc(f.task.p.name)}</small>` : '<span class="none">No task yet</span>'}</td><td data-l="Owner">${esc(f.who)}</td><td data-l="Status">${f.status}</td><td data-l="Due">${nice(f.due)}${gap(f) ? `<small class="late">${many(gap(f), 'day')} short</small>` : ''}</td></tr>`).join('')}</tbody></table>`
      : empty('panels', 'No matching findings', 'Try another severity, status or search.', CLEAR('Show all findings'));
  }
  const proof = f => `<ul class="proof">${f.retests.map(r => `<li class="${r.result.toLowerCase()}"><b>${r.result}</b><p>${esc(r.note)}<small>${esc(r.who)}, ${nice(r.date)}${r.url ? `, <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">evidence</a>` : ''}</small></p></li>`).join('')}</ul>`;
  function finding(id) {
    const f = FINDINGS.find(f => f.id.toLowerCase() === id); if (!f) return location.replace('#findings');
    const id0 = f.id, t = f.task, may = manages() || owns(f), others = t ? ofTask(t).filter(x => x !== f && open(x)) : [];
    const n = gap(f), dates = !n ? '' : `<section class="panel frame"><h2>The dates don't match</h2><p>${id0} is due ${nice(f.due)}, but ${esc(t.title)} ends ${nice(t.due)}, ${many(n, 'day')} later.</p>${gapBar(f)}
        ${manages() ? `<form id="dates" novalidate><fieldset><legend>What should change?</legend><label><input type="radio" name="d" value="task" id="d-t" ${f.due < t.start ? 'disabled' : ''}> Finish the task by ${nice(f.due)}</label><label><input type="radio" name="d" value="finding" id="d-f"> Give the finding until ${nice(t.due)}</label></fieldset>
        <label for="d-r">Reason (needed to give the finding more time)</label><input id="d-r" maxlength="140"><p class="err" role="alert"></p><button class="btn" type="submit">Update the dates</button></form>` : '<p>A manager or admin has to decide which date moves.</p>'}</section>`;
    const act = !t && open(f) ? (manages() ? `<form class="panel frame" id="plan" novalidate><h2>Plan the fix</h2><p>This finding has no task, so nobody is scheduled to fix it.</p>
        <label for="n-p">Project</label><select id="n-p">${active().map(p => `<option value="${p.slug}">${esc(p.name)}</option>`).join('')}</select>
        <label for="n-t">Task name</label><input id="n-t" value="${esc('Fix: ' + f.title.toLowerCase())}" maxlength="80">
        <label for="n-d">Task ends (the finding is due ${nice(f.due)})</label><input id="n-d" type="date" value="${f.due}" min="${TODAY}" max="2027-02-28"><p class="err" role="alert"></p><button class="btn" type="submit">Create the task</button></form>` : '<section class="panel frame"><h2>No task plans this fix</h2><p>A manager or admin has to add it to a project.</p></section>')
      : f.status === 'Retest' ? (owns(f) ? `<section class="panel frame"><h2>Someone else has to retest this</h2><p>You are signed in as ${esc(ME)}, and you made this fix. Anyone else in the team can record the result.</p></section>`
        : `<form class="panel frame" id="retest" novalidate><h2>Record your retest</h2><p>It will be saved under your name, <b>${esc(ME)}</b>. ${esc(f.who)} made the fix.</p>
        <fieldset><legend>Result</legend><label><input type="radio" name="r" value="Passed" id="r-y"> Passed, the problem is gone</label><label><input type="radio" name="r" value="Failed" id="r-n"> Failed, it still happens</label></fieldset>
        <label for="r-t">What you tested, and what happened</label><textarea id="r-t" rows="3"></textarea>
        <label for="r-e">Evidence link ${strict(f) ? `(required to pass a ${f.sev.toLowerCase()} finding)` : '(optional)'}</label><input id="r-e" type="url" placeholder="https://">
        ${t && t.status !== 'Done' ? (others.length ? `<p>${esc(t.title)} stays open, because it also fixes ${others.map(x => x.id).join(' and ')}.</p>` : `<label class="tick"><input type="checkbox" id="r-d" ${t.due <= f.due ? 'checked' : ''}><span>If it passes, also mark the task <b>${esc(t.title)}</b> as done</span></label>`) : ''}
        <p class="err" role="alert"></p><button class="btn" type="submit">Save the result</button></form>`)
      : f.status === 'Closed' ? `${t && t.status !== 'Done' && !others.length && (manages() || owns(t)) ? `<section class="panel frame"><h2>Is the task finished too?</h2><p>${id0} is closed, but ${esc(t.title)} is still ${t.status.toLowerCase()}.</p><p class="row"><button class="btn" type="button" data-finish>Mark task done</button></p></section>` : ''}<div class="foot">${may ? `<button class="btn quiet" type="button" data-move="Open">Reopen finding</button><p>${t?.status === 'Done' ? 'This also reopens its task.' : 'Reopen it if the problem comes back.'}</p>` : ''}</div>`
      : may ? `<div class="foot"><button class="btn" type="button" data-move="${f.status === 'Open' ? 'In progress' : 'Retest'}">${f.status === 'Open' ? 'Start the fix' : 'Fix is ready for retest'}</button><p>${f.status === 'Open' ? `${esc(f.who)} will be shown as working on it.` : 'It closes only after someone else passes the retest.'}</p></div>`
      : `<div class="foot"><p>Only ${esc(f.who)}, a manager or an admin can move this finding forward.</p></div>`;
    $('v-finding').dataset.id = f.id;
    $('v-finding').innerHTML = `<a class="back" href="#findings">All findings</a>
      <header class="head"><div><p class="meta">${sev(f.sev)}<span>${f.id}</span></p><h1>${esc(f.title)}</h1></div></header>${steps(f)}
      <div class="two wide"><div><h2 class="sub">Recommended fix</h2><p class="fix">${esc(f.fix)}</p>${f.status === 'Retest' ? act + dates : dates + act}${f.retests.length ? `<h2 class="sub">Retest history</h2>${proof(f)}` : ''}</div>
      <div><h2 class="sub">Where it fits</h2><div class="panel">${chain(f)}</div><h2 class="sub">Details</h2><dl class="facts"><dt>Owner</dt><dd>${esc(f.who)}</dd><dt>Due</dt><dd>${nice(f.due)}</dd><dt>Assessment</dt><dd>${esc(f.assessment)}</dd><dt>ASVS 5.0</dt><dd>${esc(f.asvs)}</dd></dl></div></div>`;
  }

  /* Map: projects, tasks, findings and systems, joined by real links */
  let hold = null;
  const narrow = () => $('v-map').clientWidth < 880;
  function map(focus) {
    const sel = $('m-p'), was = focus ? 'all' : sel.value || 'all', all = FINDINGS.filter(open), ps = active().filter(p => ofProject(p).some(open));
    sel.innerHTML = `<option value="all">All open findings</option>${ps.map(p => `<option value="${p.slug}">${esc(p.name)}</option>`).join('')}<option value="none">Findings with no task</option>`;
    sel.value = [...sel.options].some(o => o.value === was) ? was : 'all';
    const v = sel.value;
    const fs = all.filter(f => v === 'all' || (v === 'none' ? !f.task : f.task?.p.slug === v)).sort(rank);
    // Untangle: settle each project's findings near the systems they affect, and the systems near their findings.
    const spot = {}, avg = l => l.reduce((a, b) => a + b, 0) / l.length; SYSTEMS.forEach((s, i) => spot[s.name] = i);
    for (let i = 0; i < 12; i++) {
      const by = g => avg(fs.filter(f => g(f)).map(f => spot[f.target])), lane = new Map(fs.map(f => [f, f.task ? by(x => x.task?.p === f.task.p) : spot[f.target]])), job = new Map(fs.map(f => [f, f.task ? by(x => x.task === f.task) : 0]));
      const id = f => f.task ? PROJECTS.indexOf(f.task.p) : 50 + FINDINGS.indexOf(f);
      fs.sort((a, b) => lane.get(a) - lane.get(b) || id(a) - id(b) || job.get(a) - job.get(b) || spot[a.target] - spot[b.target]);
      SYSTEMS.forEach(s => { const l = fs.map((f, i) => f.target === s.name ? i : -1).filter(i => i >= 0); if (l.length) spot[s.name] = avg(l); });
    }
    if (!fs.length) { hold = null; $('m-say').textContent = ''; $('map').className = ''; $('map').innerHTML = empty('panels', 'No open findings here', 'Choose another project to see its links.'); $('m-sys').innerHTML = ''; return; }
    const tasks = [...new Set(fs.map(f => f.task).filter(Boolean))], projs = [...new Set(tasks.map(t => t.p))];
    const sys = SYSTEMS.filter(s => fs.some(f => f.target === s.name)).sort((a, b) => spot[a.name] - spot[b.name]);
    const short = f => gap(f) ? `, ${many(gap(f), 'day')} short` : '';
    map.mode = narrow(); map.data = null;
    $('m-sys').innerHTML = `<h2 class="sub">Findings closed per system</h2><ul>${SYSTEMS.map(s => { const l = FINDINGS.filter(f => f.target === s.name), n = l.filter(f => !open(f)).length; return `<li><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${n / l.length * 100} 100"/></svg><p><b>${esc(s.name)}</b><small>${n} of ${l.length} closed</small></p></li>`; }).join('')}</ul>`;
    if (map.mode) { // Phones and narrow windows: the same links as an outline that reads top to bottom.
      const leaf = f => { const s = SYSTEMS.find(s => s.name === f.target); return `<li><a href="#${f.id.toLowerCase()}" data-f="${f.id}">${iso('finding', COLOR[f.sev])}<span>${esc(f.title)}<small>${f.sev}, ${f.status.toLowerCase()}${short(f)}</small><small class="sys">${iso(s.kind, '#a78bfa')}Affects ${esc(f.target)}</small></span></a></li>`; };
      const loose = fs.filter(f => !f.task);
      $('m-say').textContent = ''; $('map').className = 'tree';
      $('map').innerHTML = projs.map(p => `<section><a href="#project-${p.slug}">${iso('project', '#38bdf8')}<span>${esc(p.name)}<small>${state(p)}</small></span></a><ul>${tasks.filter(t => t.p === p).map(t => `<li><div>${iso('task', '#7cc9f3')}<span>${esc(t.title)}<small>${late(t) ? many(over(t), 'day') + ' late' : 'Ends ' + nice(t.due)}</small></span></div><ul>${fs.filter(f => f.task === t).map(leaf).join('')}</ul></li>`).join('')}</ul></section>`).join('') + (loose.length ? `<section><div>${iso('task', '#6f84a8')}<span>No task yet<small>${many(loose.length, 'finding')} to plan</small></span></div><ul>${loose.map(leaf).join('')}</ul></section>` : '');
      return;
    }
    const N = {}, E = [], key = (k, o) => k + (k === 'p' ? PROJECTS.indexOf(o) : k === 't' ? o.p.slug + o.p.tasks.indexOf(o) : k === 'f' ? o.id : SYSTEMS.indexOf(o));
    const node = (k, o, icon, color, name, note, href) => { const id = key(k, o); N[id] = { name, note, href }; return `<button type="button" data-n="${id}">${iso(icon, color)}<span>${esc(name)}<small>${note}</small></span></button>`; };
    const cols = [
      ['Projects', projs.map(p => node('p', p, 'project', '#38bdf8', p.name, state(p), '#project-' + p.slug))],
      ['Tasks', tasks.map(t => node('t', t, 'task', '#7cc9f3', t.title, late(t) ? many(over(t), 'day') + ' late' : 'Due ' + nice(t.due), '#project-' + t.p.slug))],
      ['Findings', fs.map(f => node('f', f, 'finding', COLOR[f.sev], f.title, `${f.sev}, ${f.task ? f.status.toLowerCase() : 'no task yet'}${short(f)}`, '#' + f.id.toLowerCase()))],
      ['Systems', sys.map(s => node('s', s, s.kind, '#a78bfa', s.name, many(fs.filter(f => f.target === s.name).length, 'open finding'), ''))]];
    tasks.forEach(t => E.push([key('p', t.p), key('t', t), '#38bdf8', false]));
    fs.forEach(f => { const go = f.status !== 'Open'; if (f.task) E.push([key('t', f.task), key('f', f), COLOR[f.sev], go]); E.push([key('f', f), key('s', SYSTEMS.find(s => s.name === f.target)), '#a78bfa', go]); });
    $('map').className = 'net';
    $('map').innerHTML = `<svg class="wires" aria-hidden="true"></svg>${cols.map(([h, l]) => `<div class="col"><h2>${h}</h2><div>${l.join('')}</div></div>`).join('')}`;
    map.data = { N, E }; if (hold && !N[hold]) hold = null;
    wires(); light(hold);
  }
  function seek(id) {
    const f = FINDINGS.find(f => f.id === id), el = $('map').querySelector(`[data-n="f${id}"],[data-f="${id}"]`);
    if (!f || !el) return say(f ? `${id} is closed, so it isn't on the map.` : `There is no finding ${id}.`);
    el.classList.add('on'); if (el.dataset.n) { hold = el.dataset.n; light(hold); }
    el.scrollIntoView({ block: 'center', inline: 'center' });
  }
  function wires() {
    const box = $('map'), svg = box.querySelector('.wires'); if (!svg || !box.clientWidth) return;
    const b = box.getBoundingClientRect(), at = id => box.querySelector(`[data-n="${id}"]`).getBoundingClientRect(), pic = id => box.querySelector(`[data-n="${id}"] svg`).getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${box.scrollWidth} ${box.scrollHeight}`); svg.style.height = box.scrollHeight + 'px';
    svg.innerHTML = map.data.E.map(([f, t, c, go]) => {
      const p = at(f), q = pic(t), x1 = p.right - b.left + 4, y1 = p.top + p.height / 2 - b.top, x2 = q.left - b.left - 4, y2 = q.top + q.height / 2 - b.top, m = Math.max(24, (x2 - x1) / 2), d = `M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2 - 7} ${y2}`;
      return `<g data-e="${f} ${t}" style="color:${c}"><path d="${d}"/><path class="tip" d="M${x2 - 9} ${y2 - 5}L${x2} ${y2}l-9 5z"/>${go && !calm.matches ? `<circle r="3"><animateMotion dur="3.6s" repeatCount="indefinite" path="${d}"/></circle>` : ''}</g>`;
    }).join('');
  }
  function light(id) {
    const { N, E } = map.data || {}; if (!E || !$('map').querySelector('.wires')) return;
    const on = new Set(id ? [id] : []);
    if (id) for (const [a, b] of [[0, 1], [1, 0]]) { let edge = [id]; while (edge.length) { const next = []; E.forEach(e => { if (edge.includes(e[a]) && !(on.has(e[b]) && next.includes(e[b]))) { on.add(e[b]); next.push(e[b]); } }); edge = [...new Set(next)]; } }
    $('map').classList.toggle('dim', !!id);
    $('map').querySelectorAll('[data-n]').forEach(n => { n.classList.toggle('on', on.has(n.dataset.n)); n.setAttribute('aria-pressed', n.dataset.n === hold); });
    $('map').querySelectorAll('[data-e]').forEach(g => g.classList.toggle('on', g.dataset.e.split(' ').every(x => on.has(x))));
    if (id === hold) $('m-say').innerHTML = hold ? `<b>${esc(N[hold].name)}</b> <span>${N[hold].note}</span>${N[hold].href ? ` <a href="${N[hold].href}">Open</a>` : ''}` : 'Select anything to follow its links.';
  }

  function people() {
    const q = $('u-q').value.trim().toLowerCase(), s = $('u-s').value;
    const list = PEOPLE.filter(p => (s === 'All roles' || p.role === s) && (!q || (p.name + p.mail + p.team).toLowerCase().includes(q)));
    const as = p => p.name === ME ? '<b>You</b>' : p.state === 'Active' ? `<button class="btn quiet" type="button" data-as="${esc(p.name)}">View as</button>` : '';
    $('u-out').innerHTML = list.length ? `<table class="stack"><thead><tr><th>Name</th><th>Role</th><th>Team</th><th>Open tasks</th><th>Last sign-in</th><th>Status</th><th>Prototype</th></tr></thead><tbody>${list.map(p => `<tr><td data-l="Name"><div class="who">${av(p.name)}<p>${esc(p.name)}<small>${p.mail}</small></p></div></td><td data-l="Role">${p.role}</td><td data-l="Team">${p.team}</td><td data-l="Open tasks">${active().flatMap(x => x.tasks).filter(t => t.who === p.name && t.status !== 'Done').length}</td><td data-l="Last sign-in">${p.seen}</td><td data-l="Status"><span class="state ${p.state.toLowerCase()}">${p.state}</span></td><td data-l="Prototype">${as(p)}</td></tr>`).join('')}</tbody></table>`
      : empty('panels', 'No matching people', 'Try another name or role.', CLEAR('Show everyone'));
  }

  /* Routing */
  const APP = { command, projects, project, findings, finding, map, people }, UNDER = { project: 'projects', finding: 'findings' };
  let view = '', arg = '', smooth = null, frame = 0;
  const refresh = () => (APP[view] || home)(arg);
  // Smooth scrolling belongs to the landing page only; work pages scroll natively.
  function glide(on) {
    cancelAnimationFrame(frame); smooth?.destroy(); smooth = null;
    if (!on || calm.matches) return;
    if (!self.Lenis) { // Loaded on demand, so a slow network never holds up the app.
      if (glide.tag) return;
      glide.tag = document.head.appendChild(Object.assign(document.createElement('script'), { src: 'https://cdn.jsdelivr.net/npm/lenis@1.1.20/dist/lenis.min.js', onload: () => glide(view === 'home') }));
      return;
    }
    smooth = new Lenis({ lerp: .09 }); const tick = t => { smooth?.raf(t); frame = requestAnimationFrame(tick); }; frame = requestAnimationFrame(tick);
  }
  function route() {
    const h = location.hash.slice(1), prev = view + arg;
    [view, arg] = /^map-sd-\d+$/.test(h) ? ['map', h.slice(4).toUpperCase()] : h.startsWith('project-') ? ['project', h.slice(8)] : /^sd-\d+$/.test(h) ? ['finding', h] : APP[h] && !UNDER[h] || h === 'sign-in' ? [h, ''] : ['home', ''];
    $('v-home').hidden = view !== 'home'; $('v-sign-in').hidden = view !== 'sign-in'; $('shell').hidden = !APP[view];
    for (const k in APP) $('v-' + k).hidden = k !== view;
    document.querySelectorAll('nav a').forEach(a => a.hash === '#' + (UNDER[view] || view) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (view === 'map') hold = null;
    if (view !== 'sign-in') refresh();
    if (prev !== view + arg) { glide(view === 'home'); scrollTo(0, 0); }
    if (view === 'map' && arg) seek(arg);
    view === 'home' ? Scenes.openHome($('sky')) : Scenes.closeHome();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.sev) { sevOn = sevOn === d.sev ? '' : d.sev; findings(); document.querySelector(`[data-sev="${d.sev}"]`).focus(); }
    else if (d.tab) { tab = d.tab; projects(); document.querySelector(`[data-tab="${tab}"]`).focus(); }
    else if ('clear' in d) { sevOn = ''; tab = 'Active'; ['p-q', 'f-q', 'u-q'].forEach(i => $(i).value = ''); ['f-s', 'u-s'].forEach(i => $(i).selectedIndex = 0); refresh(); }
    else if (b.id === 'p-cards' || b.id === 'p-time') { layout = b.id === 'p-cards' ? 'cards' : 'time'; projects(); }
    else if (d.n) { hold = hold === d.n ? null : d.n; light(hold); }
    else if (d.as) signIn(d.as);
    else if (d.done) { const t = PROJECTS.find(p => p.slug === $('v-project').dataset.slug).tasks[d.done]; finish(t); refresh(); say(`${t.title} is done.`); }
    else if ('finish' in d) { const t = FINDINGS.find(f => f.id === $('v-finding').dataset.id).task; finish(t); refresh(); say(`${t.title} is done.`); }
    else if (d.archive) { const p = PROJECTS.find(p => p.slug === d.archive); p.archived = !p.archived; const t = `${p.archived ? 'archived' : 'restored'} ${p.name}`; record(t); refresh(); say(`You ${t}.`); }
    else if (d.move) {
      const f = FINDINGS.find(f => f.id === $('v-finding').dataset.id); f.status = d.move;
      const t = { 'In progress': `started the fix for ${f.id}`, 'Retest': `sent ${f.id} to retest`, 'Open': `reopened ${f.id}` }[d.move];
      record(t); if (d.move === 'Open' && f.task?.status === 'Done') { f.task.status = 'In progress'; record(`reopened ${f.task.title}`); }
      refresh(); say(`You ${t}.`);
    }
  });
  // Enough real words to be a description: "aaaa" or one word repeated does not count.
  const plain = (s, n) => { const w = s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; return w.length >= n && new Set(w).size >= Math.ceil(n * .8); };
  const isLink = s => { try { const u = new URL(s); return u.protocol === 'https:' && /\.[a-z]{2,}$/i.test(u.hostname); } catch { return false; } };
  function signIn(name) { ME = name; badge(); refresh(); say(`You are now viewing as ${name}, ${role().toLowerCase()}.`); }
  function badge() { $('me').innerHTML = PEOPLE.filter(p => p.state === 'Active').map(p => `<option${p.name === ME ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); $('me-role').textContent = `${role()}. Switch to see other roles.`; }
  document.addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target, bad = (m, id) => { form.querySelector('.err').textContent = m; $(id).focus(); };
    if (form.id === 'door') { location.hash = 'command'; return; }
    const f = FINDINGS.find(f => f.id === $('v-finding').dataset.id);
    if (form.id === 'plan') {
      const title = $('n-t').value.trim(), d = $('n-d').value;
      if (!title) return bad('Give the task a name.', 'n-t');
      if (!d || d < TODAY || d > '2027-02-28') return bad('Choose a due date between 24 December and 28 February.', 'n-d');
      const p = PROJECTS.find(p => p.slug === $('n-p').value), t = { title, who: f.who, start: TODAY, due: d, status: 'To do', p };
      p.tasks.push(t); f.task = t; record(`planned ${f.id} in ${p.name}`); refresh(); say(gap(f) ? `Task added, but it ends ${many(gap(f), 'day')} after ${f.id} is due.` : `Task added to ${p.name} for ${f.who}.`);
    } else if (form.id === 'dates') {
      const pick = form.querySelector('[name=d]:checked')?.value, why = $('d-r').value.trim(), t = f.task;
      if (!pick) return bad('Choose which date should change.', 'd-t');
      if (pick === 'finding' && !plain(why, 3)) return bad('Say why this finding can wait, in at least 3 words.', 'd-r');
      if (pick === 'task') { t.due = f.due; record(`moved the end of ${t.title} to ${nice(t.due)}`); }
      else { f.due = t.due; record(`gave ${f.id} until ${nice(f.due)}: ${why}`); }
      refresh(); say(`The dates match now. Both are ${nice(f.due)}.`);
    } else if (form.id === 'retest') {
      if (owns(f)) return; // The backend must check this too.
      const res = form.querySelector('[name=r]:checked')?.value, note = $('r-t').value.trim(), url = $('r-e').value.trim(), done = $('r-d')?.checked;
      if (!res) return bad('Choose whether it passed or failed.', 'r-y');
      if (!plain(note, 5)) return bad('Describe the test and the result in at least 5 words.', 'r-t');
      if (res === 'Passed' && strict(f) && !url) return bad(`A ${f.sev.toLowerCase()} finding needs a link to evidence before it can close.`, 'r-e');
      if (url && !isLink(url)) return bad('Use a full link that starts with https://', 'r-e');
      f.retests.push({ who: ME, result: res, date: TODAY, note, url });
      f.status = res === 'Passed' ? 'Closed' : 'In progress';
      record(`${res.toLowerCase()} the retest of ${f.id}`);
      const both = res === 'Passed' && done; if (both) finish(f.task);
      refresh(); say(res === 'Failed' ? `${f.id} went back to in progress.` : both ? `${f.id} is closed and ${f.task.title} is done.` : `${f.id} is closed.`);
    }
  });
  ['p-q', 'f-q', 'f-s', 'u-q', 'u-s'].forEach(i => $(i).addEventListener('input', refresh));
  $('m-p').addEventListener('input', () => { hold = null; map(); });
  $('map').addEventListener('pointerover', e => { const n = e.target.closest('[data-n]'); light(n && e.pointerType !== 'touch' ? n.dataset.n : hold); });
  $('map').addEventListener('pointerleave', () => light(hold));
  const ro = new ResizeObserver(() => { if (view !== 'map') return; if (map.mode !== undefined && map.mode !== narrow()) map(); wires(); light(hold); }); ro.observe($('v-map'));
  document.fonts?.ready.then(() => { if (view === 'map') wires(), light(hold); });
  $('me').addEventListener('change', e => signIn(e.target.value)); badge();
  addEventListener('hashchange', route);
  route();
}
