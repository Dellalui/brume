@echo off
cd /d "%~dp0"
cargo test --no-default-features
if errorlevel 1 goto failed
cargo check --bin brume-native
if errorlevel 1 goto failed
cargo run --release --no-default-features --bin stress-flat -- 216000 2 stress-standard.json
if errorlevel 1 goto failed
echo Tests termines.
pause
exit /b 0
:failed
echo Echec de validation.
pause
exit /b 1
