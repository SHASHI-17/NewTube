@echo off
REM ============================================================
REM  Zote Bots - one-click startup setup
REM  Run this ONCE on any PC and the two bots will auto-start
REM  in Windows Terminal tabs at every login.
REM ============================================================

set "PROJECT=%~dp0"
set "PROJECT=%PROJECT:~0,-1%"

REM 0. Find Git Bash (standard install locations).
set "BASH="
if exist "%ProgramFiles%\Git\bin\bash.exe" set "BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined BASH if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "BASH=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined BASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "BASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined BASH (
    echo ERROR: Git Bash not found.
    echo Install Git for Windows first, then run this setup again.
    pause
    exit /b 1
)

REM 1. Write the launcher (autostart.cmd) next to this script,
REM    using whatever folder the project actually lives in.
REM    Each bot runs in a Git Bash tab; "exec bash" keeps the tab
REM    open with a prompt if the bot crashes, so errors are visible.
> "%~dp0autostart.cmd" (
    echo @echo off
    echo wt --profile "Git Bash" --title "teletwit" -d "%PROJECT%" "%BASH%" --login -i -c "node teletwit.js; exec bash" ; new-tab --profile "Git Bash" --title "telesix-controller" -d "%PROJECT%" "%BASH%" --login -i -c "node telesix-controller.js; exec bash"
)

REM 2. Create the shortcut in this user's Startup folder.
set "SCRIPT=%TEMP%\make_zote_shortcut.vbs"
> "%SCRIPT%" (
    echo Set ws = CreateObject("WScript.Shell"^)
    echo startup = ws.SpecialFolders("Startup"^)
    echo Set sc = ws.CreateShortcut(startup ^& "\Zote Bots.lnk"^)
    echo sc.TargetPath = "C:\Windows\System32\cmd.exe"
    echo sc.Arguments = "/c ""%PROJECT%\autostart.cmd"""
    echo sc.WorkingDirectory = "%PROJECT%"
    echo sc.WindowStyle = 7
    echo sc.Description = "Start teletwit and telesix-controller in Git Bash tabs"
    echo sc.Save
)
cscript //nologo "%SCRIPT%"
del "%SCRIPT%"

echo.
echo Done! "Zote Bots" shortcut added to Startup folder.
echo Both bots will open in Windows Terminal tabs at every login.
echo (Requires Windows Terminal and Node.js installed.)
pause
