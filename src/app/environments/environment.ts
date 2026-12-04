export const environment = {
  production: false,
  auth: {
    enabled: true,
    loginRoute: '/login',
    homeRoute: '/inicio',
    permissionsClaim: 'permisos',
    // Modo fake: contra el backend local con el proveedor de autenticacion fake
    // (`Auth:Proveedor = fake`, solo en desarrollo). Permite cambiar de actor con la
    // cabecera `X-Usuario-Fake` o con el query param `?documento=1000000309`.
    fake: true,
    documentoFake: '1000000309',
    /** Cabecera con la que el backend elige el usuario simulado. */
    cabeceraUsuarioFake: 'X-Usuario-Fake',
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
