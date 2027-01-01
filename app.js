'use strict';

const REPO = 'rhb9jch89n-sys/obsidian-vault';
const API_BASE = 'https://api.github.com';
const DISPATCH_URL = `${API_BASE}/repos/${REPO}/dispatches`;
const TOKEN_KEY = 'lifeLogToken';
const DRAFT_KEY = 'lifeLogDraft';
const SESSION_KEY = 'lifeLogSession';
const LAST_NICKNAME_KEY = 'lifeLogLastNickname';
const ACCOUNT_DIR = '账号';
const AUTO_DELAY_MS = 30000;
const MAX_FILE_SIZE = 75 * 1024 * 1024;
const PASSWORD_MIN = 8;
const PBKDF2_ITERATIONS = 210000;
const WAVE_SAMPLE_MS = 65;
const RELATION_OPTIONS = ['本人', '爸爸', '妈妈', '哥哥', '姐姐', '弟弟', '妹妹', '朋友', '同学', '其他'];
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const els = {
  profileBtn: document.getElementById('profileBtn'),
  profileChipText: document.getElementById('profileChipText'),
  settingsBtn: document.getElementById('settingsBtn'),
  setupCard: document.getElementById('setupCard'),
  setupHint: document.getElementById('setupHint'),
  tokenInput: document.getElementById('tokenInput'),
  saveTokenBtn: document.getElementById('saveTokenBtn'),
  clearTokenBtn: document.getElementById('clearTokenBtn'),
  accountBox: document.getElementById('accountBox'),
  accountSummary: document.getElementById('accountSummary'),
  logoutBtn: document.getElementById('logoutBtn'),
  authCard: document.getElementById('authCard'),
  authTitle: document.getElementById('authTitle'),
  authHint: document.getElementById('authHint'),
  authTabLogin: document.getElementById('authTabLogin'),
  authTabRegister: document.getElementById('authTabRegister'),
  loginSection: document.getElementById('loginSection'),
  loginNickname: document.getElementById('loginNickname'),
  loginPassword: document.getElementById('loginPassword'),
  loginBtn: document.getElementById('loginBtn'),
  forgotPasswordBtn: document.getElementById('forgotPasswordBtn'),
  registerSection: document.getElementById('registerSection'),
  registerNickname: document.getElementById('registerNickname'),
  registerRelation: document.getElementById('registerRelation'),
  registerPassword: document.getElementById('registerPassword'),
  registerConfirm: document.getElementById('registerConfirm'),
  registerBtn: document.getElementById('registerBtn'),
  resetSection: document.getElementById('resetSection'),
  resetNickname: document.getElementById('resetNickname'),
  resetCode: document.getElementById('resetCode'),
  resetPassword: document.getElementById('resetPassword'),
  resetConfirm: document.getElementById('resetConfirm'),
  resetBtn: document.getElementById('resetBtn'),
  backToLoginBtn: document.getElementById('backToLoginBtn'),
  recordCard: document.getElementById('recordCard'),
  helpCard: document.getElementById('helpCard'),
  noteInput: document.getElementById('noteInput'),
  saveBtn: document.getElementById('saveBtn'),
  clearBtn: document.getElementById('clearBtn'),
  uploadBtn: document.getElementById('uploadBtn'),
  fileInput: document.getElementById('fileInput'),
  summaryBtn: document.getElementById('summaryBtn'),
  recordBtn: document.getElementById('recordBtn'),
  recordTimer: document.getElementById('recordTimer'),
  recordPanel: document.getElementById('recordPanel'),
  recordState: document.getElementById('recordState'),
  recordWave: document.getElementById('recordWave'),
  statusBar: document.getElementById('statusBar'),
  lastSaved: document.getElementById('lastSaved'),
  dateLabel: document.getElementById('dateLabel'),
  recoveryOverlay: document.getElementById('recoveryOverlay'),
  recoveryCode: document.getElementById('recoveryCode'),
  copyRecoveryBtn: document.getElementById('copyRecoveryBtn'),
  recoveryDoneBtn: document.getElementById('recoveryDoneBtn'),
  toast: document.getElementById('toast'),
};

let token = '';
let session = null;
let authMode = 'login';
let settingsOpen = false;
let autoTimer = null;
let countdownTimer = null;
let autoDeadline = 0;
let isComposing = false;
let isSubmitting = false;
let isVerifying = false;
let isUploading = false;
let isRequestingSummary = false;
let isRecording = false;
let isProcessingRecording = false;
let mediaRecorder = null;
let mediaStream = null;
let recordedChunks = [];
let recordedBytes = 0;
let recordTimerInterval = null;
let recordStartedAt = 0;
let audioContext = null;
let analyser = null;
let waveData = null;
let waveAnimation = null;
let waveHistory = [];
let waveNextSampleAt = 0;
let waveLevelSum = 0;
let waveLevelCount = 0;
let waveSmoothedLevel = 0;
let waveActiveColor = '#ff3b30';
let toastTimer = null;
let recoveryCodeValue = '';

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

