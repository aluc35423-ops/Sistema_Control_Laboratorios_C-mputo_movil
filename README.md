# Sistema de Control de Laboratorios de Cómputo — App Móvil (Proyecto C)

Aplicación móvil desarrollada en **React Native + Expo** para la gestión, asignación y administración TI de las computadoras y equipos periféricos de los laboratorios de cómputo de la Universidad Tecnológica El Retoño (`equipo-c2`), sincronizada en tiempo real con la app web mediante la API REST compartida.

---

## Stack tecnológico

- **Framework:** React Native + Expo
- **Navegación:** React Navigation (Stack + Bottom Tabs)
- **Seguridad y almacenamiento:** Expo SecureStore (JWT de sesión)
- **Íconos:** `@expo/vector-icons` (`Ionicons`)
- **Compilación Android (APK):** EAS Build (`eas.json` perfil `preview`)
- **Backend / API:** API REST en Render (`/api/auth/*`, `/api/labs/*`, `/api/users/*`)

---

## Funcionalidades implementadas

### Autenticación y segregación de funciones (RBAC)
- Inicio de sesión, registro de estudiantes (`USER`), vista de perfil y cierre de sesión.
- **Segregación de roles en `AppNavigator`:**
  - Las cuentas `USER` acceden únicamente a **Laboratorios** (con flujo de asignación) y **Mi sesión**.
  - Las cuentas `ADMIN` inician directamente en la pestaña **Administración**, no montan la pestaña **Mi sesión** ni la pantalla `Assign`, y consultan **Laboratorios** en modo solo lectura con aviso visual para impedir auto-asignaciones.

### Módulos operativos (USER)
- **C1 — Grid de Laboratorios (`LabsGridScreen`):** Filtrado por laboratorio, tarjetas de estado (`DISPONIBLE`, `OCUPADA`, `MANTENIMIENTO`), KPIs y buscador desplegable.
- **C2 — Asignación de Estación (`AssignScreen`):** Selección de materia y duración estimada validada entre **0.5 y 12 horas** (chips rápidos `0.5 h`, `1 h`, `2 h`, `4 h`, controles `− / +` en incrementos de `0.5` y entrada decimal) con vista de hora estimada de término.
- **C3 — Sesión Activa (`ActiveSessionScreen`):** Temporizador en curso, detalle de estación y liberación normal o con reporte de falla (cambia la estación a `MANTENIMIENTO`).

### C4 — Panel de Administración TI (`AdminScreen`, exclusivo `ADMIN`)
- **4 KPIs superiores:** Equipos totales, Disponibles, Ocupadas y En mantenimiento.
- **Navegación interna en 4 pestañas compactas (`PCs` | `Periféricos` | `Monitor` | `Usuarios`):**
  - **PCs:** Formulario de registro (`POST /api/labs/computers`), buscador, filtros por estado, modal de edición (`PATCH /api/labs/computers/:id`) y alternancia rápida `MANTENIMIENTO` ↔ `DISPONIBLE`.
  - **Periféricos:** Formulario de registro (`POST /api/labs/equipment`), buscador en vivo (`GET /api/labs/equipment`) y modal de edición (`PATCH /api/labs/equipment/:id`).
  - **Monitor:** Listado filtrable de asignaciones (`GET /api/labs/assignments`) y modal de **liberación forzada con motivo obligatorio** (`PATCH /api/labs/assignments/:id/release`).
  - **Usuarios:** Buscador, filtro por estatus (`Todos` / `Activo` / `Inactivo`), actualización de roles por lote (`PATCH /api/users/:id/role`) y botón de **Dar de baja / Reactivar cuenta** (`PATCH /api/users/:id/status`) bloqueado sobre el propio administrador.

---

## Variables de entorno

El archivo `.env` está excluido en `.gitignore`. Crea uno local a partir de `.env.example`:

```env
EXPO_PUBLIC_API_URL=[https://proyecto-idgs9-v1.onrender.com](https://proyecto-idgs9-v1.onrender.com)
EXPO_PUBLIC_API_TOKEN=TU_API_TOKEN_AQUI
```

---

## Instalación y ejecución local (Expo Go)

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Copiar `.env.example` a `.env` y configurar `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_API_TOKEN`.
3. Iniciar el servidor de desarrollo:
   ```bash
   npx expo start
   ```
4. Escanear el código QR con **Expo Go** (Android/iOS).

---

## Generación de APK instalable (EAS Build)

El archivo `eas.json` configura el perfil `preview` con `buildType: "apk"` y `environment: "preview"`. Las variables de entorno no se almacenan en el repositorio; se inyectan directamente desde los servidores de EAS.

1. Instalar EAS CLI e iniciar sesión:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Configurar las variables en el entorno `preview` de EAS:
   ```bash
   eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value "[https://proyecto-idgs9-v1.onrender.com](https://proyecto-idgs9-v1.onrender.com)" --visibility plaintext --force
   eas env:create --environment preview --name EXPO_PUBLIC_API_TOKEN --value "TU_API_TOKEN_AQUI" --visibility plaintext --force
   ```
3. Compilar el archivo `.apk`:
   ```bash
   eas build --platform android --profile preview
   ```
4. Descargar e instalar el `.apk` generado desde el enlace o QR de Expo.

---

## Estructura del proyecto

```text
mobil/
├── src/
│   ├── components/
│   │   └── TopHeader.jsx          # Encabezado con buscador condicional y perfil
│   ├── context/
│   │   └── AuthContext.jsx        # Sesión JWT en SecureStore y control de rol
│   ├── navigation/
│   │   └── AppNavigator.jsx       # Navegación condicional por sesión y rol (RBAC)
│   ├── screens/
│   │   ├── LoginScreen.jsx        # Inicio de sesión
│   │   ├── RegisterScreen.jsx     # Registro de estudiantes
│   │   ├── LabsGridScreen.jsx     # C1 - Mapa de estaciones (solo lectura para ADMIN)
│   │   ├── AssignScreen.jsx       # C2 - Asignación (0.5 a 12 h, exclusivo USER)
│   │   ├── ActiveSessionScreen.jsx# C3 - Sesión activa y liberación (exclusivo USER)
│   │   ├── ProfileScreen.jsx      # Perfil de usuario
│   │   └── AdminScreen.jsx        # C4 - Panel Admin TI en 4 pestañas (exclusivo ADMIN)
│   └── services/
│       └── api.js                 # Cliente fetch con x-api-token y Bearer JWT
├── .env.example                   # Plantilla de variables de entorno
├── app.json                       # Configuración Expo y paquete Android
├── eas.json                       # Perfiles de compilación EAS Build (APK)
└── package.json
```

---

## Metodología GitFlow

- `main`: versión estable de entrega y compilación de APK final.
- `develop`: rama principal de integración de hitos.
- `feature/*`: desarrollo de funcionalidades integradas mediante Pull Requests hacia `develop`.