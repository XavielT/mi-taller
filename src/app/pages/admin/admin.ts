import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../shared/services/auth.service';
import { TallerStore } from '../../../shared/stores/taller.store';
import { MtButton, MtPageHeader } from '../../../shared/ui';
import { AdminAnunciosSeccion } from './secciones/admin-anuncios';
import { AdminAuditoriaSeccion } from './secciones/admin-auditoria';
import { AdminPlanesSeccion } from './secciones/admin-planes';
import { AdminReportesSeccion } from './secciones/admin-reportes';
import { AdminResumenSeccion } from './secciones/admin-resumen';
import { AdminTalleresSeccion } from './secciones/admin-talleres';
import { AdminUsuariosSeccion } from './secciones/admin-usuarios';

type Pestana = 'resumen' | 'talleres' | 'usuarios' | 'reportes' | 'anuncios' | 'planes' | 'auditoria';

/** Panel del dueño de la plataforma: métricas, talleres (con soporte), usuarios, reportes, anuncios, planes y auditoría. */
@Component({
  standalone: true,
  selector: 'app-admin',
  imports: [
    RouterLink,
    MtButton,
    MtPageHeader,
    AdminResumenSeccion,
    AdminTalleresSeccion,
    AdminUsuariosSeccion,
    AdminReportesSeccion,
    AdminAnunciosSeccion,
    AdminPlanesSeccion,
    AdminAuditoriaSeccion,
  ],
  templateUrl: './admin.html',
  styleUrls: ['./admin.scss'],
})
export class Admin {
  readonly auth = inject(AuthService);
  readonly store = inject(TallerStore);

  readonly pestanas: { id: Pestana; label: string }[] = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'talleres', label: 'Talleres' },
    { id: 'usuarios', label: 'Usuarios' },
    { id: 'reportes', label: 'Reportes' },
    { id: 'anuncios', label: 'Anuncios' },
    { id: 'planes', label: 'Planes' },
    { id: 'auditoria', label: 'Auditoría' },
  ];

  pestana = signal<Pestana>('resumen');
  /** Taller que la pestaña Talleres debe abrir al mostrarse (viene de "Talleres en riesgo"). */
  tallerAbrir = signal<string | null>(null);

  irATaller(id: string): void {
    this.tallerAbrir.set(id);
    this.pestana.set('talleres');
  }

  elegir(p: Pestana): void {
    this.tallerAbrir.set(null);
    this.pestana.set(p);
  }
}
