@echo off
cd /d "%~dp0"
cargo test --no-default-features
if errorlevel 1 goto failed
cargo test --release --bin brume-native
if errorlevel 1 goto failed
cargo run --release --no-default-features --bin stress-flat -- 216000 2 stress-standard.json
if errorlevel 1 goto failed
for %%R in (32 64 128) do (
  cargo run --release --no-default-features --bin stress-planet -- %%R 216000 stress-planet-%%R.json
  if errorlevel 1 goto failed
  cargo run --release --no-default-features --bin stress-planet -- %%R 216000 stress-planet-earth-%%R.json 3353
  if errorlevel 1 goto failed
)
cargo run --release --no-default-features --bin stress-planet -- 64 216000 stress-planet-oblate-extreme.json 150000
if errorlevel 1 goto failed
echo Tests termines.
pause
exit /b 0
:failed
echo Echec de validation.
pause
exit /b 1
