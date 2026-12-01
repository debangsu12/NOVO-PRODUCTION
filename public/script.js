/**
 * Novo Production | E-Commerce Validation Engine & Silent Dispatcher
 * Script: public/script.js
 */

const VALID_PRICING = Object.freeze({
  'SV9CPOH1': Object.freeze({ code: 'SV9CPOH1', name: 'SERVICE--PHOTO EDITING', cost: 50, sale: 40, category: 'Service / Photo' }),
  'SV8CV1E2': Object.freeze({ code: 'SV8CV1E2', name: 'SERVICE--TECHNICAL VIDEO EDITING', cost: 120, sale: 96, category: 'Service / Video' }),
  'SV7CV2E3': Object.freeze({ code: 'SV7CV2E3', name: 'SERVICE--BHAKTI & RELIGION VIDEO EDITING', cost: 90, sale: 72, category: 'Service / Video' }),
  'SV6CV3E4': Object.freeze({ code: 'SV6CV3E4', name: 'SERVICE--VLOGING VIDEO EDITING', cost: 60, sale: 48, category: 'Service / Video' }),
  'SV5CV4E5': Object.freeze({ code: 'SV5CV4E5', name: 'SERVICE--GAMING VIDEO EDITING', cost: 250, sale: 200, category: 'Service / Video' }),
  'SV4CV5E6': Object.freeze({ code: 'SV4CV5E6', name: 'SERVICE--WEDDING VIDEO EDITING', cost: 40, sale: 32, category: 'Service / Video' }),
  'SV3CV6E7': Object.freeze({ code: 'SV3CV6E7', name: 'SERVICE--THEME VIDEO EDITING', cost: 80, sale: 64, category: 'Service / Video' }),
  'SV2CP7V8': Object.freeze({ code: 'SV2CP7V8', name: 'SERVICE--PHOTO TO VIDEO EDITING', cost: 40, sale: 32, category: 'Service / Hybrid' }),
  'SV1CG8D0': Object.freeze({ code: 'SV1CG8D0', name: 'SERVICE--GRAPHIC DESIGNING', cost: 190, sale: 152, category: 'Service / Design' }),
  'SV1CT3G5': Object.freeze({ code: 'SV1CT3G5', name: 'SERVICE--THUMBNAIL GENERATION', cost: 120, sale: 96, category: 'Service / Design' }),
  'SV2CC4S6': Object.freeze({ code: 'SV2CC4S6', name: 'SERVICE--CONTENT SUGGESTION', cost: 90, sale: 72, category: 'Service / Consulting' }),
  'SV3CM5E7': Object.freeze({ code: 'SV3CM5E7', name: 'SERVICE--MEDIA ENCODING', cost: 20, sale: 16, category: 'Service / Tech' }),
  'SV4CA6U8': Object.freeze({ code: 'SV4CA6U8', name: 'SERVICE--SFX UPGRADING', cost: 13, sale: 10.4, category: 'Service / Audio' }),
  'SV5CA7U9': Object.freeze({ code: 'SV5CA7U9', name: 'SERVICE--BMG UPGRADING', cost: 12, sale: 9.6, category: 'Service / Audio' }),
  'SV6CABU1': Object.freeze({ code: 'SV6CABU1', name: 'SERVICE--SFX EDITING', cost: 20, sale: 16, category: 'Service / Audio' }),
  'SV7CABU2': Object.freeze({ code: 'SV7CABU2', name: 'SERVICE--BMG EDITING', cost: 180, sale: 144, category: 'Service / Audio' }),
  'SV8C32D3': Object.freeze({ code: 'SV8C32D3', name: 'SERVICE--3D MODELING', cost: 450, sale: 360, category: 'Service / 3D' }),
  'SV0C31D4': Object.freeze({ code: 'SV0C31D4', name: 'SERVICE--3D ANIMATION', cost: 130, sale: 104, category: 'Service / 3D' }),
  'SV1C30D5': Object.freeze({ code: 'SV1C30D5', name: 'SERVICE--3D RENDERING', cost: 25, sale: 20, category: 'Service / 3D' }),
  'SV1CB1D9': Object.freeze({ code: 'SV1CB1D9', name: 'SERVICE--BOOK DESIGNING', cost: 310, sale: 248, category: 'Service / Publishing' }),
  'SV3CH1T7': Object.freeze({ code: 'SV3CH1T7', name: 'SERVICE--HUGE TEXT HANDLING', cost: 6, sale: 4.8, category: 'Service / Editorial' }),
  'SV5CP2T6': Object.freeze({ code: 'SV5CP2T6', name: 'SERVICE--A4 SIZE PRINTING', cost: 12, sale: 9.6, category: 'Service / Print' }),
  'SV7CP3H5': Object.freeze({ code: 'SV7CP3H5', name: 'SERVICE--BUSINESS CARD DESIGNING', cost: 30, sale: 24, category: 'Service / Design' }),

  'OF9FPSP4': Object.freeze({ code: 'OF9FPSP4', name: 'PACKS & OFFERS-- FULL POST PRODUCTION SUITE (VFX/SFX/VE)', cost: 2999, sale: 1499.5, category: 'Special Offer' }),
  'OF2FE0L3': Object.freeze({ code: 'OF2FE0L3', name: 'PACKS & OFFERS-- THE EDITORIAL & LAYOUT BUNDLE (IE/HTH/BD)', cost: 4999, sale: 2499.5, category: 'Special Offer' }),
  'OF4FM3V2': Object.freeze({ code: 'OF4FM3V2', name: 'PACKS & OFFERS-- THE HOOK & VISUAL PACK (TG/CS/GD)', cost: 599, sale: 299.5, category: 'Special Offer' }),
  'OF6FM9C1': Object.freeze({ code: 'OF6FM9C1', name: 'PACKS & OFFERS-- THE MULTI-GENRE PRODUCTION PACK', cost: 6999, sale: 3499.5, category: 'Special Offer' }),
  'OF8FM5G0': Object.freeze({ code: 'OF8FM5G0', name: 'PACKS & OFFERS-- NOVO PRODUCTION MULTI-GENRE INFINITE SUITE', cost: 75999, sale: 37999.5, category: 'Special Offer' }),

  'SF9TP6P3': Object.freeze({ code: 'SF9TP6P3', name: 'SOFTWARE-- ADOBE PREMIER PRO', cost: 450, sale: 450, category: 'Software' }),
  'SF9TA6E4': Object.freeze({ code: 'SF9TA6E4', name: 'SOFTWARE-- ADOBE AFTER EFFECT', cost: 470, sale: 470, category: 'Software' }),
  'SF0TA6I5': Object.freeze({ code: 'SF0TA6I5', name: 'SOFTWARE-- ADOBE ILLUSTRATOR', cost: 250, sale: 250, category: 'Software' }),
  'SF9TI6D6': Object.freeze({ code: 'SF9TI6D6', name: 'SOFTWARE-- ADOBE INDESIGN', cost: 230, sale: 230, category: 'Software' }),
  'SF8TI5C6': Object.freeze({ code: 'SF8TI5C6', name: 'SOFTWARE-- ADOBE INCOPY', cost: 230, sale: 230, category: 'Software' }),
  'SF0TA5U7': Object.freeze({ code: 'SF0TA5U7', name: 'SOFTWARE-- ADOBE AUDITION', cost: 170, sale: 170, category: 'Software' }),
  'SF8TL5R8': Object.freeze({ code: 'SF8TL5R8', name: 'SOFTWARE-- ADOBE LIGHTROOM', cost: 190, sale: 190, category: 'Software' }),
  'SF8TPSH9': Object.freeze({ code: 'SF8TPSH9', name: 'SOFTWARE-- ADOBE PHOTOSHOP', cost: 140, sale: 140, category: 'Software' }),
  'SF0TM6E1': Object.freeze({ code: 'SF0TM6E1', name: 'SOFTWARE-- ADOBE MEDIA ENCODER', cost: 90, sale: 90, category: 'Software' }),

  'SP8KE6P2': Object.freeze({ code: 'SP8KE6P2', name: 'S&P--EDITING & PRODUCTION', cost: 1800, sale: 900, category: 'S&P' }),
  'SP8KG6P3': Object.freeze({ code: 'SP8KG6P3', name: 'S&P--GRAPHIC & PHOTO EDITING', cost: 810, sale: 405, category: 'S&P' }),
  'SP8KP6E4': Object.freeze({ code: 'SP8KP6E4', name: 'S&P--PHOTO EDITING', cost: 390, sale: 195, category: 'S&P' }),
  'SP8KV6E5': Object.freeze({ code: 'SP8KV6E5', name: 'S&P--VIDEO EDITING', cost: 920, sale: 460, category: 'S&P' }),
  'SP8KP6G6': Object.freeze({ code: 'SP8KP6G6', name: 'S&P--PUBLISHING & GRAPHICS DESIGN', cost: 760, sale: 380, category: 'S&P' }),
  'SP8KC6P7': Object.freeze({ code: 'SP8KC6P7', name: 'S&P--COMPLETE PUBLISHING STUDIO', cost: 1600, sale: 800, category: 'S&P' }),
  'SP8KM6G8': Object.freeze({ code: 'SP8KM6G8', name: 'S&P--MULTIMEDIA GENRE PACK', cost: 3000, sale: 1500, category: 'S&P' }),

  'SV0CF6E2': Object.freeze({ code: 'SV0CF6E2', name: 'MANDATORY SERVICE CHARGE', cost: 60, sale: 58.80, category: 'Service Fee' })
});

