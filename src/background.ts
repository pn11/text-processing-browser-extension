interface MessageRequest {
  action: string;
  hasSelection?: boolean;
  selectedText?: string;
}

const CONTEXT_MENU_ID = 'process-text';

// Ensure chrome.contextMenus is available
if (typeof chrome !== 'undefined' && chrome.contextMenus) {
  chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: '選択したテキストを処理',
      contexts: ['selection']
    });

    chrome.storage.sync.set({
      serverUrl: 'http://localhost:3000/process',
      pollingInterval: 1000
    });
  });

  chrome.runtime.onMessage.addListener((request: MessageRequest, sender, sendResponse) => {
    if (request.action === 'updateContextMenu' && request.hasSelection) {
      chrome.contextMenus.update(CONTEXT_MENU_ID, {
        title: `「${request.selectedText?.substring(0, 20)}${request.selectedText && request.selectedText.length > 20 ? '...' : ''}」を処理`
      });
      sendResponse({success: true});
    }
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === CONTEXT_MENU_ID && tab?.id) {
      chrome.tabs.sendMessage(tab.id, {
        action: 'processSelectedText'
      });
    }
  });
} else {
  console.error('Chrome extension APIs not available');
}