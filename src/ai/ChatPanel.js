import './ChatPanel.css';
import * as THREE from 'three';
import { MOBS } from '../mobs/index.js';
import { ACTIONS } from '../character/states.js';
import { EXPRESSION_NAMES } from '../face/expressions.js';
import { syncMessages } from '../ui/chatMessages.js';
import { bindMarkdownInteractions } from '../ui/markdown.js';
import logoUrl from '../../build/icon-256.png?inline';

const _point = new THREE.Vector3();
const VALID_ACTIONS = new Set(['none', 'happy', 'curious', 'excited', 'wave', 'dance', 'sad', 'surprised']);
const SKIP_ACTION_STATES = new Set(['carried', 'drop', 'sleep']);

const PANEL_W = 340; // card width in px
const INPUT_MIN_H = 22; // textarea height for one line
const INPUT_MAX_H = 84;

const svg = (paths, size = 15, width = 2) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICONS = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 14, 2.2),
  camera: svg('<path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  clip: svg('<path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>'),
  send: svg('<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>', 15, 2.6),
};

export class ChatPanel {
  constructor({ stage, character, screen, host, settings, parent = document.body }) {
    this.stage = stage;
    this.character = character;
    this.screen = screen;
    this.host = host;
    this.settings = settings;

    this.isOpen = false;
    this.isOver = false;
    this.isAnchored = false;
    this.standalone = false;
    this.isProcessingAttachment = false;
    this.isCapturing = false;
    this.currentAttachment = null;
    this.messages = []; // in-memory history of last ~10 messages
    this.sending = false;

    // Dragging the panel by its header: offset from the anchored position, applied as a GPU transform.
    this.isDragging = false;
    this.dx = 0;
    this.dy = 0;
    this.base = { left: 0, top: 0 };
    this.dragState = null;
    this.tailDir = '';
    this.tailLeft = -1;

    this.#buildDOM(parent);
    this.el.style.setProperty('--panel-w', `${PANEL_W}px`);
    this.el.style.setProperty('--input-min-h', `${INPUT_MIN_H}px`);
    this.el.style.setProperty('--input-max-h', `${INPUT_MAX_H}px`);
    this.#bindEvents();
    this.#listenCaptureResult();
  }

  #buildDOM(parent) {
    this.el = document.createElement('div');
    this.el.className = 'pockito-chat-card hidden';

    // Tail element pointing at pet
    this.tailEl = document.createElement('div');
    this.tailEl.className = 'chat-card__tail tail-down';
    this.el.appendChild(this.tailEl);

    // Header: logo + name on the left, close on the right
    this.header = document.createElement('div');
    this.header.className = 'chat-card__header';

    const brand = document.createElement('div');
    brand.className = 'chat-card__brand';

    const logo = document.createElement('img');
    logo.className = 'chat-card__logo';
    logo.src = logoUrl;
    logo.alt = 'Pockito';
    logo.draggable = false;

    const titles = document.createElement('div');
    titles.className = 'chat-card__titles';

    const title = document.createElement('div');
    title.className = 'chat-card__title';
    title.textContent = 'Pockito';

    this.subtitleEl = document.createElement('div');
    this.subtitleEl.className = 'chat-card__subtitle';

    titles.appendChild(title);
    titles.appendChild(this.subtitleEl);
    brand.appendChild(logo);
    brand.appendChild(titles);

    this.btnClose = document.createElement('button');
    this.btnClose.type = 'button';
    this.btnClose.className = 'chat-card__btn-close';
    this.btnClose.innerHTML = ICONS.close;
    this.btnClose.title = 'Close chat';
    this.btnClose.setAttribute('aria-label', 'Close chat');

    this.header.appendChild(brand);
    this.header.appendChild(this.btnClose);
    this.el.appendChild(this.header);

    // Body: messages, attachment, input
    this.body = document.createElement('div');
    this.body.className = 'chat-card__body';
    this.el.appendChild(this.body);

    // Message list container
    this.msgList = document.createElement('div');
    this.msgList.className = 'chat-card__msg-list';
    this.body.appendChild(this.msgList);

    // Footer (solid white): attachment chip + input row
    this.footer = document.createElement('div');
    this.footer.className = 'chat-card__footer';
    this.el.appendChild(this.footer);

    // Thinking indicator bubble (appended inside msgList when waiting)
    this.thinkingBubble = document.createElement('div');
    this.thinkingBubble.className = 'chat-msg chat-msg--pet chat-msg--thinking hidden';
    this.thinkingBubble.innerHTML = `
      <div class="chat-msg__bubble">
        <span class="chat-dot"></span>
        <span class="chat-dot"></span>
        <span class="chat-dot"></span>
      </div>
    `;

