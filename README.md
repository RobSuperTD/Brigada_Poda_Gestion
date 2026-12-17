# Brigada de Poda - Frontend

Frontend Angular 19 de la aplicación **Brigada de Poda**.

## Stack

- Angular 19 (standalone components, signals, new control flow `@if` / `@for`)
- Bootstrap 5.3 + Bootstrap Icons
- SweetAlert2
- SCSS con sistema de diseño basado en variables CSS (tema claro/oscuro)

## Estructura

```
src/app/
├── app.component.*                 # shell + router-outlet + header
├── app.config.ts                  # provideRouter, provideHttpClient(withInterceptors)
├── app.routes.ts                  # rutas lazy por feature
├── core/
│   ├── config/                    # api.config.ts / api.config.prod.ts
│   ├── guards/                    # auth.guard.ts, admin.guard.ts
│   ├── interceptors/              # auth.interceptor.ts
│   ├── models/                    # DTOs tipados (propuesta, ola, catalogo, perfil)
│   └── services/                  # auth, theme, propuesta, ola, catalogo, perfil
├── environments/                  # environment.ts / environment.prod.ts
├── features/
│   ├── login/                     # flujo de login con SuperIdentity (ya implementado)
│   │   └── modal/{token-modal,verificacion-modal}
│   ├── redirect/                  # entrada por rol: comité -> backlog, jefe -> aprobaciones
│   ├── backlog/                   # backlog del Comité: filtros, clasificación y acciones
│   ├── olas/                      # gestión de olas (editor + cierre confirmable)
│   ├── aprobaciones/              # aprobaciones del jefe inmediato (vista anónima)
│   ├── bi/                        # analítica: tarjetas detalladas y gráficas
│   └── propuesta/                 # módulo del colaborador
│       ├── nueva/                 # formulario de poda en 4 pasos
│       ├── mis-propuestas/        # tarjetas de estadísticas + tabla con filtros
│       └── detalle/               # detalle + línea de tiempo + feedback del jefe
├── shared/
│   └── components/
│       ├── sidebar/               # navegación lateral colapsable + usuario
│       ├── location-bar/          # dónde estamos (migas de navegación)
│       ├── panel-clasificacion/   # panel de clasificación del Comité
│       ├── tarjeta-estadistica/   # KPI card
│       ├── badge-estado/          # badge por estado/camino
│       ├── linea-tiempo/          # timeline de eventos
│       └── estado-vacio/          # empty state
└── styles.scss                    # tokens + estilos globales (Bootstrap-compatible)
```

## Flujo nuevo y flags

El backend decide qué flujo está activo (`GET /api/config/funcionalidades`, ver `FuncionalidadesService`). Con
`FormularioPoda` **apagado** (por defecto) la app muestra las pantallas del flujo nuevo, que lee las propuestas de
Snowflake; con `FormularioPoda` encendido, las del flujo anterior. Las rutas se protegen con `funcionalidadGuard`
(flags) y `permisoGuard` (permisos de SuperIdentity por **código**: `GESTIONAR_PROPUESTAS_PODA` y
`GESTIONAR_PROPUESTAS_PODA_LIDER`). `PorModoComponent` resuelve las rutas que existen en ambos modos (`/backlog`,
`/propuesta/:id`).

| Ruta | Pantalla (flujo nuevo) | Quién |
|---|---|---|
| `/backlog` | Backlog con filtros múltiples, orden y paginación en servidor y acciones en bloque | brigada (923) |
| `/propuesta/:id` | Detalle: contenido, decisiones (el líder con justificación y estimación, o rechazando la asignación), líder, responsable, proyectos, seguimientos, «Pasar a seguimiento», impacto y cierre en un solo paso, contador de eventos, línea de tiempo | brigada; el líder, en versión anónima |
| `/gestionar-decisiones` | Propuestas donde el usuario es líder (guardado o derivado) | permiso 924 |
| `/calendario` | Seguimientos en vista mes, semana y lista | brigada y líderes de proyectos de brigada |
| `/configuracion/proyectos` | Tipos de proyecto (izquierda) y los proyectos del tipo elegido (derecha); crear y editar en modales | brigada |

Sesión: `environment.auth.fake = false` usa el login real de SuperIdentity (OTP); con `true` entra por cédula contra el
proveedor fake del backend (`Auth:Proveedor = fake`). Deben coincidir con el backend.

Pruebas: `npm test -- --watch=false` (Karma; con Chromium local: `CHROME_BIN=/usr/sbin/chromium`).

