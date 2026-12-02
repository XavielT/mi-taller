import { Component, computed, effect, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AuthService } from '../../../shared/services/auth.service';
import { TallerStore } from '../../../shared/stores/taller.store';
import { MtButton, MtInput, MtPageHeader, ToastService } from '../../../shared/ui';

const ROLES: Record<string, string> = {
  propietario: 'Propietario',
  administrador: 'Administrador',
  recepcionista: 'Recepcionista',
  mecanico: 'Mecánico',
};

function coinciden(group: AbstractControl): ValidationErrors | null {
  const a = group.get('nueva')?.value;
  const b = group.get('confirmar')?.value;
  return a && b && a !== b ? { noCoinciden: true } : null;
}

@Component({
  standalone: true,
  selector: 'app-perfil',
  imports: [ReactiveFormsModule, MtButton, MtInput, MtPageHeader],
  templateUrl: './perfil.html',
  styleUrls: ['./perfil.scss'],
})
export class Perfil {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private store = inject(TallerStore);
  private toast = inject(ToastService);

  readonly email = computed(() => this.auth.user()?.email ?? '');
  readonly taller = this.store.tallerActivo;
  readonly rol = computed(() => ROLES[this.store.rol() ?? ''] ?? '—');
  readonly esAdminPlataforma = this.store.esAdminPlataforma;
  /** Google-only accounts have no password to change. */
  readonly conContrasena = computed(() => {
    const proveedores = (this.auth.user()?.app_metadata?.['providers'] as string[] | undefined) ?? [];
    return proveedores.length === 0 || proveedores.includes('email');
  });

  guardandoNombre = signal(false);
  guardandoClave = signal(false);
  errorNombre = signal<string | null>(null);
  errorClave = signal<string | null>(null);

  formNombre = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
  });

  formClave = this.fb.nonNullable.group(
    {
      nueva: ['', [Validators.required, Validators.minLength(6)]],
      confirmar: ['', [Validators.required]],
    },
    { validators: coinciden },
  );

  constructor() {
    effect(() => {
      this.auth.user();
      if (!this.formNombre.dirty) this.formNombre.reset({ nombre: this.auth.nombreUsuario() ?? '' });
    });
  }

  async guardarNombre(): Promise<void> {
    if (this.formNombre.invalid) {
      this.formNombre.markAllAsTouched();
      return;
    }
    this.guardandoNombre.set(true);
    this.errorNombre.set(null);
    try {
      await this.auth.updateNombre(this.formNombre.getRawValue().nombre.trim());
      this.formNombre.markAsPristine();
      this.toast.success('Perfil actualizado');
    } catch (e) {
      this.errorNombre.set(e instanceof Error ? e.message : 'No se pudo guardar el perfil');
    } finally {
      this.guardandoNombre.set(false);
    }
  }

  async cambiarClave(): Promise<void> {
    if (this.formClave.invalid) {
      this.formClave.markAllAsTouched();
      return;
    }
    this.guardandoClave.set(true);
    this.errorClave.set(null);
    try {
      await this.auth.updatePassword(this.formClave.getRawValue().nueva);
      this.formClave.reset({ nueva: '', confirmar: '' });
      this.toast.success('Contraseña actualizada');
    } catch (e) {
      this.errorClave.set(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña');
    } finally {
      this.guardandoClave.set(false);
    }
  }
}
