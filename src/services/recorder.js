/**
 * Audio capture service using @ecubus-pro/naudiodon (PortAudio binding).
 * Records 16kHz mono 16-bit PCM audio to a WAV buffer.
 * Supports: audio level callback, cancel recording, temp file cleanup.
 */

const path = require('path');
const fs = require('fs');
const os = require('os');

let portAudio = null;
let audioStream = null;
let recordedBuffers = [];
let isRecording = false;
let onLevelCallback = null;

function isAvailable() {
  try {
    if (!portAudio) {
      portAudio = require('@ecubus-pro/naudiodon');
    }
    return true;
  } catch (e) {
    return false;
  }
}

function getDevices() {
  if (!isAvailable()) return [];

  try {
    const devices = portAudio.getDevices();
    return devices
      .filter(d => d.maxInputChannels > 0)
      .map(d => ({
        id: d.id,
        name: d.name,
        defaultSampleRate: d.defaultSampleRate,
      }));
  } catch (e) {
    console.error('Failed to enumerate audio devices:', e.message);
    return [];
  }
}

function startRecording(deviceId = null, onLevel = null) {
  return new Promise((resolve, reject) => {
    if (!isAvailable()) {
      reject(new Error('naudiodon not available. Audio recording disabled.'));
      return;
    }

    if (isRecording) {
      reject(new Error('Already recording'));
      return;
    }

    try {
      recordedBuffers = [];
      isRecording = true;
      onLevelCallback = onLevel;

      const options = {
        channelCount: 1,        // Mono
        sampleFormat: portAudio.SampleFormat16Bit,
        sampleRate: 16000,      // 16kHz — optimal for whisper.cpp
        deviceId: deviceId || -1, // -1 = default input device
        closeOnError: false,
      };

      audioStream = new portAudio.AudioIO({
        inOptions: options,
      });

      audioStream.on('data', (buffer) => {
        if (isRecording) {
          recordedBuffers.push(buffer);

          // Calculate audio level (RMS) for visual feedback
          if (onLevelCallback && buffer.length > 0) {
            try {
              let sumSquares = 0;
              const samples = buffer.length / 2; // 16-bit = 2 bytes per sample
              for (let i = 0; i < buffer.length; i += 2) {
                const sample = buffer.readInt16LE(i);
                sumSquares += sample * sample;
              }
              const rms = Math.sqrt(sumSquares / samples);
              // Normalize to 0-1 range (typical 16-bit RMS for speech: 50-8000)
              const normalized = Math.min(1, Math.max(0, rms / 4000));
              onLevelCallback(normalized);
            } catch (e) {
              // Ignore level calculation errors
            }
          }
        }
      });

      audioStream.on('error', (err) => {
        console.error('Audio stream error:', err.message);
        isRecording = false;
        onLevelCallback = null;
      });

      audioStream.start();
      console.log('Audio recording started');
      resolve();
    } catch (e) {
      isRecording = false;
      onLevelCallback = null;
      reject(new Error(`Failed to start recording: ${e.message}`));
    }
  });
}

function stopRecording() {
  return new Promise((resolve, reject) => {
    if (!isRecording) {
      reject(new Error('Not recording'));
      return;
    }

    isRecording = false;
    onLevelCallback = null;

    try {
      if (audioStream) {
        audioStream.quit();
        audioStream = null;
      }

      // Concatenate all buffers
      const totalLength = recordedBuffers.reduce((sum, buf) => sum + buf.length, 0);
      const audioData = Buffer.concat(recordedBuffers, totalLength);

      if (audioData.length === 0) {
        reject(new Error('No audio data captured'));
        return;
      }

      // Create WAV file
      const wavBuffer = createWavBuffer(audioData);
      const tempDir = os.tmpdir();
      const wavPath = path.join(tempDir, `claude-voice-${Date.now()}.wav`);

      fs.writeFileSync(wavPath, wavBuffer);
      console.log(`WAV saved: ${wavPath} (${wavBuffer.length} bytes)`);

      recordedBuffers = [];
      resolve(wavPath);
    } catch (e) {
      recordedBuffers = [];
      reject(new Error(`Failed to stop recording: ${e.message}`));
    }
  });
}

/**
 * Cancel recording — stop audio and discard buffer without saving.
 */
function cancelRecording() {
  isRecording = false;
  onLevelCallback = null;

  try {
    if (audioStream) {
      audioStream.quit();
      audioStream = null;
    }
  } catch (e) {
    console.error('Error stopping audio stream:', e.message);
  }

  recordedBuffers = [];
  console.log('Recording cancelled (audio discarded)');
}

/**
 * Clean up old temp WAV files (older than 1 hour).
 * Called on app startup.
 */
function cleanOldRecordings() {
  try {
    const tempDir = os.tmpdir();
    const files = fs.readdirSync(tempDir).filter(f => f.startsWith('claude-voice-') && f.endsWith('.wav'));
    const cutoff = Date.now() - 60 * 60 * 1000; // 1 hour

    let cleaned = 0;
    files.forEach(f => {
      const filePath = path.join(tempDir, f);
      try {
        const stat = fs.statSync(filePath);
        if (stat.mtimeMs < cutoff) {
          fs.unlinkSync(filePath);
          cleaned++;
        }
      } catch (e) {
        // File may have been deleted already
      }
    });

    if (cleaned > 0) {
      console.log(`Cleaned up ${cleaned} old recording(s) from temp`);
    }
  } catch (e) {
    // Non-critical — ignore cleanup errors
  }
}

/**
 * Create a WAV file buffer from raw PCM 16-bit mono 16kHz audio data.
 */
function createWavBuffer(pcmData) {
  const sampleRate = 16000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcmData.length;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const buffer = Buffer.alloc(totalSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(totalSize - 8, 4);
  buffer.write('WAVE', 8);

  // fmt subchunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);         // Subchunk1Size (PCM)
  buffer.writeUInt16LE(1, 20);          // AudioFormat (1 = PCM)
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);

  // data subchunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  pcmData.copy(buffer, 44);

  return buffer;
}

module.exports = {
  isAvailable,
  getDevices,
  startRecording,
  stopRecording,
  cancelRecording,
  cleanOldRecordings,
};
