@echo off
setlocal
cd /d "%~dp0"

if "%~1"=="--web" (
    if exist "backend\.venv\Scripts\python.exe" (
        "backend\.venv\Scripts\python.exe" run.py --browser
    ) else (
        python run.py --browser
    )
    goto :eof
)

if exist "backend\.venv\Scripts\pythonw.exe" if exist "frontend\dist\index.html" (
    start "" "backend\.venv\Scripts\pythonw.exe" desktop_app.py
    goto :eof
)

if exist "backend\.venv\Scripts\python.exe" (
    "backend\.venv\Scripts\python.exe" run.py
) else (
    python run.py
)
