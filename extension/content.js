(() => {
  const SERVER = 'http://localhost:8899';
  let state = { recording: false, startTime: null, endTime: null, panelOpen: false };

  function getVideo() {
    return document.querySelector('video.html5-main-video') || document.querySelector('video');
  }

  function formatTime(seconds) {
    const s = Math.floor(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  function parseTime(str) {
    const parts = str.split(':').map(Number);
    if (parts.some(isNaN)) return null;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0];
  }

  function getCurrentUrl() {
    const url = new URL(window.location.href);
    return `https://www.youtube.com/watch?v=${url.searchParams.get('v')}`;
  }

  function injectUI() {
    if (document.getElementById('ytc-trigger')) return;

    // Floating button
    const trigger = document.createElement('button');
    trigger.id = 'ytc-trigger';
    trigger.title = 'YT Clipper (Alt+S)';
    trigger.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="5"/></svg>`;
    trigger.addEventListener('click', togglePanel);
    document.body.appendChild(trigger);

    // Panel
    const overlay = document.createElement('div');
    overlay.id = 'ytc-overlay';
    overlay.style.display = 'none';
    overlay.innerHTML = `
      <div id="ytc-panel">
        <div class="ytc-header">
          <span class="ytc-title">YT Clipper</span>
          <button class="ytc-close" id="ytc-close-btn">&times;</button>
        </div>
        <div class="ytc-times">
          <div class="ytc-time-box">
            <span class="ytc-time-label">Start</span>
            <input class="ytc-time-input" id="ytc-start" placeholder="0:00" value="--:--">
          </div>
          <div class="ytc-time-box">
            <span class="ytc-time-label">End</span>
            <input class="ytc-time-input" id="ytc-end" placeholder="0:00" value="--:--">
          </div>
        </div>
        <div class="ytc-btn-row" id="ytc-actions">
          <button class="ytc-btn ytc-btn-record" id="ytc-record-btn">Start</button>
        </div>
        <div class="ytc-status" id="ytc-status">Press Start or Alt+S</div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById('ytc-close-btn').addEventListener('click', togglePanel);
    document.getElementById('ytc-record-btn').addEventListener('click', handleRecord);
  }

  function togglePanel() {
    state.panelOpen = !state.panelOpen;
    const overlay = document.getElementById('ytc-overlay');
    const trigger = document.getElementById('ytc-trigger');
    overlay.style.display = state.panelOpen ? 'block' : 'none';
    trigger.style.display = state.panelOpen ? 'none' : 'flex';
  }

  function handleRecord() {
    const video = getVideo();
    if (!video) return;

    if (!state.recording && state.endTime === null) {
      // Start recording
      state.recording = true;
      state.startTime = video.currentTime;
      state.endTime = null;
      updateUI();
    } else if (state.recording) {
      // Stop recording
      state.recording = false;
      state.endTime = video.currentTime;
      if (state.endTime < state.startTime) {
        const tmp = state.startTime;
        state.startTime = state.endTime;
        state.endTime = tmp;
      }
      updateUI();
    }
  }

  function updateUI() {
    const startEl = document.getElementById('ytc-start');
    const endEl = document.getElementById('ytc-end');
    const actionsEl = document.getElementById('ytc-actions');
    const statusEl = document.getElementById('ytc-status');

    startEl.value = state.startTime !== null ? formatTime(state.startTime) : '--:--';
    endEl.value = state.endTime !== null ? formatTime(state.endTime) : '--:--';

    if (state.recording) {
      actionsEl.innerHTML = `<button class="ytc-btn ytc-btn-record recording" id="ytc-stop-btn"><span class="ytc-recording-dot"></span>Stop</button>`;
      document.getElementById('ytc-stop-btn').addEventListener('click', handleRecord);
      statusEl.textContent = 'Recording...';

      // Live update end time while recording
      if (!state._interval) {
        state._interval = setInterval(() => {
          const v = getVideo();
          if (v && state.recording) {
            endEl.value = formatTime(v.currentTime);
          }
        }, 500);
      }
    } else if (state.endTime !== null) {
      clearInterval(state._interval);
      state._interval = null;

      actionsEl.innerHTML = `
        <button class="ytc-btn ytc-btn-clip" id="ytc-clip-btn">Clip</button>
        <button class="ytc-btn ytc-btn-reset" id="ytc-reset-btn">Reset</button>
      `;
      document.getElementById('ytc-clip-btn').addEventListener('click', handleClip);
      document.getElementById('ytc-reset-btn').addEventListener('click', handleReset);
      statusEl.textContent = 'Edit times if needed, then Clip';

      // Allow editing
      startEl.readOnly = false;
      endEl.readOnly = false;
    } else {
      clearInterval(state._interval);
      state._interval = null;
      actionsEl.innerHTML = `<button class="ytc-btn ytc-btn-record" id="ytc-record-btn">Start</button>`;
      document.getElementById('ytc-record-btn').addEventListener('click', handleRecord);
      statusEl.textContent = 'Press Start or Alt+S';
    }
  }

  function handleReset() {
    state.recording = false;
    state.startTime = null;
    state.endTime = null;
    updateUI();
  }

  async function handleClip() {
    const startInput = document.getElementById('ytc-start').value.trim();
    const endInput = document.getElementById('ytc-end').value.trim();
    const statusEl = document.getElementById('ytc-status');

    const start = parseTime(startInput);
    const end = parseTime(endInput);
    if (start === null || end === null) {
      statusEl.textContent = 'Invalid time format';
      return;
    }

    statusEl.innerHTML = '<span class="ytc-recording-dot"></span> Downloading & clipping...';
    const clipBtn = document.getElementById('ytc-clip-btn');
    if (clipBtn) clipBtn.disabled = true;

    try {
      const res = await fetch(`${SERVER}/clip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: getCurrentUrl(),
          start: startInput,
          end: endInput,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Clip failed');
      }

      const blob = await res.blob();
      const filename = `clip_${startInput.replace(/:/g, '')}-${endInput.replace(/:/g, '')}.mp4`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      statusEl.textContent = 'Saved! Ready for next clip.';
      setTimeout(handleReset, 3000);
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
      if (clipBtn) clipBtn.disabled = false;
    }
  }

  // Keyboard shortcut: Alt+S
  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 's') {
      e.preventDefault();
      if (!state.panelOpen) togglePanel();
      handleRecord();
    }
  });

  // Watch for YT navigation (SPA)
  function init() {
    if (window.location.pathname === '/watch') {
      injectUI();
    }
  }

  init();
  const observer = new MutationObserver(() => {
    if (window.location.pathname === '/watch' && !document.getElementById('ytc-trigger')) {
      init();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