const MANDATORY_SERVICE_CODE = 'SV0CF6E2';
const MANDATORY_SERVICE_FEE = 58.80;
const ADMIN_PRIMARY_EMAIL = 'novoproduction.support@gmail.com';
const ADMIN_BACKUP_EMAIL = 'timesgaming58@gmail.com';
const EMAILJS_SERVICE_ID = 'service_zv4wzsj';
const EMAILJS_PUBLIC_KEY = 'J_F8xsyhxT0pIQ9wF';

function stripHtml(input) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[<>]/g, '');
}

function escapeHtml(input) {
  if (typeof input !== 'string') return '';
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return input.replace(/[&<>"']/g, (m) => map[m]);
}

function sanitizeField(value, maxLength) {
  if (value === null || value === undefined) return '';
  const clean = stripHtml(String(value)).trim();
  return maxLength ? clean.slice(0, maxLength) : clean;
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,16}$/;

function validateEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const clean = email.trim();
  return clean.length >= 5 && clean.length <= 100 && EMAIL_REGEX.test(clean);
}

function validatePhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const clean = phone.trim();
  const digitsOnly = clean.replace(/\D/g, '');
  return digitsOnly.length >= 7 && digitsOnly.length <= 16 && PHONE_REGEX.test(clean);
}

function validateOrderPricing(rawCartItems) {
  if (!Array.isArray(rawCartItems) || rawCartItems.length === 0) {
    throw new Error('Order verification failed: Cart is empty or invalid.');
  }

  const verifiedItems = [];
  for (const raw of rawCartItems) {
    if (!raw || typeof raw !== 'object') continue;
    const rawCode = String(raw.code || (raw.product && raw.product.code) || '').trim().toUpperCase();
    const reference = VALID_PRICING[rawCode];
    if (!reference) continue;

    const rawQty = Number(raw.quantity);
    const safeQty = Number.isInteger(rawQty) && rawQty >= 1 ? Math.min(rawQty, 99) : 1;

    verifiedItems.push({
      code: reference.code,
      name: reference.name,
      category: reference.category,
      costPrice: reference.cost,
      salePrice: reference.sale,
      quantity: safeQty,
      itemGrossCost: reference.cost * safeQty,
      itemNetSale: reference.sale * safeQty,
      itemDiscount: Math.max(0, (reference.cost - reference.sale) * safeQty)
    });
  }

  if (verifiedItems.length === 0) {
    throw new Error('Order verification failed: No valid catalog products detected in order.');
  }

  const grossSubtotal = verifiedItems.reduce((acc, item) => acc + item.itemGrossCost, 0);
  const totalDiscount = verifiedItems.reduce((acc, item) => acc + item.itemDiscount, 0);
  const netSubtotal = Math.max(0, grossSubtotal - totalDiscount);
  const rawTotal = netSubtotal + MANDATORY_SERVICE_FEE;
  const finalTotal = Math.round(rawTotal);
  const roundOffNum = Number((finalTotal - rawTotal).toFixed(2));
  const roundOffFormatted = roundOffNum >= 0 ? `+${roundOffNum.toFixed(2)}` : roundOffNum.toFixed(2);

  return {
    verifiedItems,
    financials: {
      grossSubtotal: grossSubtotal.toFixed(2),
      totalDiscount: totalDiscount.toFixed(2),
      netSubtotal: netSubtotal.toFixed(2),
      serviceFee: MANDATORY_SERVICE_FEE.toFixed(2),
      serviceCode: MANDATORY_SERVICE_CODE,
      roundOff: roundOffFormatted,
      finalTotal: finalTotal.toFixed(2),
      finalTotalInteger: finalTotal
    },
    isValid: true
  };
}

