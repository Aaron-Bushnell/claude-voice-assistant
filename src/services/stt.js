/**
 * Speech-to-Text service.
 * Primary: whisper.cpp (offline, local)
 * Fallback: Web Speech API (online, Chromium built-in — handled in renderer)
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

let whisperBinaryPath = null;
let modelPath = null;

function resolvePaths() {
  const isPackaged = app.isPackaged;

  if (isPackaged) {
    const resourcesPath = process.resourcesPath;
    whisperBinaryPath = path.join(resourcesPath, 'bin', 'whisper-cli.exe');
    modelPath = path.join(resourcesPath, 'bin', 'models', 'ggml-small.bin');
  } else {
    // Development paths
    const projectRoot = path.join(__dirname, '..', '..');
    whisperBinaryPath = process.env.WHISPER_BINARY_PATH ||
      path.join(projectRoot, 'bin', 'whisper-cli.exe');
    modelPath = path.join(projectRoot, 'bin', 'models', 'ggml-small.bin');
  }
}

function isWhisperAvailable() {
  resolvePaths();
  return fs.existsSync(whisperBinaryPath);
}

function isModelAvailable() {
  resolvePaths();
  return fs.existsSync(modelPath);
}

async function getModelStatus() {
  resolvePaths();
  return {
    whisperInstalled: fs.existsSync(whisperBinaryPath),
    whisperPath: whisperBinaryPath,
    modelInstalled: fs.existsSync(modelPath),
    modelPath: modelPath,
  };
}

function transcribe(wavPath, options = {}) {
  return new Promise((resolve, reject) => {
    resolvePaths();

    const language = options.language || 'auto';
    const threads = options.threads || 4;

    // Verify WAV file exists
    if (!fs.existsSync(wavPath)) {
      reject(new Error(`WAV file not found: ${wavPath}`));
      return;
    }

    // Check file size — skip if too short (< 0.5s of 16kHz mono 16-bit = 16000 bytes)
    const stats = fs.statSync(wavPath);
    if (stats.size < 16000) {
      // Very short — likely just key noise, return empty
      resolve('');
      return;
    }

    // Check if whisper binary exists
    if (!fs.existsSync(whisperBinaryPath)) {
      reject(new Error(
        'whisper.cpp binary not found. Please download whisper-cli.exe to bin/ directory.\n' +
        'Expected path: ' + whisperBinaryPath
      ));
      return;
    }

    // Check if model exists
    if (!fs.existsSync(modelPath)) {
      reject(new Error(
        'Whisper model not found. Please download a model to bin/models/.\n' +
        'Expected path: ' + modelPath + '\n' +
        'Download from: https://huggingface.co/ggerganov/whisper.cpp'
      ));
      return;
    }

    const args = [
      '-m', modelPath,
      '-f', wavPath,
      '-l', language,
      '-nt',              // No timestamps
      '-t', String(threads),
      '--no-prints',      // Suppress progress output (keep only transcription)
    ];

    console.log('Running whisper:', whisperBinaryPath, args.join(' '));

    const whisperProcess = spawn(whisperBinaryPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    whisperProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    whisperProcess.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    // Timeout after 30 seconds
    const timeout = setTimeout(() => {
      whisperProcess.kill();
      reject(new Error('Transcription timed out (30s)'));
    }, 30000);

    whisperProcess.on('close', (code) => {
      clearTimeout(timeout);

      // Clean up temp WAV file
      try { fs.unlinkSync(wavPath); } catch (e) { /* ignore */ }

      if (code === 0 || code === null) {
        // Clean up output: remove leading/trailing whitespace and progress lines
        const text = stdout
          .split('\n')
          .filter(line => !line.startsWith('whisper_') && !line.startsWith('['))
          .join('\n')
          .trim();

        console.log('Transcription result:', text);
        resolve(text);
      } else {
        console.error('whisper stderr:', stderr);
        reject(new Error(`Whisper exited with code ${code}: ${stderr || stdout}`));
      }
    });

    whisperProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(new Error(`Failed to start whisper: ${err.message}`));
    });
  });
}

async function downloadModel() {
  // Stub for model download via HTTPS
  // In a full implementation, this would stream from HuggingFace with progress
  const https = require('https');
  const fs = require('fs');
  const path = require('path');

  resolvePaths();

  const modelDir = path.dirname(modelPath);
  if (!fs.existsSync(modelDir)) {
    fs.mkdirSync(modelDir, { recursive: true });
  }

  const modelUrl = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin';

  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(modelPath);
    https.get(modelUrl, (response) => {
      if (response.statusCode === 302 || response.statusCode === 301) {
        // Follow redirect
        https.get(response.headers.location, (res) => {
          res.pipe(file);
          file.on('finish', () => {
            file.close();
            resolve();
          });
        }).on('error', reject);
        return;
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', reject);
  });
}

module.exports = {
  isWhisperAvailable,
  isModelAvailable,
  getModelStatus,
  transcribe,
  downloadModel,
};
