import { Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { AttachmentUrlService } from '../core/attachment-url.service';

/** `<img [sfPhotoSrc]="row.photoUrl">` loads vault photos without a 401 from the gateway. */
@Directive({
  selector: 'img[sfPhotoSrc]',
  standalone: true,
})
export class PhotoSrcDirective implements OnChanges, OnDestroy {
  @Input('sfPhotoSrc') source: string | null | undefined;

  private readonly el = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private readonly urls = inject(AttachmentUrlService);
  private generation = 0;
  private retried = false;

  ngOnChanges(): void {
    const generation = ++this.generation;
    this.retried = false;
    const img = this.el.nativeElement;
    img.removeAttribute('src');
    void this.urls.resolve(this.source).then((url) => {
      if (generation === this.generation && url) {
        img.src = url;
      }
    });
  }

  @HostListener('error')
  onError(): void {
    if (this.retried) {
      return;
    }
    this.retried = true;
    const generation = this.generation;
    void this.urls.resolveWithSession(this.source).then((url) => {
      if (generation === this.generation && url) {
        this.el.nativeElement.src = url;
      }
    });
  }

  ngOnDestroy(): void {
    this.generation++;
  }
}
