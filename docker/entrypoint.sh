#!/bin/sh
set -e

mkdir -p /app/data /etc/cups /run/cups /var/spool/cups /var/cache/cups

# Seed /etc/cups when host bind mount (e.g. Unraid /mnt/user/appdata/.../cups) starts empty
if [ ! -f /etc/cups/cupsd.conf ] && [ -d /etc/cups-defaults ]; then
  echo "[entrypoint] Seeding initial CUPS config into /etc/cups..."
  cp -an /etc/cups-defaults/. /etc/cups/ || true
fi

if [ -f /etc/cups/cupsd.conf ] && ! grep -q "ServerAlias \*" /etc/cups/cupsd.conf; then
  printf "\nServerAlias *\n" >> /etc/cups/cupsd.conf || true
fi

# Start CUPS daemon inside container without letting CUPS issues block the web app
if command -v cupsd >/dev/null 2>&1; then
  if cupsd; then
    i=0
    while [ $i -lt 10 ]; do
      if lpstat -r >/dev/null 2>&1; then
        break
      fi
      i=$((i + 1))
      sleep 0.5
    done

    cupsctl --remote-admin --remote-any --share-printers >/dev/null 2>&1 || true

    # Auto-register driverless IPP Everywhere queue if INKJET_IPP_URI is set
    if [ -n "$INKJET_IPP_URI" ]; then
      QUEUE_NAME="${CUPS_PRINTER_NAME:-Studio_Inkjet}"
      echo "[entrypoint] Registering CUPS queue '$QUEUE_NAME' -> $INKJET_IPP_URI"
      lpadmin -p "$QUEUE_NAME" -E -v "$INKJET_IPP_URI" -m everywhere || true
      lpadmin -d "$QUEUE_NAME" || true
    fi
  else
    echo "[entrypoint] Warning: cupsd failed to start; continuing with web app"
  fi
fi

exec uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips="*"