async function handleConfirmInquiry(rawCustomerInput, rawCart) {
  const input = rawCustomerInput || {};
  const clientName = sanitizeField(input.name || input.fullName || '', 100);
  const clientPhone = sanitizeField(input.phone || input.phoneNumber || '', 20);
  const clientEmail = sanitizeField(input.email || '', 100).toLowerCase();
  const clientAddress = sanitizeField(input.address || input.deliveryAddress || '', 300);
  const clientNotes = sanitizeField(input.notes || input.projectNotes || '', 1000);

  if (!clientName || clientName.length < 2) {
    return { success: false, error: 'VALIDATION_ERROR', message: 'Please enter a valid Client Name.' };
  }
  if (!validatePhone(clientPhone)) {
    return { success: false, error: 'VALIDATION_ERROR', message: 'Please enter a valid Phone/WhatsApp number.' };
  }
  if (!validateEmail(clientEmail)) {
    return { success: false, error: 'VALIDATION_ERROR', message: 'Please enter a valid email address.' };
  }

  let verification;
  try {
    verification = validateOrderPricing(rawCart);
  } catch (err) {
    return { success: false, error: 'CART_VERIFICATION_ERROR', message: err.message };
  }

  const { verifiedItems, financials } = verification;
  const inquiryId = `NV-INQ-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const plainTextSummary = `
NOVO PRODUCTION - ORDER INQUIRY [${inquiryId}]
Date: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}

