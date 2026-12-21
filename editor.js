(() => {
  const form = document.getElementById('editor');
  const panel = document.getElementById('work-panel');
  const showPanel = document.getElementById('show-panel');
  const hidePanel = document.getElementById('hide-panel');
  const greeting = document.getElementById('greeting-text');
  const poem = document.getElementById('poem-text');
  const template = document.getElementById('tree-template');
  const themes = document.getElementById('tree-themes');
  const silverOptions = document.getElementById('silver-options');
  const silverTheme = document.getElementById('silver-theme');
  const fireworksOptions = document.getElementById('fireworks-options');
  const fireworksTheme = document.getElementById('fireworks-theme');
  const photoFile = document.getElementById('photo-file');
  const photoList = document.getElementById('photo-list');
  const photoCount = document.getElementById('photo-count');
  const photoFeedback = document.getElementById('photo-feedback');
  const addPhotos = document.getElementById('add-photos');
  const photos = [];
  const photoLimit = 6;
  const musicMode = document.getElementById('music-mode');
  const picker = document.getElementById('music-picker');
  const musicFile = document.getElementById('music-file');
  const musicCaption = document.getElementById('music-caption');
  const previewButton = document.getElementById('preview-button');
  const exportButton = document.getElementById('export-button');
  const status = document.getElementById('editor-status');
  const previewAudio = new Audio();
  previewAudio.volume = 0.5;
  previewAudio.loop = true;
  window.noelPreviewAudio = previewAudio;
  let previewAudioFile;
  let previewAudioUrl;
  let frame = document.getElementById('preview');
  let assetsRequest;
  let audioRequest;
  let busy = false;
  let readingPhotos = false;

  function setPanel(open) {
    panel.hidden = !open;
    showPanel.hidden = open;
    showPanel.setAttribute('aria-expanded', String(open));
    (open ? hidePanel : showPanel).focus();
  }

  showPanel.addEventListener('click', () => setPanel(true));
  hidePanel.addEventListener('click', () => setPanel(false));

  function showTemplateOptions() {
    themes.hidden = themes.disabled = template.value !== 'heart';
    silverOptions.hidden = template.value !== 'silver';
    fireworksOptions.hidden = template.value !== 'fireworks';
    updateActionButtons();
  }

  template.addEventListener('change', showTemplateOptions);
  showTemplateOptions();

  function updateActionButtons() {
    previewButton.disabled = exportButton.disabled = busy || readingPhotos;
  }

  function renderPhotoList() {
    photoCount.textContent = photos.length + ' / ' + photoLimit;
    addPhotos.disabled = readingPhotos || photos.length >= photoLimit;
    photoList.hidden = photos.length === 0;
    photoList.replaceChildren(...photos.map((photo, index) => {
      const row = document.createElement('li');
      const thumb = document.createElement('img');
      thumb.src = photo.src;
      thumb.alt = '';
      const name = document.createElement('span');
      name.className = 'photo-name';
      name.textContent = name.title = photo.name;
      const remove = document.createElement('button');
      remove.textContent = '删除';
      remove.type = 'button';
      remove.className = 'quiet';
      remove.setAttribute('aria-label', '删除 ' + photo.name);
      remove.addEventListener('click', () => {
        photos.splice(index, 1);
        photoFeedback.textContent = '已删除 ' + photo.name;
        renderPhotoList();
        (photoList.children[index]?.lastElementChild || addPhotos).focus();
      });
      row.append(thumb, name, remove);
      return row;
    }));
  }

  async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const ratio = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff8ec';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return { name: file.name, src: canvas.toDataURL('image/jpeg', 0.9), aspect: canvas.width / canvas.height };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  addPhotos.addEventListener('click', () => photoFile.click());
  photoFile.addEventListener('change', async () => {
    const files = Array.from(photoFile.files);
    photoFile.value = '';
    if (!files.length || readingPhotos) return;
    const available = photoLimit - photos.length;
    readingPhotos = addPhotos.disabled = true;
    updateActionButtons();
    photoFeedback.textContent = '正在读取照片…';
    const results = await Promise.allSettled(files.slice(0, available).map(readPhoto));
    for (const result of results) {
      if (result.status === 'fulfilled') photos.push(result.value);
    }
    const failed = results.filter(result => result.status === 'rejected').length;
    const messages = ['已添加 ' + (results.length - failed) + ' 张'];
    if (files.length > available) messages.push('最多可挂 ' + photoLimit + ' 张');
    if (failed) messages.push(failed + ' 张无法读取，请使用 JPG、PNG 或 WebP');
    photoFeedback.textContent = messages.join('。');
    readingPhotos = false;
    updateActionButtons();
    renderPhotoList();
  });

  function report(message, state = 'ready') {
    status.textContent = message;
    status.dataset.state = state;
  }

  function showMusicPicker() {
    const custom = musicMode.value === 'custom';
    picker.hidden = !custom;
    musicFile.required = custom;
  }

  musicMode.addEventListener('change', showMusicPicker);
  musicFile.addEventListener('change', () => {
    audioRequest = undefined;
    const file = musicFile.files[0];
    musicCaption.textContent = file?.name || '';
    musicCaption.hidden = !file;
  });
  showMusicPicker();

  function loadAssets() {
    if (!assetsRequest) {
      assetsRequest = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'editor-assets.js';
        script.onload = () => {
          if (window.noelExportAssets?.scene) resolve(window.noelExportAssets);
          else reject(new Error('作品资源包格式有误。'));
        };
        script.onerror = () => reject(new Error('找不到作品资源包，请保留项目文件夹中的文件。'));
        document.head.append(script);
      }).catch(error => {
        assetsRequest = undefined;
        throw error;
      });
    }
    return assetsRequest;
  }

  function fileAsAudio(file) {
    if (audioRequest?.file !== file) {
      const data = new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const types = {mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
            ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac'};
          const extension = file.name.split('.').at(-1).toLowerCase();
          const mime = /^audio\/[a-z0-9.+-]+$/i.test(file.type) ? file.type : types[extension];
          if (!mime || typeof reader.result !== 'string') {
            reject(new Error('请选择浏览器支持的音频文件。'));
            return;
          }
          resolve(reader.result.replace(/^data:[^;,]*/, 'data:' + mime));
        };
        reader.onerror = () => reject(new Error('读取音乐文件失败，请重新选择。'));
        reader.readAsDataURL(file);
      });
      audioRequest = { file, data };
    }
    return audioRequest.data;
  }

  function writePoem(doc, words) {
    const copy = doc.querySelector('.poem-copy');
    copy.replaceChildren();
    const paragraphs = words.trim().split(/\n[ \t]*\n+/u).filter(Boolean);
    if (paragraphs.length === 0) {
      const region = copy.closest('.wish-panel');
      region.setAttribute('aria-hidden', 'true');
      region.querySelector('.poem-window').removeAttribute('tabindex');
      return;
    }

    for (const [index, paragraph] of paragraphs.entries()) {
      const element = doc.createElement('p');
      if (index === 0 && /^to\s*[:：]/iu.test(paragraph)) element.className = 'wish-to';
      if (/^(圣诞快乐|merry christmas)[！!]?$/iu.test(paragraph)) element.className = 'wish-salute';
      for (const [lineIndex, line] of paragraph.split('\n').entries()) {
        if (lineIndex > 0) element.append(doc.createElement('br'));
        element.append(doc.createTextNode(line.trim()));
      }
      copy.append(element);
    }
  }

  function scriptText(source) {
    return source.replace(/<\/script/gi, '<\\/script');
  }

  function buildDocument(settings, assets, audio, previewing) {
    const doc = new DOMParser().parseFromString(assets.scene, 'text/html');
    doc.documentElement.dataset.treeTemplate = settings.template;
    doc.documentElement.dataset.treeTheme = settings.theme;
    if (settings.photos.length) {
      const photoData = doc.createElement('script');
      photoData.id = 'tree-photos';
      photoData.type = 'application/json';
      photoData.textContent = JSON.stringify(settings.photos);
      doc.head.append(photoData);
    }
    doc.title = settings.greeting;
    doc.querySelector('#handwritten-greeting').textContent = settings.greeting;
    writePoem(doc, settings.poem);
    doc.querySelectorAll('link[rel="stylesheet"]').forEach(link => link.remove());

    if (audio) {
      const soundtrack = doc.querySelector('#soundtrack');
      soundtrack.setAttribute('src', audio);
      if (previewing) {
        doc.documentElement.dataset.previewAudio = 'true';
        soundtrack.preload = 'none';
      }
    } else {
      doc.querySelector('#soundtrack').remove();
      doc.querySelector('#sound-toggle').remove();
    }

    const notices = [];
    for (const script of doc.querySelectorAll('script[src]')) {
      const path = script.getAttribute('src');
      if ((path === 'music.js' && !audio) || (path === 'silver.js' && settings.template !== 'silver') ||
          (path === 'fireworks.js' && settings.template !== 'fireworks') ||
          (path === 'vendor/hanzi-medians.js' && !/\p{Script=Han}/u.test(settings.greeting))) {
        script.remove();
        continue;
      }
      if (typeof assets.scripts[path] !== 'string') throw new Error('缺少作品脚本：' + path);
      script.removeAttribute('src');
      script.textContent = '\n' + scriptText(assets.scripts[path]) + '\n';
      if (assets.notices[path]) notices.push(assets.notices[path].trim());
    }
    if (notices.length) {
      const credits = doc.createElement('script');
      credits.id = 'third-party-notices';
      credits.type = 'text/plain';
      credits.textContent = '\n' + scriptText(notices.join('\n\n')) + '\n';
      doc.head.append(credits);
    }

    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  }

  function startPreviewMusic(mode, file) {
    const oldScene = frame.contentDocument;
    const oldAudio = oldScene?.getElementById('soundtrack');
    if (oldAudio && !oldScene.documentElement.dataset.previewAudio) {
      previewAudio.muted = oldAudio.muted;
      oldAudio.pause();
    }
    previewAudio.pause();
    if (mode === 'none') return;
    if (previewAudioFile !== file || !previewAudio.hasAttribute('src')) {
      if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
      previewAudioFile = file;
      previewAudioUrl = file ? URL.createObjectURL(file) : undefined;
      previewAudio.src = previewAudioUrl || 'soundtrack.mp3';
    }
    previewAudio.currentTime = 0;
    previewAudio.play().catch(() => {});
  }

  function playPreview(html) {
    const replacement = frame.cloneNode(false);
    replacement.removeAttribute('src');
    replacement.srcdoc = html;
    replacement.addEventListener('load', () => {
      if (frame === replacement && !busy) report('已更新预览，动画从头播放。');
    }, { once: true });
    frame.replaceWith(replacement);
    frame = replacement;
  }

  function download(html) {
    const file = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'noel-christmas.html';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function apply(action) {
    if (previewButton.disabled || !form.reportValidity()) return;
    const isSilver = template.value === 'silver';
    const settings = {
      greeting: greeting.value.trim(),
      poem: poem.value.replace(/\r\n?/gu, '\n'),
      template: template.value,
      theme: isSilver ? silverTheme.value : template.value === 'fireworks' ? fireworksTheme.value : form.elements['tree-theme'].value,
      photos: photos.map(({ src, aspect }) => ({ src, aspect })),
      mode: musicMode.value
    };
    if (!settings.greeting) {
      report('请填写左侧手写文字。', 'error');
      greeting.focus();
      return;
    }

    const selectedFile = musicFile.files[0];
    if (action === 'preview') startPreviewMusic(settings.mode, settings.mode === 'custom' ? selectedFile : undefined);
    busy = true;
    updateActionButtons();
    report(action === 'preview' ? '正在更新预览…' : '正在打包 HTML…');
    try {
      const [assets, custom] = await Promise.all([
        loadAssets(),
        settings.mode === 'custom' ? fileAsAudio(selectedFile) : undefined
      ]);
      const audio = settings.mode === 'default' ? assets.audio : custom;
      const html = buildDocument(settings, assets, audio, action === 'preview');
      if (action === 'preview') playPreview(html);
      else {
        download(html);
        report('已开始下载，可离线打开成品 HTML。');
      }
    } catch (error) {
      report(error.message || '操作失败，请重试。', 'error');
    } finally {
      busy = false;
      updateActionButtons();
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    void apply('preview');
  });
  exportButton.addEventListener('click', () => { void apply('export'); });
})();