function readJsonLocal(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function writeJsonLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Storage can be unavailable in private mode.
  }
}

function loadSession() {
  const value = readJsonLocal(SESSION_KEY);
  if (value && typeof value.nickname === 'string' && value.nickname && typeof value.relation === 'string' && value.relation) {
    return { nickname: value.nickname, relation: value.relation };
  }
  return null;
}

function saveSession() {
  if (!session) return;
  writeJsonLocal(SESSION_KEY, session);
  writeLocal(LAST_NICKNAME_KEY, session.nickname);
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

function authMessage(message, kind) {
  els.authHint.textContent = message;
  els.authHint.className = `setup-hint${kind === 'error' ? ' error-text' : kind === 'ok' ? ' ok-text' : ''}`;
}

function setAuthMode(mode) {
  authMode = mode;
  els.loginSection.classList.toggle('hidden', mode !== 'login');
  els.registerSection.classList.toggle('hidden', mode !== 'register');
  els.resetSection.classList.toggle('hidden', mode !== 'reset');
  els.authTabLogin.classList.toggle('active', mode === 'login');
  els.authTabRegister.classList.toggle('active', mode === 'register');
  if (mode === 'register') {
    els.authTitle.textContent = '注册新账号';
    els.authHint.textContent = '第一次使用请注册账号。账号资料会保存在云端私有仓库。';
  } else if (mode === 'reset') {
    els.authTitle.textContent = '找回密码';
    els.authHint.textContent = '输入昵称、恢复码和新密码来重置密码。';
  } else {
    els.authTitle.textContent = '登录生活记录';
    els.authHint.textContent = '用昵称和密码登录；第一次使用请先注册账号。';
  }
  els.authHint.className = 'setup-hint';
}

function refreshView() {
  const hasToken = Boolean(token);
  const loggedIn = Boolean(hasToken && session);
  const showSetup = !hasToken || settingsOpen;
  const showAuth = Boolean(hasToken && !session);

  els.setupCard.classList.toggle('hidden', !showSetup);
  els.authCard.classList.toggle('hidden', !showAuth);
  els.recordCard.classList.toggle('hidden', !loggedIn);
  els.helpCard.classList.toggle('hidden', !loggedIn);
  els.profileBtn.classList.toggle('hidden', !loggedIn);
  els.profileChipText.textContent = session ? `${session.nickname}（${session.relation}）` : '';
  els.accountBox.classList.toggle('hidden', !session);
  els.accountSummary.textContent = session ? `${session.nickname}（${session.relation}）` : '';
  if (typeof drawIdleWave === 'function' && !isRecording) setTimeout(drawIdleWave, 80);
}

function openSetup(show) {
  settingsOpen = show;
  if (!show) {
    els.tokenInput.value = '';
    refreshView();
    return;
  }
  els.tokenInput.value = '';
  els.tokenInput.placeholder = token
    ? '已保存 Token；如需更换，粘贴新的 Token'
    : '粘贴 github_pat_ 开头的 Token';
  els.setupHint.textContent = token
    ? 'Token 已保存在这台手机。需要更换时粘贴新的并验证；也可以清除它。'
    : '请先粘贴孙哲皓提供的家庭共用 GitHub 细粒度 Token，之后才能登录或注册账号。Token 只保存在这台手机上。';
  els.clearTokenBtn.classList.toggle('hidden', !token);
  els.saveTokenBtn.textContent = '验证并保存';
  refreshView();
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

function updateCountdown() {
  if (!autoDeadline) return;
  const left = Math.max(0, Math.ceil((autoDeadline - Date.now()) / 1000));
  setStatus(`文字已停止变化，${left} 秒后自动保存…`, 'pending');
}

function scheduleAutoSave() {
  clearAutoTimers();
  if (isComposing || isSubmitting || isVerifying || isUploading || isRecording || isProcessingRecording) return;
  if (!session) {
    refreshView();
    return;
  }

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
  if (isSubmitting || isVerifying || isUploading || isRecording || isProcessingRecording) return;
  if (!session) {
    refreshView();
    setStatus('请先登录或注册账号', 'warn');
    return;
  }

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
          nickname: session.nickname,
          relation: session.relation,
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

function validateNickname(nickname) {
  if (!nickname) return '请填写昵称';
  if (nickname.length > 20) return '昵称最多 20 个字';
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(nickname)) return '昵称不能包含 / \\ : * ? " < > | 等字符';
  if (nickname.endsWith('.')) return '昵称不能以句点结尾';
  return '';
}

function normalizeNickname(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function describeAuthError(error) {
  if (error && error.status === 401) return 'Token 无效或已过期，请点右上角 ⚙ 重新设置';
  if (error && error.status === 403) return 'Token 没有权限（需要 Contents: Read and write）';
  if (error && error.status === 404) return '找不到账号或仓库（请检查昵称和 Token 授权）';
  if (error && error.message) return error.message;
  return '网络失败，请检查手机代理';
}

function setButtonBusy(button, busy, busyText) {
  if (!button.dataset.normalText) button.dataset.normalText = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.normalText;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(String(value || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodeBase64Utf8(text) {
  return bytesToBase64(new TextEncoder().encode(text));
}

function decodeBase64Utf8(value) {
  return new TextDecoder().decode(base64ToBytes(value));
}

function ensureCrypto() {
  if (!window.crypto || !window.crypto.subtle || !window.crypto.getRandomValues) {
    throw new Error('当前浏览器不支持安全哈希，请升级浏览器或使用 Safari/Chrome 最新版');
  }
}

async function deriveHash(secret, saltBytes, iterations) {
  ensureCrypto();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(bits));
}

async function hashSecret(secret) {
  ensureCrypto();
  const saltBytes = new Uint8Array(16);
  window.crypto.getRandomValues(saltBytes);
  const hash = await deriveHash(secret, saltBytes, PBKDF2_ITERATIONS);
  return {
    algorithm: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(saltBytes),
    hash,
  };
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySecret(secret, record) {
  if (!record || record.algorithm !== 'PBKDF2-SHA256') return false;
  if (!Number.isInteger(record.iterations) || record.iterations < 100000 || record.iterations > 1000000) return false;
  if (typeof record.salt !== 'string' || typeof record.hash !== 'string') return false;
  try {
    const computed = await deriveHash(secret, base64ToBytes(record.salt), record.iterations);
    return safeEqual(computed, record.hash);
  } catch (error) {
    return false;
  }
}

function normalizeRecoveryCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generateRecoveryCode() {
  ensureCrypto();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i += 1) raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

function accountApiPath(nickname) {
  return `/contents/${encodeURIComponent(ACCOUNT_DIR)}/${encodeURIComponent(nickname + '.json')}`;
}

async function fetchAccount(nickname) {
  try {
    const data = await githubJson(accountApiPath(nickname), { method: 'GET' });
    if (!data || !data.content) return null;
    const account = JSON.parse(decodeBase64Utf8(data.content));
    if (!account || typeof account.nickname !== 'string' || typeof account.relation !== 'string') return null;
    return { account, sha: data.sha || null };
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

async function putAccount(account, sha, message) {
  const body = {
    message,
    content: encodeBase64Utf8(`${JSON.stringify(account, null, 2)}\n`),
    branch: 'main',
  };
  if (sha) body.sha = sha;
  return githubJson(accountApiPath(account.nickname), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

function showRecoveryOverlay(code) {
  recoveryCodeValue = code;
  els.recoveryCode.textContent = code;
  els.recoveryOverlay.classList.remove('hidden');
}

function hideRecoveryOverlay() {
  els.recoveryOverlay.classList.add('hidden');
  recoveryCodeValue = '';
}

async function copyRecoveryCode() {
  if (!recoveryCodeValue) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(recoveryCodeValue);
    } else {
      const input = document.createElement('textarea');
      input.value = recoveryCodeValue;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    showToast('恢复码已复制', 'ok');
  } catch (error) {
    showToast('复制失败，请手动抄写', 'warn');
  }
}

async function handleLogin() {
  const nickname = normalizeNickname(els.loginNickname.value);
  const password = els.loginPassword.value;
  if (!nickname || !password) {
    authMessage('请输入昵称和密码', 'error');
    return;
  }
  setButtonBusy(els.loginBtn, true, '登录中…');
  authMessage('正在验证账号…', '');
  try {
    const found = await fetchAccount(nickname);
    if (!found) {
      authMessage('昵称或密码错误', 'error');
      return;
    }
    const ok = await verifySecret(password, found.account.password);
    if (!ok) {
      authMessage('昵称或密码错误', 'error');
      return;
    }
    session = { nickname: found.account.nickname, relation: found.account.relation };
    saveSession();
    els.loginPassword.value = '';
    settingsOpen = false;
    setAuthMode('login');
    refreshView();
    setStatus(`欢迎回来，${session.nickname}`, 'ok');
    showToast('登录成功', 'ok');
    try { els.noteInput.focus({ preventScroll: true }); } catch (error) { /* Optional. */ }
  } catch (error) {
    authMessage(describeAuthError(error), 'error');
  } finally {
    setButtonBusy(els.loginBtn, false, '');
  }
}

async function handleRegister() {
  const nickname = normalizeNickname(els.registerNickname.value);
  const nicknameError = validateNickname(nickname);
  if (nicknameError) {
    authMessage(nicknameError, 'error');
    return;
  }
  const relation = els.registerRelation.value;
  if (!relation) {
    authMessage('请选择你与孙哲皓的关系', 'error');
    return;
  }
  const password = els.registerPassword.value;
  const confirm = els.registerConfirm.value;
  if (password.length < PASSWORD_MIN) {
    authMessage(`密码至少需要 ${PASSWORD_MIN} 位`, 'error');
    return;
  }
  if (password !== confirm) {
    authMessage('两次输入的密码不一致', 'error');
    return;
  }

  setButtonBusy(els.registerBtn, true, '注册中…');
  authMessage('正在创建账号…', '');
  try {
    const existing = await fetchAccount(nickname);
    if (existing) {
      authMessage('这个昵称已经注册过了，请换一个或直接登录', 'error');
      return;
    }
    const recoveryCode = generateRecoveryCode();
    const now = new Date().toISOString();
    const account = {
      nickname,
      relation,
      password: await hashSecret(password),
      recovery: await hashSecret(normalizeRecoveryCode(recoveryCode)),
      created_at: now,
      updated_at: now,
    };
    const stamp = beijingParts(new Date());
    await putAccount(account, null, `账号 ${stamp.date} ${stamp.time} +08:00: 创建 ${nickname}`);
    session = { nickname, relation };
    saveSession();
    els.registerPassword.value = '';
    els.registerConfirm.value = '';
    settingsOpen = false;
    refreshView();
    setStatus(`账号创建成功，欢迎 ${nickname}`, 'ok');
    showRecoveryOverlay(recoveryCode);
  } catch (error) {
    if (error && (error.status === 409 || error.status === 422)) {
      authMessage('这个昵称可能已被注册，请换一个或直接登录', 'error');
    } else {
      authMessage(describeAuthError(error), 'error');
    }
  } finally {
    setButtonBusy(els.registerBtn, false, '');
  }
}

async function handleResetPassword() {
  const nickname = normalizeNickname(els.resetNickname.value);
  const code = els.resetCode.value;
  const password = els.resetPassword.value;
  const confirm = els.resetConfirm.value;
  if (!nickname) {
    authMessage('请输入昵称', 'error');
    return;
  }
  if (!normalizeRecoveryCode(code)) {
    authMessage('请输入恢复码', 'error');
    return;
  }
  if (password.length < PASSWORD_MIN) {
    authMessage(`新密码至少需要 ${PASSWORD_MIN} 位`, 'error');
    return;
  }
  if (password !== confirm) {
    authMessage('两次输入的新密码不一致', 'error');
    return;
  }

  setButtonBusy(els.resetBtn, true, '重置中…');
  authMessage('正在验证恢复码…', '');
  try {
    const found = await fetchAccount(nickname);
    if (!found) {
      authMessage('账号不存在，请检查昵称', 'error');
      return;
    }
    const ok = await verifySecret(normalizeRecoveryCode(code), found.account.recovery);
    if (!ok) {
      authMessage('恢复码不正确', 'error');
      return;
    }
    const newRecoveryCode = generateRecoveryCode();
    const now = new Date().toISOString();
    const updated = Object.assign({}, found.account, {
      password: await hashSecret(password),
      recovery: await hashSecret(normalizeRecoveryCode(newRecoveryCode)),
      updated_at: now,
    });
    const stamp = beijingParts(new Date());
    await putAccount(updated, found.sha, `账号 ${stamp.date} ${stamp.time} +08:00: 重置密码 ${nickname}`);
    session = { nickname: updated.nickname, relation: updated.relation };
    saveSession();
    els.resetCode.value = '';
    els.resetPassword.value = '';
    els.resetConfirm.value = '';
    settingsOpen = false;
    refreshView();
    setStatus('密码已重置，请保存新的恢复码', 'ok');
    showRecoveryOverlay(newRecoveryCode);
  } catch (error) {
    authMessage(describeAuthError(error), 'error');
  } finally {
    setButtonBusy(els.resetBtn, false, '');
  }
}

function logout() {
  if (!window.confirm('确定退出登录吗？')) return;
  session = null;
  removeLocal(SESSION_KEY);
  settingsOpen = false;
  const last = readLocal(LAST_NICKNAME_KEY);
  if (last) {
    els.loginNickname.value = last;
    setAuthMode('login');
  } else {
    setAuthMode('register');
  }
  refreshView();
  setStatus('已退出登录，请重新登录', 'idle');
  showToast('已退出登录', 'ok');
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
      if (!session) {
        const last = readLocal(LAST_NICKNAME_KEY);
        if (last) {
          els.loginNickname.value = last;
          els.resetNickname.value = last;
          setAuthMode('login');
        } else {
          setAuthMode('register');
        }
        setStatus('Token 已保存，请登录或注册账号', 'ok');
      } else {
        setStatus('Token 已保存，可以开始记录了', 'ok');
      }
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
  return {
    date: `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`,
    time: `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`,
    compactTime: `${pad2(shifted.getUTCHours())}${pad2(shifted.getUTCMinutes())}${pad2(shifted.getUTCSeconds())}`,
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

function createGitBlobHasher() {
  let h0 = 0x67452301;
  let h1 = 0xEFCDAB89;
  let h2 = 0x98BADCFE;
  let h3 = 0x10325476;
  let h4 = 0xC3D2E1F0;
  let buffer = new Uint8Array(64);
  let bufferLen = 0;
  let totalBytes = 0;
  const rol = (x, n) => ((x << n) | (x >>> (32 - n)));
  function processBlock(block) {
    const w = new Int32Array(80);
    for (let i = 0; i < 16; i += 1) {
      const j = i * 4;
      w[i] = (block[j] << 24) | (block[j + 1] << 16) | (block[j + 2] << 8) | block[j + 3];
    }
    for (let i = 16; i < 80; i += 1) {
      w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    }
    let a = h0; let b = h1; let c = h2; let d = h3; let e = h4;
    for (let i = 0; i < 80; i += 1) {
      let f; let k;
      if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
      else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      const temp = (rol(a, 5) + f + e + k + w[i]) | 0;
      e = d; d = c; c = rol(b, 30); b = a; a = temp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  function update(bytes) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    totalBytes += view.length;
    let offset = 0;
    if (bufferLen > 0) {
      const take = Math.min(64 - bufferLen, view.length);
      buffer.set(view.subarray(0, take), bufferLen);
      bufferLen += take; offset += take;
      if (bufferLen === 64) { processBlock(buffer); bufferLen = 0; }
    }
    while (offset + 64 <= view.length) {
      processBlock(view.subarray(offset, offset + 64));
      offset += 64;
    }
    if (offset < view.length) {
      buffer.set(view.subarray(offset), 0);
      bufferLen = view.length - offset;
    }
  }
  function digestHex() {
    const bitLen = totalBytes * 8;
    const padLen = (bufferLen < 56) ? (56 - bufferLen) : (120 - bufferLen);
    const pad = new Uint8Array(padLen + 8);
    pad[0] = 0x80;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    pad[padLen] = (hi >>> 24) & 255; pad[padLen + 1] = (hi >>> 16) & 255; pad[padLen + 2] = (hi >>> 8) & 255; pad[padLen + 3] = hi & 255;
    pad[padLen + 4] = (lo >>> 24) & 255; pad[padLen + 5] = (lo >>> 16) & 255; pad[padLen + 6] = (lo >>> 8) & 255; pad[padLen + 7] = lo & 255;
    update(pad);
    return [h0, h1, h2, h3, h4].map((word) => (word >>> 0).toString(16).padStart(8, '0')).join('');
  }
  return { update, digestHex };
}

async function computeGitBlobSha1(file) {
  const hasher = createGitBlobHasher();
  hasher.update(new TextEncoder().encode(`blob ${file.size}\0`));
  const step = 1024 * 1024;
  for (let offset = 0; offset < file.size; offset += step) {
    const buffer = await file.slice(offset, Math.min(file.size, offset + step)).arrayBuffer();
    hasher.update(new Uint8Array(buffer));
  }
  return hasher.digestHex();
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
  const padding = base64.endsWith('==') ? 2 : (base64.endsWith('=') ? 1 : 0);
  if (Math.floor(base64.length * 3 / 4) - padding !== file.size) {
    throw new Error('文件读取不完整，已取消上传，请重试');
  }

  const blob = await githubJson('/git/blobs', {
    method: 'POST',
    body: JSON.stringify({ content: base64, encoding: 'base64' }),
  });
  if (!blob || !blob.sha) throw new Error('GitHub 没有返回文件校验值，已取消上传');
  setStatus(`正在校验完整性：${file.name}…`, 'pending');
  const expectedSha = await computeGitBlobSha1(file);
  if (blob.sha !== expectedSha) {
    throw new Error('完整性校验失败：GitHub 保存的数据与手机读取的文件不一致，已取消保存，请重试上传');
  }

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
  if (!session) {
    refreshView();
    showToast('请先登录或注册账号', 'warn');
    return;
  }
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
      setStatus(`已上传 ${links.length} 个文件，链接已插入，停止输入 30 秒后自动保存`, 'ok');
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

async function triggerAiSummary() {
  if (isRequestingSummary) return;
  if (!session) {
    refreshView();
    showToast('请先登录或注册账号', 'warn');
    return;
  }
  if (!token) {
    openSetup(true);
    showToast('请先设置 GitHub Token', 'warn');
    return;
  }

  isRequestingSummary = true;
  els.summaryBtn.disabled = true;
  els.summaryBtn.textContent = '正在请求整理…';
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
        event_type: 'ai-summary',
        client_payload: {
          date: beijingParts(new Date()).date,
          requested_by: session.nickname,
        },
      }),
    });
    if (response.status === 204) {
      setStatus('已发送 AI 整理请求，稍后到「整理」文件夹查看', 'ok');
      showToast('AI 整理请求已发送', 'ok');
    } else if (response.status === 401) {
      setStatus('Token 无效或已过期，请点右上角 ⚙ 重新设置', 'error');
    } else {
      setStatus(`发送整理请求失败（${response.status}）`, 'error');
    }
  } catch (error) {
    setStatus('网络连接失败，未能发送整理请求', 'error');
    showToast('网络失败', 'error');
  } finally {
    isRequestingSummary = false;
    els.summaryBtn.disabled = false;
    els.summaryBtn.textContent = 'AI 整理今天';
  }
}

function pickAudioMimeType() {
  if (!window.MediaRecorder) return '';
  const candidates = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch (error) { /* try next */ }
  }
  return '';
}

function recordExtensionForMime(mime) {
  const value = String(mime || '').toLowerCase();
  if (value.includes('mp4')) return 'm4a';
  if (value.includes('ogg')) return 'ogg';
  if (value.includes('mpeg')) return 'mp3';
  return 'webm';
}

function formatRecordDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function prepareWaveCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(rect.width * dpr));
  const height = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { ctx, width, height, dpr };
}

function waveGeometry(dpr) {
  const barWidth = 3 * dpr;
  const gap = 3.2 * dpr;
  return { barWidth, gap, pitch: barWidth + gap, rightPad: 2 * dpr };
}

function readWaveActiveColor() {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue('--wave-active').trim();
    if (value) return value;
  } catch (error) { /* use fallback */ }
  return '#ff3b30';
}

function drawWaveBar(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
  ctx.fill();
}

function drawScrollingWave(ctx, width, height, dpr, history, phase, color) {
  if (!history.length) return;
  const { barWidth, pitch, rightPad } = waveGeometry(dpr);
  const center = height / 2;
  const minHeight = Math.max(3 * dpr, height * 0.06);
  const maxHeight = height * 0.88;
  ctx.fillStyle = color;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const ageIndex = history.length - 1 - index;
    const age = ageIndex + phase;
    const x = width - rightPad - barWidth - age * pitch;
    if (x + barWidth < 0) break;
    if (x > width) continue;
    const level = Math.max(0, Math.min(1, history[index]));
    const barHeight = minHeight + (maxHeight - minHeight) * Math.pow(level, 0.85);
    const leftFade = Math.max(0, Math.min(1, (x + barWidth) / (width * 0.16)));
    const enterFade = ageIndex === 0 ? Math.min(1, 0.35 + phase * 0.85) : 1;
    ctx.globalAlpha = 0.94 * leftFade * enterFade;
    if (ctx.globalAlpha > 0.015) {
      drawWaveBar(ctx, x, center - barHeight / 2, barWidth, barHeight, barWidth / 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawIdleWave() {
  const canvas = els.recordWave;
  if (!canvas || isRecording) return;
  const prepared = prepareWaveCanvas(canvas);
  if (!prepared) return;
  const { ctx, width, height, dpr } = prepared;
  ctx.clearRect(0, 0, width, height);
  const { barWidth, gap, pitch } = waveGeometry(dpr);
  const bars = Math.max(1, Math.floor(width / pitch));
  const totalWidth = bars * barWidth + (bars - 1) * gap;
  const offset = (width - totalWidth) / 2;
  const center = height / 2;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#7ca39b';
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < bars; i += 1) {
    const t = bars > 1 ? i / (bars - 1) : 0.5;
    const envelope = Math.sin(Math.PI * t);
    const wave = 0.5 + 0.5 * Math.sin(i * 0.85);
    const barHeight = height * (0.07 + 0.16 * envelope + 0.08 * envelope * wave);
    drawWaveBar(ctx, offset + i * pitch, center - barHeight / 2, barWidth, barHeight, barWidth / 2);
  }
  ctx.globalAlpha = 1;
}

function drawLiveWaveFrame() {
  const canvas = els.recordWave;
  if (!canvas) return;
  const prepared = prepareWaveCanvas(canvas);
  if (!prepared) return;
  const { ctx, width, height, dpr } = prepared;
  ctx.clearRect(0, 0, width, height);
  const now = performance.now();
  let level = 0;
  if (analyser && waveData) {
    try {
      analyser.getByteTimeDomainData(waveData);
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < waveData.length; i += 1) {
        const value = Math.abs(waveData[i] - 128) / 128;
        sum += value * value;
        if (value > peak) peak = value;
      }
      const rms = Math.sqrt(sum / waveData.length);
      level = Math.pow(Math.min(1, rms * 4.6 + peak * 0.45), 0.62);
    } catch (error) {
      level = 0;
    }
  } else {
    level = 0.10 + 0.07 * (0.5 + 0.5 * Math.sin(now / 420));
  }
  if (!waveNextSampleAt) waveNextSampleAt = now;
  if (now - waveNextSampleAt > WAVE_SAMPLE_MS * 6) {
    waveHistory = [];
    waveNextSampleAt = now;
    waveLevelSum = 0;
    waveLevelCount = 0;
    waveSmoothedLevel = 0;
  }
  waveLevelSum += level;
  waveLevelCount += 1;
  let guard = 0;
  while (now >= waveNextSampleAt && guard < 8) {
    const avg = waveLevelCount ? waveLevelSum / waveLevelCount : level;
    waveSmoothedLevel = waveSmoothedLevel ? waveSmoothedLevel * 0.28 + avg * 0.72 : avg;
    waveHistory.push(waveSmoothedLevel);
    waveNextSampleAt += WAVE_SAMPLE_MS;
    waveLevelSum = 0;
    waveLevelCount = 0;
    guard += 1;
  }
  const geometry = waveGeometry(dpr);
  const maxBars = Math.ceil(width / geometry.pitch) + 4;
  if (waveHistory.length > maxBars) waveHistory.splice(0, waveHistory.length - maxBars);
  const newestAt = waveNextSampleAt - WAVE_SAMPLE_MS;
  const phase = Math.max(0, Math.min(1, (now - newestAt) / WAVE_SAMPLE_MS));
  drawScrollingWave(ctx, width, height, dpr, waveHistory, phase, waveActiveColor);
}

function drawLiveWave() {
  if (!isRecording) {
    waveAnimation = null;
    return;
  }
  drawLiveWaveFrame();
  waveAnimation = requestAnimationFrame(drawLiveWave);
}

async function startWaveVisualizer(stream) {
  waveHistory = [];
  waveNextSampleAt = 0;
  waveLevelSum = 0;
  waveLevelCount = 0;
  waveSmoothedLevel = 0;
  waveActiveColor = readWaveActiveColor();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    if (waveAnimation) cancelAnimationFrame(waveAnimation);
    waveAnimation = requestAnimationFrame(drawLiveWave);
    return;
  }
  try {
    audioContext = new AudioCtx();
    if (audioContext.state === 'suspended') {
      try { await audioContext.resume(); } catch (error) { /* ignore */ }
    }
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);
    waveData = new Uint8Array(analyser.fftSize);
  } catch (error) {
    audioContext = null;
    analyser = null;
    waveData = null;
  }
  if (waveAnimation) cancelAnimationFrame(waveAnimation);
  waveAnimation = requestAnimationFrame(drawLiveWave);
}

function stopWaveVisualizer() {
  if (waveAnimation) {
    cancelAnimationFrame(waveAnimation);
    waveAnimation = null;
  }
  analyser = null;
  waveData = null;
  waveHistory = [];
  waveNextSampleAt = 0;
  waveLevelSum = 0;
  waveLevelCount = 0;
  waveSmoothedLevel = 0;
  if (audioContext) {
    try { audioContext.close(); } catch (error) { /* ignore */ }
    audioContext = null;
  }
  drawIdleWave();
}

function stopMediaTracks() {
  stopWaveVisualizer();
  if (recordTimerInterval) {
    clearInterval(recordTimerInterval);
    recordTimerInterval = null;
  }
  if (mediaStream) {
    try { mediaStream.getTracks().forEach((track) => track.stop()); } catch (error) { /* ignore */ }
    mediaStream = null;
  }
}

function setRecordingUI(recording) {
  els.recordBtn.textContent = recording ? '停止录音' : '开始录音';
  if (els.recordPanel) els.recordPanel.classList.toggle('recording', recording);
  if (els.recordState) els.recordState.textContent = recording ? '正在录音…' : '用麦克风直接录语音';
  if (!recording) els.recordTimer.textContent = '00:00';
}

function updateRecordTimer() {
  if (!isRecording) return;
  els.recordTimer.textContent = formatRecordDuration((Date.now() - recordStartedAt) / 1000);
}

async function startRecording() {
  if (isRecording || isProcessingRecording) return;
  if (!session) {
    refreshView();
    showToast('请先登录或注册账号', 'warn');
    return;
  }
  if (!token) {
    openSetup(true);
    showToast('请先设置 GitHub Token', 'warn');
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
    showToast('当前浏览器不支持录音，请使用最新版 Safari 或 Chrome', 'error');
    return;
  }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    showToast('无法使用麦克风，请在浏览器设置里允许麦克风权限', 'error');
    setStatus('无法使用麦克风，请允许麦克风权限后重试', 'error');
    return;
  }

  const mimeType = pickAudioMimeType();
  const options = { audioBitsPerSecond: 64000 };
  if (mimeType) options.mimeType = mimeType;
  try {
    mediaRecorder = new MediaRecorder(mediaStream, options);
  } catch (error) {
    try {
      mediaRecorder = new MediaRecorder(mediaStream);
    } catch (fallbackError) {
      stopMediaTracks();
      showToast('当前浏览器不支持录音', 'error');
      return;
    }
  }

  clearAutoTimers();
  recordedChunks = [];
  recordedBytes = 0;
  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size) {
      recordedChunks.push(event.data);
      recordedBytes += event.data.size;
      if (recordedBytes > 70 * 1024 * 1024) {
        showToast('录音超过 70MB，已自动停止', 'warn');
        stopRecording();
      }
    }
  };
  mediaRecorder.onstop = () => { finalizeRecording(); };
  mediaRecorder.onerror = () => {
    stopMediaTracks();
    isRecording = false;
    setRecordingUI(false);
    showToast('录音出错，请重试', 'error');
  };

  isRecording = true;
  recordStartedAt = Date.now();
  setRecordingUI(true);
  updateRecordTimer();
  recordTimerInterval = setInterval(updateRecordTimer, 500);
  mediaRecorder.start();
  startWaveVisualizer(mediaStream);
  setStatus('正在录音…', 'pending');
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    setStatus('正在结束录音…', 'pending');
    try { mediaRecorder.stop(); } catch (error) { /* ignore */ }
  }
}

