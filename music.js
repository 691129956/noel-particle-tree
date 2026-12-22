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

  // 用户主动点了「静音」之后，就再也不自动放，尊重他的选择
  let userMuted = false;

  button.addEventListener('click', () => {
    if (!audio.paused && !audio.muted) {
      userMuted = true;
      if (audioCtx) {
        audio.pause();
      } else {
        audio.muted = true;
      }
    } else {
      userMuted = false;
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
  // 系统抢占 iOS 音频会话（来电、通知、锁屏）后，回到前台要主动恢复
  function keepSessionAlive() {
    if (audioCtx && audioCtx.state === 'suspended' && !audio.paused) audioCtx.resume();
  }
  for (const ev of ['waiting', 'stalled', 'playing', 'canplay']) {
    audio.addEventListener(ev, keepSessionAlive, { signal: listeners.signal });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      keepSessionAlive();
      if (!audio.paused && !audio.muted) audio.play().catch(() => {});
    }
  }, { signal: listeners.signal });

  // 播放指针停滞超过 3.5s（网络断了 / 缓冲空了 / 会话被挂）时自愈：恢复会话、
  // 必要时重新加载并回到原进度，再续播。
  let lastCt = 0;
  let lastAt = Date.now();
  const watchdog = setInterval(() => {
    if (audio.paused || audio.muted) {
      lastCt = audio.currentTime;
      lastAt = Date.now();
      return;
    }
    if (audio.currentTime > lastCt + 0.01) {
      lastCt = audio.currentTime;
      lastAt = Date.now();
      return;
    }
    if (Date.now() - lastAt < 3500) return;
    lastAt = Date.now();
    keepSessionAlive();
    if (audio.readyState < 3) {
      audio.load();
      try { audio.currentTime = lastCt; } catch (err) {}
    }
    audio.play().catch(() => {});
  }, 1500);
  listeners.signal.addEventListener('abort', () => clearInterval(watchdog));

  window.addEventListener('pagehide', () => listeners.abort(), { once: true });
  update();
  if (!sharedAudio) {
    // 默认开启背景音乐：先尝试自动播放，被浏览器策略挡下就等第一次触摸/按键接着放
    audio.autoplay = true;
    startMusic();
    const unlock = () => {
      if (userMuted || (!audio.paused && !audio.muted)) return;
      audio.muted = false;
      startMusic();
    };
    for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
      document.addEventListener(ev, unlock, { passive: true, signal: listeners.signal });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) unlock();
    }, { signal: listeners.signal });
  }
})();
