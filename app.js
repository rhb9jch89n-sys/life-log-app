'use strict';

const REPO = 'rhb9jch89n-sys/obsidian-vault';
const API_BASE = 'https://api.github.com';
const DISPATCH_URL = `${API_BASE}/repos/${REPO}/dispatches`;
const TOKEN_KEY = 'lifeLogToken';
const DRAFT_KEY = 'lifeLogDraft';
const AUTO_DELAY_MS = 5000;
const MAX_FILE_SIZE = 75 * 1024 * 1024;

const els = {
  setupCard: document.getElementById('setupCard'),
  tokenInput: document.getElementById('tokenInput'),
  saveTokenBtn: document.getElementById('saveTokenBtn'),
  clearTokenBtn: document.getElementById('clearTokenBtn'),
  setupHint: document.getElementById('setupHint'),
  settingsBtn: document.getElementById('settingsBtn'),
  noteInput: document.getElementById('noteInput'),
  saveBtn: document.getElementById('saveBtn'),
  clearBtn: document.getElementById('clearBtn'),
  uploadBtn: document.getElementById('uploadBtn'),
  fileInput: document.getElementById('fileInput'),
  statusBar: document.getElementById('statusBar'),
  lastSaved: document.getElementById('lastSaved'),
  dateLabel: document.getElementById('dateLabel'),
  toast: document.getElementById('toast'),
};

let token = '';
let autoTimer = null;
let countdownTimer = null;
let autoDeadline = 0;
let isComposing = false;
let isSubmitting = false;
let isVerifying = false;
let isUploading = false;
let settingsOpen = false;
let toastTimer = null;

function readLocal(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch (error) {
    return '';
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    // Storage can be unavailable in private mode; the app still works for this session.
  }
}

function removeLocal(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    // Ignore storage errors.
  }
}

function updateDateLabel() {
  try {
    const text = new Intl.DateTimeFormat('zh-CN', {
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }).format(new Date());
    els.dateLabel.textContent = text;
  } catch (error) {
    els.dateLabel.textContent = new Date().toLocaleDateString();
  }
}

function setStatus(text, kind) {
  els.statusBar.textContent = text;
  els.statusBar.className = `status ${kind || 'idle'}`;
}

function showToast(message, kind) {
  els.toast.textContent = message;
  els.toast.className = `toast show ${kind || ''}`.trim();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.className = 'toast';
  }, 3200);
}

function clearAutoTimers() {
  if (autoTimer) {
    clearTimeout(autoTimer);
    autoTimer = null;
  }
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  autoDeadline = 0;
}

function saveDraft() {
  const value = els.noteInput.value;
  if (value) {
    writeLocal(DRAFT_KEY, value);
  } else {
    removeLocal(DRAFT_KEY);
  }
}

function openSetup(show) {
  settingsOpen = show;
  els.setupCard.classList.toggle('hidden', !show);
  if (!show) {
    els.tokenInput.value = '';
    return;
  }
  els.tokenInput.value = '';
  els.tokenInput.placeholder = token
    ? '已保存 Token；如需更换，粘贴新的 Token'
    : '粘贴 github_pat_ 开头的 Token';
  els.setupHint.textContent = token
    ? 'Token 已保存在这台手机。需要更换时粘贴新的并验证；也可以清除它。'
    : '第一次使用：粘贴你为这个仓库创建的 GitHub 细粒度 Token。Token 只保存在这台手机上。';
  els.clearTokenBtn.classList.toggle('hidden', !token);
  els.saveTokenBtn.textContent = '验证并保存';
}

function updateCountdown() {
  if (!autoDeadline) return;
  const left = Math.max(0, Math.ceil((autoDeadline - Date.now()) / 1000));
  setStatus(`文字已停止变化，${left} 秒后自动保存…`, 'pending');
}

function scheduleAutoSave() {
  clearAutoTimers();
  if (isComposing || isSubmitting || isVerifying || isUploading) return;

  const value = els.noteInput.value;
  if (!value.trim()) {
    setStatus(token ? '准备好了，点下面输入框开始' : '还没有设置 Token，请先点右上角 ⚙', token ? 'idle' : 'warn');
    return;
  }
  if (!token) {
    setStatus('还没有设置 Token，请先点右上角 ⚙', 'warn');
    return;
  }

  autoDeadline = Date.now() + AUTO_DELAY_MS;
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 250);
  autoTimer = setTimeout(() => {
    clearAutoTimers();
    submitNote('auto');
  }, AUTO_DELAY_MS);
}

