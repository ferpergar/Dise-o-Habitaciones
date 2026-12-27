# Despliegue de Nordik Studio AR en Ugreen NAS DXP4800 (UGOS Pro)

Guía rápida para publicar la imagen en **GitHub Container Registry (GHCR)** e instalarla en tu **Ugreen NAS DXP4800** usando Docker Compose en **UGOS Pro**.

---

## 1. Subir el código a GitHub y publicar la imagen

1. Sube este repositorio a GitHub en la rama `main`.
2. Al hacer `push` a `main` (o crear un tag como `v1.0.0`), el workflow `.github/workflows/docker-publish.yml` compilará y publicará automáticamente la imagen en:
   ```text
   ghcr.io/<tu_usuario>/<tu_repo>:latest
   ```
3. También puedes lanzarlo manualmente desde GitHub en **Actions → Publish Docker Image to GHCR → Run workflow**.

> La imagen se compila para `linux/amd64` (arquitectura nativa Intel N100 del DXP4800) y `linux/arm64`.

---

## 2. Configurar la visibilidad del paquete en GitHub

Por defecto, los paquetes nuevos en GHCR se crean como **Privados**:

- **Opción A — Hacer el paquete Público (más sencilla):**
  1. En GitHub, abre tu perfil o repositorio → **Packages** → selecciona el paquete de la app.
  2. Entra en **Package settings → Danger Zone → Change visibility → Public**.
  3. Tu NAS podrá descargar la imagen sin credenciales.

- **Opción B — Mantenerlo Privado:**
  1. Crea un **Personal Access Token (classic)** en GitHub (**Settings → Developer settings → Personal access tokens → Tokens (classic)**) con el permiso `read:packages`.
  2. En **UGOS Pro → Docker → Imagen → Registro** (o por SSH en el NAS), inicia sesión en `ghcr.io`:
     ```bash
     echo "<TU_TOKEN_CLASSIC>" | docker login ghcr.io -u <TU_USUARIO> --password-stdin
     ```

---

## 3. Crear el proyecto en UGOS Pro → Docker

1. Abre **Docker** en **UGOS Pro** y ve a **Proyecto → Crear**.
2. Pon como nombre `nordik-studio-ar` y pega el contenido de `docker-compose.yml`.
3. Reemplaza `ghcr.io/<TU_USUARIO>/<TU_REPO>:latest` por tu ruta real en **minúsculas**.
4. *(Opcional)* Si el puerto `3000` ya está en uso en tu NAS, cambia `"3000:3000"` por ejemplo a `"3080:3000"`.
5. **Guardado compartido en el NAS:** el volumen `nordik_studio_data:/app/data` guarda automáticamente tus habitaciones en el NAS para que aparezcan en todos tus dispositivos (móvil, tablet, PC) y se conserven al actualizar la imagen.
6. **Claves opcionales:** la búsqueda en directo de IKEA España y el catálogo de Leroy Merlin funcionan sin claves API. Si quieres usar también el chatbot **Asistente IA**, añade tu variable `GEMINI_API_KEY` en `environment` del compose.
7. Pulsa **Desplegar**. Cuando el estado del contenedor pase a **Healthy**, podrás abrir la app en `http://<IP_DEL_NAS>:3000`.

---

## 4. Actualizar a una nueva versión

Cuando publiques nuevos cambios en `main` y termine el workflow de GitHub Actions:

- **Desde UGOS Pro:** abre **Docker → Proyecto → `nordik-studio-ar`**, pulsa **Actualizar / Pull** (o descargar la última imagen) y vuelve a **Desplegar / Recrear** el proyecto.
- **Por SSH (alternativa):**
  ```bash
  docker compose pull && docker compose up -d
  ```

---

## 5. Nota importante de HTTPS para Realidad Aumentada y cámara

Los navegadores móviles (Safari en iOS y Chrome en Android) **bloquean el acceso a la cámara (`getUserMedia`) y a WebXR** cuando abres la app por `http://<IP_LOCAL>:3000` (contexto no seguro).

Para usar el modo AR desde el móvil, expón el puerto `3000` mediante **HTTPS** usando cualquiera de estas opciones:

- **Proxy inverso de UGOS Pro:** crea una regla HTTPS hacia `http://127.0.0.1:3000` con un dominio y certificado TLS (Let's Encrypt).
- **Nginx Proxy Manager (NPM):** apunta un Proxy Host con SSL activo a `<IP_DEL_NAS>:3000`.
- **Cloudflare Tunnel (`cloudflared`):** crea un túnel público HTTPS apuntando a `http://nordik-studio-ar:3000` (o `http://<IP_DEL_NAS>:3000`) sin abrir puertos en el router.
- **Tailscale HTTPS:** activa MagicDNS + HTTPS en Tailscale y ejecuta `tailscale serve https / http://127.0.0.1:3000` para acceso privado y cifrado desde tus dispositivos.

---

## 6. Compilación local alternativa (sin GHCR)

Si prefieres construir la imagen directamente en tu equipo o en el NAS sin usar GitHub Packages:

1. Copia el repositorio al equipo/NAS.
2. En `docker-compose.yml`, descomenta la línea `# build: .` (y opcionalmente comenta `image:`).
3. Ejecuta:
   ```bash
   docker compose up -d --build
   ```
