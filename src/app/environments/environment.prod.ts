const apiBaseUrl =
  'https://app.administracionsuper.com/Microservices/PRODUCCION/MS_Brigada_De_Poda';
const apiPrefix = '/api';

export const environment = {
  production: true,
  auth: {
    enabled: true,
    loginRoute: '/login',
    homeRoute: '/inicio',
    permissionsClaim: 'permisos',
    fake: false,
    documentoFake: '',
    cabeceraUsuarioFake: 'X-Usuario-Fake',
  },
  apis: {
    backend: `${apiBaseUrl}${apiPrefix}`,
  },
  appName: 'Brigada de Poda',
  tagline: 'Gestion de brigadas de poda',
};
