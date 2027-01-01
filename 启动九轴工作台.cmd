@echo off
setlocal
set "PY=%USERPROFILE%\.langcore-vts-kit\venv\Scripts\pythonw.exe"
if exist "%~dp0.venv\Scripts\pythonw.exe" set "PY=%~dp0.venv\Scripts\pythonw.exe"
if not exist "%PY%" (
  echo HeadTurn Studio requires a configured Python environment. See README.md
  pause
  exit /B 1
)
start "" "%PY%" -B -X utf8 "%~dp0studio.py"
