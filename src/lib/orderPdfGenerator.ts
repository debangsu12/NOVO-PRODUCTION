import { jsPDF } from 'jspdf';
import { OrderTrackingRecord } from '../data/orderTrackingData';
import { ALL_RENEWED_PRODUCTS, round2 } from '../data/productsData';

export interface OrderFinancialBreakdown {
  orderId: string;
  productCode: string;
  productName: string;
  category: string;
  status: string;
  currentStage: string;
  startDate: string;
  estimatedDeliveryDate: string;
  basePrice: number;
  serviceFee: number;
  roundOff: number;
  finalizedTotal: number;
}

export function computeOrderFinancials(order: OrderTrackingRecord): OrderFinancialBreakdown {
  const parsed = parseFloat(String(order.salePrice || '0').replace(/[^0-9.]/g, '')) || 0;
  const basePrice = round2(parsed);

  return {
    orderId: order.orderId,
    productCode: order.productCode,
    productName: order.productName,
    category: order.category,
    status: order.status,
    currentStage: order.currentStage,
    startDate: order.startDate,
    estimatedDeliveryDate: order.estimatedDeliveryDate,
    basePrice,
    serviceFee: 0,
    roundOff: 0,
    finalizedTotal: basePrice,
  };
}

export interface StatementSummary {
  clientEmail: string;
  clientName: string;
  orders: OrderFinancialBreakdown[];
  totalBasePrice: number;
  totalServiceFees: number;
  netRoundOff: number;
  grandFinalizedTotal: number;
}

export function computeStatementSummary(
  orders: OrderTrackingRecord[],
  clientEmail: string,
  clientName?: string
): StatementSummary {
  const computedOrders = orders.map(computeOrderFinancials);
  const totalBasePrice = round2(computedOrders.reduce((sum, o) => sum + o.basePrice, 0));

  return {
    clientEmail: clientEmail || 'client@novoproduction.studio',
    clientName: clientName || clientEmail.split('@')[0] || 'Valued Client',
    orders: computedOrders,
    totalBasePrice,
    totalServiceFees: 0,
    netRoundOff: 0,
    grandFinalizedTotal: totalBasePrice,
  };
}

