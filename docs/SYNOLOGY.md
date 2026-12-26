# Synology DS923+ – platform notes for container work

These are hard-won facts about the target. Where something has been **verified**, it was tested against Docker 20.10.3 locally (see the last section) or confirmed by the owner on the real NAS.

## Hardware and software
| | |
|---|---|
| Model | DS923+ (AMD Ryzen R1600) → **`linux/amd64`**. Never build arm images for it. |
| DSM | **7.1.1-42962 Update 9** |
| Container tool | **"Docker" package**, engine **20.10.3**. The left menu has Overview, Container, Registry, Image, Network, Log. |
| Compose | `docker-compose` **v1** (hyphenated) is available over SSH. There's no compose support in the UI. |
| Other | MariaDB 10 + phpMyAdmin are installed as DSM packages. The `docker` shared folder exists (`/volume1/docker`). |

> **Container Manager** (with "Projects", i.e. compose in the UI, and image builds) only exists on **DSM 7.2+**. The owner hasn't upgraded. Don't write instructions that mention Container Manager unless he says he's upgraded. If he does, the compose files work as they are.

## What that means for images
- **Base image:** `node:22-alpine`, `python:3.x-alpine` and so on.
  - Alpine/musl avoids the `clone3` seccomp problem: Docker < 20.10.10 returns EPERM instead of ENOSYS for `clone3`, which breaks thread creation in images with glibc ≥ 2.34 (Debian bookworm, Ubuntu 22.04+).
  - If you must use glibc, use an older base (e.g. bullseye) and test on 20.10.3.
- **Tar format:** the UI import needs a classic `docker save`-style tar. Build it with:
  ```powershell
  docker buildx build --platform linux/amd64 --provenance=false --sbom=false `
    --tag <app>:latest --output "type=docker,dest=<app>-image.tar" .
  ```
  Don't use a plain `docker save` from Docker Desktop's containerd store. It may embed attestation manifests or an OCI layout that 20.10 rejects. ✅ Verified: tars built this way load and run on `docker:20.10.3-dind`.
- **Compose files** must work with compose v1 1.28:
  - Add `version: "3.8"` at the top. Newer compose only prints a harmless "obsolete" warning.
  - `${VAR:-default}` interpolation from `.env` works.
  - No `profiles`, `develop` or other newer-only keys.
  - ✅ Verified with `docker/compose:1.28.5 config`.
- **Healthcheck:** `wget -qO- http://127.0.0.1:<port>/api/health || exit 1`. busybox wget is in Alpine; curl isn't.
- **PR smoke tests** must wait for successful HTTP and JSON checks after `docker run`. A published port can reset the connection before Node is ready. Use the [bounded startup loop](NEW-CONTAINER.md#smoke-test-startup-on-every-pr) before testing any writes.
- **Time zone:** install `tzdata` in the image and set `TZ=Europe/Stockholm`.
- **Runs as root** by default. That's fine for bind mounts into `/volume1/docker/...`. If you add a non-root `USER`, the owner has to fix folder permissions in DSM; avoid that unless needed.

## Deploying, Option A: Docker app UI (the owner's default, no SSH)
1. Get `<app>-image.tar`. Either:
   - download it from the GitHub Actions run (artifact) on `main`, or
   - run `powershell -ExecutionPolicy Bypass -File ./build-image.ps1` on the PC.
2. **File Station:** create `docker/<app>/data`.
3. **Docker → Image → Add → Add From File** and pick the tar.
4. Select the image, click **Launch**, and fill in the wizard:
   - **Network:** bridge.
   - **General settings:** container name, ✅ *Enable auto-restart*.
   - **Advanced settings → Environment:** `TZ`, secrets such as `APP_PASSWORD`.
   - **Port settings:** local port (from the port registry in `../AGENTS.md`) → the container port.
   - **Volume settings:** *Add Folder* `docker/<app>/data`, mount path `/data`.
5. **Updating:**
   1. Import the new tar (same tag).
   2. **Container:** stop the container, then **Action → Reset** (called *Clear* in some versions).
   3. Start it again. Settings and the mounted folder are kept.

## Deploying, Option B: SSH + docker-compose v1
```sh
# DSM: Control Panel → Terminal & SNMP → enable SSH
ssh <user>@<NAS-IP>
cd /volume1/docker/<app>            # repo copied or cloned here
sudo cp .env.example .env && sudo vi .env
sudo docker-compose up -d --build   # builds on the NAS (classic builder, no BuildKit)
```
You can also skip building on the NAS and pull the CI image: `sudo docker pull ghcr.io/siiton/<app>:latest`, `docker tag` it to `<app>:latest`, then run `sudo docker-compose up -d`. A private repo needs `docker login ghcr.io` with a PAT that has `read:packages`.

> The DSM **Registry** UI search doesn't work well with ghcr.io. Don't rely on it.

## Networking and access
- Apps are reached at `http://<NAS-IP>:<port>`. Recommend a DHCP reservation for the NAS.
- For a nicer URL, use *Control Panel → Login Portal → Advanced → Reverse Proxy* to forward a hostname to `localhost:<port>`.
- **LAN only.** No router port forwarding. For remote access, suggest Synology VPN Server or Tailscale.
- Optional app-level protection is a single shared password (`APP_PASSWORD`, HTTP Basic). Keep `/api/health` unauthenticated so the healthcheck works.

## Data and backups
- All state lives in the bind-mounted `/data`, which is `docker/<app>/data` on the NAS.
- The app should take:
  - a **daily snapshot** into `/data/backups`, keeping about 30, and
  - a **pre-migration snapshot** (`*-before-vN-<timestamp>.*`) whenever it upgrades an existing database.
- The owner can add `docker/<app>/data` to **Hyper Backup**.
- SQLite in WAL mode is fine on Btrfs bind mounts. Use `VACUUM INTO` for consistent online backups.

## Testing against the NAS engine locally
Run an exact 20.10.3 daemon in Docker Desktop to check that an image (or an upgrade) will work on the NAS:

```powershell
docker run -d --privileged --name dsm-sim -e DOCKER_TLS_CERTDIR= `
  -v "${PWD}\<app>-image.tar:/img.tar:ro" docker:20.10.3-dind
# wait until: docker exec dsm-sim docker info  succeeds
docker exec dsm-sim docker load -i /img.tar
docker exec dsm-sim docker run -d --name app -p 8090:8080 -v /volume1/docker/app/data:/data <app>:latest
docker exec dsm-sim wget -qO- http://127.0.0.1:8090/api/health
docker rm -f dsm-sim
```
To test compose v1 against that daemon, `docker cp` the project into `dsm-sim` and run `docker/compose:1.28.5` there, with `/var/run/docker.sock` mounted.

### Upgrade or rollback test (do this whenever a schema or data format changes)
1. `git worktree add $env:TEMP\<app>-old main`, then build it as `<app>:old`. Build the working tree as `<app>:new`.
2. Run `:old` on a temp data folder, create realistic data through the API, and stop it.
3. Run `:new` on **the same folder**. Check that no rows or values changed and that the pre-migration backup exists.
4. Run `:old` again on the upgraded folder (rollback). It must still read and write.
5. Clean up: `docker rmi`, `git worktree remove --force`, and delete the temp folder.
