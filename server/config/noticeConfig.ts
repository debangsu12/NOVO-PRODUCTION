import { getDb } from '../db/database.ts';

export interface NoticeSection {
  id: string;
  number: number;
  title: string;
  body: string;
  bullets?: string[];
}

export interface NoticePayload {
  version: string;
  legalReviewDone: boolean;
  businessName: string;
  businessAddress: string;
  grievanceEmail: string;
  supportPhone: string;
  retentionContact: string;
  retentionOrders: string;
  sections: NoticeSection[];
}

export const NOTICE_DEFAULT_VERSION = '1.0';
export const NOTICE_LEGAL_REVIEW_DONE = false;
export const NOTICE_BUSINESS_NAME = 'Novo Productions';
export const NOTICE_BUSINESS_ADDRESS =
  'K2-53, Road No. 6, Telco Colony, Jamshedpur, Jharkhand 831004, India';

export function getNoticeConfig(): NoticePayload {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN (
        'legal_review_done', 'legal_notice_version', 'legal_grievance_email',
        'legal_retention_contact', 'legal_retention_orders',
        'support_email', 'support_phone', 'business_address', 'site_name'
      )`
    )
    .all() as Array<{ setting_key: string; setting_value: string }>;

  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.setting_key] = r.setting_value;
  }

  const version = map.legal_notice_version || NOTICE_DEFAULT_VERSION;
  const legalReviewDone =
    map.legal_review_done !== undefined
      ? map.legal_review_done === 'true'
      : NOTICE_LEGAL_REVIEW_DONE;
  const businessName = map.site_name || NOTICE_BUSINESS_NAME;
  const businessAddress = map.business_address || NOTICE_BUSINESS_ADDRESS;
  const grievanceEmail =
    map.legal_grievance_email ||
    map.support_email ||
    process.env.VITE_ADMIN_NOTIFICATION_EMAIL ||
    'debangsuchakraborty382@gmail.com';
  const supportPhone = map.support_phone || '+91 8986729644';
  const retentionContact =
    map.legal_retention_contact ||
    'kept until the purpose is served or you ask us to delete them';
  const retentionOrders =
    map.legal_retention_orders ||
    'kept for the period required by Indian tax and accounting law';

  const sections: NoticeSection[] = [
    {
      id: 'who-we-are',
      number: 1,
      title: 'Who we are & how to reach us',
      body: `${businessName} operates from ${businessAddress}. For privacy questions, corrections, or consent requests, write to ${grievanceEmail} or call ${supportPhone}.`,
    },
    {
      id: 'what-we-collect',
      number: 2,
      title: 'What information we collect & why',
      body: 'We collect only the details needed to prepare, deliver, and invoice your order:',
      bullets: [
        'Name and email address (required) so we can prepare your quote, send your invoice, and deliver your files.',
        'Phone or WhatsApp number (optional) if you want direct coordination or delivery updates.',
        'Delivery address (only when you choose physical Pendrive delivery) so we can ship the parcel to you.',
        'Preferred payment method note and consent timestamp so our staff can confirm your order.',
        'Signed-in customer accounts also store your saved addresses, past orders, and support messages.',
      ],
    },
    {
      id: 'your-rights',
      number: 3,
      title: 'Your rights',
      body: 'Under applicable data protection rules, you have the right to:',
      bullets: [
        'Ask what personal data we hold about you and request a readable copy.',
        'Ask us to correct inaccurate details or complete missing details.',
        'Ask us to delete your personal details where we are not legally required to keep tax or accounting records.',
        'Withdraw your consent at any time, including opting out of future promotional messages.',
      ],
    },
    {
      id: 'how-long-kept',
      number: 4,
      title: 'How long we keep your information',
      body: 'We keep records only for as long as needed:',
      bullets: [
        `Contact and project inquiry details: ${retentionContact}.`,
        `Order, payment, and invoice records: ${retentionOrders}.`,
      ],
    },
    {
      id: 'service-providers',
      number: 5,
      title: 'Who helps us process your order',
      body: 'We do not sell your personal details. We share only what is needed with trusted tools used to run this site:',
      bullets: [
        'Application hosting & database infrastructure that store your order securely.',
        'Customer sign-in sessions and Google Firebase services when you choose to sign in.',
        'Email delivery providers (EmailJS / Web3Forms / studio mail) to send order notifications and invoices when requested.',
        'Cloud storage links (Google Drive or TeraBox) only when you select those delivery options.',
      ],
    },
    {
      id: 'complaints',
      number: 6,
      title: 'Complaints & escalation',
      body: `Please contact our grievance contact at ${grievanceEmail} first. We will review your concern and respond within a maximum of 90 days. If your issue remains unresolved, you may escalate it to the Data Protection Board of India.`,
    },
    {
      id: 'order-terms',
      number: 7,
      title: 'Order, pricing & payment terms',
      body: 'Submitting an order on this site creates a confirmed order request with payment status "Pending". No online card or UPI auto-charge happens on this page.',
      bullets: [
        'All prices are calculated and verified on our server in Indian Rupees (INR), including catalogue discounts, service fees, and any chosen delivery charge.',
        'Once placed, our team contacts you with payment instructions. Your order is marked Paid and Novo Points are credited only after full payment is confirmed.',
        'Digital or physical delivery begins in line with the turnaround and conditions shown for your selected items and delivery option.',
      ],
    },
  ];

  return {
    version,
    legalReviewDone,
    businessName,
    businessAddress,
    grievanceEmail,
    supportPhone,
    retentionContact,
    retentionOrders,
    sections,
  };
}
