const STORAGE_KEYS = {
  token: 'githubToken',
  isPublic: 'gistIsPublic'
};

function $(id) {
  return document.getElementById(id);
}

function chromeAsync(register) {
  return new Promise((resolve, reject) => {
    try {
      register((result) => {
        const err = chrome.runtime.lastError;
        if (err) reject(new Error(err.message));
        else resolve(result);
      });
    } catch (e) {
      reject(e);
    }
  });
}

function setStatus(text) {
  $('status').textContent = text;
}

async function load() {
  const stored = await chromeAsync((cb) =>
    chrome.storage.sync.get(
      {
        [STORAGE_KEYS.token]: '',
        [STORAGE_KEYS.isPublic]: false
      },
      cb
    )
  );

  $('token').value = stored[STORAGE_KEYS.token] || '';
  $('isPublic').checked = Boolean(stored[STORAGE_KEYS.isPublic]);

  setStatus('Loaded.');
}

async function save() {
  const token = $('token').value.trim();
  const isPublic = $('isPublic').checked;

  await chromeAsync((cb) =>
    chrome.storage.sync.set(
      {
        [STORAGE_KEYS.token]: token,
        [STORAGE_KEYS.isPublic]: isPublic
      },
      cb
    )
  );

  setStatus('Saved.');
}

async function clearToken() {
  await chromeAsync((cb) =>
    chrome.storage.sync.set(
      {
        [STORAGE_KEYS.token]: ''
      },
      cb
    )
  );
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
