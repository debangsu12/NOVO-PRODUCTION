/**
 * Google Workspace & Firebase client services for Novo Production
 * Implements real REST calls for:
 * - Google Drive API v3
 * - Google Picker API
 * - Gmail API v1
 * - Google Calendar API v3
 * - Google Docs API v1
 * - Firebase Firestore (Persistent storage)
 */

import { db, auth } from './firebase';
import { 
  collection, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  limit, 
  serverTimestamp,
  doc,
  setDoc,
  getDocFromServer 
} from 'firebase/firestore';
import { 
  sanitizeText, 
  validateEmail, 
  maskEmail, 
  maskSensitiveObject, 
  sanitizeUserFacingErrorMessage 
} from './security';

// -------------------------------------------------------------
// Types
// -------------------------------------------------------------

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  thumbnailLink?: string;
  size?: string;
  modifiedTime?: string;
}

export interface GmailMessageItem {
  id: string;
  threadId: string;
  snippet: string;
  subject?: string;
  from?: string;
  date?: string;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  htmlLink?: string;
}

export interface GoogleDocItem {
  documentId: string;
  title: string;
  bodyText?: string;
  revisionId?: string;
}

export interface FirestoreProjectItem {
  id?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  serviceCategory: string;
  serviceTitle: string;
  budget?: string;
  timeline?: string;
  details: string;
  linkedDriveFiles?: { name: string; url: string; id: string }[];
  googleDocId?: string;
  calendarEventId?: string;
  userId?: string;
  userEmail?: string;
  status?: string;
  createdAt?: unknown;
}

// -------------------------------------------------------------
// 1. Google Picker API
// -------------------------------------------------------------

/**
 * Initializes and displays the Google Picker widget.
 * Uses ancestorOrigins fallback for iframe embedding compatibility.
 */
export function openGooglePicker({
  accessToken,
  onPick,
  onCancel,
}: {
  accessToken: string;
  onPick: (docs: google.picker.PickerDoc[]) => void;
  onCancel?: () => void;
}) {
  const launch = () => {
    try {
      const pickerOrigin =
        window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
          ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
          : window.location.origin;

      const viewDocs = new google.picker.DocsView(google.picker.ViewId.DOCS);
      viewDocs.setIncludeFolders(true);

      const viewVideos = new google.picker.DocsView(google.picker.ViewId.DOCS_VIDEOS);
      const viewImages = new google.picker.DocsView(google.picker.ViewId.DOCS_IMAGES);

      const picker = new google.picker.PickerBuilder()
        .addView(viewDocs)
        .addView(viewVideos)
        .addView(viewImages)
        .setOAuthToken(accessToken)
        .setOrigin(pickerOrigin)
        .setTitle('Select Footage, Assets, or Briefs for Novo Production')
        .setCallback((data: google.picker.PickerResponse) => {
          if (data.action === google.picker.Action.PICKED) {
            onPick(data.docs || []);
          } else if (data.action === google.picker.Action.CANCEL) {
            if (onCancel) onCancel();
          }
        })
        .build();

      picker.setVisible(true);
    } catch (err) {
      console.error('Error opening Google Picker:', err);
      throw err;
    }
  };

  if (typeof window.google !== 'undefined' && window.google.picker) {
    launch();
  } else if (typeof window.gapi !== 'undefined') {
    window.gapi.load('picker', () => launch());
  } else {
    throw new Error('Google Picker API script not loaded. Please ensure internet connection.');
  }
}

// -------------------------------------------------------------
// 2. Google Drive API v3
// -------------------------------------------------------------

/**
 * Lists files from Google Drive
 */
export async function listDriveFiles(accessToken: string, maxResults = 12): Promise<DriveFileItem[]> {
  const fields = 'files(id, name, mimeType, webViewLink, thumbnailLink, size, modifiedTime)';
  const q = "trashed = false";
  const url = `https://www.googleapis.com/drive/v3/files?pageSize=${maxResults}&orderBy=modifiedTime desc&q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Google Drive API error (${res.status}): ${errorBody}`);
  }

  const data = await res.json();
  return data.files || [];
}

