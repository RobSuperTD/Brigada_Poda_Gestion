import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!environment.auth.enabled) return next(req);

  // Modo fake (desarrollo local): el backend autentica con el usuario simulado.
  if (environment.auth.fake) {
    const documento = auth.getDocumentoFake();
    return next(req.clone({ setHeaders: { [environment.auth.cabeceraUsuarioFake]: documento } }));
  }

  const isAuthRoute = req.url.includes('/auth/');
  const isOwnApiRoute = isOwnApi(req.url);
  const token = auth.getAccessToken();

  if (!isAuthRoute && isOwnApiRoute && token && !auth.isAuthenticated()) {
    return auth.renovarToken().pipe(
      switchMap((response) => {
        if (response?.data?.accessToken) {
          auth.saveToken(response.data.accessToken);
          return next(req.clone({ setHeaders: { Authorization: `Bearer ${response.data.accessToken}` } }));
        }

        return trySilentLoginAndRedirect(auth, router, req, next, new Error('Sesion expirada'));
      }),
      catchError((refreshError) => {
        if (refreshError?.status === 401) {
          return trySilentLoginAndRedirect(auth, router, req, next, new Error('Sesion expirada'));
        }

        closeSessionAndRedirect(auth, router);
        return throwError(() => new Error('Sesion expirada'));
      })
    );
  }

  let authReq = req;
  if (isOwnApiRoute && token) {
    authReq = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
      withCredentials: isAuthRoute ? true : req.withCredentials
    });
  } else if (isAuthRoute) {
    authReq = req.clone({ withCredentials: true });
  }

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isAuthRoute && isOwnApiRoute) {
        return auth.renovarToken().pipe(
          switchMap((response) => {
            if (response?.data?.accessToken) {
              auth.saveToken(response.data.accessToken);
              return next(
                authReq.clone({ setHeaders: { Authorization: `Bearer ${response.data.accessToken}` } })
              );
            }

            return trySilentLoginAndRedirect(auth, router, authReq, next, error);
          }),
          catchError((refreshError) => {
            if (refreshError?.status === 401) {
              return trySilentLoginAndRedirect(auth, router, authReq, next, error);
            }

            return throwError(() => error);
          })
        );
      }

      return throwError(() => error);
    })
  );
};

function trySilentLoginAndRedirect(
  auth: AuthService,
  router: Router,
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  originalError: unknown
): Observable<HttpEvent<unknown>> {
  return auth.silentLogin().pipe(
    switchMap((response) => {
      if (response?.data?.accessToken) {
        auth.saveToken(response.data.accessToken);
        return next(req.clone({ setHeaders: { Authorization: `Bearer ${response.data.accessToken}` } }));
      }

      closeSessionAndRedirect(auth, router);
      return throwError(() => originalError);
    }),
    catchError(() => {
      closeSessionAndRedirect(auth, router);
      return throwError(() => originalError);
    })
  );
}

function closeSessionAndRedirect(auth: AuthService, router: Router): void {
  if (auth.tryNotifyExpiration()) {
    auth.closeSession(true);
    router.navigate([environment.auth.loginRoute]);
  }
}

function isOwnApi(url: string): boolean {
  try {
    // La base puede ser relativa (`/api` en desarrollo): se resuelve contra el origen actual.
    const apiUrl = new URL(environment.apis.backend, window.location.origin);
    const baseUrl = new URL(url, window.location.origin);
    return baseUrl.host === apiUrl.host;
  } catch {
    return false;
  }
}
