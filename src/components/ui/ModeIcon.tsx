'use client';

import {
  Bike,
  Bus,
  Car,
  Footprints,
  Plane,
  Train,
  BedDouble,
  Utensils,
  Compass,
  ShoppingBag,
  Receipt,
} from 'lucide-react';
import type { ExpenseCategory, TravelMode } from '@/lib/finance';

export const MODE_LABELS: Record<TravelMode, string> = {
  car: 'Car / Cab',
  bus: 'Bus',
  train: 'Train',
  flight: 'Flight',
  bike: 'Bike / Two-wheeler',
  walk: 'Walking',
};

export function ModeIcon({
  mode,
  className = 'w-4 h-4',
}: {
  mode: TravelMode;
  className?: string;
}) {
  switch (mode) {
    case 'car':
      return <Car className={className} />;
    case 'bus':
      return <Bus className={className} />;
    case 'train':
      return <Train className={className} />;
    case 'flight':
      return <Plane className={className} />;
    case 'bike':
      return <Bike className={className} />;
    case 'walk':
      return <Footprints className={className} />;
  }
}

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  stay: 'Stay',
  food: 'Food',
  transport: 'Transport',
  activities: 'Activities',
  shopping: 'Shopping',
  other: 'Other',
};

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  stay: '#1E1B6B',
  food: '#FF8A2B',
  transport: '#0EA5E9',
  activities: '#10B981',
  shopping: '#8B5CF6',
  other: '#64748B',
};

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: ExpenseCategory;
  className?: string;
}) {
  switch (category) {
    case 'stay':
      return <BedDouble className={className} />;
    case 'food':
      return <Utensils className={className} />;
    case 'transport':
      return <Car className={className} />;
    case 'activities':
      return <Compass className={className} />;
    case 'shopping':
      return <ShoppingBag className={className} />;
    case 'other':
      return <Receipt className={className} />;
  }
}