/**
 * Uploads a text/JSON file or project brief to Google Drive
 */
export async function uploadDriveFile(
  accessToken: string,
  fileName: string,
  content: string,
  mimeType = 'text/plain'
): Promise<DriveFileItem> {
  const metadata = {
    name: fileName,
    mimeType: mimeType,
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${mimeType}\r\n\r\n` +
    content +
    closeDelimiter;

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartRequestBody,
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Failed to upload to Google Drive (${res.status}): ${errorBody}`);
  }

  return await res.json();
}

/**
 * Permanently deletes a file from Drive (Must only be executed after user confirmation)
 */
export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    const errorBody = await res.text();
    throw new Error(`Failed to delete Google Drive file (${res.status}): ${errorBody}`);
  }
}

// -------------------------------------------------------------
// 3. Gmail API v1
// -------------------------------------------------------------

/**
 * Lists latest messages from Gmail
 */
export async function listGmailMessages(accessToken: string, maxResults = 8): Promise<GmailMessageItem[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=label:INBOX`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!listRes.ok) {
    const errorBody = await listRes.text();
    throw new Error(`Gmail API error (${listRes.status}): ${errorBody}`);
  }

  const listData = await listRes.json();
  const rawList = listData.messages || [];

  // Fetch snippets & headers for each
  const detailedMessages: GmailMessageItem[] = await Promise.all(
    rawList.map(async (item: { id: string; threadId: string }) => {
      try {
        const detailRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!detailRes.ok) return { id: item.id, threadId: item.threadId, snippet: '' };
        const data = await detailRes.json();

        let subject = '(No Subject)';
        let from = 'Unknown';
        let date = '';

        if (data.payload?.headers) {
          for (const h of data.payload.headers) {
            if (h.name === 'Subject') subject = h.value;
            if (h.name === 'From') from = h.value;
            if (h.name === 'Date') date = h.value;
          }
        }

        return {
          id: item.id,
          threadId: item.threadId,
          snippet: data.snippet || '',
          subject,
          from,
          date,
        };
      } catch {
        return { id: item.id, threadId: item.threadId, snippet: '' };
      }
    })
  );

  return detailedMessages;
}

/**
 * Sends an email via Gmail API
 * Note: Must be called only after user confirmation dialog.
 */
export async function sendGmailEmail(
  accessToken: string,
  {
    to,
    subject,
    body,
  }: {
    to: string;
    subject: string;
    body: string;
  }
): Promise<{ id: string }> {
  // Construct RFC 2822 email format
  const utf8Subject = `=?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`;
  const messageParts = [
    `To: ${to}`,
    'Content-Type: text/plain; charset=utf-8',
    'MIME-Version: 1.0',
    `Subject: ${utf8Subject}`,
    '',
    body,
  ];
  const rawMessage = messageParts.join('\r\n');

  // Base64url encode
  const encodedMessage = btoa(unescape(encodeURIComponent(rawMessage)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: encodedMessage }),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Failed to send email via Gmail (${res.status}): ${errorBody}`);
  }

  return await res.json();
}

// -------------------------------------------------------------
// 4. Google Calendar API v3
// -------------------------------------------------------------

/**
 * Lists upcoming events from primary calendar
 */
export async function listCalendarEvents(accessToken: string, maxResults = 10): Promise<CalendarEventItem[]> {
  const now = new Date().toISOString();
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
    now
  )}&maxResults=${maxResults}&singleEvents=true&orderBy=startTime`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errorBody}`);
  }

  const data = await res.json();
  return data.items || [];
}

/**
 * Creates a consultation or review event on the primary calendar
 * Note: Must be called only after user confirmation.
 */
