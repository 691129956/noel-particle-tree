(() => {
  const local = document.getElementById('soundtrack');
  const button = document.getElementById('sound-toggle');
  const sharedAudio = document.documentElement.dataset.previewAudio === 'true' && window.frameElement
    ? window.parent.noelPreviewAudio : null;
  const audio = sharedAudio || local;
  local.volume = 0.5;
  const listeners = new AbortController();

  function update() {
    const audible = !audio.paused && !audio.muted;
    button.textContent = audible ? '静音' : audio.paused ? '播放音乐' : '开启声音';
    button.setAttribute('aria-label', audible ? '关闭背景音乐' : '开启背景音乐');
  }

  // iOS / 微信内：用 WebAudio 接管 <audio>，把音频会话切到「播放」类别，
  // 否则会跟随系统静音键、或从听筒出声，表现为「点了没声音」。
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let audioCtx = null;

  function routeThroughIOSAudioSession() {
    if (!isIOS || audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = new AC();
      audioCtx.createMediaElementSource(audio).connect(audioCtx.destination);
      if (audioCtx.state === 'suspended') audioCtx.resume();
      window.__noelAudioSession = audioCtx.state;
    } catch (err) {
      audioCtx = null;
    }
  }

  function startMusic() {
    routeThroughIOSAudioSession();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    audio.play().catch(update);
  }

  button.addEventListener('click', () => {
    if (!audio.paused && !audio.muted) {
      if (audioCtx) {
        audio.pause();
      } else {
        audio.muted = true;
      }
    } else {
      audio.muted = false;
      startMusic();
    }
    update();
  });

  for (const event of ['play', 'playing', 'pause', 'volumechange', 'error']) {
    audio.addEventListener(event, update, { signal: listeners.signal });
  }

  // m4a 解不开就退回 mp3；两个都不行就把按钮标成「音乐不可用」
  let fellBack = false;
  audio.addEventListener('error', () => {
    const src = audio.currentSrc || '';
    if (!fellBack && src.indexOf('.m4a') !== -1) {
      fellBack = true;
      audio.src = 'soundtrack.mp3';
      audio.load();
      audio.play().catch(update);
      return;
    }
    button.textContent = '音乐不可用';
  }, { signal: listeners.signal });
  window.addEventListener('pagehide', () => listeners.abort(), { once: true });
  update();
  if (!sharedAudio) {
    audio.autoplay = true;
    startMusic();
  }
})();
