import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { RouteChoice, buildRouteChoices } from './transport-link.util';

/** Routes and their stops, for the student route and stop pickers. Read once per page load. */
@Injectable({ providedIn: 'root' })
export class TransportRouteChoicesService {
  private readonly api = inject(ApiService);
  private cached?: Observable<RouteChoice[]>;

  load(): Observable<RouteChoice[]> {
    this.cached ??= forkJoin({
      routes: this.api.get<any[]>('/api/transport/routes').pipe(catchError(() => of([] as any[]))),
      definitions: this.api.get<any[]>('/api/transport/ops/routes').pipe(catchError(() => of([] as any[]))),
    }).pipe(
      map(({ routes, definitions }) => buildRouteChoices(routes, definitions)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.cached;
  }
}
