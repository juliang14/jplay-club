# jplay-club

Plataforma ligera de juegos y sorteos para familia y amigos. Versión 1: **amigo secreto** con temática de **países**.

- El organizador carga participantes, define exclusiones y sortea una sola vez.
- Cada participante recibe un **enlace personal**; al abrirlo toca «Descubrir» y ve a quién le da regalo.
- El panel muestra quién ya consultó, nunca a quién le tocó quién.

## Estructura

```text
public/            Única carpeta expuesta: index.php (entrada) y assets/
  assets/temas/    Temáticas como datos (paises.json)
vistas/            HTML de participante, panel e inicio
src/
  Nucleo/          Plataforma común
    Dominio/         Contrato Juego, errores de negocio
    Aplicacion/      Casos de uso: organizador y participante
    Infraestructura/ SQLite, cifrado, enlaces firmados, límite de intentos
  Juegos/
    AmigoSecreto/  Motor del sorteo (puro) e implementación del contrato
  arranque.php     Aquí se registran los juegos
database/migrations/  Esquema versionado; se aplica solo al arrancar
tests/run.php      Pruebas del motor y del flujo completo (sin dependencias)
```

**Agregar un juego:** crear `src/Juegos/<Nombre>/` implementando `App\Nucleo\Dominio\Juego` y registrarlo en `src/arranque.php`.
**Agregar una temática:** crear `public/assets/temas/<id>.json` con el mismo formato de `paises.json`.

## Probar en el PC

Requiere PHP 8.3 con `pdo_sqlite` y `openssl` (el PHP de XAMPP sirve).

```bash
php tests/run.php                 # pruebas
php bin/crear-clave.php           # genera APP_KEY y ADMIN_CLAVE_HASH
cp .env.example .env              # y pega ahí los dos valores
php -S localhost:8080 -t public public/index.php
```

- Panel: `http://localhost:8080/admin`
- El servidor `php -S` es solo para desarrollo; no se expone a internet.

## Publicar en el servidor (Docker)

```bash
git clone https://github.com/TU_USUARIO/jplay-club.git
cd jplay-club
docker run --rm -it -v "$PWD":/app -w /app php:8.3-cli php bin/crear-clave.php
cp .env.example .env
# Editar .env: APP_ENV=produccion, APP_URL=https://tu-subdominio, APP_KEY, ADMIN_USUARIO, ADMIN_CLAVE_HASH, PUERTO=8082
docker compose up -d --build
curl http://localhost:8082/api/salud      # debe responder {"ok":true}
```

Después, en Cloudflare Tunnel, agregar el nombre público (por ejemplo `juegos.tu-dominio.com`) apuntando a `http://localhost:8082`.

Con GitHub Actions: `.github/workflows/deploy.yml` despliega al hacer push a `main` en un runner propio con etiqueta `juegos`. En el Environment `produccion` van los secretos `APP_KEY`, `ADMIN_USUARIO`, `ADMIN_CLAVE_HASH` y las variables `APP_URL` y `PUERTO`.

## Uso el día del sorteo

1. Entrar a `/admin`.
2. En **Datos del evento**, poner nombre y nota (ej. la cuota del regalo).
3. En **Pegar una lista**, pegar el mensaje del grupo tal cual (líneas como `1. Julián — Colombia` bajo los títulos Adultos y Niños). También acepta `Nombre; adulto o niño; País; nombre del tutor; WhatsApp`.
4. Definir **exclusiones** si aplica y tocar **Sortear ahora**.
5. Tocar **Enviar** por cada destinatario: abre WhatsApp (WhatsApp Web en el computador) con el mensaje listo. Un tutor recibe un solo mensaje con su enlace y el de las personas a su cargo.
6. Si entra o sale alguien, **Cambiar** en los pasos 1 o 2 vuelve a edición; el sorteo se repite y los enlaces anteriores dejan de servir.

## Seguridad

- La base SQLite y los respaldos viven en `DATA_DIR`, fuera de `public/`.
- Los enlaces van firmados con `APP_KEY` y no se guardan; al reiniciar el sorteo dejan de servir. **Si cambia `APP_KEY`, todos los enlaces se invalidan.**
- Abrir el enlace no revela ni marca la consulta; revelar exige tocar el botón (POST).
- La asignación se guarda cifrada. Ningún endpoint devuelve la lista de parejas.
- Panel con contraseña cifrada (hash), cookie `HttpOnly` + `SameSite=Strict` y máximo 5 intentos fallidos por minuto por IP.
- El número de WhatsApp es opcional y solo queda en la base del servidor. No se guardan correos. `privado/` y `.env` están en `.gitignore`.
- Se respalda la base antes de sortear y de reiniciar (`DATA_DIR/respaldos`).

## Pendiente

- Front en Angular (PWA) cuando haya más juegos; hoy son páginas ligeras sin compilación.
- Varios eventos y varios organizadores (el esquema ya tiene `evento_id`).
- Rifa con sorteo verificable; más temáticas.
- Borrado del evento desde el panel.
