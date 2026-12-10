import { Component, computed, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FavoritesService } from '../../../shared/services/favorites.services';
import { CurrentUserService } from '../../../../core/services/auth/current-user.service';
import { UsersApiService } from '../../../../api-services/users/users-api.services';
import { UserProfileDto } from '../../../../api-services/users/users-api.model';
import { ProductImageCarouselComponent } from '../../../public/product-image-carousel/product-image-carousel.component';
import { ProductsApiService } from '../../../../api-services/products/products-api.service';
import { ListProductsQuery } from '../../../../api-services/products/products-api.models';
import { CategoriesApiService } from '../../../../api-services/category/category-api.service';

type CategoryKey =
  | 'popularno'
  | 'prodavnice'
  | 'akcije'
  | `category-${number}`;

type Product = {
  id: number;
  name: string;
  bestStore: string;
  price: number | null;
  category: string;
  images: string[];
};

type CategoryTab = {
  key: CategoryKey;
  label: string;
  subtitle: string;
};

type Store = {
  name: string;
  city: string;
  hours: string;
};

@Component({
  selector: 'app-client-home',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, MatIconModule, ProductImageCarouselComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit {
  private favoritesService = inject(FavoritesService);
  private currentUser = inject(CurrentUserService);
  private usersApi = inject(UsersApiService);
  private productsApi = inject(ProductsApiService);
  private categoriesApi = inject(CategoriesApiService);

  activeCategory: CategoryKey = 'popularno';
  private readonly storageKey = 'client-home-active-category';

  searchTerm = '';
  visibleProducts: Product[] = [];
  visibleStores: Store[] = [];
  compareSelection: Product[] = [];
  comparePair: { left: Product; right: Product } | null = null;
  isLoadingProducts = false;

  userProfile: UserProfileDto | null = null;

  private readonly destroyRef = inject(DestroyRef);
  private readonly productPageSize = 12;
  private productsRequest?: Subscription;
  private appliedSearchTerm = '';

  currentPage = 1;
  totalPages = 0;
  productsError = '';

  private readonly popularTab: CategoryTab = {
    key: 'popularno',
    label: 'Popularno',
    subtitle: 'Top ponude danas',
  };

  private readonly storesTab: CategoryTab = {
    key: 'prodavnice',
    label: 'Prodavnice',
    subtitle: 'Lokacije i radno vrijeme',
  };

  private readonly dealsTab: CategoryTab = {
    key: 'akcije',
    label: 'Akcije',
    subtitle: 'Aktuelni popusti',
  };

  categoryTabs: CategoryTab[] = [
    this.popularTab,
    this.storesTab,
    this.dealsTab,
  ];

  categoryTabsError = '';

  get activeCategoryTitle(): string {
    if (this.activeCategory === 'popularno') {
      return 'Popularni proizvodi';
    }

    return this.categoryTabs.find((tab) => tab.key === this.activeCategory)?.label
      ?? 'Popularni proizvodi';
  }

  stores: Store[] = [
    { name: 'Prodavnica 1', city: 'Mostar', hours: '07:00 - 21:00' },
    { name: 'Prodavnica 2', city: 'Mostar', hours: '08:00 - 22:00' },
    { name: 'Prodavnica 3', city: 'Mostar', hours: '07:30 - 20:30' },
    { name: 'Prodavnica 4', city: 'Mostar', hours: '08:00 - 21:30' },
    { name: 'Prodavnica 5', city: 'Mostar', hours: '09:00 - 20:00' },
  ];

  favoritesCount = computed(() => this.favoritesService.favorites().length);
  isAuthenticated = computed(() => this.currentUser.isAuthenticated());

  get profileLink(): string {
    return this.isAuthenticated() ? '/client/profile' : '/auth/login';
  }

  get userLabel(): string {
    const firstName = this.userProfile?.firstName?.trim() ?? '';
    const lastName = this.userProfile?.lastName?.trim() ?? '';
    const fullName = `${firstName} ${lastName}`.trim();
    if (fullName) return fullName;
    const email = this.currentUser.snapshot?.email;
    if (!email) return 'Gost';
    return email.split('@')[0] ?? 'Kupac';
  }

  get userInitials(): string {
    const firstInitial = this.userProfile?.firstName?.trim().charAt(0) ?? '';
    const lastInitial = this.userProfile?.lastName?.trim().charAt(0) ?? '';
    const initials = `${firstInitial}${lastInitial}`.trim().toUpperCase();
    if (initials) return initials;
    return this.userLabel.charAt(0).toUpperCase();
  }

  get userAvatarSrc(): string | null {
    switch (this.userProfile?.avatarLevel) {
      case 1:
        return 'assets/avatars/male.avatar.svg';
      case 2:
        return 'assets/avatars/female.avatar.svg';
      default:
        return null;
    }
  }

  ngOnInit(): void {
    const storedCategory = localStorage.getItem(this.storageKey);
    if (storedCategory && this.isCategoryKey(storedCategory)) {
      this.activeCategory = storedCategory;
    }

    if (this.currentUser.isAuthenticated()) {
      this.usersApi.getMe().subscribe({
        next: (profile) => { this.userProfile = profile; },
        error: () => { this.userProfile = null; },
      });
    }
    this.loadCategoryTabs();

  }
  private loadCategoryTabs(): void {
    this.categoriesApi.list({ paging: { page: 1, pageSize: 10000 } }).subscribe({
      next: ({ items }) => {
        const categoryTabs = items.map((category): CategoryTab => ({
          key: `category-${category.id}`,
          label: category.name,
          subtitle: category.description?.trim() ?? '',
        }));

        this.categoryTabs = [
          this.popularTab,
          ...categoryTabs,
          this.storesTab,
          this.dealsTab,
        ];

        const storedCategory = localStorage.getItem(this.storageKey);
        if (storedCategory && this.isCategoryKey(storedCategory)) {
          this.activeCategory = storedCategory;
        }

        this.loadProductsFromApi(1);
      },
      error: () => {
        this.categoryTabsError = 'Kategorije trenutno nije moguće učitati.';
        this.loadProductsFromApi(1);
      },
    });
  }
  private loadProductsFromApi(page: number): void {
    this.productsRequest?.unsubscribe();

    this.currentPage = page;
    this.visibleProducts = [];
    this.productsError = '';
    this.visibleStores = this.activeCategory === 'prodavnice' ? this.stores : [];

    if (this.activeCategory === 'prodavnice') {
      this.isLoadingProducts = false;
      this.totalPages = 0;
      return;
    }

    const query = new ListProductsQuery();
    query.paging = { page, pageSize: this.productPageSize };
    query.search = this.appliedSearchTerm;

    if (this.activeCategory.startsWith('category-')) {
      query.categoryEntityId = Number(this.activeCategory.slice('category-'.length));
    }

    this.isLoadingProducts = true;

    this.productsRequest = this.productsApi.list(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.visibleProducts = response.items.map((product) => ({
            id: product.id,
            name: product.name,
            bestStore: product.storeLabel ?? 'Nepoznato',
            price: product.lowestPrice ?? null,
            category: this.activeCategory,
            images: product.imageUrl ? [product.imageUrl] : [],
          }));

          this.currentPage = response.currentPage;
          this.totalPages = response.totalPages;
          this.isLoadingProducts = false;
        },
        error: () => {
          this.totalPages = 0;
          this.productsError = 'Proizvode trenutno nije moguće učitati.';
          this.isLoadingProducts = false;
        },
      });
  }

  setCategory(cat: CategoryKey): void {
    this.activeCategory = cat;
    localStorage.setItem(this.storageKey, cat);
    this.clearCompare();
    this.loadProductsFromApi(1);
    this.scrollTo(cat === 'prodavnice' ? 'stores' : 'popular');
  }

  changeProductPage(page: number): void {
    if (
      this.isLoadingProducts ||
      page < 1 ||
      page > this.totalPages ||
      page === this.currentPage
    ) {
      return;
    }

    this.clearCompare();
    this.loadProductsFromApi(page);
    this.scrollTo('popular');
  }

  scrollTo(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  toggleFavorite(productName: string, price?: number | null, imageUrl?: string): void {
    this.favoritesService.toggle(productName, {
      price: price ?? null,
      imageUrl: imageUrl ?? 'assets/cart-icon.png',
    });
  }

  isFavorite(productName: string): boolean {
    return this.favoritesService.isFavorite(productName);
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.clearCompare();
    this.loadProductsFromApi(1);
    this.scrollTo(this.activeCategory === 'prodavnice' ? 'stores' : 'popular');
  }

  onCompare(p: Product): void {
    if (this.compareSelection.some((item) => item.id === p.id)) return;

    if (this.compareSelection.length === 0) {
      this.compareSelection = [p];
      this.comparePair = null;
      return;
    }

    const left = this.compareSelection[0];
    this.comparePair = { left, right: p };
    this.compareSelection = [left, p];
  }

  clearCompare(): void {
    this.compareSelection = [];
    this.comparePair = null;
  }

  isMarkedForCompare(productId: number): boolean {
    return this.compareSelection.some((item) => item.id === productId);
  }

  get compareSavings(): number | null {
    const leftPrice = this.comparePair?.left.price;
    const rightPrice = this.comparePair?.right.price;

    return leftPrice != null && rightPrice != null
      ? Math.abs(leftPrice - rightPrice)
      : null;
  }
  trackByProductId(_: number, item: Product): number {
    return item.id;
  }

  trackByStore(_: number, store: Store): string {
    return store.name;
  }



  private isCategoryKey(value: string): value is CategoryKey {
    return this.categoryTabs.some((tab) => tab.key === value);
  }
}
