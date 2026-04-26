
const API_BASE = 'http://localhost:5000/api';  // Change to your server URL
let currentUser = null;
let editingTaskId = null;

// ── In-memory data store (demo mode — no real backend needed) ──
const store = {
  users: [
    { id: 'u1', name: 'Alice Smith', email: 'admin@smarttasker.com', password: 'password123', role: 'admin' },
    { id: 'u2', name: 'Bob Johnson', email: 'bob@smarttasker.com', password: 'password123', role: 'member' },
  ],
  tasks: [
    { id: 't1', title: 'Set up project repository', description: 'Create GitHub repo and push initial code.', status: 'done', priority: 'high', owner: 'u1', dueDate: '2025-04-01', createdAt: new Date().toISOString(), attachments: [], tags: [] },
    { id: 't2', title: 'Design database schema', description: 'Model Users, Tasks, Teams collections in MongoDB.', status: 'done', priority: 'high', owner: 'u1', dueDate: '2025-04-05', createdAt: new Date().toISOString(), attachments: [], tags: [] },
    { id: 't3', title: 'Implement authentication API', description: 'JWT-based login and registration endpoints.', status: 'in-progress', priority: 'high', owner: 'u1', dueDate: '2025-04-15', createdAt: new Date().toISOString(), attachments: [], tags: ['backend'] },
    { id: 't4', title: 'Build task CRUD endpoints', description: 'Create, read, update, delete tasks via REST API.', status: 'in-progress', priority: 'medium', owner: 'u1', dueDate: '2025-04-18', createdAt: new Date().toISOString(), attachments: [], tags: ['backend'] },
    { id: 't5', title: 'Write unit tests', description: 'Jest tests for all API routes with at least 60% coverage.', status: 'todo', priority: 'medium', owner: 'u1', dueDate: '2025-04-25', createdAt: new Date().toISOString(), attachments: [], tags: ['testing'] },
    { id: 't6', title: 'Setup CI/CD pipeline', description: 'Configure GitHub Actions for build and test automation.', status: 'todo', priority: 'low', owner: 'u1', dueDate: '2025-04-28', createdAt: new Date().toISOString(), attachments: [], tags: ['devops'] },
  ],
  teams: [
    { id: 'tm1', name: 'Core Development', description: 'Main engineering team', owner: 'u1', members: [{ userId: 'u1', name: 'Alice Smith', role: 'admin' }, { userId: 'u2', name: 'Bob Johnson', role: 'member' }] },
  ],
};

// ── Helpers ────────────────────────────────────────────────
function uid() { return Math.random().toString(36).slice(2, 11); }

function showAlert(containerId, msg, type = 'error') {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `<div class="alert alert-${type}">${msg}</div>`;
  setTimeout(() => { el.innerHTML = ''; }, 4000);
}

function statusBadge(s) {
  const map = { 'todo': 'badge-todo', 'in-progress': 'badge-in-progress', 'done': 'badge-done' };
  const label = { 'todo': 'To Do', 'in-progress': 'In Progress', 'done': 'Done' };
  return `<span class="badge ${map[s] || ''}">${label[s] || s}</span>`;
}

function priorityBadge(p) {
  const map = { low: 'badge-low', medium: 'badge-medium', high: 'badge-high' };
  return `<span class="badge ${map[p] || ''}">${p}</span>`;
}

function getHour() { return new Date().getHours(); }
function greeting() {
  const h = getHour();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

// ── Auth ───────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.auth-tab').forEach((t, i) => t.classList.toggle('active', (i === 0) === (tab === 'login')));
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  document.getElementById('auth-alert').innerHTML = '';
}

function login() {
  const email = document.getElementById('login-email').value.trim();
  const pwd = document.getElementById('login-password').value;
  const user = store.users.find(u => u.email === email && u.password === pwd);
  if (!user) { showAlert('auth-alert', 'Invalid email or password'); return; }
  currentUser = user;
  initApp();
}

