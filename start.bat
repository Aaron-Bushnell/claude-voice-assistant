@echo off
REM Start Claude Voice Assistant
REM Clears ELECTRON_RUN_AS_NODE to ensure proper Electron operation
set ELECTRON_RUN_AS_NODE=
echo Starting Claude Voice Assistant...
npx electron .
pause
