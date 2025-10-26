const express = require('express');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// Store processing jobs in memory
const jobs = new Map();

// Process text character by character
function processText(jobId, text) {
  const job = jobs.get(jobId);
  if (!job) return;

  let currentIndex = 0;
  let processed = '';

  const interval = setInterval(() => {
    if (currentIndex < text.length) {
      const char = text[currentIndex];
      processed += `<b>${char}</b>`;
      job.processed = processed;
      job.progress = ((currentIndex + 1) / text.length) * 100;
      currentIndex++;
    } else {
      job.completed = true;
      clearInterval(interval);
    }
  }, 1000); // Process one character per second

  job.interval = interval;
}

// Start processing endpoint
app.post('/process', (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'Text is required' });
  }

  const jobId = crypto.randomUUID();

  jobs.set(jobId, {
    text,
    processed: '',
    progress: 0,
    completed: false,
    createdAt: Date.now()
  });

  // Start processing
  processText(jobId, text);

  res.json({ jobId });
});

// Poll endpoint to check status
app.get('/status/:jobId', (req, res) => {
  const { jobId } = req.params;
  const job = jobs.get(jobId);

  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  res.json({
    jobId,
    processed: job.processed,
    progress: job.progress,
    completed: job.completed
  });
});

// Cleanup old jobs (older than 5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [jobId, job] of jobs.entries()) {
    if (now - job.createdAt > 5 * 60 * 1000) {
      if (job.interval) {
        clearInterval(job.interval);
      }
      jobs.delete(jobId);
    }
  }
}, 60000);

app.listen(PORT, () => {
  console.log(`Mock server running on http://localhost:${PORT}`);
  console.log('Endpoints:');
  console.log('  POST /process - Start text processing');
  console.log('  GET /status/:jobId - Check processing status');
});
