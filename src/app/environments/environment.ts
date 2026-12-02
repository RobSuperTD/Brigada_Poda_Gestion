export const environment = {
  production: false,
  auth: {
    enabled: true,
    loginRoute: '/login',
    homeRoute: '/inicio',
    permissionsClaim: 'permisos',
    // Modo simulado: contra el backend local con Auth:Simular = true (sin SuperIdentity).
    // Permite cambiar de actor con la cabecera X-Usuario-Simulado.
    simulado: true,
    documentoSimulado: '1000000301',
  },
  apis: {
    backend: 'http://localhost:5065/api',
  },
  appName: 'Brigada de Poda',
  tagline: 'Gestion de brigadas de poda',
};
