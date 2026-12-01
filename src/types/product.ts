export type ProductGroup =
  | 'services'
  | 'offers'
  | 'service_fee'
  | 'software'
  | 'packages'
  | 'print_service';

export type PricingRule =
  | 'fixed'
  | 'photo_per_4'
  | 'video_over_300s'
  | 'price_not_set';

export interface ProductLineConfig {
  imageCount?: number;
  clipLengths?: number[];
}

export interface ProductLinePricingResult {
  pricingRule: PricingRule;
  unitCost: number;
  discountPct: number | null;
  unitSale: number;
  lineCost: number;
  lineDiscountAmount: number;
  lineSale: number;
  units?: number;
  imageCount?: number;
  clipLengths?: number[];
  totalSeconds?: number;
  isDoubled?: boolean;
  configNote?: string;
}

export interface ProductItem {
  sl: number;
  code: string;
  name: string;
  cost: number;
  discountPct: number | null;
  discount_pct: string;
  sale: number;
  category: string;
  categoryId: string;
  group: ProductGroup;
  cardLine?: string;
  bio: string;
  description: string;
  whatYouGet?: string[];
  pricingRule: PricingRule;
  priceNotSet: boolean;
  specialRule?: string;
  storefrontVisible: boolean;
  isService: boolean;
  tags?: string[];
  discount?: string;
  originalPrice?: number;
  salePrice?: number;
  originalPriceINR?: number;
  salePriceINR?: number;
}

export interface CartItem {
  product: ProductItem;
  quantity: number;
  config?: ProductLineConfig;
  effectiveCost?: number;
  effectiveSale?: number;
  effectiveDiscountPct?: number | null;
  units?: number;
  totalSeconds?: number;
  configNote?: string;
  salePrice?: number;
  costPrice?: number;
  code?: string;
  name?: string;
}

export interface CartCalculationResult {
  grossSubtotal: number;
  totalDiscount: number;
  netSubtotal: number;
  netTotal: number;
  subtotal: number;
  serviceFee: number;
  serviceFeeCode: string;
  serviceFeeName: string;
  serviceFeeCost: number;
  serviceFeeDiscountPct: number | null;
  unroundedTotal: number;
  roundOff: number;
  finalTotal: number;
  novoCredits: number;
  tax: number;
  grandTotal: number;
}
