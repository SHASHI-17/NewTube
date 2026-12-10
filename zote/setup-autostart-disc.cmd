@echo off
REM ============================================================
REM  Disc Bots - one-click startup setup (disctwit + discsix-controller)
REM  Put this file in the bot folder, then double-click it ONCE.
REM  Works no matter which folder the bots live in.
REM  Opens both bots in Git Bash tabs (requires Git for Windows).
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

REM 1. Write the launcher (autostart-disc.cmd) next to this script,
REM    using whatever folder the project actually lives in.
REM    Each bot runs in a Git Bash tab; "exec bash" keeps the tab
REM    open with a prompt if the bot crashes, so errors are visible.
> "%~dp0autostart-disc.cmd" (
    echo @echo off
    echo wt --profile "Git Bash" --title "disctwit" -d "%PROJECT%" "%BASH%" --login -i -c "node disctwit.js; exec bash" ; new-tab --profile "Git Bash" --title "discsix-controller" -d "%PROJECT%" "%BASH%" --login -i -c "node discsix-controller.js; exec bash"
)

REM 2. Create the shortcut in this user's Startup folder.
set "SCRIPT=%TEMP%\make_disc_shortcut.vbs"
> "%SCRIPT%" (
    echo Set ws = CreateObject("WScript.Shell"^)
    echo startup = ws.SpecialFolders("Startup"^)
    echo Set sc = ws.CreateShortcut(startup ^& "\Disc Bots.lnk"^)
    echo sc.TargetPath = "C:\Windows\System32\cmd.exe"
    echo sc.Arguments = "/c ""%PROJECT%\autostart-disc.cmd"""
    echo sc.WorkingDirectory = "%PROJECT%"
    echo sc.WindowStyle = 7
    echo sc.Description = "Start disctwit and discsix-controller in Git Bash tabs"
    echo sc.Save
)
cscript //nologo "%SCRIPT%"
del "%SCRIPT%"

echo.
echo Done! "Disc Bots" shortcut added to Startup folder.
echo Both bots will open in Git Bash tabs at every login.
echo Using Git Bash at: %BASH%
echo (Requires Windows Terminal, Git for Windows and Node.js installed.)
pause