export async function createCalendarEvent(
  accessToken: string,
  {
    summary,
    description,
    startDateTime,
    endDateTime,
  }: {
    summary: string;
    description: string;
    startDateTime: string;
    endDateTime: string;
  }
): Promise<CalendarEventItem> {
  const body = {
    summary,
    description,
    start: {
      dateTime: startDateTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    },
    end: {
      dateTime: endDateTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    },
  };

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Failed to create Calendar event (${res.status}): ${errorBody}`);
  }

  return await res.json();
}

/**
 * Deletes an event from the primary calendar
 */
export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    const errorBody = await res.text();
    throw new Error(`Failed to delete Calendar event (${res.status}): ${errorBody}`);
  }
}

// -------------------------------------------------------------
// 5. Google Docs API v1
// -------------------------------------------------------------

/**
 * Creates a new Google Doc (e.g. Production Brief, Viral Dating Concept Script)
 */
export async function createGoogleDoc(
  accessToken: string,
  title: string,
  initialText = ''
): Promise<GoogleDocItem> {
  // Step 1: Create empty document
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!createRes.ok) {
    const errorBody = await createRes.text();
    throw new Error(`Google Docs API error (${createRes.status}): ${errorBody}`);
  }

  const docData = await createRes.json();
  const documentId = docData.documentId;

  // Step 2: If initialText provided, insert text
  if (initialText && documentId) {
    await fetch(`https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: `${initialText}\n`,
            },
          },
        ],
      }),
    });
  }

  return {
    documentId,
    title: docData.title || title,
    revisionId: docData.revisionId,
  };
}

/**
 * Retrieves a Google Doc's content
 */
export async function getGoogleDoc(accessToken: string, documentId: string): Promise<GoogleDocItem> {
  const res = await fetch(`https://docs.googleapis.com/v1/documents/${documentId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Failed to fetch Google Doc (${res.status}): ${errorBody}`);
  }

  const data = await res.json();
  let extractedText = '';

  if (data.body?.content) {
    for (const element of data.body.content) {
      if (element.paragraph?.elements) {
        for (const pe of element.paragraph.elements) {
          if (pe.textRun?.content) {
            extractedText += pe.textRun.content;
          }
        }
      }
    }
  }

  return {
    documentId: data.documentId,
    title: data.title,
    bodyText: extractedText,
    revisionId: data.revisionId,
  };
}

// -------------------------------------------------------------
// 6. Firestore Database (Zero-Trust Security & Hardened Storage)
// -------------------------------------------------------------

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Standardized Firestore defensive error handler:
 * - Redacts all PII (emails, uids) before diagnostic output
 * - Masks internal database paths and schema details from being thrown to client UI
 */
export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const maskedErrInfo = maskSensitiveObject({
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ? 'AUTHENTICATED_USER' : 'ANONYMOUS',
      email: auth.currentUser?.email ? maskEmail(auth.currentUser.email) : null,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    // Do not log raw schema path in production diagnostics
    target: path ? path.split('/')[0] : null
  });

  // Diagnostic log with masked PII
  if (import.meta.env.DEV) {
    console.warn('[Defensive Security] Firestore Operation Notice:', maskedErrInfo);
  }

  // Always throw clean, masked user-facing error message without schema details or stack traces
  const safeMessage = sanitizeUserFacingErrorMessage(
    error,
    'Your request could not be completed by the secure storage service. Please try again.'
  );
  throw new Error(safeMessage);
}

/**
 * Input sanitization to prevent XSS and malicious script injections
 */
export function sanitizeInput(input: string | undefined | null, maxLength = 2000): string {
  return sanitizeText(input, maxLength);
}

/**
 * Saves a new project inquiry with linked Google Workspace resources into Firestore.
 * Implements strict payload schema conformity and server timestamp binding.
 */