function register() {
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const pwd = document.getElementById('reg-password').value;
  if (!name || !email || !pwd) { showAlert('auth-alert', 'All fields are required'); return; }
  if (pwd.length < 6) { showAlert('auth-alert', 'Password must be at least 6 characters'); return; }
  if (store.users.find(u => u.email === email)) { showAlert('auth-alert', 'Email already registered'); return; }
  const user = { id: uid(), name, email, password: pwd, role: 'member' };
  store.users.push(user);
  currentUser = user;
  showAlert('auth-alert', 'Account created! Welcome aboard.', 'success');
  setTimeout(initApp, 800);
}

function logout() {
  currentUser = null;
  document.getElementById('auth-section').classList.remove('hidden');
  document.getElementById('app-section').classList.add('hidden');
}

// ── App Init ───────────────────────────────────────────────
function initApp() {
  document.getElementById('auth-section').classList.add('hidden');
  document.getElementById('app-section').classList.remove('hidden');
  document.getElementById('sidebar-name').textContent = currentUser.name;
  document.getElementById('sidebar-email').textContent = currentUser.email;
  document.getElementById('sidebar-avatar').textContent = currentUser.name[0].toUpperCase();
  showPage('dashboard');
}

function showPage(page) {
  ['dashboard', 'tasks', 'board', 'teams'].forEach(p =>
    document.getElementById(`page-${p}`).classList.toggle('hidden', p !== page)
  );
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => {
    if (n.textContent.toLowerCase().includes(page === 'dashboard' ? 'dashboard' :
        page === 'tasks' ? 'my task' : page === 'board' ? 'board' : 'team')) {
      n.classList.add('active');
    }
  });
  if (page === 'dashboard') renderDashboard();
  if (page === 'tasks') renderTaskList();
  if (page === 'board') renderBoard();
  if (page === 'teams') renderTeams();
}

// ── Dashboard ──────────────────────────────────────────────
function renderDashboard() {
  const myTasks = store.tasks.filter(t => t.owner === currentUser.id);
  const todo = myTasks.filter(t => t.status === 'todo').length;
  const inprog = myTasks.filter(t => t.status === 'in-progress').length;
  const done = myTasks.filter(t => t.status === 'done').length;
  const total = myTasks.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById('dash-greeting').textContent = `${greeting()}, ${currentUser.name.split(' ')[0]}! `;
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-todo').textContent = todo;
  document.getElementById('stat-progress').textContent = inprog;
  document.getElementById('stat-done').textContent = done;
  document.getElementById('stat-pct').textContent = `${pct}%`;
  document.getElementById('progress-fill').style.width = pct + '%';

  const recent = myTasks.slice(-5).reverse();
  document.getElementById('recent-tasks').innerHTML = recent.length
    ? recent.map(t => `<div class="task-card" onclick="openTaskModal('${t.id}')">
        <div class="task-title">${t.title}</div>
        <div class="task-meta">${statusBadge(t.status)}${priorityBadge(t.priority)}</div>
      </div>`).join('')
    : '<p style="color:var(--muted);font-size:.9rem">No tasks yet. Create your first one!</p>';
}

