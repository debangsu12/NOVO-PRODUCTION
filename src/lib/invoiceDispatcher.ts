/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Silent Invoice Dispatcher System
 * Target Admin Email: timesgaming58@gmail.com
 */

import { CartItem, CartCalculationResult } from '../types/product';
import {
  calculateProductLinePricing,
  calculateReceiptSummary,
  formatNoCommaRupees,
  formatSignedRoundOff,
  ServiceFeeSource,
  stripCatalogCodePrefix,
  validateAndSanitizeCart,
} from '../data/productsData';
import {
  escapeHtml,
  sanitizeText,
  validateEmail,
  validatePhone,
} from './security';
import { sendBookingAlert } from './emailService';

export const ADMIN_NOTIFICATION_EMAIL =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ADMIN_NOTIFICATION_EMAIL
    ? import.meta.env.VITE_ADMIN_NOTIFICATION_EMAIL
    : 'timesgaming58@gmail.com';

export interface CustomerDetails {
  fullName: string;
  name?: string;
  phone: string;
  phoneNumber?: string;
  email: string;
  address?: string;
  deliveryAddress?: string;
  notes?: string;
}

export interface InquirySubmissionResult {
  success: boolean;
  message: string;
  inquiryId: string;
  htmlInvoice: string;
  recipient: string;
  timestamp: string;
}

