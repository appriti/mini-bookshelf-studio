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

### HTTPS on Unraid (Nginx Proxy Manager + DuckDNS — No Port Forwarding)

Android Chrome enables Web NFC tag writing (`NDEFReader`), camera ISBN barcode scanning, and standalone PWA install automatically on trusted `https://` origins. You can get a valid Let's Encrypt certificate completely inside your home LAN with zero open router ports:

1. **Create a private DuckDNS subdomain** at [duckdns.org](https://www.duckdns.org) (e.g. `my-bookshelf.duckdns.org`) and set its IP to the **private LAN IP** (`192.168.x.x`) of Nginx Proxy Manager (or your Unraid server if using bridge port mapping).
   - *Note:* If your router blocks private-IP DNS responses (**DNS Rebinding Protection**), add `<subdomain>.duckdns.org` to your router's DNS rebind whitelist or add a local DNS / AdGuard / Pi-hole rewrite pointing `<subdomain>.duckdns.org` to that LAN IP.
2. **Install `Nginx-Proxy-Manager-Official`** from Unraid Community Applications using either option:
   - **`Custom: br0`** with a static LAN IP (recommended for clean `https://<subdomain>.duckdns.org` URLs on standard port `443`). Enable **Unraid Settings → Docker → Host access to custom networks: Enabled** so NPM can proxy to `http://<unraid-ip>:8000`.
   - **`bridge`** mapping container port `443` → host `18443` (zero Unraid network changes; access via `https://<subdomain>.duckdns.org:18443`).
3. **Request a Let's Encrypt SSL certificate** in NPM (**SSL Certificates → Add SSL Certificate → Let's Encrypt**):
   - Enable **Use a DNS Challenge**, choose **DuckDNS**, paste your token (`dns_duckdns_token=<your-token>`), and set **Propagation Seconds** to `30`. Zero router port forwarding is needed.
4. **Create the Proxy Host** in NPM (**Hosts → Proxy Hosts → Add Proxy Host**):
   - **Domain Names:** `<subdomain>.duckdns.org`
   - **Scheme / Forward Hostname / Port:** `http` → `<unraid-ip>` → `8000`
   - Enable **`Websockets Support`**, and leave **`Cache Assets` disabled**.
   - On the **SSL** tab, select your DuckDNS certificate and enable **`Force SSL`** and **`HTTP/2 Support`**.
5. **Open on Android Chrome:** Visit `https://<subdomain>.duckdns.org` (or `:18443` in bridge mode) to unlock 1-tap Web NFC tag writing, camera barcode scanning, and standalone PWA installation without `chrome://flags`.

## Hardware & Crafting Setup

- **Sticker Paper:** Pre-cut Avery 94237 2" × 3" Print-to-the-Edge Matte White Labels (zero cutting) or 4" × 6" matte sticker card backup.
- **3D Blanks:** Support-free flat-base, gently curved-spine STL files live in `cad/stl/` and parametric OpenSCAD sources in `cad/`.
- **Bambu Lab LAN Mode:** Enable **LAN Only Mode** + **Developer Mode** on your A1 Mini / P1S, insert a microSD card, place pre-sliced `.gcode.3mf` plates in `data/plates/`, and enter IP / Access Code / Serial in **Workshop → Studio Setup & Hardware Connections**.
