interface ProcessRequest {
  text: string;
  action: string;
}

interface ProcessResponse {
  processedHtml: string;
  success: boolean;
  error?: string;
}

interface MessageRequest {
  action: string;
  hasSelection?: boolean;
  selectedText?: string;
}

let selectedText: string = '';
let selectedRange: Range | null = null;

document.addEventListener('mouseup', (e: MouseEvent) => {
  const selection = window.getSelection();
  if (selection && selection.toString().trim().length > 0) {
    selectedText = selection.toString().trim();
    selectedRange = selection.getRangeAt(0);

    chrome.runtime.sendMessage({
      action: 'updateContextMenu',
      hasSelection: true,
      selectedText: selectedText
    } as MessageRequest);
  } else {
    selectedText = '';
    selectedRange = null;

    chrome.runtime.sendMessage({
      action: 'updateContextMenu',
      hasSelection: false
    } as MessageRequest);
  }
});

chrome.runtime.onMessage.addListener((request: MessageRequest, sender, sendResponse) => {
  if (request.action === 'processSelectedText') {
    if (selectedText && selectedRange) {
      processTextWithServer(selectedText, selectedRange);
    }
    sendResponse({success: true});
    return true;
  }
  
  if (request.action === 'getSelectedText') {
    sendResponse({text: selectedText});
    return true;
  }
});

async function processTextWithServer(text: string, range: Range): Promise<void> {
  try {
    const serverUrl = await getServerUrl();
    const baseUrl = serverUrl.replace('/process', '');

    // Start processing
    const response = await fetch(`${baseUrl}/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text })
    });

    if (!response.ok) {
      console.error('Server processing failed:', response.statusText);
      showError('サーバーでの処理に失敗しました');
      return;
    }

    const { jobId } = await response.json();

    // Create a placeholder element to update progressively
    const placeholder = document.createElement('span');
    placeholder.style.cssText = 'display: inline; background: #fff3cd;';
    placeholder.textContent = text;

    range.deleteContents();
    range.insertNode(placeholder);

    // Poll for updates every second
    const pollInterval = setInterval(async () => {
      try {
        const statusResponse = await fetch(`${baseUrl}/status/${jobId}`);

        if (statusResponse.ok) {
          const status = await statusResponse.json();

          // Update the placeholder with processed HTML
          if (status.processed) {
            placeholder.innerHTML = status.processed;
          }

          // Stop polling when complete
          if (status.completed) {
            clearInterval(pollInterval);
            // Remove yellow background
            placeholder.style.background = 'transparent';

            // Clear selection
            window.getSelection()?.removeAllRanges();
            selectedText = '';
            selectedRange = null;
          }
        } else {
          clearInterval(pollInterval);
          showError('ステータスの取得に失敗しました');
        }
      } catch (error) {
        clearInterval(pollInterval);
        console.error('Polling error:', error);
        showError('ポーリングエラーが発生しました');
      }
    }, 1000);

  } catch (error) {
    console.error('Network error:', error);
    showError('ネットワークエラーが発生しました');
  }
}

function replaceSelectedTextWithHtml(range: Range, htmlContent: string): void {
  if (range && range.startContainer && range.endContainer) {
    try {
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = htmlContent;
      
      const fragment = document.createDocumentFragment();
      while (tempDiv.firstChild) {
        fragment.appendChild(tempDiv.firstChild);
      }
      
      range.deleteContents();
      range.insertNode(fragment);
      
      window.getSelection()?.removeAllRanges();
      selectedText = '';
      selectedRange = null;
      
    } catch (error) {
      console.error('Error replacing content:', error);
      showError('コンテンツの置換に失敗しました');
    }
  }
}

function getServerUrl(): Promise<string> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['serverUrl'], (result) => {
      resolve(result.serverUrl || 'http://localhost:3000/process');
    });
  });
}

function showError(message: string): void {
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #f44336;
    color: white;
    padding: 12px;
    border-radius: 4px;
    z-index: 10000;
    font-family: Arial, sans-serif;
    font-size: 14px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
  `;
  errorDiv.textContent = message;
  
  document.body.appendChild(errorDiv);
  
  setTimeout(() => {
    if (errorDiv.parentNode) {
      errorDiv.parentNode.removeChild(errorDiv);
    }
  }, 3000);
}