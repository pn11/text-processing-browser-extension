# Text Modifier Mock Server

A simple Express server that processes text character by character, wrapping each character in `<b></b>` tags.

## Features

- Processes one character per second
- Provides polling endpoint for progressive updates
- Automatically cleans up old jobs after 5 minutes

## Installation

```bash
cd server
npm install
```

## Usage

```bash
npm start
```

The server will run on `http://localhost:3000`

## API Endpoints

### POST /process
Start processing text.

**Request:**
```json
{
  "text": "Hello World"
}
```

**Response:**
```json
{
  "jobId": "uuid-here"
}
```

### GET /status/:jobId
Check processing status and get current result.

**Response:**
```json
{
  "jobId": "uuid-here",
  "processed": "<b>H</b><b>e</b><b>l</b>",
  "progress": 27.27,
  "completed": false
}
```
