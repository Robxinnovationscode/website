const $ = (id) => document.getElementById(id);

async function render() {
  const st = await chrome.storage.local.get(['token', 'user', 'sessionActive', 'categories', 'apiBase']);
  if (st.apiBase) $('apiBase').value = st.apiBase;

  if (!st.token) {
    $('loginBox').style.display = 'block';
    $('workBox').style.display = 'none';
    return;
  }

  $('loginBox').style.display = 'none';
  $('workBox').style.display = 'block';
  $('who').textContent = `${st.user?.fullName || 'Employee'} (${st.sessionActive ? 'ACTIVE' : 'OFFLINE'})`;
  $('startBtn').style.display = st.sessionActive ? 'none' : 'block';
  $('endBtn').style.display = st.sessionActive ? 'block' : 'none';

  const entries = Object.entries(st.categories || {});
  $('cats').innerHTML = entries.length
    ? entries
        .sort((a, b) => b[1] - a[1])
        .map(([k, sec]) => `<div class="row"><span>${k}</span><b>${Math.round(sec / 60)}m ${sec % 60}s</b></div>`)
        .join('')
    : 'Start a session to track domain categories.';
}

$('loginBtn').onclick = async () => {
  const apiBase = $('apiBase').value.trim().replace(/\/$/, '');
  const email = $('email').value.trim();
  const password = $('password').value;
  $('msg').textContent = 'Signing in...';
  try {
    const res = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Sign-in failed');
    await chrome.storage.local.set({ token: data.accessToken, user: data.user, apiBase });
    $('msg').textContent = 'Signed in.';
    render();
  } catch (e) {
    $('msg').textContent = e.message;
  }
};

$('startBtn').onclick = async () => {
  const { token, apiBase } = await chrome.storage.local.get(['token', 'apiBase']);
  const res = await fetch(`${apiBase}/work-sessions/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ notes: 'Started from Chrome Extension' }),
  });
  if (res.ok) {
    await chrome.storage.local.set({ sessionActive: true, categories: {} });
    $('msg').textContent = 'Work session started.';
    render();
  } else {
    const err = await res.json();
    $('msg').textContent = err.message || 'Could not start session';
  }
};

$('endBtn').onclick = async () => {
  const { token, apiBase } = await chrome.storage.local.get(['token', 'apiBase']);
  const res = await fetch(`${apiBase}/work-sessions/end`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.ok) {
    await chrome.storage.local.set({ sessionActive: false });
    $('msg').textContent = 'Work session ended and saved.';
    render();
  }
};

$('logoutBtn').onclick = async () => {
  await chrome.storage.local.clear();
  render();
};

render();
