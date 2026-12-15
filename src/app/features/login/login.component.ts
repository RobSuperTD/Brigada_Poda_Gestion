import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';

import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { environment } from '../../environments/environment';
import { TokenModalComponent } from './modal/token-modal/token-modal.component';
import { VerificacionModalComponent } from './modal/verificacion-modal/verificacion-modal.component';
import { LoaderComponent } from '../../shared/components/loader/loader.component';

type LoginStep = 1 | 2 | 3;

@Component({
  selector: 'app-login',
  imports: [LoaderComponent, CommonModule, ReactiveFormsModule, RouterLink, VerificacionModalComponent, TokenModalComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit, OnDestroy {
  protected readonly authEnabled = environment.auth.enabled;
  /** Proveedor fake: se entra solo con el documento, sin contacto ni código de verificación. */
  protected readonly modoFake = environment.auth.fake;
  protected readonly appName = environment.appName;
  protected readonly tagline = environment.tagline;

  protected formulario: FormGroup;
  protected currentStep: LoginStep = 1;
  protected cargando = false;
  protected sesionExpirada = false;
  protected documentoActual = '';
  protected infoUsuario: any = null;
  protected idSesion = '';
  protected idMetodo?: number;

  private sessionSub?: Subscription;

  constructor(
    private readonly fb: FormBuilder,
    private readonly router: Router,
    private readonly authService: AuthService,
    protected readonly theme: ThemeService
  ) {
    this.formulario = this.fb.group({
      documento: ['', [Validators.required, Validators.minLength(6), Validators.pattern('^[0-9]+$')]]
    });

    this.formulario.controls['documento'].valueChanges.subscribe(() => {
      this.formulario.controls['documento'].markAsTouched();
    });

    this.sessionSub = this.authService.sessionExpired$.subscribe(() => {
      this.sesionExpirada = true;
    });
  }

  ngOnInit(): void {
    if (!this.authEnabled) return;

    if (this.authService.isAuthenticated()) {
      this.router.navigate([environment.auth.homeRoute]);
    } else {
      this.authService.logout();
    }
  }

  ngOnDestroy(): void {
    this.sessionSub?.unsubscribe();
  }

  protected validar(): void {
    if (!this.authEnabled || !this.formulario.valid || this.cargando) return;

    const documento = String(this.formulario.value.documento);
    this.documentoActual = documento;
    this.cargando = true;

    this.authService.loginDirecto(documento).subscribe({
      next: (response) => {
        this.cargando = false;
        if (response?.data?.accessToken) {
          this.authService.login(response.data.accessToken);
          this.router.navigate([environment.auth.homeRoute]);
        } else if (this.modoFake) {
          this.mostrarAccesoDenegado();
        } else {
          this.iniciarFlujoOtp(documento);
        }
      },
      error: (error) => {
        this.cargando = false;
        // En modo fake no hay flujo de doble factor: cualquier rechazo es acceso denegado.
        if (error.status === 401 && !this.modoFake) {
          this.iniciarFlujoOtp(documento);
        } else {
          this.mostrarAccesoDenegado(error?.error?.mensaje);
        }
      }
    });
  }

  protected onTokenEnviado(event: { idSesion: string; idMetodo: number }): void {
    this.idSesion = event.idSesion;
    this.idMetodo = event.idMetodo;
    this.currentStep = 3;
  }

  protected volverAPaso(step: LoginStep): void {
    this.currentStep = step;
  }

  protected reiniciarFlujo(): void {
    this.currentStep = 1;
    this.infoUsuario = null;
    this.idSesion = '';
    this.idMetodo = undefined;
    this.documentoActual = '';
    this.sesionExpirada = false;
    this.formulario.reset();
  }

  protected toggleTheme(): void {
    this.theme.toggle();
  }

  private mostrarAccesoDenegado(mensaje?: string): void {
    Swal.fire({
      title: 'Acceso denegado',
      text: mensaje ?? 'No fue posible iniciar sesion. Verifica tu documento o contacta al administrador.',
      icon: 'error',
      confirmButtonText: 'Aceptar'
    });
  }

  private iniciarFlujoOtp(documento: string): void {
    this.cargando = true;
    this.authService.validarUsuario(documento).subscribe({
      next: (response) => {
        this.cargando = false;
        this.infoUsuario = response?.data ?? null;
        if (!this.infoUsuario) {
          Swal.fire({
            title: 'Acceso denegado',
            text: 'No fue posible obtener tu informacion. Contacta al administrador.',
            icon: 'error',
            confirmButtonText: 'Aceptar'
          });
          return;
        }
        this.currentStep = 2;
      },
      error: (error) => {
        this.cargando = false;
        const mensaje =
          error?.error?.mensaje ??
          'No fue posible iniciar sesion. Verifica tu documento o contacta al administrador.';
        Swal.fire({
          title: 'Acceso denegado',
          text: mensaje,
          icon: 'error',
          confirmButtonText: 'Aceptar'
        });
      }
    });
  }
}