async function finalizeRecording() {
  stopMediaTracks();
  isRecording = false;
  setRecordingUI(false);
  const mime = (mediaRecorder && mediaRecorder.mimeType) || '';
  const blob = new Blob(recordedChunks, { type: mime || 'audio/webm' });
  recordedChunks = [];
  recordedBytes = 0;
  mediaRecorder = null;
  if (!blob.size) {
    setStatus('没有录到声音', 'warn');
    return;
  }
  isProcessingRecording = true;
  els.recordBtn.disabled = true;
  els.recordBtn.textContent = '上传录音中…';
  setStatus('正在上传录音…', 'pending');
  try {
    const ext = recordExtensionForMime(blob.type);
    const file = new File([blob], `录音.${ext}`, { type: blob.type || 'audio/webm' });
    await handleFiles([file]);
  } catch (error) {
    showToast('录音上传失败，请重试', 'error');
  } finally {
    isProcessingRecording = false;
    els.recordBtn.disabled = false;
    els.recordBtn.textContent = '开始录音';
  }
}

els.recordBtn.addEventListener('click', () => {
  if (isRecording) stopRecording();
  else startRecording();
});

els.authTabLogin.addEventListener('click', () => setAuthMode('login'));
els.authTabRegister.addEventListener('click', () => setAuthMode('register'));
els.forgotPasswordBtn.addEventListener('click', () => {
  els.resetNickname.value = normalizeNickname(els.loginNickname.value) || readLocal(LAST_NICKNAME_KEY);
  els.resetCode.value = '';
  els.resetPassword.value = '';
  els.resetConfirm.value = '';
  setAuthMode('reset');
});
els.backToLoginBtn.addEventListener('click', () => setAuthMode('login'));
els.loginBtn.addEventListener('click', handleLogin);
els.registerBtn.addEventListener('click', handleRegister);
els.resetBtn.addEventListener('click', handleResetPassword);
els.logoutBtn.addEventListener('click', logout);
els.copyRecoveryBtn.addEventListener('click', copyRecoveryCode);
els.recoveryDoneBtn.addEventListener('click', () => {
  hideRecoveryOverlay();
  setStatus('准备好了，点下面输入框开始', 'ok');
  try { els.noteInput.focus({ preventScroll: true }); } catch (error) { /* Optional. */ }
});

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
  if (!session) {
    refreshView();
    showToast('请先登录或注册账号', 'warn');
    return;
  }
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
els.summaryBtn.addEventListener('click', triggerAiSummary);
els.profileBtn.addEventListener('click', () => openSetup(true));
els.settingsBtn.addEventListener('click', () => {
  if (!token) {
    openSetup(true);
  } else {
    openSetup(!settingsOpen);
  }
});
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
  session = loadSession();
  updateDateLabel();

  const draft = readLocal(DRAFT_KEY);
  if (draft) {
    els.noteInput.value = draft;
    els.lastSaved.textContent = '已恢复上次没保存的内容';
  }

  const lastNickname = readLocal(LAST_NICKNAME_KEY);
  if (lastNickname) {
    els.loginNickname.value = lastNickname;
    els.resetNickname.value = lastNickname;
  }
  setAuthMode(lastNickname ? 'login' : 'register');

  settingsOpen = !token;
  openSetup(settingsOpen);
  refreshView();

  if (!token) {
    setStatus('请先粘贴孙哲皓提供的家庭共用 Token', 'warn');
  } else if (!session) {
    setStatus('请登录或注册账号', 'idle');
  } else {
    setStatus('准备好了，点下面输入框开始', 'idle');
    try {
      els.noteInput.focus({ preventScroll: true });
    } catch (error) {
      // Autofocus is a convenience only.
    }
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

init();
