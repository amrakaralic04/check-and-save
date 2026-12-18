import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  ElementRef,
  ViewChild,
  DestroyRef,
  Injector,
  afterNextRender,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import * as L from 'leaflet';

import { BranchesApiService } from '../../../../api-services/branches/branches-api.service';
import { BranchMapItemDto } from '../../../../api-services/branches/branches-api.models';


const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

@Component({
  selector: 'app-client-map',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './map.component.html',
  styleUrls: ['./map.component.scss'],
})
export class MapComponent implements OnInit, OnDestroy {
  @ViewChild('mapContainer', { static: true })
  mapContainer!: ElementRef<HTMLDivElement>;

  private readonly branchesApi = inject(BranchesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private map: L.Map | null = null;
  private markers: L.Marker[] = [];

  branches = signal<BranchMapItemDto[]>([]);
  selectedBranch = signal<BranchMapItemDto | null>(null);
  isLoading = signal(true);
  hasError = signal(false);

  ngOnInit(): void {
    this.loadBranches();
  }

  ngOnDestroy(): void {
    this.clearMarkers();

    if (this.map) {
      this.map.off();
      this.map.remove();
      this.map = null;
    }
  }

  private initMap(): void {
    if (this.map || this.destroyRef.destroyed) {
      return;
    }

    this.map = L.map(this.mapContainer.nativeElement, {
      center: [43.3438, 17.8078],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(this.map);
  }

  private loadBranches(): void {
    this.branchesApi.getMapBranches()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.branches.set(data);
          this.isLoading.set(false);

          afterNextRender(() => {
            if (this.destroyRef.destroyed) {
              return;
            }

            this.initMap();
            this.renderMarkersWhenReady();

          }, { injector: this.injector });
        },

        error: (err) => {
          console.error('Failed to load map branches:', err);
          this.hasError.set(true);
          this.isLoading.set(false);
        },
      });
  }

  private renderMarkersWhenReady(): void {
    const map = this.map;

    if (!map || this.isLoading() || this.hasError()) {
      return;
    }

    map.whenReady(() => {
      if (this.destroyRef.destroyed || this.map !== map) {
        return;
      }

      map.invalidateSize();
      this.renderMarkers(this.branches());
    });
  }

  private clearMarkers(): void {
    this.markers.forEach((marker) => {
      marker.off();
      marker.remove();
    });

    this.markers = [];
  }

  private renderMarkers(branches: BranchMapItemDto[]): void {
    const map = this.map;

    if (!map) {
      return;
    }

    this.clearMarkers();

    if (branches.length === 0) {
      return;
    }

    branches.forEach((branch) => {
      const marker = L.marker([
        branch.latitude,
        branch.longitude
      ])
        .addTo(map)
        .bindPopup(this.buildPopupContent(branch));

      marker.on('click', () => {
        this.selectedBranch.set(branch);
      });

      this.markers.push(marker);
    });

    const group = L.featureGroup(this.markers);

    map.fitBounds(group.getBounds().pad(0.1), {
      maxZoom: 16
    });
  }

  private buildPopupContent(branch: BranchMapItemDto): string {
    return `
      <div class="leaflet-popup-custom">
        <strong>${branch.storeName}</strong>
        <p>${branch.address}</p>
        <p>${branch.contact}</p>
        <p>${branch.email}</p>
      </div>
    `;
  }

  onCardClick(branch: BranchMapItemDto): void {
    this.selectedBranch.set(branch);
    if (this.map) {
      this.map.setView([branch.latitude, branch.longitude], 16);
      const marker = this.markers[this.branches().indexOf(branch)];
      marker?.openPopup();
    }
  }

  retryLoad(): void {
    this.hasError.set(false);
    this.isLoading.set(true);
    this.loadBranches();
  }
}
