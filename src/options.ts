interface Settings {
  serverUrl: string;
  pollingInterval: number;
}

const DEFAULT_SETTINGS: Settings = {
  serverUrl: 'http://localhost:3000/process',
  pollingInterval: 1000
};

// Load settings when page opens
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();

  // Set up event listeners
  document.getElementById('saveButton')?.addEventListener('click', saveSettings);
  document.getElementById('resetButton')?.addEventListener('click', resetSettings);
});

async function loadSettings(): Promise<void> {
  try {
    const settings = await chrome.storage.sync.get(['serverUrl', 'pollingInterval']);

    const serverUrlInput = document.getElementById('serverUrl') as HTMLInputElement;
    const pollingIntervalInput = document.getElementById('pollingInterval') as HTMLInputElement;

    if (serverUrlInput) {
      serverUrlInput.value = settings.serverUrl || DEFAULT_SETTINGS.serverUrl;
    }

    if (pollingIntervalInput) {
      pollingIntervalInput.value = String(settings.pollingInterval || DEFAULT_SETTINGS.pollingInterval);
    }
  } catch (error) {
    console.error('Error loading settings:', error);
    showStatus('Failed to load settings', 'error');
  }
}

async function saveSettings(): Promise<void> {
  try {
    const serverUrlInput = document.getElementById('serverUrl') as HTMLInputElement;
    const pollingIntervalInput = document.getElementById('pollingInterval') as HTMLInputElement;

    const serverUrl = serverUrlInput.value.trim();
    const pollingInterval = parseInt(pollingIntervalInput.value, 10);

    // Validation
    if (!serverUrl) {
      showStatus('Please enter a valid server URL', 'error');
      return;
    }

    if (isNaN(pollingInterval) || pollingInterval < 100 || pollingInterval > 10000) {
      showStatus('Polling interval must be between 100 and 10000 milliseconds', 'error');
      return;
    }

    // Save to storage
    await chrome.storage.sync.set({
      serverUrl,
      pollingInterval
    });

    showStatus('Settings saved successfully!', 'success');
  } catch (error) {
    console.error('Error saving settings:', error);
    showStatus('Failed to save settings', 'error');
  }
}

async function resetSettings(): Promise<void> {
  try {
    await chrome.storage.sync.set(DEFAULT_SETTINGS);
    await loadSettings();
    showStatus('Settings reset to defaults', 'success');
  } catch (error) {
    console.error('Error resetting settings:', error);
    showStatus('Failed to reset settings', 'error');
  }
}

function showStatus(message: string, type: 'success' | 'error'): void {
  const statusElement = document.getElementById('status');
  if (statusElement) {
    statusElement.textContent = message;
    statusElement.className = `status ${type}`;
    statusElement.style.display = 'block';

    setTimeout(() => {
      statusElement.style.display = 'none';
    }, 3000);
  }
}
