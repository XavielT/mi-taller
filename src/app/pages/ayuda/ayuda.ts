import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ETIQUETA_ESTADO_REPORTE, ETIQUETA_TIPO_REPORTE, Reporte, TipoReporte } from '../../../shared/models/admin.model';
import { FeedbackService } from '../../../shared/services/feedback.service';
import { TallerStore } from '../../../shared/stores/taller.store';
import { MtButton, MtEmptyState, MtInput, MtPageHeader, MtSelect, ToastService } from '../../../shared/ui';
import type { MtOption } from '../../../shared/ui';

/** Reportes y sugerencias del usuario hacia el equipo de Mi Taller, con la respuesta que reciba. */
@Component({
  standalone: true,
  selector: 'app-ayuda',
  imports: [DatePipe, ReactiveFormsModule, MtButton, MtEmptyState, MtInput, MtPageHeader, MtSelect],
  templateUrl: './ayuda.html',
  styleUrls: ['./ayuda.scss'],
})
export class Ayuda {
  private fb = inject(FormBuilder);
  private svc = inject(FeedbackService);
  private store = inject(TallerStore);
  private toast = inject(ToastService);

  readonly tipos: MtOption[] = [
    { value: 'sugerencia', label: 'Sugerencia' },
    { value: 'error', label: 'Algo no funciona' },
    { value: 'consulta', label: 'Consulta' },
  ];
  readonly etiquetaEstado = ETIQUETA_ESTADO_REPORTE;
  readonly etiquetaTipo = ETIQUETA_TIPO_REPORTE;

  reportes = signal<Reporte[]>([]);
  cargando = signal(true);
  enviando = signal(false);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    tipo: ['sugerencia' as TipoReporte, [Validators.required]],
    asunto: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    mensaje: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(2000)]],
  });

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      this.reportes.set(await this.svc.misReportes());
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar tus reportes');
    } finally {
      this.cargando.set(false);
    }
  }

  async enviar(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    try {
      const v = this.form.getRawValue();
      await this.svc.enviar(this.store.requerirTallerId(), v.tipo, v.asunto.trim(), v.mensaje.trim());
      this.form.reset({ tipo: 'sugerencia', asunto: '', mensaje: '' });
      this.toast.success('Gracias, recibimos tu mensaje');
      await this.cargar();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo enviar el mensaje');
    } finally {
      this.enviando.set(false);
    }
  }
}
