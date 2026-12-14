export const environment = {
  production: false,
  auth: {
    enabled: true,
    loginRoute: '/login',
    // La ruta inicial es la redireccion por rol (comite -> backlog, jefe -> aprobaciones).
    homeRoute: '/',
    permissionsClaim: 'permisos',
    // Modo fake: contra el backend local con el proveedor de autenticacion fake
    // (`Auth:Proveedor = fake`, solo en desarrollo). El login es por cedula, sin
    // contrasena ni codigo de doble factor, y la sesion viaja como token.
    fake: false,
  },
  apis: {
    // En desarrollo la API se llama por la misma origen y el servidor de desarrollo
    // la reenvia a la API local (`proxy.conf.json`). Asi la app tambien funciona
    // cuando se publica detras de un tunel (por ejemplo, con cloudflared).
    backend: '/api',
  },
  appName: 'Brigada de Poda',
  tagline: 'Gestion de brigadas de poda',
};
