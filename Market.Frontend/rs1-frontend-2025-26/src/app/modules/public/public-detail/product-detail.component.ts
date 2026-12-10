import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { ProductsApiService } from '../../../api-services/products/products-api.service';
import { CurrentUserService } from '../../../core/services/auth/current-user.service';

@Component({
  selector: 'app-product-detail',
  standalone: false,
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly productsApi = inject(ProductsApiService);

  protected readonly isAuthenticated = inject(CurrentUserService).isAuthenticated;

  protected get loginParams() {
    return { returnUrl: this.router.url };
  }

  protected readonly productState$ = this.route.paramMap.pipe(
    map((params) => Number(params.get('id'))),
    distinctUntilChanged(),
    switchMap((id) => {
      if (!Number.isSafeInteger(id) || id <= 0) {
        return of({
          status: 'error' as const,
          message: 'Proizvod nije pronađen.',
        });
      }

      return this.productsApi.getById(id).pipe(
        map((product) => {
          const imageUrl = product.imageURL?.trim();

          return {
            status: 'ready' as const,
            product,
            images: imageUrl && imageUrl !== 'placeholder'
              ? [imageUrl]
              : ['assets/cart-icon.png'],
            price: this.isAuthenticated() ? product.lowestPrice ?? null : null,
          };
        }),
        startWith({ status: 'loading' as const }),
        catchError((error) => of({
          status: 'error' as const,
          message: error.status === 404
            ? 'Proizvod nije pronađen.'
            : 'Greška pri učitavanju proizvoda.',
        })),
      );
    }),
  );
}
