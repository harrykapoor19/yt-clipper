const SERVER = 'http://localhost:8899';

const $ = (id) => document.getElementById(id);

async function checkServer() {
  try {
    const res = await fetch(`${SERVER}/health`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      $('statusDot').classList.add('connected');
      $('statusText').textContent = 'Server running';
      $('clipBtn').disabled = false;
      return true;
    }
  } catch {}
  $('statusDot').classList.remove('connected');
  $('statusText').textContent = 'Server offline';
  $('clipBtn').disabled = true;
  return false;
}

// Auto-fill URL from current tab
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs[0];
  if (tab?.url?.includes('youtube.com/watch')) {
    $('urlInput').value = tab.url.split('&')[0];
  }
});

// Load any pending clip from content script
chrome.storage.local.get(['pendingClip'], (data) => {
  if (data.pendingClip) {
    $('urlInput').value = data.pendingClip.url || $('urlInput').value;
    $('startInput').value = data.pendingClip.start || '';
    $('endInput').value = data.pendingClip.end || '';
    chrome.storage.local.remove('pendingClip');
  }
});

$('clipBtn').addEventListener('click', async () => {
  const url = $('urlInput').value.trim();
  const start = $('startInput').value.trim();
  const end = $('endInput').value.trim();

  if (!url) return showError('Enter a YouTube URL');
  if (!start || !end) return showError('Enter start and end times');

  $('clipBtn').disabled = true;
  $('error').classList.remove('active');
  $('progress').classList.add('active');
  $('progressText').textContent = 'Downloading & clipping...';
  $('progressBar').style.width = '30%';

  try {
    const res = await fetch(`${SERVER}/clip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, start, end }),
    });

    $('progressBar').style.width = '80%';

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || 'Clip failed');
    }

    $('progressText').textContent = 'Saving file...';
    $('progressBar').style.width = '95%';

    const blob = await res.blob();
    const filename = `clip_${start.replace(/:/g, '')}-${end.replace(/:/g, '')}.mp4`;
    const blobUrl = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(blobUrl);

    $('progressText').textContent = 'Done!';
    $('progressBar').style.width = '100%';

    setTimeout(() => {
      $('progress').classList.remove('active');
      $('clipBtn').disabled = false;
    }, 2000);
  } catch (err) {
    showError(err.message);
    $('progress').classList.remove('active');
    $('clipBtn').disabled = false;
  }
});

function showError(msg) {
  $('error').textContent = msg;
  $('error').classList.add('active');
}

checkServer();