async function submitNote(reason) {
  clearAutoTimers();
  if (isSubmitting || isVerifying || isUploading) return;

  const text = els.noteInput.value;
  if (!text.trim()) {
    setStatus('还没有内容，先说点什么吧', 'warn');
    return;
  }
  if (!token) {
    openSetup(true);
    setStatus('请先设置 GitHub Token', 'warn');
    showToast('先粘贴你的 GitHub Token', 'warn');
    return;
  }

  isSubmitting = true;
  els.saveBtn.disabled = true;
  els.saveBtn.textContent = reason === 'auto' ? '自动保存中…' : '保存中…';
  setStatus('正在上传到 GitHub…', 'pending');

  try {
    const response = await fetch(DISPATCH_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        event_type: 'life-log',
        client_payload: {
          text,
          captured_at: new Date().toISOString(),
        },
      }),
    });

    if (response.status === 204) {
      els.noteInput.value = '';
      removeLocal(DRAFT_KEY);
      const time = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      els.lastSaved.textContent = `上次保存：${time}（云端写入需要几秒）`;
      setStatus('已上传到 GitHub，几秒后会自动写入今天的记录', 'ok');
      showToast('已保存到 GitHub ✅', 'ok');
      return;
    }

    let detail = '';
    try {
      const data = await response.json();
      detail = data && data.message ? data.message : '';
    } catch (error) {
      // Non-JSON error response.
    }

    if (response.status === 401) {
      setStatus('Token 无效或已过期，请点右上角 ⚙ 重新设置', 'error');
    } else if (response.status === 403) {
      setStatus('Token 没有权限（需要 Contents: Read and write）', 'error');
    } else if (response.status === 404) {
      setStatus('找不到仓库或 Token 未授权这个仓库', 'error');
    } else if (response.status === 422) {
      setStatus(`上传被拒绝：${detail || '请检查 Token 权限'}`, 'error');
    } else {
      setStatus(`上传失败（${response.status}）${detail ? '：' + detail : ''}`, 'error');
    }
    showToast('上传失败，内容已保留', 'error');
  } catch (error) {
    setStatus('网络连接失败，内容还在；检查手机代理后点“立即保存”', 'error');
    showToast('网络失败，内容已保留', 'error');
  } finally {
    isSubmitting = false;
    els.saveBtn.disabled = false;
    els.saveBtn.textContent = '立即保存';
  }
}

