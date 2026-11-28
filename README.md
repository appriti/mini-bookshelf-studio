# Ex Libris — Mini Bookshelf Studio

A warm, tactile, self-hosted Progressive Web App (PWA) for turning finished ebooks into collectible 2-inch (50.8 mm) physical miniature books—complete with custom color-matched sticker wraps, 3D-printed ivory book blanks, and tap-to-open NFC library cards.

## Local Development

1. **Start the FastAPI backend (`:8000`)**
   ```powershell
   backend\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --reload --port 8000
   ```
2. **Start the Vite PWA dev server (`:5173`)**
   ```powershell
   npm run dev
   ```
   Open `http://localhost:5173` (Vite proxies `/api/*` directly to FastAPI).

## Unraid & Docker Deployment (GHCR + Built-In CUPS)

Every push to `main` builds and publishes `ghcr.io/appriti/mini-bookshelf-studio:latest` via GitHub Actions, so Unraid shows an automatic **Update Ready** button in your Docker tab while keeping your library data safe.

1. Copy `unraid/mini-bookshelf-studio.xml` to your Unraid flash drive at:
   `/boot/config/plugins/dockerMan/templates-user/my-mini-bookshelf-studio.xml`
2. In Unraid **Docker → Add Container**, select `mini-bookshelf-studio` from your templates.
3. Optional: set `INKJET_IPP_URI=ipp://<printer-ip>:631/ipp/print` so built-in CUPS (`:631`) registers your printer automatically and relays `CUPS_PRINTER_NAME` into **Workshop → Studio Setup & Hardware Connections**.
4. Open `http://<unraid-ip>:8000` on your phone to use and install the PWA. To clear your books later for a fresh rollout without losing printer settings, use **Workshop → Studio Setup → Clear Library (Start Fresh)**.

## Hardware & Crafting Setup

- **Sticker Paper:** Pre-cut Avery 94237 2" × 3" Print-to-the-Edge Matte White Labels (zero cutting) or 4" × 6" matte sticker card backup.
- **3D Blanks:** Support-free flat-base, gently curved-spine STL files live in `cad/stl/` and parametric OpenSCAD sources in `cad/`.
- **Bambu Lab LAN Mode:** Enable **LAN Only Mode** + **Developer Mode** on your A1 Mini / P1S, insert a microSD card, place pre-sliced `.gcode.3mf` plates in `data/plates/`, and enter IP / Access Code / Serial in **Workshop → Studio Setup & Hardware Connections**.