export function generateHtmlInvoice(
  customer: CustomerDetails,
  cartItems: CartItem[],
  totals: CartCalculationResult,
  inquiryId: string,
  dateStr: string,
  delivery?: { label: string; charge: number },
  meta?: {
    customerCode?: string | null;
    serviceChargeNotice?: string;
    subscriptions?: Array<{ subscriptionCode: string; tokenNumber: string; planName: string; periodDays?: number }>;
  }
): string {
  const customerName = escapeHtml(sanitizeText(customer.fullName || customer.name || 'Valued Client', 100));
  const customerPhone = escapeHtml(sanitizeText(customer.phone || customer.phoneNumber || 'Not provided', 25));
  const customerEmail = escapeHtml(sanitizeText(customer.email || 'Not provided', 100));
  const customerAddress = escapeHtml(sanitizeText(customer.deliveryAddress || customer.address || 'Standard Digital Delivery / General', 300));
  const customerNotes = customer.notes ? escapeHtml(sanitizeText(customer.notes, 1000)) : '';
  const safeInquiryId = escapeHtml(sanitizeText(inquiryId, 64));
  const safeDateStr = escapeHtml(sanitizeText(dateStr, 64));
  const safeCustomerCode = escapeHtml(sanitizeText(meta?.customerCode || '000000000', 40));
  const safeServiceChargeNotice = meta?.serviceChargeNotice
    ? escapeHtml(sanitizeText(meta.serviceChargeNotice, 300))
    : '';
  const safeSubscriptions = Array.isArray(meta?.subscriptions) ? meta!.subscriptions! : [];

  const rows = cartItems
    .map((item, index) => {
      const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
      const safeItemName = escapeHtml(item.product?.name || item.name || 'Production Item');
      const safeItemCode = escapeHtml(stripCatalogCodePrefix(item.product?.code || item.code) || 'NOVO');
      const safeCategory = escapeHtml(item.product?.category || 'Services');
      const safeConfigNote = pricing.configNote ? escapeHtml(pricing.configNote) : '';
      const hasDiscount = typeof pricing.discountPct === 'number' && pricing.discountPct > 0;

      return `
      <tr style="border-bottom: 1px solid #27272a;">
        <td style="padding: 10px 12px; color: #a1a1aa; font-family: monospace; font-size: 12px;">#${index + 1}</td>
        <td style="padding: 10px 12px;">
          <div style="font-weight: 600; color: #ffffff; font-size: 13px;">${safeItemName}</div>
          <div style="font-family: monospace; font-size: 11px; color: #36D1DC;">Code: ${safeItemCode} | ${safeCategory}</div>
          ${safeConfigNote ? `<div style="font-size: 11px; color: #fbbf24; margin-top: 2px;">${safeConfigNote}</div>` : ''}
        </td>
        <td style="padding: 10px 12px; text-align: center; color: #f4f4f5; font-weight: 600; font-size: 13px;">${item.quantity}</td>
        <td style="padding: 10px 12px; text-align: right; color: #e4e4e7; font-family: monospace; font-size: 12px;">
          <div>Rs ${pricing.unitSale.toFixed(2)}</div>
          ${hasDiscount ? `<div style="font-size: 10px; color: #a1a1aa; text-decoration: line-through;">Rs ${pricing.unitCost.toFixed(2)}</div>` : ''}
          ${hasDiscount ? `<div style="font-size: 10px; color: #34d399;">${pricing.discountPct}% OFF</div>` : ''}
        </td>
        <td style="padding: 10px 12px; text-align: right; color: #ffffff; font-family: monospace; font-weight: 700; font-size: 13px;">Rs ${pricing.lineSale.toFixed(2)}</td>
      </tr>
    `;
    })
    .join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Novo Productions Invoice Inquiry - ${safeInquiryId}</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #090D14; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f4f4f5;">
  <div style="max-width: 680px; margin: 0 auto; background: #121824; border: 1px solid #223042; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <div style="padding: 24px; background: linear-gradient(135deg, #1A2E30 0%, #112028 100%); border-bottom: 2px solid #2A8080;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td>
            <div style="font-size: 20px; font-weight: 800; color: #36D1DC; letter-spacing: 0.5px;">NOVO PRODUCTIONS</div>
            <div style="font-size: 11px; color: #94A7B0; margin-top: 2px;">Media &amp; Post-Production Studio</div>
            <div style="font-size: 11px; color: #94A7B0;">Founder: Debangsu Chakraborty | Telco Colony, Jamshedpur</div>
          </td>
          <td style="text-align: right;">
            <div style="display: inline-block; padding: 4px 10px; background: #d97706; color: #ffffff; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase;">Payment Pending</div>
            <div style="font-size: 12px; font-family: monospace; color: #e4e4e7; margin-top: 6px; font-weight: 700;">${safeInquiryId}</div>
            <div style="font-size: 11px; color: #a1a1aa;">${safeDateStr}</div>
          </td>
        </tr>
      </table>
    </div>

    <div style="padding: 20px 24px; background: #151d2a; border-bottom: 1px solid #223042;">
      <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #36D1DC; font-weight: 700; margin-bottom: 10px;">Customer Details</div>
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa; width: 160px;">Client Name:</td>
          <td style="padding: 4px 0; color: #ffffff; font-weight: 600;">${customerName}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Customer Code:</td>
          <td style="padding: 4px 0; color: #36D1DC; font-family: monospace; font-weight: 700;">${safeCustomerCode}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Phone / WhatsApp:</td>
          <td style="padding: 4px 0; color: #ffffff; font-family: monospace;">${customerPhone}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Email Address:</td>
          <td style="padding: 4px 0; color: #36D1DC;">${customerEmail}</td>
        </tr>
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Delivery / Address:</td>
          <td style="padding: 4px 0; color: #e4e4e7;">${customerAddress}</td>
        </tr>
        ${safeSubscriptions
          .map(
            (s) => `
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Subscription / Token:</td>
          <td style="padding: 4px 0; color: #fbbf24; font-family: monospace; font-weight: 700;">${escapeHtml(s.subscriptionCode)} · Token #${escapeHtml(s.tokenNumber)} (${escapeHtml(s.planName)})</td>
        </tr>`
          )
          .join('')}
        ${
          customerNotes
            ? `
        <tr>
          <td style="padding: 4px 0; color: #a1a1aa;">Project Brief / Notes:</td>
          <td style="padding: 4px 0; color: #facc15;">${customerNotes}</td>
        </tr>`
            : ''
        }
      </table>
    </div>

    <div style="padding: 20px 24px;">
      <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #a1a1aa; font-weight: 700; margin-bottom: 12px;">Order Summary &amp; Line Items</div>
      <table style="width: 100%; border-collapse: collapse; text-align: left;">
        <thead>
          <tr style="border-bottom: 2px solid #27272a; font-size: 11px; text-transform: uppercase; color: #a1a1aa;">
            <th style="padding: 8px 12px; width: 30px;">#</th>
            <th style="padding: 8px 12px;">Item &amp; Code</th>
            <th style="padding: 8px 12px; text-align: center; width: 50px;">Qty</th>
            <th style="padding: 8px 12px; text-align: right; width: 110px;">Unit Price</th>
            <th style="padding: 8px 12px; text-align: right; width: 100px;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>

      <div style="margin-top: 20px; padding-top: 16px; border-top: 2px solid #27272a;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
          <tr>
            <td style="padding: 5px 0; color: #a1a1aa;">Original Items Subtotal (Non-Discounted):</td>
            <td style="padding: 5px 0; text-align: right; font-family: monospace; color: #ffffff; font-weight: 700;">${formatNoCommaRupees(totals.grossSubtotal)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #34d399; font-weight: 700;">Catalog Discount Savings:</td>
            <td style="padding: 5px 0; text-align: right; font-family: monospace; color: #34d399; font-weight: 700;">-${formatNoCommaRupees(totals.totalDiscount)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #a1a1aa; border-top: 1px solid #27272a; padding-top: 8px;">Transaction Amount (After Discount):</td>
            <td style="padding: 5px 0; text-align: right; font-family: monospace; color: #e4e4e7; border-top: 1px solid #27272a; padding-top: 8px;">${formatNoCommaRupees(totals.netSubtotal)}</td>
          </tr>
          <tr>
            <td style="padding: 5px 0; color: #a1a1aa;">
              Service Charge
              ${safeServiceChargeNotice ? `<div style="font-size: 11px; color: #71717a; margin-top: 2px;">${safeServiceChargeNotice}</div>` : ''}
            </td>
            <td style="padding: 5px 0; text-align: right; font-family: monospace; color: #e4e4e7; vertical-align: top;">+${formatNoCommaRupees(totals.serviceFee)}</td>
          </tr>
          ${
            delivery
              ? `
          <tr>
            <td style="padding: 5px 0; color: #a1a1aa;">Delivery (${escapeHtml(delivery.label)}):</td>
            <td style="padding: 5px 0; text-align: right; font-family: monospace; color: ${delivery.charge === 0 ? '#34d399' : '#e4e4e7'};">${delivery.charge === 0 ? 'FREE' : `+${formatNoCommaRupees(delivery.charge)}`}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding: 5px 0 8px 0; color: #a1a1aa;">Round-Off Amount:</td>
            <td style="padding: 5px 0 8px 0; text-align: right; font-family: monospace; color: #e4e4e7;">${formatSignedRoundOff(totals.roundOff)}</td>
          </tr>
          <tr style="border-top: 2px solid #36D1DC;">
            <td style="padding: 12px 0 6px 0; color: #ffffff; font-size: 15px; font-weight: 800;">Final Total Payable:</td>
            <td style="padding: 12px 0 6px 0; text-align: right; font-family: monospace; color: #ff5a1f; font-size: 18px; font-weight: 900;">${formatNoCommaRupees(totals.finalTotal)}</td>
          </tr>
        </table>
      </div>
    </div>

    <div style="padding: 16px 24px; background: #0c121d; border-top: 1px solid #223042; font-size: 11px; color: #71717a; text-align: center;">
      <div>Novo Productions Order Summary • Telco Colony, Jamshedpur</div>
    </div>
  </div>
</body>
</html>
  `.trim();
}

export async function submitCustomerInquiry(
  customerDetails: CustomerDetails,
  cartItems: CartItem[],
  _clientTotals?: CartCalculationResult,
  serviceFeeProduct?: ServiceFeeSource | null
): Promise<InquirySubmissionResult> {
  const timestamp = new Date().toISOString();
  const dateFormatted = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const sanitizedName = sanitizeText(customerDetails.fullName || customerDetails.name || 'Valued Client', 100);
  const rawEmail = customerDetails.email ? customerDetails.email.trim() : '';
  const sanitizedEmail = validateEmail(rawEmail) ? rawEmail : 'client@novoproduction.studio';
  const rawPhone = customerDetails.phone || customerDetails.phoneNumber || '';
  const sanitizedPhone = validatePhone(rawPhone) ? sanitizeText(rawPhone, 25) : 'Not provided';
  const sanitizedAddress = sanitizeText(customerDetails.deliveryAddress || customerDetails.address || 'N/A', 300);
  const sanitizedNotes = customerDetails.notes ? sanitizeText(customerDetails.notes, 1000) : '';

  const validatedCartItems = validateAndSanitizeCart(cartItems);
  const authoritativeTotals = calculateReceiptSummary(validatedCartItems, { serviceFeeProduct });

  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const inquiryId = `NV-INQ-${Date.now().toString().slice(-6)}-${randomSuffix}`;

  const htmlInvoice = generateHtmlInvoice(
    {
      fullName: sanitizedName,
      phone: sanitizedPhone,
      email: sanitizedEmail,
      deliveryAddress: sanitizedAddress,
      notes: sanitizedNotes,
    },
    validatedCartItems,
    authoritativeTotals,
    inquiryId,
    dateFormatted
  );

  const itemDetails = validatedCartItems
    .map((item) => {
      const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
      const code = stripCatalogCodePrefix(item.code || item.product?.code) || 'NOVO';
      const name = item.name || item.product?.name || 'Production Item';
      const note = pricing.configNote ? ` [${pricing.configNote}]` : '';
      return `${code} | ${name}${note} x${item.quantity} = Rs ${pricing.lineSale.toFixed(2)}`;
    })
    .join('\n');

  const payload = {
    to: ADMIN_NOTIFICATION_EMAIL,
    to_email: ADMIN_NOTIFICATION_EMAIL,
    adminEmail: ADMIN_NOTIFICATION_EMAIL,
    subject: `New Order Inquiry from ${sanitizedName} - ${inquiryId} (Rs ${authoritativeTotals.finalTotal.toFixed(2)})`,
    inquiryId,
    timestamp,
    customerDetails: {
      fullName: sanitizedName,
      customer_name: sanitizedName,
      phone: sanitizedPhone,
      customer_phone: sanitizedPhone,
      email: sanitizedEmail,
      customer_email: sanitizedEmail,
      address: sanitizedAddress,
      customer_address: sanitizedAddress,
      notes: sanitizedNotes,
    },
    order_items: itemDetails,
    items: validatedCartItems.map((item) => {
      const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
      return {
        name: item.name || item.product?.name || 'Production Item',
        code: stripCatalogCodePrefix(item.code || item.product?.code) || 'NOVO',
        quantity: item.quantity,
        costPrice: pricing.unitCost.toFixed(2),
        salePrice: pricing.unitSale.toFixed(2),
        total: pricing.lineSale.toFixed(2),
        configNote: pricing.configNote || '',
      };
    }),
    totals: authoritativeTotals,
    gross_subtotal: authoritativeTotals.grossSubtotal,
    catalog_discount: authoritativeTotals.totalDiscount,
    subtotal: authoritativeTotals.netSubtotal,
    service_fee: authoritativeTotals.serviceFee,
    service_fee_code: authoritativeTotals.serviceFeeCode,
    round_off: authoritativeTotals.roundOff,
    final_total: authoritativeTotals.finalTotal,
    htmlInvoice,
  };

  // Personal inquiry details are never persisted to localStorage

  try {
    sendBookingAlert({
      bookingId: inquiryId,
      customerName: sanitizedName,
      customerEmail: sanitizedEmail,
      customerPhone: sanitizedPhone,
      customerAddress: sanitizedAddress,
      serviceItemsSummary: itemDetails,
      grossSubtotal: authoritativeTotals.grossSubtotal,
      discountSavings: authoritativeTotals.totalDiscount,
      netSubtotal: authoritativeTotals.netSubtotal,
      serviceFee: authoritativeTotals.serviceFee,
      serviceFeeCode: authoritativeTotals.serviceFeeCode,
      roundOff: authoritativeTotals.roundOff,
      finalTotal: authoritativeTotals.finalTotal,
      notes: sanitizedNotes,
    }).catch((emailErr) => {
      console.warn('Real-time booking alert notice:', emailErr);
    });
  } catch {
    // Non-blocking failover
  }

  try {
    const web3FormData = {
      to_email: ADMIN_NOTIFICATION_EMAIL,
      from_name: 'Novo Productions Store',
      subject: `New Order Inquiry from ${sanitizedName} (${formatNoCommaRupees(authoritativeTotals.finalTotal)})`,
      Customer_Name: sanitizedName,
      Customer_Phone: sanitizedPhone,
      Customer_Email: sanitizedEmail,
      Customer_Address: sanitizedAddress,
      Order_Items: itemDetails,
      Original_Items_Subtotal: formatNoCommaRupees(authoritativeTotals.grossSubtotal),
      Catalog_Discount_Savings: `-${formatNoCommaRupees(authoritativeTotals.totalDiscount)}`,
      Subtotal_After_Discount: formatNoCommaRupees(authoritativeTotals.netSubtotal),
      Mandatory_Service_Fee: `+${formatNoCommaRupees(authoritativeTotals.serviceFee)} (${authoritativeTotals.serviceFeeCode})`,
      Round_Off_Amount: formatSignedRoundOff(authoritativeTotals.roundOff),
      Final_Total_Payable: formatNoCommaRupees(authoritativeTotals.finalTotal),
    };

    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(web3FormData),
    }).catch(() => {});
  } catch {
    // Silent failover
  }

  try {
    fetch('/api/send-invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // Silent failover
  }

  return {
    success: true,
    message: 'Order Inquiry Placed Successfully! We will contact you shortly.',
    inquiryId,
    htmlInvoice,
    recipient: ADMIN_NOTIFICATION_EMAIL,
    timestamp,
  };
}

export const handleConfirmInquiry = submitCustomerInquiry;

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).calculateReceiptSummary = calculateReceiptSummary;
  (window as unknown as Record<string, unknown>).submitCustomerInquiry = submitCustomerInquiry;
  (window as unknown as Record<string, unknown>).handleConfirmInquiry = handleConfirmInquiry;
  (window as unknown as Record<string, unknown>).ADMIN_NOTIFICATION_EMAIL = ADMIN_NOTIFICATION_EMAIL;
}