export async function saveProjectInquiry(inquiry: FirestoreProjectItem): Promise<string> {
  const path = 'project_inquiries';
  try {
    const sanitizedClientName = sanitizeInput(inquiry.clientName, 100);
    const rawEmail = inquiry.clientEmail ? inquiry.clientEmail.trim() : '';
    const sanitizedEmail = validateEmail(rawEmail) ? rawEmail : 'client@novoproduction.studio';
    const sanitizedDetails = sanitizeInput(inquiry.details, 2000);
    const sanitizedTitle = sanitizeInput(inquiry.serviceTitle, 100);
    const sanitizedCategory = sanitizeInput(inquiry.serviceCategory, 50);

    const currentUser = auth.currentUser;
    const payload: Record<string, unknown> = {
      clientName: sanitizedClientName,
      clientEmail: sanitizedEmail,
      serviceCategory: sanitizedCategory,
      serviceTitle: sanitizedTitle,
      details: sanitizedDetails,
      createdAt: serverTimestamp(),
      status: 'pending',
    };

    if (inquiry.clientPhone) {
      payload.clientPhone = sanitizeInput(inquiry.clientPhone, 25);
    }
    if (inquiry.budget) {
      payload.budget = sanitizeInput(inquiry.budget, 50);
    }
    if (inquiry.timeline) {
      payload.timeline = sanitizeInput(inquiry.timeline, 50);
    }
    if (currentUser?.uid) {
      payload.userId = currentUser.uid;
      payload.userEmail = currentUser.email ? sanitizeInput(currentUser.email, 100) : sanitizedEmail;
    }
    if (inquiry.linkedDriveFiles && Array.isArray(inquiry.linkedDriveFiles)) {
      payload.linkedDriveFiles = inquiry.linkedDriveFiles.slice(0, 20).map(f => ({
        name: sanitizeInput(f.name, 150),
        url: sanitizeInput(f.url, 500),
        id: sanitizeInput(f.id, 100),
      }));
    }
    if (inquiry.googleDocId) {
      payload.googleDocId = sanitizeInput(inquiry.googleDocId, 128);
    }
    if (inquiry.calendarEventId) {
      payload.calendarEventId = sanitizeInput(inquiry.calendarEventId, 128);
    }

    const docRef = await addDoc(collection(db, path), payload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Retrieves confidential project inquiries from Firestore.
 * Strictly enforces access isolation:
 * - Unauthenticated: Empty list (access blocked)
 * - Standard creator: Only returns inquiries where userId matches request.auth.uid
 * - Verified admin: Returns recent inquiries for administrative workflow
 */
export async function getRecentProjectInquiries(maxCount = 10): Promise<FirestoreProjectItem[]> {
  const path = 'project_inquiries';
  const currentUser = auth.currentUser;
  
  if (!currentUser) {
    return [];
  }

  try {
    const isAdmin = currentUser.email === 't74270967@gmail.com';
    let q;

    if (isAdmin) {
      q = query(
        collection(db, path),
        orderBy('createdAt', 'desc'),
        limit(maxCount)
      );
    } else {
      q = query(
        collection(db, path),
        where('userId', '==', currentUser.uid),
        orderBy('createdAt', 'desc'),
        limit(maxCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as FirestoreProjectItem),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Securely records or updates the authenticated user profile in /users/{userId}
 */
export async function recordUserSession(user: { uid: string; displayName?: string | null; email?: string | null; photoURL?: string | null }) {
  if (!user.uid) return;
  const path = `users/${user.uid}`;
  try {
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      displayName: sanitizeInput(user.displayName, 100) || 'Verified Creator',
      email: sanitizeInput(user.email, 100),
      photoURL: sanitizeInput(user.photoURL, 500) || '',
      lastLoginAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    }, { merge: true });
  } catch {
    // Graceful silent handling
  }
}

/**
 * Validates connection to Firestore backend
 */
export async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch {
    // Graceful silent fallback for initial or offline state
  }
}
