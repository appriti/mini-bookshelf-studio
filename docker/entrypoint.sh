#!/bin/sh
set -e

mkdir -p /app/data /etc/cups

# Start CUPS daemon inside container so Unraid has built-in printer management on :631
if command -v cupsd >/dev/null 2>&1; then
  cupsd
  # Wait briefly for cupsd socket
  i=0
  while [ $i -lt 10 ]; do
    if lpstat -r >/dev/null 2>&1; then
      break
    fi
    i=$((i + 1))
    sleep 0.5
  done

  cupsctl --remote-admin --remote-any --share-printers >/dev/null 2>&1 || true

  # If user supplied INKJET_IPP_URI in Unraid/Docker env, auto-register driverless IPP Everywhere queue
  if [ -n "$INKJET_IPP_URI" ]; then
    QUEUE_NAME="${CUPS_PRINTER_NAME:-Studio_Inkjet}"
    lpadmin -p "$QUEUE_NAME" -E -v "$INKJET_IPP_URI" -m everywhere || true
    lpadmin -d "$QUEUE_NAME" || true
  fi
fi

exec uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