export function generatePastOrdersPdf(
  orders: OrderTrackingRecord[],
  clientEmail: string,
  clientName?: string
): void {
  const summary = computeStatementSummary(orders, clientEmail, clientName);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  doc.setFillColor(26, 46, 48);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('NOVO PRODUCTIONS', margin + 6, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 230, 230);
  doc.text('POST-PRODUCTION SUITE & CREATIVE MEDIA STUDIO', margin + 6, y + 16);
  doc.text('Founder: Debangsu Chakraborty | Telco Colony, Jamshedpur', margin + 6, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('STATEMENT OF ORDERS', pageWidth - margin - 6, y + 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(255, 220, 180);
  doc.text('Order Statement', pageWidth - margin - 6, y + 17, { align: 'right' });
  doc.text(
    `Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`,
    pageWidth - margin - 6,
    y + 22,
    { align: 'right' }
  );

  y += 34;

  doc.setFillColor(248, 250, 250);
  doc.setDrawColor(220, 230, 230);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(42, 128, 128);
  doc.text('CLIENT PROFILE', margin + 5, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(50, 60, 65);
  doc.text('Client Email:', margin + 5, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text(summary.clientEmail, margin + 28, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.text('Client Name:', margin + 5, y + 17);
  doc.setFont('helvetica', 'bold');
  doc.text(summary.clientName, margin + 28, y + 17);

  const midX = pageWidth / 2 + 10;
  doc.setFont('helvetica', 'normal');
  doc.text('Total Orders:', midX, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text(`${summary.orders.length} Orders`, midX + 24, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.text('Statement ID:', midX, y + 17);
  doc.setFont('courier', 'bold');
  doc.text(`NVO-${Date.now().toString().slice(-7)}`, midX + 24, y + 17);

  y += 28;

  const colWidth = (pageWidth - margin * 2 - 6) / 2;
  const boxHeight = 18;

  doc.setFillColor(245, 247, 248);
  doc.setDrawColor(225, 230, 235);
  doc.roundedRect(margin, y, colWidth, boxHeight, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 115, 125);
  doc.text('ITEMS SUBTOTAL', margin + 4, y + 5.5);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(26, 46, 48);
  doc.text(
    `INR ${summary.totalBasePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    margin + 4,
    y + 13
  );

  const b2X = margin + colWidth + 6;
  doc.setFillColor(245, 255, 250);
  doc.setDrawColor(160, 220, 190);
  doc.roundedRect(b2X, y, colWidth, boxHeight, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(20, 120, 70);
  doc.text('FINAL TOTAL', b2X + 4, y + 5.5);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(192, 64, 32);
  doc.text(
    `INR ${summary.grandFinalizedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    b2X + 4,
    y + 13
  );

  y += 24;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(26, 46, 48);
  doc.text('ORDER ITEMIZED STATEMENT', margin, y);

  y += 6;

  const headers = [
    { title: 'CODE / ID', width: 38 },
    { title: 'PRODUCT & STAGE', width: 72 },
    { title: 'STATUS', width: 30 },
    { title: 'FINAL TOTAL', width: 42, align: 'right' as const },
  ];

  doc.setFillColor(42, 128, 128);
  doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);

  let curX = margin + 3;
  headers.forEach((h) => {
    if (h.align === 'right') {
      doc.text(h.title, curX + h.width - 5, y + 4.8, { align: 'right' });
    } else {
      doc.text(h.title, curX, y + 4.8);
    }
    curX += h.width;
  });

  y += 7;

  summary.orders.forEach((ord, index) => {
    if (y > pageHeight - 32) {
      doc.addPage();
      y = 16;
    }

    const rowBg = index % 2 === 0 ? 255 : 249;
    doc.setFillColor(rowBg, rowBg, rowBg);
    doc.rect(margin, y, pageWidth - margin * 2, 14, 'F');
    doc.setDrawColor(235, 240, 240);
    doc.line(margin, y + 14, pageWidth - margin, y + 14);

    curX = margin + 3;

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(26, 46, 48);
    doc.text(ord.productCode, curX, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(110, 120, 130);
    doc.text(ord.orderId, curX, y + 10);
    curX += headers[0].width;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(26, 46, 48);
    const trimmedName = ord.productName.length > 42 ? `${ord.productName.substring(0, 40)}...` : ord.productName;
    doc.text(trimmedName, curX, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(90, 105, 115);
    doc.text(`Stage: ${ord.currentStage}`, curX, y + 10);
    curX += headers[1].width;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(42, 128, 128);
    doc.text(ord.status, curX, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(120, 130, 140);
    doc.text(ord.startDate, curX, y + 10);
    curX += headers[2].width;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(192, 64, 32);
    doc.text(
      `INR ${ord.finalizedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      curX + headers[3].width - 5,
      y + 8,
      { align: 'right' }
    );

    y += 14;
  });

  y += 6;

  if (y > pageHeight - 40) {
    doc.addPage();
    y = 16;
  }

  doc.setFillColor(245, 248, 248);
  doc.setDrawColor(210, 225, 225);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 2, 2, 'FD');

  const recapRightX = pageWidth - margin - 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(26, 46, 48);
  doc.text('FINAL GRAND TOTAL:', margin + 8, y + 11);
  doc.setFontSize(11);
  doc.setTextColor(192, 64, 32);
  doc.text(
    `INR ${summary.grandFinalizedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    recapRightX,
    y + 11,
    { align: 'right' }
  );

  y += 26;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(120, 130, 140);
  doc.text('Computer-generated Statement of Orders issued by Novo Productions.', margin, y);
  doc.text('Telco Colony, Jamshedpur | WhatsApp: +91 89867 29644', margin, y + 4);

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(160, 170, 180);
    doc.text(`Page ${i} of ${pageCount} | Novo Productions Order Statement`, pageWidth / 2, pageHeight - 6, {
      align: 'center',
    });
  }

  const cleanEmail = (clientEmail || 'client').replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `Novo_Productions_Order_Summary_${cleanEmail}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}

export function generateSingleOrderPdf(
  order: OrderTrackingRecord,
  clientEmail: string,
  clientName?: string
): void {
  generatePastOrdersPdf([order], clientEmail, clientName);
}

export interface InquiryQuoteItem {
  id?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  serviceCategory?: string;
  serviceTitle: string;
  budget?: string;
  timeline?: string;
  details?: string;
  status?: string;
  createdAt?: unknown;
  linkedDriveFiles?: { name: string; url: string; id?: string }[];
}

export function parseInquiryEstimatedBudget(budgetStr?: string, serviceTitle?: string): number {
  if (budgetStr) {
    const cleaned = budgetStr.replace(/[^0-9.]/g, '');
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) return round2(num);
  }
  const titleUpper = (serviceTitle || '').toUpperCase();
  const matched = ALL_RENEWED_PRODUCTS.find(
    (p) => titleUpper.includes(p.code.toUpperCase()) || titleUpper.includes(p.name.toUpperCase())
  );
  if (matched && !matched.priceNotSet && matched.sale > 0) {
    return round2(matched.sale);
  }
  return 0;
}

export function generateInquiryQuotePdf(
  inquiry: InquiryQuoteItem,
  clientEmail?: string,
  clientName?: string
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  const resolvedClientEmail = inquiry.clientEmail || clientEmail || 'client@novoproduction.studio';
  const resolvedClientName = inquiry.clientName || clientName || resolvedClientEmail.split('@')[0] || 'Valued Client';
  const quoteRef = `QT-${(inquiry.id || 'INQ' + Math.floor(1000 + Math.random() * 9000)).slice(-8).toUpperCase()}`;
  const basePrice = parseInquiryEstimatedBudget(inquiry.budget, inquiry.serviceTitle);
  const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  doc.setFillColor(26, 46, 48);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('NOVO PRODUCTIONS', margin + 6, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(200, 230, 230);
  doc.text('MEDIA & POST-PRODUCTION STUDIO', margin + 6, y + 16);
  doc.text('Founder: Debangsu Chakraborty | Telco Colony, Jamshedpur | +91 89867 29644', margin + 6, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('BOOKING INQUIRY SUMMARY', pageWidth - margin - 6, y + 10, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(255, 220, 180);
  doc.text(`Ref: ${quoteRef}`, pageWidth - margin - 6, y + 15.5, { align: 'right' });
  doc.text(`Date: ${currentDate}`, pageWidth - margin - 6, y + 20.5, { align: 'right' });

  y += 33;

  doc.setFillColor(248, 250, 250);
  doc.setDrawColor(220, 230, 230);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(42, 128, 128);
  doc.text('CLIENT & INQUIRY DETAILS', margin + 5, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(60, 70, 75);
  doc.text('Client Name:', margin + 5, y + 11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(resolvedClientName, margin + 26, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.text('Client Email:', margin + 5, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.text(resolvedClientEmail, margin + 26, y + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.text('Status:', margin + 5, y + 21.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(192, 64, 32);
  doc.text((inquiry.status || 'Pending').toUpperCase(), margin + 26, y + 21.5);

  const rightColX = pageWidth / 2 + 5;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 70, 75);
  doc.text('Studio Contact:', rightColX, y + 11.5);
  doc.setFont('helvetica', 'bold');
  doc.text('+91 89867 29644 (WhatsApp)', rightColX + 24, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.text('Estimated Amount:', rightColX, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.text(basePrice > 0 ? `INR ${basePrice.toFixed(2)}` : 'Price on request', rightColX + 28, y + 16.5);

  y += 29;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(26, 46, 48);
  doc.text('SELECTED SERVICE & BRIEF', margin, y);

  y += 4;
  const briefText = inquiry.details || 'No additional brief provided.';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const splitBrief = doc.splitTextToSize(briefText, pageWidth - margin * 2 - 12);
  const briefBoxHeight = Math.max(30, 18 + splitBrief.length * 4);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 230, 230);
  doc.roundedRect(margin, y, pageWidth - margin * 2, briefBoxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(42, 128, 128);
  doc.text('SERVICE:', margin + 5, y + 6);
  doc.setTextColor(26, 46, 48);
  doc.text(inquiry.serviceTitle, margin + 35, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(80, 95, 105);
  doc.text('CATEGORY:', margin + 5, y + 11.5);
  doc.setFont('helvetica', 'normal');
  doc.text(inquiry.serviceCategory || 'Catalogue Service', margin + 35, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text('BRIEF:', margin + 5, y + 17);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 70, 75);
  doc.text(splitBrief, margin + 5, y + 22);

  y += briefBoxHeight + 8;

  if (inquiry.linkedDriveFiles && inquiry.linkedDriveFiles.length > 0) {
    doc.setFillColor(245, 248, 252);
    doc.setDrawColor(210, 225, 245);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 12, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 100, 160);
    doc.text('ATTACHED FILES:', margin + 4, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(50, 60, 70);
    const fileNames = inquiry.linkedDriveFiles.map((f) => f.name).join(', ');
    const splitFiles = doc.splitTextToSize(fileNames, pageWidth - margin * 2 - 42);
    doc.text(splitFiles[0] || '', margin + 36, y + 7);
    y += 16;
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(160, 170, 180);
    doc.text(
      `Page ${i} of ${pageCount} | Novo Productions Booking Summary | Ref: ${quoteRef} | Telco Colony, Jamshedpur`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }

  const cleanTitle = (inquiry.serviceTitle || 'Service').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 25);
  const filename = `Novo_Productions_Quote_${quoteRef}_${cleanTitle}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}

export function generateAllInquiriesQuotePdf(
  inquiries: InquiryQuoteItem[],
  clientEmail?: string,
  clientName?: string
): void {
  if (inquiries.length === 1) {
    generateInquiryQuotePdf(inquiries[0], clientEmail, clientName);
    return;
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 16;

  const resolvedClientEmail = clientEmail || 'client@novoproduction.studio';
  const resolvedClientName = clientName || resolvedClientEmail.split('@')[0] || 'Valued Client';
  const statementRef = `NVO-QTS-${Date.now().toString().slice(-7)}`;
  const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  doc.setFillColor(26, 46, 48);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('NOVO PRODUCTIONS', margin + 6, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(200, 230, 230);
  doc.text('MEDIA & POST-PRODUCTION STUDIO', margin + 6, y + 16);
  doc.text('Founder: Debangsu Chakraborty | Telco Colony, Jamshedpur | +91 89867 29644', margin + 6, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('INQUIRIES SUMMARY', pageWidth - margin - 6, y + 10, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(255, 220, 180);
  doc.text(`Statement Ref: ${statementRef}`, pageWidth - margin - 6, y + 15.5, { align: 'right' });
  doc.text(`Date: ${currentDate}`, pageWidth - margin - 6, y + 20.5, { align: 'right' });

  y += 33;

  doc.setFillColor(248, 250, 250);
  doc.setDrawColor(220, 230, 230);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(42, 128, 128);
  doc.text('CLIENT PROFILE', margin + 5, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(60, 70, 75);
  doc.text('Client Name:', margin + 5, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text(resolvedClientName, margin + 26, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.text('Client Email:', margin + 5, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.text(resolvedClientEmail, margin + 26, y + 16.5);

  const rightColX = pageWidth / 2 + 10;
  doc.setFont('helvetica', 'normal');
  doc.text('Total Inquiries:', rightColX, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.text(`${inquiries.length} Inquiries`, rightColX + 24, y + 12);

  y += 26;

  let grandTotal = 0;
  const itemizedRows = inquiries.map((inq) => {
    const base = parseInquiryEstimatedBudget(inq.budget, inq.serviceTitle);
    grandTotal = round2(grandTotal + base);
    return { inquiry: inq, base };
  });

  const headers = [
    { title: 'INQUIRY REF', width: 34 },
    { title: 'SERVICE TITLE & CATEGORY', width: 88 },
    { title: 'STATUS', width: 28 },
    { title: 'ESTIMATE', width: 32, align: 'right' as const },
  ];

  doc.setFillColor(42, 128, 128);
  doc.rect(margin, y, pageWidth - margin * 2, 7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);

  let curX = margin + 3;
  headers.forEach((h) => {
    if (h.align === 'right') {
      doc.text(h.title, curX + h.width - 4, y + 4.8, { align: 'right' });
    } else {
      doc.text(h.title, curX, y + 4.8);
    }
    curX += h.width;
  });

  y += 7;

  itemizedRows.forEach((row, idx) => {
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 16;
    }

    const rowBg = idx % 2 === 0 ? 255 : 249;
    doc.setFillColor(rowBg, rowBg, rowBg);
    doc.rect(margin, y, pageWidth - margin * 2, 11, 'F');

    const inqRef = `QT-${(row.inquiry.id || 'INQ' + idx).slice(-6).toUpperCase()}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(42, 128, 128);
    doc.text(inqRef, margin + 3, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(26, 46, 48);
    const titleText = doc.splitTextToSize(row.inquiry.serviceTitle, 82);
    doc.text(titleText[0] || row.inquiry.serviceTitle, margin + 37, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(90, 100, 110);
    doc.text(row.inquiry.serviceCategory || 'Catalogue Service', margin + 37, y + 8.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(192, 64, 32);
    doc.text((row.inquiry.status || 'Pending').toUpperCase(), margin + 125, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(26, 46, 48);
    doc.text(row.base > 0 ? `INR ${row.base.toFixed(2)}` : 'On request', pageWidth - margin - 4, y + 6, { align: 'right' });

    y += 11;
  });

  y += 6;
  if (y > pageHeight - 40) {
    doc.addPage();
    y = 16;
  }

  doc.setFillColor(245, 248, 248);
  doc.setDrawColor(210, 225, 225);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 2, 2, 'FD');

  const recapRightX = pageWidth - margin - 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(26, 46, 48);
  doc.text('ESTIMATED TOTAL:', margin + 8, y + 11);
  doc.setFontSize(11);
  doc.setTextColor(192, 64, 32);
  doc.text(`INR ${grandTotal.toFixed(2)}`, recapRightX, y + 11, { align: 'right' });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(160, 170, 180);
    doc.text(
      `Page ${i} of ${pageCount} | Novo Productions Inquiries Summary | Debangsu Chakraborty`,
      pageWidth / 2,
      pageHeight - 6,
      { align: 'center' }
    );
  }

  const cleanEmail = (resolvedClientEmail || 'client').replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `Novo_Productions_Quotes_Summary_${cleanEmail}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}
