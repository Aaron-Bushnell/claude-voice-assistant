# Changelog

## [1.1.0] - 2026-06-08

### Added
- Transcription review bar with Send / Cancel / Edit actions before sending
- Configurable hotkey combo (Ctrl+Shift+M, Ctrl+Shift+Space, Alt+Shift+M, etc.)
- Toggle recording mode (press once to start, again to stop)
- Audio level meter on float ball during recording
- VSCode connection status indicator on float ball
- Escape key to cancel ongoing recording
- Auto-send countdown with configurable delay
- Chat history persistence (last 50 messages)
- Clear chat history button in settings
- Smooth expand/collapse transitions
- Proper markdown rendering via marked + DOMPurify (IPC-based for security)
- Max reconnect attempts for VSCode bridge (10 attempts)

### Fixed
- Settings now persist across app restarts (JSON file store)
- Float ball click no longer triggers drag (3px dead zone)
- IPC event routing unified — removed duplicate forwarders
- All console output now routed through electron-log for file logging
- Temporary WAV files cleaned up on app start (older than 1 hour)
- VSCode bridge validates incoming message shape before processing
- Input validation on WebSocket messages
- Removed hardcoded user paths from README

### Changed
- Audio recorder supports cancelRecording() to discard in-progress audio
- WebSocket reconnection capped at 10 attempts
- Markdown rendering delegated to main process for security (contextBridge)
- Settings UI expanded with hotkey, recording mode, and auto-send delay options

### Security
- Added input validation for WebSocket messages
- Markdown rendered in main process with DOMPurify sanitization
- Message queue validates before enqueueing

## [1.0.0] - 2026-06-01

- Initial release
