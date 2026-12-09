@echo off
cd /d "%~dp0"
where cargo >nul 2>nul
if errorlevel 1 (
  echo Installer Rust depuis https://rustup.rs/ puis rouvrir le terminal.
  pause
  exit /b 1
)
cargo run --release --bin brume-native -- %*
if errorlevel 1 pause
