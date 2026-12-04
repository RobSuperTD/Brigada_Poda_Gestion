import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import {
  BehaviorSubject,
  Observable,
  Subject,
  catchError,
  finalize,
  firstValueFrom,
  of,
  shareReplay
} from 'rxjs';

import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private accessToken: string | null = null;
  private refreshInProgress: Observable<any> | null = null;
  private silentInProgress: Observable<any> | null = null;
  private restoreSessionInProgress: Promise<boolean> | null = null;
  private sessionAlreadyNotified = false;
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  private static readonly RENEWAL_BUFFER_SECONDS = 120;

  private readonly sessionExpiredSubject = new Subject<void>();
  readonly sessionExpired$ = this.sessionExpiredSubject.asObservable();

  private readonly authenticatedSubject = new BehaviorSubject<boolean>(false);
  readonly authenticated$ = this.authenticatedSubject.asObservable();

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router
  ) {
    if (environment.auth.enabled) {
      this.startPeriodicVerification();
    }
  }

  get enabled(): boolean {
    return environment.auth.enabled;
  }

  getToken(): string | null {
    return this.getAccessToken();
  }

  obtenerToken(): string | null {
    return this.getAccessToken();
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  saveToken(token: string): void {
    this.sessionAlreadyNotified = false;
    this.accessToken = token;
    this.authenticatedSubject.next(true);

    if (environment.auth.enabled && !this.checkInterval) {
      this.startPeriodicVerification();
    }
  }

  guardarToken(token: string): void {
    this.saveToken(token);
  }

  login(token: string): void {
    this.saveToken(token);
  }

  clearToken(): void {
    this.accessToken = null;
    this.authenticatedSubject.next(false);
  }

  eliminarToken(): void {
    this.clearToken();
  }

  isAuthenticated(): boolean {
    if (!environment.auth.enabled) return true;
    if (environment.auth.fake) return true;
    if (!this.accessToken) return false;

    try {
      const payload = this.decodeToken();
      return typeof payload?.['exp'] === 'number' && payload['exp'] * 1000 > Date.now();
    } catch {
      return false;
    }
  }

  estaAutenticado(): boolean {
    return this.isAuthenticated();
  }

  hasAnyPermission(requiredPermissions: readonly string[]): boolean {
    if (!environment.auth.enabled || requiredPermissions.length === 0) return true;
    const permissions = this.getPermissions();
    return requiredPermissions.some((permission) => permissions.includes(permission));
  }

  hasAnyRole(requiredRoles: readonly string[]): boolean {
    if (requiredRoles.length === 0) return true;
    const currentRole = this.normalizeRole(this.getUserRole());
    return requiredRoles.some((role) => this.normalizeRole(role) === currentRole);
  }

  getPermissions(): string[] {
    return this.getPermisos().map(String);
  }

  getPermisos(): Array<number | string> {
    try {
      const claimName = environment.auth.permissionsClaim;
      const permissions = this.decodeToken()?.[claimName];
      if (!permissions) return [];
      if (Array.isArray(permissions)) return permissions;
      if (typeof permissions === 'string') {
        try {
          const parsed = JSON.parse(permissions) as unknown;
          return Array.isArray(parsed) ? parsed : permissions.split(',').map((x) => x.trim());
        } catch {
          return permissions.split(',').map((x) => x.trim());
        }
      }
      return [];
    } catch {
      return [];
    }
  }

  getUserInitials(): string {
    const payload = this.decodeToken();
    const name = String(payload?.['nombre'] ?? payload?.['name'] ?? 'Sistema').trim();
    const parts = name.split(' ').filter(Boolean);

    if (parts.length === 0) return 'SS';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();

    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  getUserRole(): string {
    const payload = this.decodeToken();
    return String(payload?.['rol'] ?? payload?.['role'] ?? 'Usuario');
  }

  isAdministrator(): boolean {
    return this.hasAnyRole(['ADMINISTRADOR']);
  }

  getDocumentoColaborador(): string {
    return String(this.decodeToken()?.['sub'] ?? 'SISTEMA');
  }

  decodeToken(): Record<string, any> | null {
    return this.decodePayload(this.accessToken);
  }

  getAuthStatus(): Observable<boolean> {
    return this.authenticatedSubject.asObservable();
  }

  validarUsuario(documento: string): Observable<any> {
    return this.http.post<any>(`${environment.apis.backend}/auth/validar-usuario`, { documento });
  }

  enviarToken(documento: string, idMetodo: number): Observable<any> {
    return this.http.post<any>(`${environment.apis.backend}/auth/enviar-token`, {
      documento,
      idMetodo
    });
  }

  verificarToken(documento: string, token: string, idSesion: string): Observable<any> {
    return this.http.post<any>(
      `${environment.apis.backend}/auth/verificar-token`,
      { documento, token, idSesion },
      { withCredentials: true }
    );
  }

  loginDirecto(documento: string): Observable<any> {
    return this.http.post<any>(
      `${environment.apis.backend}/auth/login-directo`,
      { documento },
      { withCredentials: true }
    );
  }

  silentLogin(): Observable<any> {
    if (!this.silentInProgress) {
      this.silentInProgress = this.http
        .post<any>(`${environment.apis.backend}/auth/silent`, null, { withCredentials: true })
        .pipe(
          finalize(() => {
            this.silentInProgress = null;
          }),
          shareReplay(1)
        );
    }

    return this.silentInProgress;
  }

  renovarToken(): Observable<any> {
    if (!this.refreshInProgress) {
      this.refreshInProgress = this.http
        .post<any>(`${environment.apis.backend}/auth/refresh`, null, { withCredentials: true })
        .pipe(
          finalize(() => {
            this.refreshInProgress = null;
          }),
          shareReplay(1)
        );
    }

    return this.refreshInProgress;
  }

  intentarNotificarExpiracion(): boolean {
    if (this.sessionAlreadyNotified) return false;
    this.sessionAlreadyNotified = true;
    return true;
  }

  /**
   * Documento del usuario simulado (solo desarrollo local, proveedor de autenticacion fake).
   * Se puede forzar con el query param `?documento=1000000309` para cambiar de actor sin
   * tocar el localStorage: útil para revisar el Comité, el jefe o un colaborador.
   */
  getDocumentoFake(): string {
    const deUrl = this.leerDocumentoDeUrl();
    if (deUrl) {
      this.setDocumentoFake(deUrl);
      return deUrl;
    }

    const guardada = localStorage.getItem('brigada-documento-simulado');
    return guardada || environment.auth.documentoFake;
  }

  setDocumentoFake(documento: string): void {
    localStorage.setItem('brigada-documento-simulado', documento);
  }

  private leerDocumentoDeUrl(): string | null {
    try {
      const parametro = new URL(window.location.href).searchParams.get('documento');
      return parametro && parametro.trim() ? parametro.trim() : null;
    } catch {
      return null;
    }
  }

  restoreSession(): Promise<boolean> {
    if (!environment.auth.enabled) return Promise.resolve(true);
    if (environment.auth.fake) return Promise.resolve(true);
    if (this.restoreSessionInProgress) return this.restoreSessionInProgress;

    this.restoreSessionInProgress = this.doRestoreSession().finally(() => {
      this.restoreSessionInProgress = null;
    });

    return this.restoreSessionInProgress;
  }

  cerrarSesion(emitEvent = false): void {
    if (environment.auth.enabled) {
      this.http
        .post(`${environment.apis.backend}/auth/cerrar-sesion?global=true`, null, {
          withCredentials: true
        })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }

    this.cleanSession(emitEvent);
  }

  logout(): void {
    this.cleanSession();
  }

  notifySessionExpired(): void {
    this.sessionExpiredSubject.next();
  }

  tryNotifyExpiration(): boolean {
    return this.intentarNotificarExpiracion();
  }

  closeSession(emitEvent = false): void {
    this.cerrarSesion(emitEvent);
  }

  private async doRestoreSession(): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.silentLogin());
      if (response?.data?.accessToken) {
        this.saveToken(response.data.accessToken);
        return true;
      }
    } catch {}

    try {
      const response = await firstValueFrom(this.renovarToken());
      if (response?.data?.accessToken) {
        this.saveToken(response.data.accessToken);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private cleanSession(emitEvent = false): void {
    this.clearToken();
    this.stopPeriodicVerification();
    if (emitEvent) this.sessionExpiredSubject.next();
  }

  private startPeriodicVerification(): void {
    if (this.checkInterval) return;

    this.checkInterval = setInterval(() => {
      if (this.refreshInProgress || !this.accessToken) return;

      try {
        const payload = this.decodePayload(this.accessToken);
        const expiresAt = payload?.['exp'];
        if (typeof expiresAt !== 'number') return;

        const remainingSeconds = expiresAt - Math.floor(Date.now() / 1000);
        if (remainingSeconds < AuthService.RENEWAL_BUFFER_SECONDS) {
          this.renovarToken().subscribe({
            next: (response) => {
              if (response?.data?.accessToken) this.saveToken(response.data.accessToken);
              else this.tryRecoverWithSilentLogin();
            },
            error: (error) => {
              if (error?.status === 401) this.tryRecoverWithSilentLogin();
            }
          });
        }
      } catch {}
    }, 30_000);
  }

  private tryRecoverWithSilentLogin(): void {
    this.silentLogin().subscribe({
      next: (response) => {
        if (response?.data?.accessToken) {
          this.saveToken(response.data.accessToken);
        } else {
          this.cerrarSesion(true);
          this.router.navigate([environment.auth.loginRoute]);
        }
      },
      error: () => {
        this.cerrarSesion(true);
        this.router.navigate([environment.auth.loginRoute]);
      }
    });
  }

  private stopPeriodicVerification(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  private decodePayload(token: string | null): Record<string, any> | null {
    if (!token) return null;

    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(payload)) as Record<string, any>;
    } catch {
      return null;
    }
  }

  private normalizeRole(role: string): string {
    return role
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }
}
