import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
import { MtToastContainer, ToastService } from '../shared/ui';
import { marcarArranqueCorrecto } from './chunk-error';

@Component({
  standalone: true,
  selector: 'app-root',
  imports: [RouterOutlet, MtToastContainer],
  templateUrl: './app.html',
  styleUrls: ['./app.scss']
})
export class App {
  private sw = inject(SwUpdate);
  private toast = inject(ToastService);
  private router = inject(Router);

  /** true cuando el service worker ya descargó una versión nueva y falta aplicarla. */
  private actualizacionLista = false;

  constructor() {
    // A page loaded fine: re-arm the one-time reload used when a deploy leaves an open tab with stale files.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => marcarArranqueCorrecto());

    if (this.sw.isEnabled) {
      this.sw.versionUpdates
        .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'), takeUntilDestroyed())
        .subscribe(() => {
          this.actualizacionLista = true;
          this.toast.info('Hay una versión nueva de Mi Taller. Se aplicará al cambiar de pantalla.');
        });
      // Aplicarla entre pantallas evita perder lo que se esté escribiendo en un formulario.
      this.router.events.pipe(filter((e) => e instanceof NavigationStart), takeUntilDestroyed()).subscribe(() => {
        if (!this.actualizacionLista) return;
        this.actualizacionLista = false;
        void this.sw.activateUpdate().then(() => location.reload());
      });
    }
  }
}