    // Attachment chip row
    this.attachmentRow = document.createElement('div');
    this.attachmentRow.className = 'chat-card__attachment-row hidden';

    this.chip = document.createElement('div');
    this.chip.className = 'chat-chip';

    this.chipThumb = document.createElement('img');
    this.chipThumb.className = 'chat-chip__thumb';
    this.chipThumb.alt = 'Attachment thumbnail';
    this.chipThumb.onerror = () => {
      this.chipThumb.classList.add('hidden');
      this.chipIcon.classList.remove('hidden');
    };

    this.chipIcon = document.createElement('span');
    this.chipIcon.className = 'chat-chip__icon hidden';
    this.chipIcon.textContent = '📄';

    this.chipName = document.createElement('span');
    this.chipName.className = 'chat-chip__name';

    this.chipSpinner = document.createElement('span');
    this.chipSpinner.className = 'chat-chip__spinner hidden';
    this.chipSpinner.textContent = '…';

    this.chipRemove = document.createElement('button');
    this.chipRemove.type = 'button';
    this.chipRemove.className = 'chat-chip__remove';
    this.chipRemove.textContent = '×';
    this.chipRemove.title = 'Remove attachment';
    this.chipRemove.setAttribute('aria-label', 'Remove attachment');

    this.chip.appendChild(this.chipThumb);
    this.chip.appendChild(this.chipIcon);
    this.chip.appendChild(this.chipName);
    this.chip.appendChild(this.chipSpinner);
    this.chip.appendChild(this.chipRemove);
    this.attachmentRow.appendChild(this.chip);
    this.footer.appendChild(this.attachmentRow);

    // Input row: [camera] [upload] [message box] [send]
    this.inputRow = document.createElement('div');
    this.inputRow.className = 'chat-card__input-row';

    this.btnCamera = document.createElement('button');
    this.btnCamera.type = 'button';
    this.btnCamera.className = 'chat-btn-action';
    this.btnCamera.innerHTML = ICONS.camera;
    this.btnCamera.title = 'Capture screen area (Shift+click for full screen)';
    this.btnCamera.setAttribute('aria-label', 'Capture screen area');

    this.btnUpload = document.createElement('button');
    this.btnUpload.type = 'button';
    this.btnUpload.className = 'chat-btn-action';
    this.btnUpload.innerHTML = ICONS.clip;
    this.btnUpload.title = 'Attach image or text file';
    this.btnUpload.setAttribute('aria-label', 'Attach file');

    this.textarea = document.createElement('textarea');
    this.textarea.className = 'chat-card__textarea';
    this.textarea.maxLength = 1000;
    this.textarea.rows = 1;
    this.textarea.autocomplete = 'off';
    this.textarea.spellcheck = false;

    this.btnSend = document.createElement('button');
    this.btnSend.type = 'button';
    this.btnSend.className = 'chat-btn-send';
    this.btnSend.innerHTML = ICONS.send;
    this.btnSend.title = 'Send message';
    this.btnSend.setAttribute('aria-label', 'Send message');

    this.inputRow.appendChild(this.btnCamera);
    this.inputRow.appendChild(this.btnUpload);
    this.inputRow.appendChild(this.textarea);
    this.inputRow.appendChild(this.btnSend);

