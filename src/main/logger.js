/**
 * Logger configuration using electron-log.
 * Logs to app data directory on Windows.
 *
 * Monkey-patches console.log/warn/error so ALL modules' console output
 * is automatically captured in log files without changing any call sites.
 * Just require this module once in index.js before other imports.
 */

const log = require('electron-log');
const path = require('path');
const { app } = require('electron');

// Configure log file location
log.transports.file.resolvePathFn = () => {
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'logs', 'main.log');
};

// Set log level based on environment
const isDev = process.env.NODE_ENV === 'development';
log.transports.file.level = isDev ? 'debug' : 'info';
log.transports.console.level = isDev ? 'debug' : 'warn';

// Format: [2026-06-05 14:30:00] [info] message
log.transports.file.format = '[{y}-{m}-{d} {h}:{i}:{s}] [{level}] {text}';

// Monkey-patch console methods to route through electron-log
// This ensures ALL console.log/error/warn calls are captured
const _consoleLog = console.log.bind(console);
const _consoleError = console.error.bind(console);
const _consoleWarn = console.warn.bind(console);

console.log = function (...args) {
  _consoleLog(...args);
  log.info(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
};

console.error = function (...args) {
  _consoleError(...args);
  log.error(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
};

console.warn = function (...args) {
  _consoleWarn(...args);
  log.warn(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
};

// Catch unhandled errors
process.on('uncaughtException', (error) => {
  log.error('Uncaught exception:', error);
  _consoleError('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled rejection:', reason);
  _consoleError('Unhandled rejection:', reason);
});

module.exports = log;
