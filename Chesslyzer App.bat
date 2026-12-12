@echo off
setlocal
cd /d "%~dp0"

if exist "backend\.venv\Scripts\pythonw.exe" if exist "frontend\dist\index.html" (
    start "" "backend\.venv\Scripts\pythonw.exe" desktop_app.py
    goto :eof
)

call "%~dp0start.bat" %*
