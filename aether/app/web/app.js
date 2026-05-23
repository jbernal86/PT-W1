const initials = (name) =>
  name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function loadAgents() {
  const agents = await api('/api/agents');
  const list = document.getElementById('agent-list');
  list.innerHTML = '';
  for (const a of agents) {
    const el = document.createElement('div');
    el.className = 'agent';
    el.innerHTML = `
      <div class="avatar">${initials(a.name)}</div>
      <div class="agent-meta">
        <div class="agent-name">${escapeHtml(a.role)} (${escapeHtml(a.name)})</div>
        <div class="agent-status ${a.status === 'idle' ? 'idle' : ''}">${escapeHtml(a.status)}</div>
        <div class="agent-task">${escapeHtml(a.current_task || '')}</div>
      </div>
      <div class="agent-controls">
        <label class="toggle">
          <input type="checkbox" data-agent="${a.id}" class="mode-toggle" ${a.mode === 'autopilot' ? 'checked' : ''} />
          ${a.mode === 'autopilot' ? 'Autopilot' : 'HITL'}
        </label>
        <button class="run-btn" data-agent="${a.id}">Run</button>
      </div>
    `;
    list.appendChild(el);
  }
  document.querySelectorAll('.mode-toggle').forEach((t) => {
    t.addEventListener('change', async (e) => {
      const id = e.target.dataset.agent;
      const mode = e.target.checked ? 'autopilot' : 'hitl';
      await api(`/api/agents/${id}/mode`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      loadAgents();
    });
  });
  document.querySelectorAll('.run-btn').forEach((b) => {
    b.addEventListener('click', async () => {
      const id = b.dataset.agent;
      b.textContent = 'Running…';
      b.disabled = true;
      await api(`/api/agents/${id}/run`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setTimeout(loadAll, 800);
    });
  });
}

async function loadApprovals() {
  const items = await api('/api/approvals?status=pending');
  document.getElementById('approval-count').textContent = items.length;
  const list = document.getElementById('approval-list');
  list.innerHTML = '';
  if (items.length === 0) {
    list.innerHTML =
      '<div class="empty">Approval queue is clear. Click "Run" on an agent to draft work.</div>';
    return;
  }
  for (const it of items) {
    const el = document.createElement('div');
    el.className = 'approval';
    el.innerHTML = `
      <div class="approval-type">${escapeHtml(it.type.replace(/_/g, ' '))}</div>
      <div class="approval-title">${escapeHtml(it.title)}</div>
      <div class="approval-body">${escapeHtml(it.draft_content || '')}</div>
      <div class="approval-actions">
        <button class="btn primary" data-id="${it.id}" data-action="approve">Approve &amp; Send</button>
        <button class="btn danger" data-id="${it.id}" data-action="reject">Reject</button>
      </div>
    `;
    list.appendChild(el);
  }
  document.querySelectorAll('.approval-actions button').forEach((b) => {
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const action = b.dataset.action;
      await api(`/api/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      loadAll();
    });
  });
}

async function loadMetrics() {
  const m = await api('/api/metrics');
  document.getElementById('hours-saved').textContent = `${m.hours_saved_this_week} hrs`;
  document.getElementById('open-house').textContent = m.open_house_leads_processed;
  document.getElementById('active-escrow').textContent = m.active_escrow_dates_tracked;
  document.getElementById('integration').textContent = m.integration_status;
  document.getElementById('engine').textContent = `(${m.engine})`;

  const spark = document.getElementById('spark');
  spark.innerHTML = '';
  const data = m.daily_leads || [];
  if (data.length < 2) {
    spark.innerHTML =
      '<text x="100" y="35" text-anchor="middle" fill="#9ca3af" font-size="11">No data yet — run an agent</text>';
    return;
  }
  const max = Math.max(...data.map((d) => d.count), 1);
  const w = 200, h = 60;
  const stepX = w / (data.length - 1);
  const points = data
    .map((d, i) => `${i * stepX},${h - (d.count / max) * (h - 10) - 5}`)
    .join(' ');
  spark.innerHTML = `<polyline fill="none" stroke="#2563eb" stroke-width="2" points="${points}" />`;
}

async function loadAll() {
  try {
    await Promise.all([loadAgents(), loadApprovals(), loadMetrics()]);
  } catch (e) {
    console.error(e);
  }
}

loadAll();
setInterval(loadAll, 5000);
