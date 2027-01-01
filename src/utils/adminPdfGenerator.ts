import jsPDF from 'jspdf';

interface OrderPdfInput {
  order: any;
  items: any[];
  invoice?: any;
  shipment?: any;
  subscriptions?: any[];
}

function addAgencyHeader(doc: jsPDF, docTitle: string, docNumber: string) {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('NOVO PRODUCTION', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('High-Impact Digital Media & E-Commerce Fulfillment', 14, 22);
  doc.text('Jamshedpur, Jharkhand | GSTIN: 20AABCN1234K1Z9', 14, 27);

  doc.setTextColor(45, 212, 191);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(docTitle.toUpperCase(), 196, 15, { align: 'right' });
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9.5);
  doc.text(docNumber, 196, 22, { align: 'right' });
}

export function downloadOrderInvoicePdf({ order, items, invoice, subscriptions }: OrderPdfInput) {
  const doc = new jsPDF();
  const invNum = invoice?.invoice_number || order.order_number || `INV-${order.id}`;
  const customerCode = String(
    order.customer_ref_code || invoice?.customer_ref_code || order.intl_customer_code || '000000000'
  );
  const serviceChargeNotice = String(
    order.service_charge_notice || invoice?.service_charge_notice || ''
  );
  addAgencyHeader(doc, 'Tax Invoice', invNum);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', 14, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(String(order.customer_name || 'Client'), 14, 52);
  doc.text(`Customer Code: ${customerCode}`, 14, 57);
  doc.text(String(order.customer_email || ''), 14, 62);
  if (order.customer_phone) doc.text(String(order.customer_phone), 14, 67);

  doc.setFont('helvetica', 'bold');
  doc.text('Order Reference:', 122, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(`Order #: ${order.order_number}`, 122, 52);
  doc.text(`Date: ${String(order.created_at || '').slice(0, 10)}`, 122, 57);
  const payStatusLabel =
    String(order.payment_status || 'pending').toLowerCase() === 'paid'
      ? 'PAID'
      : String(order.payment_status || 'pending').replace(/_/g, ' ').toUpperCase();
  doc.text(`Payment: ${order.payment_method} (${payStatusLabel})`, 122, 62);

  let y = 78;
  if (Array.isArray(subscriptions) && subscriptions.length > 0) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    for (const s of subscriptions) {
      doc.text(
        `Subscription: ${s.subscription_code}  |  Token #: ${s.token_number}  |  ${s.plan_name}`,
        14,
        y
      );
      y += 6;
    }
    y += 2;
  }

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('SKU', 16, y + 5.5);
  doc.text('Item Description', 52, y + 5.5);
  doc.text('Qty', 135, y + 5.5, { align: 'right' });
  doc.text('Unit Rate', 165, y + 5.5, { align: 'right' });
  doc.text('Total', 193, y + 5.5, { align: 'right' });
  y += 12;

  doc.setFont('helvetica', 'normal');
  for (const item of items) {
    doc.text(String(item.sku || item.product_code).slice(0, 20), 16, y);
    doc.text(String(item.product_name).slice(0, 42), 52, y);
    doc.text(String(item.quantity), 135, y, { align: 'right' });
    doc.text(`INR ${Number(item.unit_sale_price).toFixed(2)}`, 165, y, { align: 'right' });
    doc.text(`INR ${Number(item.line_total).toFixed(2)}`, 193, y, { align: 'right' });
    y += 7;
  }

  const shippingCharge = Number(order.shipping_charge || 0);
  const deliveryName = String(order.delivery_method_name || order.carrier || 'Standard Delivery');
  const deliveryOpt = order.delivery_option_label ? ` (${order.delivery_option_label})` : '';
  const deliveryLabel = `Delivery (${deliveryName}${deliveryOpt}):`.slice(0, 36);

  y += 8;
  doc.line(115, y, 196, y);
  y += 7;
  doc.text('Gross Subtotal:', 118, y);
  doc.text(`INR ${Number(order.gross_subtotal || 0).toFixed(2)}`, 193, y, { align: 'right' });
  y += 6;
  doc.text('Discount Applied:', 118, y);
  doc.text(`- INR ${Number(order.discount_amount || 0).toFixed(2)}`, 193, y, { align: 'right' });
  y += 6;
  doc.text('Service Charge:', 118, y);
  doc.text(`INR ${Number(order.service_fee || 0).toFixed(2)}`, 193, y, { align: 'right' });
  if (serviceChargeNotice) {
    y += 5;
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(serviceChargeNotice.slice(0, 88), 193, y, { align: 'right' });
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
  }
  y += 6;
  doc.text(deliveryLabel, 118, y);
  doc.text(shippingCharge === 0 ? 'FREE' : `INR ${shippingCharge.toFixed(2)}`, 193, y, { align: 'right' });
  y += 6;
  doc.text('Tax / GST:', 118, y);
  doc.text(`INR ${Number(order.tax_amount || 0).toFixed(2)}`, 193, y, { align: 'right' });
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Grand Total:', 118, y);
  doc.text(`INR ${Number(order.final_total || 0).toFixed(2)}`, 193, y, { align: 'right' });

  doc.save(`${invNum}.pdf`);
}

