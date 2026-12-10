import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { ProductsApiService } from '../../../api-services/products/products-api.service';

@Component({
  selector: 'app-product-detail',
  standalone: false,
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss',
})
export class ProductDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly productsApi = inject(ProductsApiService);

  protected readonly state$ = this.route.paramMap.pipe(
    map((params) => Number(params.get('id'))),
    distinctUntilChanged(),
    switchMap((id) => {
      if (!Number.isInteger(id) || id <= 0) {
        return of({ product: null, images: [], message: 'Proizvod nije pronađen.' });
      }

      return this.productsApi.getById(id).pipe(
        map((product) => {
          const imageUrl = product.imageURL?.trim();

          return {
            product,
            images: imageUrl ? [imageUrl] : ['assets/cart-icon.png'],
            message: '',
          };
        }),
        startWith({ product: null, images: [], message: 'Učitavanje proizvoda…' }),
        catchError((error) => of({
          product: null,
          images: [],
          message: error.status === 404
            ? 'Proizvod nije pronađen.'
            : 'Detalje proizvoda trenutno nije moguće učitati.',
        })),
      );
    }),
  );
}