    this.footer.appendChild(this.inputRow);
    parent.appendChild(this.el);
  }

  #bindEvents() {
    bindMarkdownInteractions(this.msgList, {
      onOpenExternal: (url) => this.host?.openExternal?.(url),
    });

    this.btnClose.addEventListener('click', () => this.close());
    this.#bindDrag();

    // Auto-grow textarea
    this.textarea.addEventListener('input', () => {
      this.textarea.style.height = 'auto';
      const h = Math.min(INPUT_MAX_H, Math.max(INPUT_MIN_H, this.textarea.scrollHeight));
      this.textarea.style.height = `${h}px`;
      this.#updateSendState();
    });

    // Enter sends, Shift+Enter makes new line
    this.textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendCurrent();
      }
    });

    this.btnSend.addEventListener('click', () => this.sendCurrent());

    this.btnCamera.addEventListener('click', (e) => this.#startScreenCapture({ fullScreen: e.shiftKey }));

    this.btnUpload.addEventListener('click', () => this.#openFileDialog());

    this.chipRemove.addEventListener('click', () => this.removeAttachment());

    // Close on Escape or click outside
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });

    window.addEventListener('blur', () => {
      // Main process sets suspended=true or isCapturing=true while capture or file dialog is active
      if (this.isOpen && !this.isSuspended && !this.isCapturing) {
        this.close();
      }
    });

    window.addEventListener('resize', () => {
      if (this.isOpen) {
        this.reanchor();
      }
    });

    // Track pointer over state
    this.el.addEventListener('mouseenter', () => { this.isOver = true; });
    this.el.addEventListener('mouseleave', () => { this.isOver = false; });
  }

  /** Drag the panel by its header. The pet walks along underneath it. */
  #bindDrag() {
    const header = this.header;

    header.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.isOpen || e.target.closest('.chat-card__btn-close')) return;
      e.preventDefault();
      header.setPointerCapture(e.pointerId);
      this.isDragging = true;
      this.dragState = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        dx0: this.dx,
        dy0: this.dy,
        h: this.el.offsetHeight,
      };
      this.el.classList.add('dragging');
    });

    header.addEventListener('pointermove', (e) => {
      const d = this.dragState;
      if (!d || e.pointerId !== d.id) return;
      const margin = 8;
      const left = Math.max(margin, Math.min(window.innerWidth - PANEL_W - margin, this.base.left + d.dx0 + (e.clientX - d.startX)));
      const top = Math.max(margin, Math.min(window.innerHeight - d.h - margin, this.base.top + d.dy0 + (e.clientY - d.startY)));
      this.#setOffset(left - this.base.left, top - this.base.top);

      // The pet walks to the spot under the middle of the panel.
      const loco = this.character.loco;
      const targetX = this.screen.toWorldX(left + PANEL_W / 2);
      this.character.chatTargetX = Math.min(loco.maxX, Math.max(loco.minX, targetX));
      this.#updateTail();
    });

    const end = (e) => {
      const d = this.dragState;
      if (!d || (e && e.pointerId !== d.id)) return;
      this.dragState = null;
      this.isDragging = false;
      this.el.classList.remove('dragging');
      if (header.hasPointerCapture?.(d.id)) header.releasePointerCapture(d.id);
    };
    header.addEventListener('pointerup', end);
    header.addEventListener('pointercancel', end);
    header.addEventListener('lostpointercapture', end);
  }

  #setOffset(dx, dy) {
    this.dx = dx;
    this.dy = dy;
    this.el.style.setProperty('--dx', `${dx}px`);
    this.el.style.setProperty('--dy', `${dy}px`);
  }

  /** Points the tail at the pet; hides it when the panel has been moved over the pet. */
  #updateTail() {
    if (this.standalone) {
      this.tailDir = '';
      this.tailEl.style.display = 'none';
      return;
    }
    const c = this.character;
    const scale = c.placement?.scale || 1;
    const floorY = c.placement?.floorY || 0;
    const lift = c.lift || 0;
    const halfW = window.innerWidth / 2;
    const halfH = window.innerHeight / 2;

    _point.set(c.loco.x, floorY + lift + c.mob.height * scale, 0).project(this.stage.camera);
    const petX = _point.x * halfW + halfW;
    const petTopY = -_point.y * halfH + halfH;
    _point.set(c.loco.x, floorY + lift, 0).project(this.stage.camera);
    const petBaseY = -_point.y * halfH + halfH;

    const cardLeft = this.base.left + this.dx;
    const cardTop = this.base.top + this.dy;
    const cardBottom = cardTop + (this.el.offsetHeight || 180);

    let dir = '';
    if (cardBottom <= petTopY + 24) dir = 'tail-down';
    else if (cardTop >= petBaseY - 24) dir = 'tail-up';

    if (dir !== this.tailDir) {
      this.tailDir = dir;
      this.tailEl.className = `chat-card__tail ${dir}`;
      this.tailEl.style.display = dir ? '' : 'none';
    }
    const tailLeft = Math.round(Math.max(16, Math.min(PANEL_W - 24, petX - cardLeft - 7)));
    if (tailLeft !== this.tailLeft) {
      this.tailLeft = tailLeft;
      this.tailEl.style.left = `${tailLeft}px`;
    }
  }

  contains(node) {
    return this.el.contains(node);
  }

  isPointOver(x, y) {
    if (!this.isOpen) return false;
    const r = this.el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  open({ greeting = null } = {}) {
    this.isOpen = true;
    this.standalone = !!this.settings?.petHidden;
    this.host?.setChatMode(true);

    // Stop pet wandering and hold position
    this.character.inChat = true;
    this.character.loco.stop();
    this.character.loco.speed = 0;
    this.character.restLift = this.character.lift;

    // Update placeholder
    const mobKey = this.settings?.mob || 'bluefish';
    const mobLabel = MOBS[mobKey]?.label || 'Pockito';
    const petName = this.settings?.petNames?.[mobKey];
    this.textarea.placeholder = petName
      ? `Say something to ${petName}…`
      : `Say something to your ${mobLabel.toLowerCase()}…`;
    this.subtitleEl.textContent = petName ? `Chatting with ${petName}` : `Chatting with your ${mobLabel.toLowerCase()}`;

    this.#setOffset(0, 0);
    this.el.classList.remove('hidden');
    this.el.classList.remove('faded');
    requestAnimationFrame(() => {
      this.el.classList.add('visible');
      this.reanchor();
      this.textarea.focus();
    });

    if (greeting && this.messages.length === 0) {
      this.addMessage({ role: 'pet', text: greeting });
    } else if (this.messages.length === 0) {
      this.#renderMessages();
    }

    this.#updateSendState();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.isOver = false;
    this.character.inChat = false;
    this.character.chatTargetX = null;
    this.isDragging = false;
    this.dragState = null;
    this.el.classList.remove('dragging');
    this.host?.setChatMode(false);

    // Delete attachment from memory
    this.removeAttachment();

    this.el.classList.remove('visible');
    setTimeout(() => {
      if (!this.isOpen) this.el.classList.add('hidden');
    }, 150);
  }

  onDragStart() {
    if (!this.isOpen) return;
    this.el.classList.add('faded');
  }

  onDragEnd() {
    if (!this.isOpen) return;
    // Standalone panel keeps wherever the user dropped it; anchored panel re-tethers.
    if (!this.standalone) this.reanchor();
    this.el.classList.remove('faded');
  }

  /**
   * Computes the card anchor ONCE from the pet's resting standing position.
   * Clamped to screen bounds, never updated per frame.
   */
  reanchor() {
    if (this.standalone) {
      this.#centerStandalone();
      return;
    }
    const scale = this.character.placement?.scale || 1;
    const standingHeight = this.character.mob.height * scale;
    const floorY = this.character.placement?.floorY || 0;
    const lift = this.character.lift || 0;

    // Top standing point of pet in world coordinates
    _point.set(this.character.loco.x, floorY + lift + standingHeight, 0);
    _point.project(this.stage.camera);

    const halfW = window.innerWidth / 2;
    const halfH = window.innerHeight / 2;
    const px = _point.x * halfW + halfW;
    const py = -_point.y * halfH + halfH;

    // Base point of pet for below positioning
    _point.set(this.character.loco.x, floorY + lift, 0);
    _point.project(this.stage.camera);
    const basePy = -_point.y * halfH + halfH;

    const cardW = PANEL_W;
    const cardH = this.el.offsetHeight || 180;
    const margin = 12;

    let targetLeft = px - cardW / 2;
    targetLeft = Math.max(margin, Math.min(window.innerWidth - cardW - margin, targetLeft));

    let targetTop = py - cardH - 14;

    // If not enough room above pet, position below pet
    if (targetTop < margin) {
      targetTop = basePy + 14;
    }

    targetTop = Math.max(margin, Math.min(window.innerHeight - cardH - margin, targetTop));

    // Position card, remember where it is anchored (dragging moves it relative to this)
    this.base.left = Math.round(targetLeft);
    this.base.top = Math.round(targetTop);
    this.el.style.left = `${this.base.left}px`;
    this.el.style.top = `${this.base.top}px`;
    this.#setOffset(0, 0);
    this.character.chatTargetX = null;
    this.tailDir = '';
    this.tailLeft = -1;
    this.#updateTail();

    this.isAnchored = true;
  }

  /** Pet hidden: float the panel centered in the work area, no tail or anchor. */
  #centerStandalone() {
    const cardW = PANEL_W;
    const cardH = this.el.offsetHeight || 180;
    const margin = 12;
    this.base.left = Math.round(Math.max(margin, (window.innerWidth - cardW) / 2));
    this.base.top = Math.round(Math.max(margin, Math.min(window.innerHeight - cardH - margin, (window.innerHeight - cardH) / 2)));
    this.el.style.left = `${this.base.left}px`;
    this.el.style.top = `${this.base.top}px`;
    this.#setOffset(0, 0);
    this.character.chatTargetX = null;
    this.tailDir = '';
    this.tailLeft = -1;
    this.tailEl.style.display = 'none';
    this.isAnchored = false;
  }

  #updateSendState() {
    const hasText = this.textarea.value.trim().length > 0;
    const hasAttachment = !!this.currentAttachment;
    const isReady = !this.sending && !this.isProcessingAttachment && (hasText || hasAttachment);
    this.btnSend.disabled = !isReady;
  }

  addMessage({ role = 'pet', text = '', isError = false }) {
    const item = { role, text, isError };
    this.messages.push(item);
    if (this.messages.length > 10) {
      this.messages.shift();
    }
    this.#renderMessages();
  }

  #renderMessages() {
    const isNearBottom =
      this.msgList.scrollHeight - this.msgList.scrollTop - this.msgList.clientHeight < 48;

    if (this.messages.length === 0) {
      this.msgList.textContent = '';
      const empty = document.createElement('div');
      empty.className = 'chat-card__empty';
      empty.textContent = 'Ask anything, or attach a screenshot or file.';
      this.msgList.append(empty, this.thinkingBubble);
    } else {
      syncMessages(this.msgList, this.messages, 'chat-msg', this.thinkingBubble);
    }

    // Auto-scroll to bottom only if user was near bottom
    if (isNearBottom) {
      this.msgList.scrollTop = this.msgList.scrollHeight;
    }
  }

  showThinking(show) {
    const isNearBottom =
      this.msgList.scrollHeight - this.msgList.scrollTop - this.msgList.clientHeight < 48;

    if (show) {
      this.thinkingBubble.classList.remove('hidden');
    } else {
      this.thinkingBubble.classList.add('hidden');
    }

    if (isNearBottom) {
      this.msgList.scrollTop = this.msgList.scrollHeight;
    }
  }

  async sendCurrent() {
    const text = this.textarea.value.trim();
    const attachment = this.currentAttachment;

    if (!text && !attachment) return;
    if (this.sending || this.isProcessingAttachment) return;
    this.sending = true;
    const restoreDraft = () => {
      if (!this.textarea.value) this.textarea.value = text;
      if (!attachment) return;
      if (this.isOpen && !this.currentAttachment) this.setAttachment(attachment);
      else this.host?.deleteAttachment?.(attachment.id);
    };

    // Add user message to list
    let userMsgText = text;
    if (attachment) {
      userMsgText = `${text ? text + ' ' : ''}[${attachment.name}]`;
    }
    this.addMessage({ role: 'user', text: userMsgText });

    // Clear input & attachment
    this.textarea.value = '';
    this.textarea.style.height = `${INPUT_MIN_H}px`;
    this.removeAttachment(false);
    this.#updateSendState();

    // Pet enters thinking state
    this.showThinking(true);
    this.character.trigger('think', {}, true);

    try {
      const reply = await this.host.sendChatMessage({ text, attachmentId: attachment?.id });
      this.showThinking(false);

      if (reply?.error) {
        this.addMessage({ role: 'pet', text: reply.error, isError: true });
        this.character.trigger('oops', { then: 'idle' }, true);
        // Put text back into input for retry
        restoreDraft();
        return;
      }

      // Add pet reply
      this.addMessage({ role: 'pet', text: reply.text || '...' });

      // Apply reply expressions and actions
      const isAsleepOrCarried = SKIP_ACTION_STATES.has(this.character.stateName);
      if (reply.mood && EXPRESSION_NAMES.includes(reply.mood)) {
        this.character.face.setExpression(reply.mood);
      }
      if (!isAsleepOrCarried && reply.action && VALID_ACTIONS.has(reply.action) && reply.action !== 'none' && ACTIONS.includes(reply.action)) {
        this.character.trigger(reply.action, { then: 'idle' }, true);
      } else {
        this.character.trigger('idle', {}, true);
      }
    } catch (err) {
      this.showThinking(false);
      this.addMessage({ role: 'pet', text: err.message || 'Something went wrong.', isError: true });
      this.character.trigger('oops', { then: 'idle' }, true);
      restoreDraft();
    } finally {
      this.sending = false;
      this.#updateSendState();
    }
  }

  #listenCaptureResult() {
    this.removeCaptureListener?.();
    this.removeCaptureListener = this.host?.onCaptureResult?.((res) => {
      this.isCapturing = false;
      this.btnCamera.disabled = false;

      if (res?.ok) {
        this.setAttachment({
          id: res.id,
          name: res.name || 'Screenshot.jpg',
          kind: 'image',
          thumbnail: res.dataUrl,
          dataUrl: res.dataUrl,
        });
      } else if (res?.reason !== 'cancelled') {
        const msg = res?.message || 'Screen capture was cancelled.';
        if (res?.reason === 'permission') {
          this.addPermissionMessage(msg);
        } else {
          this.addMessage({ role: 'pet', text: msg, isError: true });
        }
      }
      this.textarea.focus();
    });
  }

  addPermissionMessage(text) {
    const msgEl = document.createElement('div');
    msgEl.className = 'chat-msg chat-msg--pet chat-msg--error';
    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'chat-msg__bubble';
    const textEl = document.createElement('div');
    textEl.textContent = text;
    bubbleEl.appendChild(textEl);

    const btnSettings = document.createElement('button');
    btnSettings.type = 'button';
    btnSettings.className = 'chat-btn-permission';
    btnSettings.textContent = 'Open System Settings';
    btnSettings.style.cssText = 'margin-top: 8px; padding: 4px 12px; font-size: 11px; font-weight: 600; border-radius: 999px; background: #e02424; color: #fff; border: none; cursor: pointer; display: inline-block;';
    btnSettings.addEventListener('click', () => {
      this.host?.openPermissionSettings?.();
    });
    bubbleEl.appendChild(btnSettings);

    msgEl.appendChild(bubbleEl);
    this.msgList.appendChild(msgEl);
    this.msgList.scrollTop = this.msgList.scrollHeight;
  }

  async #startScreenCapture(opts = {}) {
    if (this.isCapturing) return;
    this.isCapturing = true;
    this.btnCamera.disabled = true;

    try {
      const res = await this.host?.startScreenCapture?.(opts);
      if (res && res.ok === false) {
        this.isCapturing = false;
        this.btnCamera.disabled = false;
        if (res.reason !== 'already_running') {
          this.addMessage({ role: 'pet', text: res.message || 'Could not start screen capture.', isError: true });
        }
      }
    } catch (err) {
      this.isCapturing = false;
      this.btnCamera.disabled = false;
      this.addMessage({ role: 'pet', text: err.message || "Couldn't start screen capture.", isError: true });
    }
  }

  async #openFileDialog() {
    this.isSuspended = true;
    try {
      const res = await this.host.openFileDialog();
      if (res && res.id) {
        this.setAttachment(res);
      } else if (res && res.error) {
        this.addMessage({ role: 'pet', text: res.error, isError: true });
      }
    } catch (err) {
      this.addMessage({ role: 'pet', text: err.message || "Couldn't read file.", isError: true });
    } finally {
      this.isSuspended = false;
      this.textarea.focus();
    }
  }

  setAttachment(attachment) {
    if (this.currentAttachment && this.currentAttachment.id !== attachment.id) this.removeAttachment();
    this.currentAttachment = attachment;
    this.#showAttachmentChip(attachment);
    this.#updateSendState();
  }

  #showAttachmentChip(attachment) {
    if (attachment.kind === 'image') {
      this.chipName.textContent = 'This image will be sent to Groq when you press send';
      this.chipThumb.src = attachment.thumbnail || attachment.dataUrl;
      this.chipThumb.classList.remove('hidden');
      this.chipIcon.classList.add('hidden');
    } else {
      this.chipName.textContent = attachment.name || 'Attachment';
      this.chipThumb.classList.add('hidden');
      this.chipIcon.classList.remove('hidden');
    }

    this.attachmentRow.classList.remove('hidden');
  }

  removeAttachment(notifyHost = true) {
    if (this.currentAttachment && notifyHost) {
      this.host?.deleteAttachment?.(this.currentAttachment.id);
    }
    this.currentAttachment = null;
    this.attachmentRow.classList.add('hidden');
    this.#updateSendState();
  }

  update() {
    const c = this.character;
    if (!this.isOpen) return;
    // Live-adapt if the pet is hidden/shown while the chat stays open.
    const standalone = !!this.settings?.petHidden;
    if (standalone !== this.standalone) {
      this.standalone = standalone;
      this.reanchor();
    }
    // Only does work while the pet is walking after a moved panel; otherwise nothing runs per frame.
    if (this.standalone || c.chatTargetX == null) return;
    this.#updateTail();
    const scale = c.placement?.scale || 1;
    if (!this.isDragging && Math.abs(c.loco.x - c.chatTargetX) < 0.03 * scale && Math.abs(c.loco.speed) < 0.08 * scale) {
      c.chatTargetX = null; // arrived: the pet holds still again
    }
  }
}