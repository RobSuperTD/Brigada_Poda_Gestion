const apiBaseUrl =
  'https://app.administracionsuper.com/Microservices/PRODUCCION/MS_Brigada_Poda_Gestion';
const apiPrefix = '/api';

export const environment = {
  production: true,
  auth: {
    enabled: true,
    loginRoute: '/login',
    // La ruta inicial es la redireccion por rol (comite -> backlog, jefe -> aprobaciones).
    homeRoute: '/',
    permissionsClaim: 'permisos',
    fake: false,
  },
  apis: {
    backend: `${apiBaseUrl}${apiPrefix}`,
  },
  appName: 'Brigada de Poda',
  tagline: 'Gestion de brigadas de poda',
};
