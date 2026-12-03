@echo off
cd /d "%~dp0legacy"
where node.exe >nul 2>&1
if not errorlevel 1 (
 node.exe isolated.cjs --no-open
) else if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
 "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" isolated.cjs --no-open
) else (
 echo Node.js is required for the inbox. Install Node.js LTS and run this again.
)
pause