async function verifyAndSaveToken() {
  if (isVerifying) return;
  const value = els.tokenInput.value.trim();
  if (!value) {
    showToast('请先粘贴 Token', 'warn');
    return;
  }
  if (!value.startsWith('github_pat_')) {
    els.setupHint.textContent = 'Token 应该以 github_pat_ 开头。请确认你创建的是 GitHub「Fine-grained personal access token」。';
    showToast('看起来不是细粒度 Token', 'warn');
    return;
  }

  isVerifying = true;
  els.saveTokenBtn.disabled = true;
  els.saveTokenBtn.textContent = '验证中…';

  try {
    const response = await fetch(`${API_BASE}/repos/${REPO}`, {
      headers: {
        'Authorization': `Bearer ${value}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (response.status === 200) {
      token = value;
      writeLocal(TOKEN_KEY, value);
      openSetup(false);
      setStatus('Token 已保存，可以开始记录了', 'ok');
      showToast('Token 验证成功并已保存', 'ok');
    } else if (response.status === 401) {
      showToast('Token 无效或已过期', 'error');
    } else if (response.status === 404) {
      showToast('看不到这个仓库：Token 可能没授权 obsidian-vault', 'error');
    } else {
      showToast(`验证失败（${response.status}）`, 'error');
    }
  } catch (error) {
    showToast('网络失败，请检查手机代理', 'error');
  } finally {
    isVerifying = false;
    els.saveTokenBtn.disabled = false;
    els.saveTokenBtn.textContent = '验证并保存';
  }
}

function clearToken() {
  if (!window.confirm('确定清除这台手机上保存的 Token 吗？')) return;
  token = '';
  removeLocal(TOKEN_KEY);
  openSetup(true);
  setStatus('已清除 Token', 'warn');
}

function clearNote() {
  if (!els.noteInput.value) return;
  if (!window.confirm('清空当前输入框里的内容？')) return;
  els.noteInput.value = '';
  clearAutoTimers();
  saveDraft();
  setStatus('已清空输入框', 'idle');
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

function beijingParts(date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  const hour = pad2(shifted.getUTCHours());
  const minute = pad2(shifted.getUTCMinutes());
  const second = pad2(shifted.getUTCSeconds());
  return {
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}`,
    compactTime: `${hour}${minute}${second}`,
  };
}

function sanitizeFileName(name) {
  let clean = String(name || 'file')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!clean) clean = 'file';
  if (clean.length > 100) {
    const dot = clean.lastIndexOf('.');
    if (dot > 0 && clean.length - dot <= 12) {
      clean = clean.slice(0, 100 - (clean.length - dot)) + clean.slice(dot);
    } else {
      clean = clean.slice(0, 100);
    }
  }
  return clean;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

function githubHeaders() {
  return {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

async function githubJson(path, options) {
  const opts = options || {};
  const response = await fetch(`${API_BASE}/repos/${REPO}${path}`, {
    method: opts.method || 'GET',
    headers: githubHeaders(),
    body: opts.body,
  });

  if (!response.ok) {
    let detail = '';
    try {
      const data = await response.json();
      detail = data && data.message ? data.message : '';
    } catch (error) {
      // Non-JSON error response.
    }
    const err = new Error(detail || `GitHub API ${response.status}`);
    err.status = response.status;
    throw err;
  }
  const raw = await response.text();
  return raw ? JSON.parse(raw) : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function uploadFileToGitHub(file, path, message) {
  const base64 = await readFileAsBase64(file);
  if (!base64) throw new Error('读取文件失败或文件为空');

  const blob = await githubJson('/git/blobs', {
    method: 'POST',
    body: JSON.stringify({ content: base64, encoding: 'base64' }),
  });

  let lastError = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const ref = await githubJson('/git/ref/heads/main');
      const commitSha = ref && ref.object ? ref.object.sha : '';
      if (!commitSha) throw new Error('无法读取 main 分支');

      const commit = await githubJson(`/git/commits/${commitSha}`);
      const treeSha = commit && commit.tree ? commit.tree.sha : '';
      if (!treeSha) throw new Error('无法读取当前目录树');

      const newTree = await githubJson('/git/trees', {
        method: 'POST',
        body: JSON.stringify({
          base_tree: treeSha,
          tree: [{ path, mode: '100644', type: 'blob', sha: blob.sha }],
        }),
      });

      const newCommit = await githubJson('/git/commits', {
        method: 'POST',
        body: JSON.stringify({
          message,
          tree: newTree.sha,
          parents: [commitSha],
        }),
      });

      const update = await fetch(`${API_BASE}/repos/${REPO}/git/refs/heads/main`, {
        method: 'PATCH',
        headers: githubHeaders(),
        body: JSON.stringify({ sha: newCommit.sha, force: false }),
      });

      if (update.ok) return newCommit.sha;

      if (update.status === 409 || update.status === 422) {
        lastError = new Error('仓库刚有新提交，正在重试');
        await sleep(350 * attempt);
        continue;
      }

      let detail = '';
      try {
        const data = await update.json();
        detail = data && data.message ? data.message : '';
      } catch (error) {
        // Non-JSON error response.
      }
      const err = new Error(detail || `更新分支失败（${update.status}）`);
      err.status = update.status;
      throw err;
    } catch (error) {
      lastError = error;
      if ([401, 403, 404].includes(error.status)) throw error;
      await sleep(350 * attempt);
    }
  }
  throw lastError || new Error('上传失败');
}

async function handleFiles(files) {
  if (!files || !files.length || isUploading) return;
  if (!token) {
    openSetup(true);
    showToast('请先设置 GitHub Token', 'warn');
    return;
  }

  isUploading = true;
  clearAutoTimers();
  els.uploadBtn.disabled = true;
  els.saveBtn.disabled = true;
  els.uploadBtn.textContent = '上传中…';

  const links = [];
  const failed = [];

  try {
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      if (!file || file.size === 0) {
        showToast(`${file ? file.name : '文件'} 是空文件，已跳过`, 'warn');
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        failed.push(`${file.name}（超过75MB）`);
        continue;
      }

      setStatus(`正在上传 ${i + 1}/${files.length}：${file.name}…`, 'pending');
      try {
        const now = new Date();
        const stamp = beijingParts(now);
        const safeName = sanitizeFileName(file.name);
        const newName = `${stamp.date}-${stamp.compactTime}-${i + 1}-${safeName}`;
        const path = `附件/${newName}`;
        const message = `语音记录 ${stamp.date} ${stamp.time} +08:00: 上传附件 ${newName}`;
        await uploadFileToGitHub(file, path, message);

        const embeddable =
          (file.type && (file.type.startsWith('image/') || file.type.startsWith('audio/') || file.type.startsWith('video/') || file.type === 'application/pdf')) ||
          /\.(png|jpe?g|gif|webp|heic|heif|pdf|mp3|m4a|wav|aac|mp4|mov)$/i.test(file.name);
        links.push(embeddable ? `![[附件/${newName}]]` : `[[附件/${newName}]]`);
        showToast(`已上传：${file.name}`, 'ok');
      } catch (error) {
        console.error(error);
        failed.push(`${file.name}（${error.message || '上传失败'}）`);
      }
    }

    if (links.length) {
      const current = els.noteInput.value;
      const addition = links.join('\n');
      els.noteInput.value = current ? `${current.replace(/\s*$/, '')}\n\n${addition}` : addition;
      saveDraft();
    }

    if (failed.length) {
      setStatus(
        `已上传 ${links.length} 个，失败 ${failed.length} 个：${failed.join('、')}；可重试`,
        'error'
      );
    } else if (links.length) {
      setStatus(`已上传 ${links.length} 个文件，链接已插入，停止输入 5 秒后自动保存`, 'ok');
    }
  } finally {
    isUploading = false;
    els.uploadBtn.disabled = false;
    els.saveBtn.disabled = false;
    els.uploadBtn.textContent = '上传文件 / 图片';
  }

  if (links.length) {
    scheduleAutoSave();
  }
}

els.noteInput.addEventListener('input', () => {
  saveDraft();
  if (isComposing) return;
  scheduleAutoSave();
});

els.noteInput.addEventListener('compositionstart', () => {
  isComposing = true;
  clearAutoTimers();
  setStatus('正在输入…', 'pending');
});

els.noteInput.addEventListener('compositionend', () => {
  isComposing = false;
  saveDraft();
  scheduleAutoSave();
});

els.saveBtn.addEventListener('click', () => {
  clearAutoTimers();
  submitNote('manual');
});

els.clearBtn.addEventListener('click', clearNote);
els.uploadBtn.addEventListener('click', () => {
  if (!token) {
    openSetup(true);
    showToast('请先设置 GitHub Token', 'warn');
    return;
  }
  if (!isUploading) els.fileInput.click();
});
els.fileInput.addEventListener('change', () => {
  const files = Array.from(els.fileInput.files || []);
  els.fileInput.value = '';
  handleFiles(files);
});
els.settingsBtn.addEventListener('click', () => openSetup(!settingsOpen));
els.saveTokenBtn.addEventListener('click', verifyAndSaveToken);
els.clearTokenBtn.addEventListener('click', clearToken);

els.tokenInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    verifyAndSaveToken();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveDraft();
  } else {
    updateDateLabel();
  }
});

function init() {
  token = readLocal(TOKEN_KEY);
  updateDateLabel();

  const draft = readLocal(DRAFT_KEY);
  if (draft) {
    els.noteInput.value = draft;
    els.lastSaved.textContent = '已恢复上次没保存的内容';
  }

  if (token) {
    openSetup(false);
    setStatus('准备好了，点下面输入框开始', 'idle');
  } else {
    openSetup(true);
    setStatus('还没有设置 Token，请先点右上角 ⚙', 'warn');
  }

  try {
    els.noteInput.focus({ preventScroll: true });
  } catch (error) {
    // Autofocus is a convenience only.
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

init();
