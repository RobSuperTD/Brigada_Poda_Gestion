import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';

import { AuthService } from '../../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';
import { LoaderComponent } from '../../../../shared/components/loader/loader.component';

@Component({
  selector: 'app-token-modal',
  imports: [LoaderComponent, CommonModule, ReactiveFormsModule],
  templateUrl: './token-modal.component.html',
  styleUrl: './token-modal.component.scss'
})
export class TokenModalComponent implements OnDestroy {
  @Input() documento = '';
  @Input() idSesion = '';
  @Input() idMetodo?: number;
  @Output() cerrar = new EventEmitter<void>();
  @Output() volver = new EventEmitter<void>();

  protected formulario: FormGroup;
  protected cargando = false;
  protected bloqueado = false;
  protected cooldownSegundos = 0;
  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly fb: FormBuilder,
    private readonly router: Router,
    private readonly authService: AuthService
  ) {
    this.formulario = this.fb.group({
      token: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(6)]]
    });

    this.formulario.controls['token'].valueChanges.subscribe(() => {
      this.formulario.controls['token'].markAsTouched();
    });
  }

  ngOnDestroy(): void {
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
  }

  protected enviarCodigo(): void {
    if (!this.formulario.valid || this.cargando || this.bloqueado) return;

    const token = String(this.formulario.value.token);
    this.cargando = true;

    this.authService.verificarToken(this.documento, token, this.idSesion).subscribe({
      next: (response) => {
        this.cargando = false;
        this.authService.login(response.data.accessToken);
        this.router.navigate([environment.auth.homeRoute]);
      },
      error: (error) => {
        this.cargando = false;
        const mensaje = error?.error?.mensaje ?? 'El codigo no es valido. Intenta de nuevo.';
        if (error.status === 429) {
          this.bloqueado = true;
          Swal.fire({ title: 'Acceso bloqueado', text: mensaje, icon: 'error', confirmButtonText: 'Aceptar' });
        } else {
          Swal.fire({ title: 'Codigo incorrecto', text: mensaje, icon: 'warning', confirmButtonText: 'Aceptar' });
        }
      }
    });
  }

  protected reenviarCodigo(): void {
    if (this.cargando || this.bloqueado || this.cooldownSegundos > 0 || !this.idMetodo) return;

    this.authService.enviarToken(this.documento, this.idMetodo).subscribe({
      next: (response) => {
        this.idSesion = response.data.idSesion;
        this.formulario.reset();
        this.startCooldown(60);
        Swal.fire({ title: 'Codigo reenviado', icon: 'success', timer: 2000, showConfirmButton: false });
      },
      error: (error) => {
        if (error.status === 429 && error.error?.mensaje?.includes('esperar')) {
          this.startCooldown(60);
        } else if (error.status === 429) {
          this.bloqueado = true;
          Swal.fire({
            title: 'Acceso bloqueado',
            text: error.error?.mensaje,
            icon: 'error',
            confirmButtonText: 'Aceptar'
          });
        }
      }
    });
  }

  protected volverAtras(): void {
    this.volver.emit();
  }

  protected cerrarModal(): void {
    this.cerrar.emit();
  }

  private startCooldown(seconds: number): void {
    this.cooldownSegundos = seconds;
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);

    this.cooldownTimer = setInterval(() => {
      this.cooldownSegundos--;
      if (this.cooldownSegundos <= 0 && this.cooldownTimer) {
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
        this.cooldownSegundos = 0;
      }
    }, 1000);
  }
}
