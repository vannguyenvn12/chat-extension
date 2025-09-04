(() => {
  // ========= helpers =========
  const POST = (type, payload) => window.postMessage({ type, payload }, '*');

  // <textarea> (UI cũ)
  function setNativeValue(el, value) {
    const lastValue = el.value;
    el.value = value;
    try { el._valueTracker?.setValue(lastValue); } catch {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // contenteditable (UI mới) — chèn text qua execCommand để React/Lexical nhận state
  function insertTextContentEditable(el, text, { append = false } = {}) {
    el.focus();

    // Chọn vùng nội dung
    const sel = window.getSelection();
    const range = document.createRange();
    if (append) {
      range.selectNodeContents(el);
      range.collapse(false); // caret cuối
    } else {
      // select all rồi xóa
      try { document.execCommand('selectAll', false, null); } catch {}
      try { document.execCommand('delete', false, null); } catch {}
      range.selectNodeContents(el);
      range.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(range);

    // Chèn text
    // Nhiều build của ChatGPT/Lexical lắng nghe đường này
    try { document.execCommand('insertText', false, text); } catch {}

    // Phát các event để chắc chắn framework bắt được
    try { el.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: text })); } catch {}
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' })); } catch {}

    // Đặt caret cuối
    try {
      const endRange = document.createRange();
      endRange.selectNodeContents(el);
      endRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(endRange);
    } catch {}
  }

  // Tìm ô nhập chat (ưu tiên contenteditable)
  function pickInputBox() {
    // Một số biến thể selector của ChatGPT mới
    const candidates = [
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][data-message-author-role="user"]',
      'div[contenteditable="true"]',
      // fallback cũ:
      'form textarea[data-testid="prompt-textarea"]',
      'form textarea[aria-label*="message" i]',
      'form textarea[placeholder*="Message" i]',
      'form textarea'
    ];
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  // Nút Gửi gần ô nhập
  function pickSubmitButton(inputEl) {
    const root = inputEl?.closest('form') || document;

    // Thử bắt đủ biến thể hiện có
    const candidates = [
        '[data-testid="send-button"]',
        'button[data-testid="send-button"]',
        'button[type="submit"]',
        'button[aria-label*="Send" i]',
        'button[aria-label*="Gửi" i]',
        // Một số build bọc send icon bên trong div
        '[data-testid="send-button"] *',
    ];

    for (const sel of candidates) {
        const el = root.querySelector(sel);
        // Nếu bắt trúng phần tử con (icon), leo lên button gần nhất
        if (el) return el.closest('button') || el;
    }

    // fallback: nút button đang hiển thị
    const any = Array.from(root.querySelectorAll('button')).find(b => b.offsetParent !== null);
    return any || null;
    }

  // ========= API: điền & gửi =========

  /**
   * Điền nội dung vào khung chat hiện tại (không tự gửi)
   * @param {string} text
   * @param {{append?: boolean}} opts
   */
  function fillCurrentChat(text, { append = false } = {}) {
    const box = pickInputBox();
    if (!box) throw new Error('Không tìm thấy ô chat.');

    if (box.tagName?.toLowerCase() === 'textarea') {
      const next = append ? (box.value || '') + text : text;
      setNativeValue(box, next);
      try { box.selectionStart = box.selectionEnd = box.value.length; } catch {}
    } else {
      insertTextContentEditable(box, text, { append });
    }

    box.focus();
    POST('askChatGPT:info', 'Đã điền nội dung vào khung chat hiện tại.');
    return true;
  }

  /**
   * Gửi nội dung đang có trong khung chat
   */
  function sendCurrentChat() {
  const box = pickInputBox();
  if (!box) throw new Error('Không tìm thấy ô chat.');

  // 1) Ưu tiên click nút gửi
  const btn = pickSubmitButton(box);
  if (btn) {
    // Có build dùng aria-disabled để khoá
    const ariaDisabled = btn.getAttribute('aria-disabled');
    const disabled = btn.disabled || ariaDisabled === 'true';
    if (!disabled) {
      // a) click thẳng
      btn.click();

      // b) nếu vẫn không đi, bắn chuỗi sự kiện chuột đầy đủ
      setTimeout(() => {
        const rect = btn.getBoundingClientRect();
        const opts = { bubbles: true, clientX: rect.left + 2, clientY: rect.top + 2 };
        btn.dispatchEvent(new MouseEvent('mousedown', opts));
        btn.dispatchEvent(new MouseEvent('mouseup', opts));
        btn.dispatchEvent(new MouseEvent('click', opts));
      }, 30);
    }
  }

  // 2) Thử submit form HTML nếu có
  const form = box.closest('form');
  if (form && typeof form.requestSubmit === 'function') {
    setTimeout(() => {
      try { form.requestSubmit(); } catch {}
    }, 50);
  } else if (form) {
    setTimeout(() => {
      try {
        const ev = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(ev);
      } catch {}
    }, 50);
  }

  // 3) Fallback: phím Enter vào ô + document
  setTimeout(() => {
    const evs = [
      new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true }),
      new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true }),
      new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', which: 13, keyCode: 13, bubbles: true }),
    ];
    box.focus();
    evs.forEach(e => box.dispatchEvent(e));
    evs.forEach(e => document.dispatchEvent(e));
  }, 75);

  POST('askChatGPT:info', 'Đã cố gắng gửi tin nhắn (click/mouse/submit/enter).');
  return true;
}

  /**
   * Điền rồi gửi ngay
   */
  function sendToCurrentChat(text, opts = {}) {
    fillCurrentChat(text, opts);
    return sendCurrentChat();
  }

  // Xuất API
  window.fillCurrentChat   = fillCurrentChat;
  window.sendCurrentChat   = sendCurrentChat;
  window.sendToCurrentChat = sendToCurrentChat;

  POST('askChatGPT:info', 'Sẵn sàng. Ví dụ: sendToCurrentChat("Xin chào!");');
})();
