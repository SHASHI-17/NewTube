@echo off
wt --profile "Git Bash" --title "disctwit" -d "C:\NewTube\zote" "C:\Program Files\Git\bin\bash.exe" --login -i -c "node disctwit.js; exec bash" ; new-tab --profile "Git Bash" --title "discsix-controller" -d "C:\NewTube\zote" "C:\Program Files\Git\bin\bash.exe" --login -i -c "node discsix-controller.js; exec bash"
