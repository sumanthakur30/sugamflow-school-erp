import { Pipe, PipeTransform, inject } from '@angular/core';
import { TerminologyKey, TerminologyService } from '../../core/terminology.service';

/**
 * Chrome label from the institution terminology registry.
 * Usage: ``{{ 'class' | term }}`` or ``{{ 'class' | term:true }}`` for plural.
 * Impure so updates after TerminologyService.reload() paint without input changes.
 */
@Pipe({ name: 'term', standalone: true, pure: false })
export class TermPipe implements PipeTransform {
  private readonly terminology = inject(TerminologyService);

  transform(key: TerminologyKey | null | undefined, plural = false): string {
    if (!key) return '';
    return plural ? this.terminology.termPlural(key) : this.terminology.term(key);
  }
}
