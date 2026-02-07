function copyViaExecCommand(text) {
  const textarea = document.getElementById('clipboard');
  textarea.value = text;

  textarea.focus();
  textarea.select();

  const ok = document.execCommand('copy');
  return ok;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'COPY_TO_CLIPBOARD') return;

  try {
    const ok = copyViaExecCommand(String(msg.text || ''));
    sendResponse({ ok });
  } catch (e) {
    sendResponse({ ok: false, error: e?.message || String(e) });
  }

  // Sync response.
  return false;
});
