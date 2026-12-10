@echo off
wt --profile "Git Bash" --title "teletwit" -d "C:\NewTube\zote" "C:\Program Files\Git\bin\bash.exe" --login -i -c "node teletwit.js; exec bash" ; new-tab --profile "Git Bash" --title "telesix-controller" -d "C:\NewTube\zote" "C:\Program Files\Git\bin\bash.exe" --login -i -c "node telesix-controller.js; exec bash"
