import './style.css';
import logoUrl from '../../build/icon-256.png?inline';
import { syncMessages } from '../ui/chatMessages.js';
import { bindMarkdownInteractions } from '../ui/markdown.js';

const host = window.notchChatHost;
const root = document.getElementById('notch-chat-root');

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  clip: svg('<path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>'),
  send: svg('<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>'),
};

const INPUT_MIN_H = 26;
const INPUT_MAX_H = 104;

root.innerHTML = `
  <div class="shell">
    <header class="titlebar">
      <div class="brand">
        <img class="brand__logo" src="${logoUrl}" alt="Pockito" draggable="false" />
        Pockito <span class="brand__sub">Chat</span>
      </div>
      <div class="titlebar__actions">
        <button class="clear-btn" id="clearBtn" title="Clear conversation">Clear</button>
        <button class="close-btn" id="closeBtn" title="Close">${ICONS.x}</button>
      </div>
    </header>
    <div class="body">
      <div class="msg-list" id="msgList"></div>
    </div>
    <footer class="footer" id="footer">
      <div class="attach-row hidden" id="attachRow">
        <div class="attach-chip">
          <img class="attach-chip__thumb hidden" id="attachThumb" alt="Attachment" />
          <span class="attach-chip__name" id="attachName"></span>
          <button type="button" class="attach-chip__remove" id="attachRemove" title="Remove attachment">×</button>
        </div>
      </div>
      <div class="input-row">
        <button type="button" class="icon-btn" id="attachBtn" title="Attach image or text file">${ICONS.clip}</button>
        <textarea class="composer-input" id="input" rows="1" maxlength="2000" placeholder="Ask anything…" autocomplete="off" spellcheck="false"></textarea>
        <button type="button" class="send-btn" id="sendBtn" title="Send" disabled>${ICONS.send}</button>
      </div>
    </footer>
  </div>
`;

const $ = (id) => document.getElementById(id);
const els = {
  msgList: $('msgList'),
  clearBtn: $('clearBtn'),
  closeBtn: $('closeBtn'),
  footer: $('footer'),
  attachRow: $('attachRow'),
  attachThumb: $('attachThumb'),
  attachName: $('attachName'),
  attachRemove: $('attachRemove'),
  attachBtn: $('attachBtn'),
  input: $('input'),
  sendBtn: $('sendBtn'),
};

let appState = { ai: { hasKey: false, enabled: false }, accent: null };
let messages = [];
let currentAttachment = null;
let busy = false;
let conversation = 0;

const thinkingEl = document.createElement('div');
thinkingEl.className = 'msg msg--assistant msg--thinking hidden';
thinkingEl.innerHTML = '<div class="msg__bubble"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>';

function applyAccent(a) {
  if (!a) return;
  const s = document.documentElement.style;
  s.setProperty('--blue', a.blue);
  s.setProperty('--blue-deep', a.deep);
  s.setProperty('--accent-rgb', a.rgb);
}

function updateSendState() {
  const aiReady = !!(appState.ai?.hasKey && appState.ai?.enabled);
  const hasContent = els.input.value.trim().length > 0 || !!currentAttachment;
  els.sendBtn.disabled = !aiReady || busy || !hasContent;
  els.attachBtn.disabled = !aiReady || busy;
  els.input.disabled = !aiReady;
  els.footer.style.display = aiReady ? '' : 'none';
  els.clearBtn.style.display = messages.length > 0 ? '' : 'none';
}

function renderMessages() {
  const nearBottom = els.msgList.scrollHeight - els.msgList.scrollTop - els.msgList.clientHeight < 60;

  const aiReady = !!(appState.ai?.hasKey && appState.ai?.enabled);
  if (!aiReady) {
    const card = document.createElement('div');
    card.className = 'empty-card';
    card.innerHTML = `
      <div class="empty-card__title">${appState.ai?.hasKey ? 'AI features are turned off' : 'Set up Groq AI to chat'}</div>
      <div class="empty-card__desc">${appState.ai?.hasKey ? 'Enable AI features in Settings or open AI Setup to start chatting.' : 'Add your Groq API key to use the standalone notch chat.'}</div>
      <button type="button" class="setup-btn" id="openSetupBtn">${appState.ai?.hasKey ? 'Open AI Setup' : 'Add API Key…'}</button>
    `;
    card.querySelector('#openSetupBtn').addEventListener('click', () => host.openSetup());
    els.msgList.replaceChildren(card);
    updateSendState();
    return;
  }

  if (messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-card';
    empty.innerHTML = `
      <div class="empty-card__title">Pockito Notch Chat</div>
      <div class="empty-card__desc">Ask a question, paste code, or attach an image or text file.</div>
    `;
    els.msgList.replaceChildren(empty, thinkingEl);
  } else {
    syncMessages(els.msgList, messages, 'msg', thinkingEl);
  }

  if (nearBottom) {
    els.msgList.scrollTop = els.msgList.scrollHeight;
  }
  updateSendState();
}

