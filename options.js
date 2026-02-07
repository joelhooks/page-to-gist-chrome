const STORAGE_KEYS = {
  token: 'githubToken',
  isPublic: 'gistIsPublic'
};

function $(id) {
  return document.getElementById(id);
}

function setStatus(text) {
  $('status').textContent = text;
}

async function load() {
  const stored = await chrome.storage.sync.get({
    [STORAGE_KEYS.token]: '',
    [STORAGE_KEYS.isPublic]: false
  });

  $('token').value = stored[STORAGE_KEYS.token] || '';
  $('isPublic').checked = Boolean(stored[STORAGE_KEYS.isPublic]);

  setStatus('Loaded.');
}

async function save() {
  const token = $('token').value.trim();
  const isPublic = $('isPublic').checked;

  await chrome.storage.sync.set({
    [STORAGE_KEYS.token]: token,
    [STORAGE_KEYS.isPublic]: isPublic
  });

  setStatus('Saved.');
}

async function clearToken() {
  await chrome.storage.sync.set({
    [STORAGE_KEYS.token]: ''
  });
  $('token').value = '';
  setStatus('Token cleared.');
}

function toggleTokenVisibility() {
  const input = $('token');
  const btn = $('toggleToken');

  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = 'Hide';
  } else {
    input.type = 'password';
    btn.textContent = 'Show';
  }
}

$('save').addEventListener('click', () => {
  save().catch((e) => setStatus(`Save failed: ${e?.message || e}`));
});

$('clear').addEventListener('click', () => {
  clearToken().catch((e) => setStatus(`Clear failed: ${e?.message || e}`));
});

$('toggleToken').addEventListener('click', toggleTokenVisibility);

load().catch((e) => setStatus(`Load failed: ${e?.message || e}`));
