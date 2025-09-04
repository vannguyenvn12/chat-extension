(function inject() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('injected.js');
  script.type = 'text/javascript';
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
})();

// Nhận kết quả từ script đã inject và log ra console (tab Console của trang).
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'askChatGPT:result') {
    console.log('[Ask ChatGPT & Log] Kết quả:', data.payload);
  } else if (data.type === 'askChatGPT:error') {
    console.error('[Ask ChatGPT & Log] Lỗi:', data.payload);
  } else if (data.type === 'askChatGPT:info') {
    console.info('[Ask ChatGPT & Log]', data.payload);
  }
});
