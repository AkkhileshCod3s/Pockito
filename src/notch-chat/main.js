import './style.css';
import logoUrl from '../../build/icon-256.png?inline';
import { renderMarkdown, bindMarkdownInteractions } from '../ui/markdown.js';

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
  els.msgList.textContent = '';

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
    els.msgList.appendChild(card);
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
    els.msgList.appendChild(empty);
  } else {
    for (const m of messages) {
      const wrap = document.createElement('div');
      wrap.className = `msg msg--${m.role}${m.isError ? ' msg--error' : ''}`;
      const bubble = document.createElement('div');
      bubble.className = 'msg__bubble';
      if (m.role === 'assistant' && !m.isError) {
        bubble.innerHTML = renderMarkdown(m.text);
      } else {
        bubble.textContent = m.text;
      }
      wrap.appendChild(bubble);
      els.msgList.appendChild(wrap);
    }
  }

  els.msgList.appendChild(thinkingEl);
  if (nearBottom) {
    els.msgList.scrollTop = els.msgList.scrollHeight;
  }
  updateSendState();
}

function showAttachment(att) {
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
    busy = false;
    thinkingEl.classList.add('hidden');

    if (reply?.error) {
      messages.push({ role: 'assistant', text: reply.error, isError: true });
      els.input.value = text;
      if (att) showAttachment(att);
    } else {
      messages.push({ role: 'assistant', text: reply?.text || '...' });
    }
  } catch (err) {
    busy = false;
    thinkingEl.classList.add('hidden');
    messages.push({ role: 'assistant', text: err?.message || 'Something went wrong.', isError: true });
    els.input.value = text;
    if (att) showAttachment(att);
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
  messages = [];
  host.clearHistory();
  renderMessages();
  els.input.focus();
});

els.attachBtn.addEventListener('click', async () => {
  if (busy) return;
  const res = await host.pickFile();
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
  appState = next;
  applyAccent(next.accent);
  renderMessages();
}

host.onState(applyState);
host.getState().then((s) => {
  applyState(s);
  els.input.focus();
});