function showAttachment(att) {
  if (att && currentAttachment && currentAttachment.id !== att.id) host.deleteAttachment(currentAttachment.id);
  currentAttachment = att;
  if (!att) {
    els.attachRow.classList.add('hidden');
    els.attachThumb.classList.add('hidden');
    updateSendState();
    return;
  }
  els.attachName.textContent = att.name || 'Attachment';
  if (att.kind === 'image' && (att.thumbnail || att.dataUrl)) {
    els.attachThumb.src = att.thumbnail || att.dataUrl;
    els.attachThumb.classList.remove('hidden');
  } else {
    els.attachThumb.classList.add('hidden');
  }
  els.attachRow.classList.remove('hidden');
  updateSendState();
}

function removeAttachment(notify = true) {
  if (currentAttachment && notify) {
    host.deleteAttachment(currentAttachment.id);
  }
  showAttachment(null);
}

async function sendCurrent() {
  if (busy) return;
  const text = els.input.value.trim();
  const att = currentAttachment;
  if (!text && !att) return;

  const turn = conversation;
  const userDisplay = att ? `${text ? text + ' ' : ''}[${att.name}]` : text;
  messages.push({ role: 'user', text: userDisplay });
  if (messages.length > 30) messages.shift();

  els.input.value = '';
  els.input.style.height = `${INPUT_MIN_H}px`;
  showAttachment(null);
  busy = true;
  thinkingEl.classList.remove('hidden');
  renderMessages();
  els.msgList.scrollTop = els.msgList.scrollHeight;

  try {
    const reply = await host.send({ text, attachmentId: att?.id });
    if (turn !== conversation) {
      if (att) host.deleteAttachment(att.id);
      return;
    }
    busy = false;
    thinkingEl.classList.add('hidden');

    if (reply?.error) {
      messages.push({ role: 'assistant', text: reply.error, isError: true });
      if (!els.input.value) els.input.value = text;
      if (att && !currentAttachment) showAttachment(att);
      else if (att) host.deleteAttachment(att.id);
    } else {
      messages.push({ role: 'assistant', text: reply?.text || '...' });
    }
  } catch (err) {
    if (turn !== conversation) {
      if (att) host.deleteAttachment(att.id);
      return;
    }
    busy = false;
    thinkingEl.classList.add('hidden');
    messages.push({ role: 'assistant', text: err?.message || 'Something went wrong.', isError: true });
    if (!els.input.value) els.input.value = text;
    if (att && !currentAttachment) showAttachment(att);
    else if (att) host.deleteAttachment(att.id);
  }
  renderMessages();
  els.msgList.scrollTop = els.msgList.scrollHeight;
  els.input.focus();
}

bindMarkdownInteractions(els.msgList, {
  onOpenExternal: (url) => host.openExternal(url),
});

els.closeBtn.addEventListener('click', () => host.close());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') host.close();
});

els.clearBtn.addEventListener('click', () => {
  conversation++;
  busy = false;
  thinkingEl.classList.add('hidden');
  messages = [];
  host.clearHistory();
  renderMessages();
  els.input.focus();
});

els.attachBtn.addEventListener('click', async () => {
  if (busy) return;
  let res;
  try { res = await host.pickFile(); }
  catch { res = { error: 'Could not open file.' }; }
  if (res && res.id) {
    showAttachment(res);
    els.input.focus();
  } else if (res && res.error) {
    messages.push({ role: 'assistant', text: res.error, isError: true });
    renderMessages();
  }
});

els.attachRemove.addEventListener('click', () => removeAttachment(true));

els.input.addEventListener('input', () => {
  els.input.style.height = 'auto';
  const h = Math.min(INPUT_MAX_H, Math.max(INPUT_MIN_H, els.input.scrollHeight));
  els.input.style.height = `${h}px`;
  updateSendState();
});

els.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendCurrent();
  }
});

els.sendBtn.addEventListener('click', sendCurrent);

function applyState(next) {
  if (!next) return;
  const changed = appState.ai?.enabled !== next.ai?.enabled || appState.ai?.hasKey !== next.ai?.hasKey;
  appState = next;
  applyAccent(next.accent);
  if (changed || !els.msgList.childElementCount) renderMessages();
}

host.onState(applyState);
host.getState().then((s) => {
  applyState(s);
  els.input.focus();
});