## Layout

- **Navegación lateral** a la izquierda (sin barra superior), **colapsable**: en estado contraído
  (por defecto) solo muestra iconos; el botón hamburguesa expande y contrae. En estado expandido
  muestra el ícono de hamburguesa + el nombre de la app, el menú por rol y el usuario.
- **Location bar** integrada en la página (sin panel propio ni borde): indica dónde estamos.
- **No hay página de inicio**: la entrada depende del rol (Comité → backlog global; jefe →
  aprobaciones; colaborador → sus propuestas). "Nueva propuesta" se accede solo con el botón.

## Pantallas

| Ruta | Pantalla | Rol | Descripción |
|---|---|---|---|
| `/propuesta/mias` | Mis propuestas | todos | Tarjetas de estadísticas (una línea) + tabla con filtros y paginación |
| `/propuesta/nueva` | Nueva propuesta | todos | Wizard de 4 pasos (Rama seca, Cuánto pesa, A quién afecta, Tu idea) con cálculo de horas en vivo. Los datos del autor (área, cargo, nivel) se toman de la base corporativa, no se preguntan |
| `/propuesta/:id` | Detalle | todos | Datos capturados, clasificación, estado, feedback del jefe y línea de tiempo |
| `/backlog` | Backlog | Comité | Tarjetas + filtros combinables + selección múltiple con acciones masivas + panel de clasificación |
| `/olas` | Olas | Comité | Listado, editor con población foco y cierre con confirmación |
| `/aprobaciones` | Aprobaciones | Jefe | Backlog **anónimo** del equipo, con aprobar/rechazar y justificación obligatoria |
| `/bi` | Analítica | todos | Tarjetas detalladas y gráficas por estado, camino y frecuencia |

### Panel de clasificación del Comité

Modal reutilizable (backlog y detalle) con proceso, camino decidido, criticidad y puntaje,
macroproyecto, proyecto organizacional, grupo de duplicados, responsable y análisis. Al guardar,
el backend persiste y registra el evento `clasificacion`; si se cambia la criticidad, el backend
recalcula el puntaje con las reglas `R-CRIT`.

### Acciones masivas

En el backlog se pueden seleccionar varias propuestas (checkbox de la cabecera) y aplicar en
bloque: marcar revisada / en progreso / ejecutada, o solicitar la aprobación del jefe. La API
responde el resultado **por propuesta**, así que un fallo puntual no revierte las demás.

## Integración con la API

Los servicios de `core/services` consumen la API del backend (`environment.apis.backend`):

| Servicio | Endpoints |
|---|---|
| `PropuestaService` | Listado por alcance, resumen, detalle, eventos, crear, editar, clasificar, acciones, estado, solicitud/decision de aprobación, duplicados y acciones masivas |
| `OlaService` | `GET /api/olas`, `GET /api/olas/activas`, `POST /api/olas`, `PATCH /api/olas/{id}`, `PATCH /api/olas/{id}/cerrar` |
| `CatalogoService` | `GET /api/catalogos/{tipo}` (con cache en memoria) |
| `PerfilService` | `GET /api/me` (perfil, atributos y permisos) |

Los errores se normalizan con `core/utils/error-api.util.ts` (`extraerErrorApi`), que traduce el
envoltorio `{ error: { code, message, details } }` a un mensaje presentable.

### Modo simulado (desarrollo local)

Con `environment.auth.simulado = true` (solo `environment.ts`, nunca en producción) el front
envía la cabecera `X-Usuario-Simulado`, que el backend local (`Auth:Simular = true`) usa para
autenticar sin SuperIdentity. Permite probar los roles (colaborador, comité, jefe) cambiando el
documento desde la consola del navegador:

```js
localStorage.setItem('brigada-documento-simulado', '1000000304'); // jefe inmediato
location.reload();
```

También se puede forzar el actor con el query param `?documento=1000000304` (útil para revisar
cada rol sin abrir la consola).

Documentos de prueba del backend local: `1000000301` (colaborador), `1000000304` (comité y jefe).

## Comandos

```bash
npm install
npm start          # http://localhost:4200
npm run build      # build de produccion en dist/Brigada_Poda_Gestion
npm test
```

## Configuración

- `src/app/environments/environment.ts`: API local (`http://localhost:5065/api`).
- `src/app/environments/environment.prod.ts`: API de produccion.
- `src/app/core/config/api.config.ts`: `API_BASE_URL` (reemplazado en build de produccion).
