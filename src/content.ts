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

// Track active polling jobs
const activePolls = new Map<string, { interval: number; placeholder: HTMLElement; stopButton: HTMLElement }>();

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
    const pollingInterval = await getPollingInterval();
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

    // Create STOP button with text preview
    const stopButton = document.createElement('div');
    const textPreview = text.length > 20 ? text.substring(0, 20) + '...' : text;
    stopButton.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <span style="flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${textPreview}</span>
        <button style="background: #ff4444; color: white; border: none; padding: 4px 8px; border-radius: 3px; cursor: pointer; font-weight: bold;">⏹ STOP</button>
      </div>
    `;
    stopButton.style.cssText = `
      position: fixed;
      top: ${20 + activePolls.size * 50}px;
      right: 20px;
      background: white;
      border: 2px solid #ff4444;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 13px;
      z-index: 10000;
      box-shadow: 0 4px 8px rgba(0,0,0,0.2);
      font-family: Arial, sans-serif;
      min-width: 250px;
      max-width: 350px;
    `;

    const stopBtn = stopButton.querySelector('button');
    if (stopBtn) {
      stopBtn.onmouseover = () => (stopBtn as HTMLElement).style.background = '#cc0000';
      stopBtn.onmouseout = () => (stopBtn as HTMLElement).style.background = '#ff4444';
      stopBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        stopPolling(jobId);
      };
    }

    range.deleteContents();
    range.insertNode(placeholder);
    document.body.appendChild(stopButton);

    // Poll for updates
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
            cleanupPolling(jobId);
          }
        } else {
          cleanupPolling(jobId);
          showError('ステータスの取得に失敗しました');
        }
      } catch (error) {
        cleanupPolling(jobId);
        console.error('Polling error:', error);
        showError('ポーリングエラーが発生しました');
      }
    }, pollingInterval);

    // Track this polling job
    activePolls.set(jobId, { interval: pollInterval as any, placeholder, stopButton });

  } catch (error) {
    console.error('Network error:', error);
    showError('ネットワークエラーが発生しました');
  }
}

function repositionButtons(): void {
  let index = 0;
  for (const [jobId, poll] of activePolls.entries()) {
    poll.stopButton.style.top = `${20 + index * 50}px`;
    index++;
  }
}

function stopPolling(jobId: string): void {
  const poll = activePolls.get(jobId);
  if (poll) {
    clearInterval(poll.interval);

    // Restore original text
    poll.placeholder.style.background = '#ffcccc';
    poll.placeholder.innerHTML = poll.placeholder.textContent || '';

    // Remove stop button
    if (poll.stopButton.parentNode) {
      poll.stopButton.parentNode.removeChild(poll.stopButton);
    }

    // Clean up
    activePolls.delete(jobId);

    // Reposition remaining buttons
    repositionButtons();

    // Show message
    showMessage('処理を停止しました', '#ff9800');
  }
}

function cleanupPolling(jobId: string): void {
  const poll = activePolls.get(jobId);
  if (poll) {
    clearInterval(poll.interval);

    // Remove yellow background
    poll.placeholder.style.background = 'transparent';

    // Remove stop button
    if (poll.stopButton.parentNode) {
      poll.stopButton.parentNode.removeChild(poll.stopButton);
    }

    // Clean up
    activePolls.delete(jobId);

    // Reposition remaining buttons
    repositionButtons();

    // Clear selection
    window.getSelection()?.removeAllRanges();
    selectedText = '';
    selectedRange = null;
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

function getPollingInterval(): Promise<number> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['pollingInterval'], (result) => {
      resolve(result.pollingInterval || 1000);
    });
  });
}

function showError(message: string): void {
  showMessage(message, '#f44336');
}

function showMessage(message: string, backgroundColor: string): void {
  const messageDiv = document.createElement('div');
  messageDiv.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: ${backgroundColor};
    color: white;
    padding: 12px;
    border-radius: 4px;
    z-index: 10000;
    font-family: Arial, sans-serif;
    font-size: 14px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
  `;
  messageDiv.textContent = message;

  document.body.appendChild(messageDiv);

  setTimeout(() => {
    if (messageDiv.parentNode) {
      messageDiv.parentNode.removeChild(messageDiv);
    }
  }, 3000);
}