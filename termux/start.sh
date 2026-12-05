#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
# Keep Termux awake; skipped on other systems.
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
exec node agent.js
