// Compilación para las pruebas e2e de interfaz (Playwright): el proveedor de autenticación fake (login por cédula) y la API en el mismo
// origen (`/api`), porque el servidor de pruebas sirve el frontend y la API juntos. Nunca se despliega.
export const environment = {
  production: false,
  auth: {
    enabled: true,
    loginRoute: '/login',
    homeRoute: '/',
    permissionsClaim: 'permisos',
    fake: true,
  },
  apis: {
    backend: '/api',
  },
  appName: 'Brigada de Poda',
  tagline: 'Gestion de brigadas de poda',
};
