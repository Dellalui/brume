#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec cargo run --release --bin brume-native -- "$@"