CLIENT DETAILS:
- Name: ${clientName}
- Phone: ${clientPhone}
- Email: ${clientEmail}
${clientAddress ? `- Address: ${clientAddress}\n` : ''}${clientNotes ? `- Notes: ${clientNotes}\n` : ''}
VERIFIED ORDER ITEMS:
${verifiedItems.map((i, idx) => `${idx + 1}. [${i.code}] ${i.name} x${i.quantity} = ₹${i.itemNetSale.toFixed(2)} (Saved ₹${i.itemDiscount.toFixed(2)})`).join('\n')}
- [SV0CF6E2] Mandatory Service Fee: +₹${financials.serviceFee}

RECEIPT SUMMARY:
- Gross Subtotal: ₹${financials.grossSubtotal}
- Catalog Savings: -₹${financials.totalDiscount}
- Net Subtotal: ₹${financials.netSubtotal}
- Service Fee: +₹${financials.serviceFee}
- Round-off: ₹${financials.roundOff}
- FINAL TOTAL PAYABLE: ₹${financials.finalTotal}
  `.trim();

  let dispatchSuccess = false;
  if (typeof window !== 'undefined' && window.emailjs && typeof window.emailjs.send === 'function') {
    try {
      await window.emailjs.send(
        EMAILJS_SERVICE_ID,
        'template_order_inquiry',
        {
          to_email: ADMIN_PRIMARY_EMAIL,
          backup_email: ADMIN_BACKUP_EMAIL,
          inquiry_id: inquiryId,
          client_name: clientName,
          client_phone: clientPhone,
          client_email: clientEmail,
          client_address: clientAddress,
          client_notes: clientNotes,
          order_summary: plainTextSummary,
          final_total: `₹${financials.finalTotal}`
        },
        EMAILJS_PUBLIC_KEY
      );
      dispatchSuccess = true;
    } catch {}
  }

  return {
    success: true,
    inquiryId: inquiryId,
    client: { name: clientName, phone: clientPhone, email: clientEmail, address: clientAddress },
    verifiedOrder: { items: verifiedItems, financials: financials },
    plainTextSummary: plainTextSummary,
    dispatchedTo: [ADMIN_PRIMARY_EMAIL, ADMIN_BACKUP_EMAIL],
    dispatchSuccess: dispatchSuccess,
    message: 'Order inquiry verified and submitted successfully.'
  };
}

if (typeof window !== 'undefined') {
  window.VALID_PRICING = VALID_PRICING;
  window.validateOrderPricing = validateOrderPricing;
  window.handleConfirmInquiry = handleConfirmInquiry;
  window.MANDATORY_SERVICE_CODE = MANDATORY_SERVICE_CODE;
  window.MANDATORY_SERVICE_FEE = MANDATORY_SERVICE_FEE;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    VALID_PRICING,
    validateOrderPricing,
    handleConfirmInquiry,
    stripHtml,
    escapeHtml,
    validateEmail,
    validatePhone,
    MANDATORY_SERVICE_CODE,
    MANDATORY_SERVICE_FEE
  };
}

export {
  VALID_PRICING,
  validateOrderPricing,
  handleConfirmInquiry,
  stripHtml,
  escapeHtml,
  validateEmail,
  validatePhone,
  MANDATORY_SERVICE_CODE,
  MANDATORY_SERVICE_FEE
};

export default {
  VALID_PRICING,
  validateOrderPricing,
  handleConfirmInquiry,
  stripHtml,
  escapeHtml,
  validateEmail,
  validatePhone,
  MANDATORY_SERVICE_CODE,
  MANDATORY_SERVICE_FEE
};
