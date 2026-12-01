import React, { createContext, useContext, useState, useEffect, ReactNode, useMemo, useCallback } from 'react';
import {
  ProductItem,
  CartItem,
  CartCalculationResult,
  ProductLineConfig,
} from '../types/product';
import {
  findRenewedCatalogProduct,
  stripCatalogCodePrefix,
  parsePositivePrice,
  calculateProductLinePricing,
  calculateReceiptSummary,
  normalizeClipLengths,
  normalizePositiveWholeNumber,
  round2,
  validateAndSanitizeCart,
  isServiceFeeProduct,
  ServiceFeeSource,
} from '../data/productsData';
import { storeApi } from '../lib/storeApi';

export type { CartCalculationResult };

interface CartContextType {
  cart: CartItem[];
  totalCount: number;
  subtotal: number;
  rawSaleSubtotal: number;
  totalSale: number;
  totalSavings: number;
  novoCreditsEarned: number;
  mandatoryServiceFee: number;
  serviceFeeProduct: ServiceFeeSource | null;
  cartTotals: CartCalculationResult;
  isCartOpen: boolean;
  addToCart: (product: ProductItem, quantity?: number, openDrawer?: boolean, config?: ProductLineConfig) => void;
  addToCartSilently: (product: ProductItem, quantity?: number, config?: ProductLineConfig) => void;
  removeFromCart: (code: string) => void;
  updateQuantity: (code: string, quantity: number) => void;
  updateItemConfig: (code: string, config: ProductLineConfig) => void;
  clearCart: () => void;
  clearCartSilently: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = 'novo_production_cart_v2';
const LEGACY_STORAGE_KEY = 'novo_production_cart_v1';
const CART_STATE_KEY = 'cartState';

function buildNormalizedConfig(product: ProductItem, config?: ProductLineConfig): ProductLineConfig | undefined {
  if (product.pricingRule === 'photo_per_4') {
    return {
      imageCount: normalizePositiveWholeNumber(config?.imageCount, 4),
    };
  }
  if (product.pricingRule === 'video_over_300s') {
    return {
      clipLengths: normalizeClipLengths(config?.clipLengths),
    };
  }
  return undefined;
}

function enrichCartItem(product: ProductItem, quantity: number, config?: ProductLineConfig): CartItem {
  const normalizedConfig = buildNormalizedConfig(product, config);
  const pricing = calculateProductLinePricing(product, normalizedConfig, quantity);
  return {
    product,
    quantity,
    config: normalizedConfig,
    effectiveCost: pricing.unitCost,
    effectiveSale: pricing.unitSale,
    effectiveDiscountPct: pricing.discountPct,
    units: pricing.units,
    totalSeconds: pricing.totalSeconds,
    configNote: pricing.configNote,
    salePrice: pricing.unitSale,
    costPrice: pricing.unitCost,
    code: product.code,
    name: product.name,
  };
}

export const CartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const stored =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem(CART_STATE_KEY) ||
        localStorage.getItem(LEGACY_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return validateAndSanitizeCart(parsed);
        }
      }
    } catch {
      // Defensive fallback
    }
    return [];
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [serviceFeeProduct, setServiceFeeProduct] = useState<ServiceFeeSource | null>(null);

  // Sync live backend product prices & service fee metadata on mount
  useEffect(() => {
    let active = true;
    storeApi
      .getProducts()
      .then((res) => {
        if (!active) return;
        if (res.serviceFeeProduct) {
          setServiceFeeProduct(res.serviceFeeProduct as ServiceFeeSource);
        }
        if (!Array.isArray(res.products) || res.products.length === 0) return;
        const byCode = new Map<string, Record<string, unknown>>();
        for (const p of res.products) {
          const code = stripCatalogCodePrefix(p.product_code || p.code || p.sku);
          if (code) byCode.set(code, p);
        }
        setCart((prev) => {
          if (prev.length === 0) return prev;
          const next: CartItem[] = [];
          for (const item of prev) {
            if (isServiceFeeProduct(item.product)) continue;
            const code = stripCatalogCodePrefix(item.product.code);
            const live = byCode.get(code);
            if (!live || isServiceFeeProduct(live as ServiceFeeSource)) continue;
            const liveRule = live.pricingRule || item.product.pricingRule;
            const isPriceReq = Boolean(live.priceNotSet || liveRule === 'price_not_set');
            const parsedCost = parsePositivePrice(live.regular_price ?? live.mrp ?? live.cost);
            const parsedSale = parsePositivePrice(live.sale_price ?? live.base_price ?? live.sale);
            if (isPriceReq || parsedCost === null || parsedSale === null) continue;
            const discPct = live.discountNull
              ? null
              : typeof live.discount_pct === 'number'
                ? round2(live.discount_pct)
                : parsedCost > parsedSale
                  ? round2(((parsedCost - parsedSale) / parsedCost) * 100)
                  : null;
            const catalogRef = findRenewedCatalogProduct(code);
            const liveCardLine = String(live.cardLine || live.short_description || catalogRef?.cardLine || item.product.cardLine || '');
            const liveAbout = String(live.about || live.detailed_description || catalogRef?.bio || item.product.bio || '');
            const liveWhatYouGet =
              Array.isArray(live.whatYouGet) && live.whatYouGet.length > 0
                ? (live.whatYouGet as string[])
                : catalogRef?.whatYouGet || item.product.whatYouGet || [];
            const updatedProd: ProductItem = {
              ...item.product,
              code,
              name: String(live.name || item.product.name),
              cost: parsedCost,
              sale: parsedSale,
              originalPrice: parsedCost,
              salePrice: parsedSale,
              originalPriceINR: parsedCost,
              salePriceINR: parsedSale,
              discountPct: discPct,
              discount_pct: discPct && discPct > 0 ? `${discPct}%` : 'No discount',
              cardLine: liveCardLine,
              bio: liveAbout,
              description: liveAbout,
              whatYouGet: liveWhatYouGet,
              pricingRule: liveRule as ProductItem['pricingRule'],
              priceNotSet: false,
              specialRule:
                live.specialRule !== undefined && live.specialRule !== ''
                  ? String(live.specialRule)
                  : catalogRef?.specialRule,
            };
            next.push(enrichCartItem(updatedProd, item.quantity, item.config));
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(cart);
      localStorage.setItem(STORAGE_KEY, serialized);
      localStorage.setItem(CART_STATE_KEY, serialized);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not save cart to localStorage', e);
    }
  }, [cart]);

  const totalCount = cart.reduce(
    (sum, item) => (isServiceFeeProduct(item.product) ? sum : sum + item.quantity),
    0
  );

  const cartTotals = useMemo(() => {
    return calculateReceiptSummary(cart, { serviceFeeProduct });
  }, [cart, serviceFeeProduct]);

  const subtotal = cartTotals.grossSubtotal;
  const rawSaleSubtotal = cartTotals.netSubtotal;
  const totalSavings = cartTotals.totalDiscount;
  const mandatoryServiceFee = cartTotals.serviceFee;
  const totalSale = Number(cartTotals.finalTotal) || 0;
  const novoCreditsEarned = cartTotals.novoCredits;

  const addToCart = useCallback(
    (product: ProductItem, quantity: number = 1, openDrawer: boolean = false, config?: ProductLineConfig) => {
      const cleanCode = stripCatalogCodePrefix(product.code);
      const catalogRef = findRenewedCatalogProduct(cleanCode);
      const resolvedCost = parsePositivePrice(product.cost ?? product.originalPriceINR) ?? catalogRef?.cost ?? 0;
      const resolvedSale = parsePositivePrice(product.sale ?? product.salePriceINR) ?? catalogRef?.sale ?? 0;
      const resolvedProduct: ProductItem = catalogRef
        ? {
            ...catalogRef,
            ...product,
            code: cleanCode || catalogRef.code,
            cost: resolvedCost,
            sale: resolvedSale,
            originalPrice: resolvedCost,
            salePrice: resolvedSale,
            originalPriceINR: resolvedCost,
            salePriceINR: resolvedSale,
            pricingRule: product.pricingRule || catalogRef.pricingRule,
            priceNotSet: Boolean(product.priceNotSet || catalogRef.priceNotSet),
            specialRule: product.specialRule ?? catalogRef.specialRule,
            cardLine: product.cardLine || catalogRef.cardLine,
            bio: product.bio || catalogRef.bio,
            description: product.description || product.bio || catalogRef.bio,
            whatYouGet:
              Array.isArray(product.whatYouGet) && product.whatYouGet.length > 0
                ? product.whatYouGet
                : catalogRef.whatYouGet,
            storefrontVisible: product.storefrontVisible ?? catalogRef.storefrontVisible,
          }
        : {
            ...product,
            code: cleanCode,
            cost: resolvedCost,
            sale: resolvedSale,
          };

      // Block hidden items, service fee items, Price on request items, and any missing or zero-price items
      if (
        isServiceFeeProduct(resolvedProduct) ||
        !resolvedProduct.storefrontVisible ||
        resolvedProduct.priceNotSet ||
        resolvedProduct.pricingRule === 'price_not_set' ||
        !Number.isFinite(resolvedProduct.cost) ||
        resolvedProduct.cost <= 0 ||
        !Number.isFinite(resolvedProduct.sale) ||
        resolvedProduct.sale <= 0
      ) {
        return;
      }

      const safeQty = Math.min(99, Math.max(1, Math.floor(Number(quantity) || 1)));

      setCart((prev) => {
        const existingIndex = prev.findIndex((i) => stripCatalogCodePrefix(i.product.code) === resolvedProduct.code);
        if (existingIndex > -1) {
          const next = [...prev];
          const existing = next[existingIndex];
          const newQty = Math.min(99, existing.quantity + safeQty);
          const nextConfig = config ?? existing.config;
          next[existingIndex] = enrichCartItem(resolvedProduct, newQty, nextConfig);
          return next;
        }
        return [...prev, enrichCartItem(resolvedProduct, safeQty, config)];
      });

      if (openDrawer) {
        setIsCartOpen(true);
      }
    },
    []
  );

  const addToCartSilently = useCallback(
    (product: ProductItem, quantity: number = 1, config?: ProductLineConfig) => {
      addToCart(product, quantity, false, config);
    },
    [addToCart]
  );

  const removeFromCart = useCallback((code: string) => {
    const clean = stripCatalogCodePrefix(code);
    setCart((prev) => prev.filter((i) => stripCatalogCodePrefix(i.product.code) !== clean));
  }, []);

  const updateQuantity = useCallback((code: string, quantity: number) => {
    const clean = stripCatalogCodePrefix(code);
    const numQty = Math.floor(Number(quantity) || 0);
    if (numQty <= 0) {
      setCart((prev) => prev.filter((i) => stripCatalogCodePrefix(i.product.code) !== clean));
      return;
    }
    const boundedQty = Math.min(99, numQty);
    setCart((prev) =>
      prev.map((item) =>
        stripCatalogCodePrefix(item.product.code) === clean
          ? enrichCartItem(item.product, boundedQty, item.config)
          : item
      )
    );
  }, []);

  const updateItemConfig = useCallback((code: string, config: ProductLineConfig) => {
    const clean = stripCatalogCodePrefix(code);
    setCart((prev) =>
      prev.map((item) =>
        stripCatalogCodePrefix(item.product.code) === clean
          ? enrichCartItem(item.product, item.quantity, config)
          : item
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const clearCartSilently = useCallback(() => {
    setCart([]);
  }, []);

  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);
  const toggleCart = useCallback(() => setIsCartOpen((prev) => !prev), []);

  return (
    <CartContext.Provider
      value={{
        cart,
        totalCount,
        subtotal,
        rawSaleSubtotal,
        totalSale,
        totalSavings,
        novoCreditsEarned,
        mandatoryServiceFee,
        serviceFeeProduct,
        cartTotals,
        isCartOpen,
        addToCart,
        addToCartSilently,
        removeFromCart,
        updateQuantity,
        updateItemConfig,
        clearCart,
        clearCartSilently,
        openCart,
        closeCart,
        toggleCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
