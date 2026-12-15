import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import Swal from 'sweetalert2';

import { AuthService } from '../../../../core/services/auth.service';
import { LoaderComponent } from '../../../../shared/components/loader/loader.component';

type VerificationOption = 'email' | 'emailCorporativo' | 'celular';

@Component({
  selector: 'app-verificacion-modal',
  imports: [LoaderComponent, CommonModule, ReactiveFormsModule],
  templateUrl: './verificacion-modal.component.html',
  styleUrl: './verificacion-modal.component.scss'
})
export class VerificacionModalComponent implements OnInit {
  @Input() documento = '';
  @Input() infoUsuario: any = null;
  @Output() cerrar = new EventEmitter<void>();
  @Output() tokenEnviado = new EventEmitter<{ idSesion: string; idMetodo: number }>();

  protected formulario: FormGroup;
  protected correoPersonal = '';
  protected correoOrganizacional = '';
  protected numeroCelular = '';
  protected cargando = false;

  constructor(
    private readonly fb: FormBuilder,
    private readonly authService: AuthService
  ) {
    this.formulario = this.fb.group({
      opcionSeleccionada: ['emailCorporativo']
    });
  }

  ngOnInit(): void {
    if (!this.infoUsuario) return;

    this.correoPersonal = this.infoUsuario.email?.valor ?? '';
    this.correoOrganizacional = this.infoUsuario.emailCorporativo?.valor ?? '';
    this.numeroCelular = this.infoUsuario.celular?.valor ?? '';

    if (!this.correoOrganizacional) {
      if (this.correoPersonal) {
        this.formulario.patchValue({ opcionSeleccionada: 'email' });
      } else if (this.numeroCelular) {
        this.formulario.patchValue({ opcionSeleccionada: 'celular' });
      }
    }
  }

  protected enviarInfo(): void {
    if (this.cargando) return;

    const opcion = this.formulario.value.opcionSeleccionada as VerificationOption;
    const idSeleccionado = this.getSelectedMethodId(opcion);
    if (!idSeleccionado) {
      Swal.fire({
        title: 'Canal no disponible',
        text: 'Selecciona un canal valido para recibir el codigo.',
        icon: 'warning',
        confirmButtonText: 'Aceptar'
      });
      return;
    }

    this.cargando = true;
    this.authService.enviarToken(this.documento, idSeleccionado).subscribe({
      next: (response) => {
        this.cargando = false;
        Swal.fire({
          title: 'Enviado',
          text: 'En instantes recibiras el codigo por el medio seleccionado',
          icon: 'success',
          confirmButtonText: 'Aceptar'
        }).then((result) => {
          if (result.isConfirmed) {
            this.tokenEnviado.emit({ idSesion: response.data.idSesion, idMetodo: idSeleccionado });
          }
        });
      },
      error: (error) => {
        this.cargando = false;
        const mensaje = error?.error?.mensaje ?? 'No fue posible enviar el codigo. Intenta de nuevo.';
        Swal.fire({ title: 'Error', text: mensaje, icon: 'error', confirmButtonText: 'Aceptar' });
      }
    });
  }

  protected cerrarModal(): void {
    this.cerrar.emit();
  }

  private getSelectedMethodId(option: VerificationOption): number | null {
    if (option === 'email') return this.infoUsuario?.email?.id ?? null;
    if (option === 'emailCorporativo') return this.infoUsuario?.emailCorporativo?.id ?? null;
    return this.infoUsuario?.celular?.id ?? null;
  }
}