// ── Task List ──────────────────────────────────────────────
function renderTaskList() {
  const sf = document.getElementById('filter-status')?.value || '';
  const pf = document.getElementById('filter-priority')?.value || '';
  let tasks = store.tasks.filter(t => t.owner === currentUser.id);
  if (sf) tasks = tasks.filter(t => t.status === sf);
  if (pf) tasks = tasks.filter(t => t.priority === pf);

  document.getElementById('task-list').innerHTML = tasks.length
    ? tasks.map(t => `
      <div class="task-card" style="display:flex;justify-content:space-between;align-items:flex-start">
        <div style="flex:1" onclick="openTaskModal('${t.id}')">
          <div class="task-title">${t.title}</div>
          ${t.description ? `<div style="font-size:.82rem;color:var(--muted);margin-bottom:.4rem">${t.description.slice(0,80)}${t.description.length>80?'…':''}</div>` : ''}
          <div class="task-meta">${statusBadge(t.status)}${priorityBadge(t.priority)}
            ${t.dueDate ? `<span style="font-size:.75rem;color:var(--muted)">📅 ${t.dueDate}</span>` : ''}
            ${t.attachments.length ? `<span style="font-size:.75rem;color:var(--muted)">📎 ${t.attachments.length}</span>` : ''}
          </div>
        </div>
        <div class="flex gap-2" style="margin-left:.75rem;flex-shrink:0">
          <select class="btn btn-sm btn-secondary" style="padding:.3rem .5rem" onchange="quickUpdateStatus('${t.id}', this.value)">
            <option value="todo" ${t.status==='todo'?'selected':''}>To Do</option>
            <option value="in-progress" ${t.status==='in-progress'?'selected':''}>In Progress</option>
            <option value="done" ${t.status==='done'?'selected':''}>Done</option>
          </select>
          <button class="btn btn-sm btn-danger" onclick="deleteTask('${t.id}')">🗑</button>
        </div>
      </div>`).join('')
    : '<div class="card" style="text-align:center;padding:2rem;color:var(--muted)">No tasks found. Create your first task!</div>';
}

function quickUpdateStatus(id, status) {
  const task = store.tasks.find(t => t.id === id);
  if (task) { task.status = status; renderDashboard(); }
}

// ── Board ──────────────────────────────────────────────────
function renderBoard() {
  const myTasks = store.tasks.filter(t => t.owner === currentUser.id);
  const cols = { todo: 'col-todo', 'in-progress': 'col-progress', done: 'col-done' };
  const cnts = { todo: 'cnt-todo', 'in-progress': 'cnt-progress', done: 'cnt-done' };

  Object.keys(cols).forEach(s => {
    const group = myTasks.filter(t => t.status === s);
    document.getElementById(cnts[s]).textContent = group.length;
    document.getElementById(cols[s]).innerHTML = group.map(t => `
      <div class="task-card" onclick="openTaskModal('${t.id}')">
        <div class="task-title">${t.title}</div>
        <div class="task-meta">${priorityBadge(t.priority)}
          ${t.dueDate ? `<span style="font-size:.72rem;color:var(--muted)">📅 ${t.dueDate}</span>` : ''}
        </div>
      </div>`).join('');
  });
}

// ── Teams ──────────────────────────────────────────────────
function renderTeams() {
  const myTeams = store.teams.filter(t => t.owner === currentUser.id || t.members.some(m => m.userId === currentUser.id));
  document.getElementById('teams-grid').innerHTML = myTeams.length
    ? myTeams.map(t => `
      <div class="team-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div>
            <h3>👥 ${t.name}</h3>
            <p style="font-size:.82rem;color:var(--muted);margin-bottom:.75rem">${t.description || 'No description'}</p>
          </div>
          ${t.owner === currentUser.id ? `<button class="btn btn-sm btn-danger" onclick="deleteTeam('${t.id}')">🗑</button>` : ''}
        </div>
        <div class="flex gap-2" style="flex-wrap:wrap">
          ${t.members.map(m => `<span class="member-chip">${m.name} ${m.role === 'admin' ? '👑' : ''}</span>`).join('')}
        </div>
        ${t.owner === currentUser.id ? `
          <div class="flex gap-2 mt-3">
            <input type="email" placeholder="Add member by email" id="add-mem-${t.id}" style="flex:1;font-size:.82rem;padding:.4rem .7rem"/>
            <button class="btn btn-sm btn-primary" onclick="addMember('${t.id}')">Add</button>
          </div>` : ''}
      </div>`).join('')
    : '<div class="card" style="text-align:center;padding:2rem;color:var(--muted)">No teams yet. Create your first team!</div>';
}

