@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 goto fallback
py -3.12 -c "import sys; assert sys.version_info[:2] == (3,12)" >nul 2>&1
if errorlevel 1 goto fallback
py -3.12 launch.py %*
goto result
:fallback
where python >nul 2>&1
if errorlevel 1 goto missing
python launch.py %*
:result
if not errorlevel 1 exit /b 0
echo Check the startup message above.
pause
exit /b 1
:missing
echo Install Python 3.12 for Windows from https://www.python.org/downloads/
pause
exit /b 1
