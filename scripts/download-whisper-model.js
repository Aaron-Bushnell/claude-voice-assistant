/**
 * Helper script to download whisper.cpp model file.
 * Run: node scripts/download-whisper-model.js
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin';
const OUTPUT_DIR = path.join(__dirname, '..', 'bin', 'models');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'ggml-small.bin');

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(dest);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const file = fs.createWriteStream(dest);
    let downloaded = 0;
    let totalSize = 0;

    const protocol = url.startsWith('https') ? https : http;

    protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        const redirectUrl = response.headers.location;
        console.log(`Redirecting to: ${redirectUrl}`);
        file.close();
        fs.unlinkSync(dest);
        download(redirectUrl, dest).then(resolve).catch(reject);
        return;
      }

      if (response.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
        return;
      }

      totalSize = parseInt(response.headers['content-length'], 10) || 0;

      response.on('data', (chunk) => {
        downloaded += chunk.length;
        if (totalSize > 0) {
          const percent = ((downloaded / totalSize) * 100).toFixed(1);
          const mbDownloaded = (downloaded / (1024 * 1024)).toFixed(1);
          const mbTotal = (totalSize / (1024 * 1024)).toFixed(1);
          process.stdout.write(`\r  ${percent}% (${mbDownloaded} MB / ${mbTotal} MB)`);
        } else {
          const mbDownloaded = (downloaded / (1024 * 1024)).toFixed(1);
          process.stdout.write(`\r  Downloaded: ${mbDownloaded} MB`);
        }
      });

      response.pipe(file);

      file.on('finish', () => {
        file.close();
        console.log('\nDownload complete!');
        console.log(`Model saved to: ${dest}`);
        resolve();
      });

      file.on('error', (err) => {
        file.close();
        fs.unlinkSync(dest);
        reject(err);
      });
    }).on('error', (err) => {
      file.close();
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
      reject(err);
    });
  });
}

console.log('Whisper Model Download');
console.log('======================');
console.log(`Model: ggml-small.bin (~466 MB)`);
console.log(`From: ${MODEL_URL}`);
console.log(`To:   ${OUTPUT_PATH}`);
console.log('');

download(MODEL_URL, OUTPUT_PATH)
  .then(() => {
    console.log('\nDone! Whisper model is ready.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\nDownload failed:', err.message);
    console.error('Please download manually from:');
    console.error('https://huggingface.co/ggerganov/whisper.cpp/tree/main');
    process.exit(1);
  });