function addMember(teamId) {
  const email = document.getElementById(`add-mem-${teamId}`).value.trim();
  const user = store.users.find(u => u.email === email);
  if (!user) { alert('User not found'); return; }
  const team = store.teams.find(t => t.id === teamId);
  if (team.members.find(m => m.userId === user.id)) { alert('Already a member'); return; }
  team.members.push({ userId: user.id, name: user.name, role: 'member' });
  renderTeams();
}

function deleteTeam(id) {
  if (!confirm('Delete this team?')) return;
  store.teams = store.teams.filter(t => t.id !== id);
  renderTeams();
}

// ── Task Modal ────────────────────────────────────────────
function openTaskModal(taskId = null) {
  editingTaskId = taskId;
  const task = taskId ? store.tasks.find(t => t.id === taskId) : null;
  document.getElementById('task-modal-title').textContent = task ? 'Edit Task' : 'New Task';
  document.getElementById('task-title').value = task?.title || '';
  document.getElementById('task-desc').value = task?.description || '';
  document.getElementById('task-status').value = task?.status || 'todo';
  document.getElementById('task-priority').value = task?.priority || 'medium';
  document.getElementById('task-due').value = task?.dueDate || '';
  document.getElementById('task-modal').classList.remove('hidden');
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
  editingTaskId = null;
}

function saveTask() {
  const title = document.getElementById('task-title').value.trim();
  if (!title) { showAlert('task-modal-alert', 'Title is required'); return; }

  const data = {
    title,
    description: document.getElementById('task-desc').value.trim(),
    status: document.getElementById('task-status').value,
    priority: document.getElementById('task-priority').value,
    dueDate: document.getElementById('task-due').value,
    owner: currentUser.id,
    attachments: [],
    tags: [],
    createdAt: new Date().toISOString(),
  };

  // Handle file attachment (demo — store filename only)
  const fileInput = document.getElementById('task-file');
  if (fileInput.files.length > 0) {
    data.attachments = [{ filename: fileInput.files[0].name, uploadedAt: new Date().toISOString() }];
  }

  if (editingTaskId) {
    const idx = store.tasks.findIndex(t => t.id === editingTaskId);
    if (idx > -1) {
      const existing = store.tasks[idx];
      store.tasks[idx] = { ...existing, ...data, attachments: [...existing.attachments, ...data.attachments] };
    }
  } else {
    store.tasks.push({ id: uid(), ...data });
  }

  closeTaskModal();
  // Refresh whichever page is visible
  const active = ['dashboard','tasks','board','teams'].find(p => !document.getElementById(`page-${p}`).classList.contains('hidden'));
  if (active) showPage(active);
}

function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  store.tasks = store.tasks.filter(t => t.id !== id);
  renderTaskList();
  renderDashboard();
}

// ── Team Modal ────────────────────────────────────────────
function openTeamModal() {
  document.getElementById('team-name').value = '';
  document.getElementById('team-desc').value = '';
  document.getElementById('team-member-email').value = '';
  document.getElementById('team-modal').classList.remove('hidden');
}

function closeTeamModal() {
  document.getElementById('team-modal').classList.add('hidden');
}

function saveTeam() {
  const name = document.getElementById('team-name').value.trim();
  if (!name) { showAlert('team-modal-alert', 'Team name is required'); return; }
  const memberEmail = document.getElementById('team-member-email').value.trim();
  const members = [{ userId: currentUser.id, name: currentUser.name, role: 'admin' }];
  if (memberEmail) {
    const u = store.users.find(u => u.email === memberEmail);
    if (u && u.id !== currentUser.id) members.push({ userId: u.id, name: u.name, role: 'member' });
  }
  store.teams.push({
    id: uid(),
    name,
    description: document.getElementById('team-desc').value.trim(),
    owner: currentUser.id,
    members,
  });
  closeTeamModal();
  renderTeams();
}

// ── Close modals on overlay click ─────────────────────────
document.getElementById('task-modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeTaskModal(); });
document.getElementById('team-modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeTeamModal(); });

// ── Keyboard shortcuts ─────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeTaskModal(); closeTeamModal(); }
});
