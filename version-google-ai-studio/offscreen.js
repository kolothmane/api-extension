chrome.runtime.onMessage.addListener(handleMessages);

async function handleMessages(message) {
  if (message.target !== 'offscreen-doc') return;

  if (message.type === 'WRITE_TO_CLIPBOARD') {
    const textEl = document.getElementById('text');
    textEl.value = message.data;
    textEl.select();
    document.execCommand('copy');
  }
}