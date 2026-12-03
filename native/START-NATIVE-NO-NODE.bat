@echo off
setlocal
cd /d "%~dp0"
if not exist "ez\ezbookkeeping.exe" goto missing
if not exist "ez\conf\ezbookkeeping.ini" goto missing
if not exist "overlay\arwoo-green.css" goto missing

for %%D in (storage data log) do if not exist "ez\%%D\" mkdir "ez\%%D"

rem Prepare only this extracted preview. No Node.js, installer, admin rights or network download.
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $utf8=New-Object System.Text.UTF8Encoding($false); $here=(Get-Location).Path; $root=Join-Path $here 'ez'; $cfg=Join-Path $root 'conf/arwoo-native.ini'; if(-not (Test-Path -LiteralPath $cfg)){ $s=[IO.File]::ReadAllText((Join-Path $root 'conf/ezbookkeeping.ini')); $s=$s -replace '(?m)^http_addr[ \t]*=[^\r\n]*','http_addr = 127.0.0.1' -replace '(?m)^http_port[ \t]*=[^\r\n]*','http_port = 18888' -replace '(?m)^domain[ \t]*=[^\r\n]*','domain = 127.0.0.1'; $key=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'); $s=$s -replace '(?m)^secret_key[ \t]*=[^\r\n]*',('secret_key = '+$key); if($s -notmatch '(?m)^http_addr = 127\.0\.0\.1\r?$'){throw 'Loopback configuration was not applied'}; [IO.File]::WriteAllText($cfg,$s,$utf8) }; Copy-Item -LiteralPath (Join-Path $here 'overlay/arwoo-green.css') -Destination (Join-Path $root 'public/css/arwoo-green.css') -Force; foreach($name in @('desktop.html','mobile.html')){ $p=Join-Path $root ('public/'+$name); $h=[IO.File]::ReadAllText($p); if(-not $h.Contains('/css/arwoo-green.css')){ $tag=[char]60+'link rel='+[char]34+'stylesheet'+[char]34+' href='+[char]34+'/css/arwoo-green.css'+[char]34+[char]62; $marker=[char]60+'/head'+[char]62; [IO.File]::WriteAllText($p,$h.Replace($marker,($tag+$marker)),$utf8) } }"
if errorlevel 1 goto prepare_failed

cd /d "%~dp0ez"
echo.
echo Open http://127.0.0.1:18888/desktop after the server starts.
echo Keep this window open. Press Ctrl+C to stop.
echo This mode runs ezBookkeeping only. Feishu is not started.
ezbookkeeping.exe --conf-path conf/arwoo-native.ini server run
if errorlevel 1 pause
exit /b

:missing
echo Missing runtime files. Keep this script beside the ez and overlay folders.
pause
exit /b 1

:prepare_failed
echo Could not prepare this local preview. Check the error above.
pause
exit /b 1