export function downloadPaymentReceiptPdf({ order, invoice, subscriptions }: OrderPdfInput) {
  const doc = new jsPDF();
  const isPaid = String(order.payment_status || '').toLowerCase() === 'paid';
  const customerCode = String(
    order.customer_ref_code || invoice?.customer_ref_code || order.intl_customer_code || '000000000'
  );
  addAgencyHeader(doc, isPaid ? 'Payment Receipt' : 'Payment Statement', order.order_number);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(isPaid ? 'Official Payment Confirmation' : 'Payment Pending Summary', 14, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = [
    `Order / Invoice #: ${order.order_number}`,
    `Customer Code: ${customerCode}`,
    `Customer Name: ${order.customer_name} (${order.customer_email})`,
    `Payment Method: ${order.payment_method}`,
    `Reference: ${order.payment_gateway_ref || (isPaid ? 'MANUAL-CONFIRMED' : 'PAYMENT PENDING')}`,
    `Payment Status: ${isPaid ? 'PAID' : 'PAYMENT PENDING'}`,
    `${isPaid ? 'Amount Paid' : 'Amount Due'}: INR ${Number(order.final_total || 0).toFixed(2)}`,
    `Timestamp: ${order.created_at}`,
  ];
  if (Array.isArray(subscriptions) && subscriptions.length > 0) {
    for (const s of subscriptions) {
      lines.push(`Subscription: ${s.subscription_code} | Token #: ${s.token_number} | ${s.plan_name}`);
    }
  }
  let y = 60;
  for (const line of lines) {
    doc.text(line, 14, y);
    y += 8;
  }

  doc.save(`Receipt-${order.order_number}.pdf`);
}

export function downloadPackingSlipPdf({ order, items, shipment }: OrderPdfInput) {
  const doc = new jsPDF();
  addAgencyHeader(doc, 'Packing Slip', order.order_number);

  const addr = order.shippingAddress || {};
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Ship To:', 14, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(String(addr.fullName || order.customer_name), 14, 52);
  doc.text(String(addr.line1 || 'Digital Delivery Vault'), 14, 57);
  doc.text(`${addr.city || ''}, ${addr.state || ''} ${addr.postalCode || ''}`, 14, 62);
  doc.text(`Phone: ${addr.phone || order.customer_phone || '-'}`, 14, 67);

  doc.setFont('helvetica', 'bold');
  doc.text('Logistics Details:', 125, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(`Carrier: ${shipment?.carrier || 'Novo Cloud Vault'}`, 125, 52);
  doc.text(`Tracking: ${shipment?.tracking_number || 'Pending'}`, 125, 57);
  doc.text(`Order Status: ${String(order.status).toUpperCase()}`, 125, 62);

  let y = 82;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('SKU', 16, y + 5.5);
  doc.text('Item / Deliverable', 55, y + 5.5);
  doc.text('Qty Ordered', 165, y + 5.5, { align: 'right' });
  doc.text('Check', 193, y + 5.5, { align: 'right' });
  y += 12;

  doc.setFont('helvetica', 'normal');
  for (const item of items) {
    doc.text(String(item.sku || item.product_code), 16, y);
    doc.text(`${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ''}`.slice(0, 48), 55, y);
    doc.text(String(item.quantity), 165, y, { align: 'right' });
    doc.rect(188, y - 3.5, 4, 4);
    y += 8;
  }

  doc.save(`PackingSlip-${order.order_number}.pdf`);
}

export function downloadPickListPdf(orders: any[]) {
  const doc = new jsPDF();
  addAgencyHeader(doc, 'Fulfillment Pick List', `BATCH-${new Date().toISOString().slice(0, 10)}`);

  let y = 46;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Pending / Processing Fulfillment Queue (${orders.length} Orders)`, 14, y);
  y += 8;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, 'F');
  doc.setFontSize(9);
  doc.text('Order #', 16, y + 5.5);
  doc.text('Customer', 55, y + 5.5);
  doc.text('Status', 120, y + 5.5);
  doc.text('Carrier', 155, y + 5.5);
  doc.text('Total', 193, y + 5.5, { align: 'right' });
  y += 12;

  doc.setFont('helvetica', 'normal');
  for (const o of orders.slice(0, 30)) {
    doc.text(String(o.order_number), 16, y);
    doc.text(String(o.customer_name || '').slice(0, 26), 55, y);
    doc.text(String(o.status), 120, y);
    doc.text(String(o.carrier || 'Cloud Vault').slice(0, 16), 155, y);
    doc.text(`INR ${Number(o.final_total || 0)}`, 193, y, { align: 'right' });
    y += 7;
    if (y > 275) {
      doc.addPage();
      y = 20;
    }
  }

  doc.save(`PickList-${new Date().toISOString().slice(0, 10)}.pdf`);
}
