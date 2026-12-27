/**
 * Gmail REST API client service
 * Integrates directly with https://gmail.googleapis.com/gmail/v1/users/me/
 */

export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailMessagePart {
  partId?: string;
  mimeType: string;
  filename?: string;
  headers: GmailHeader[];
  body: {
    size: number;
    data?: string;
  };
  parts?: GmailMessagePart[];
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  historyId?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
  sizeEstimate?: number;
}

export interface ParsedEmail {
  id: string;
  threadId: string;
  from: string;
  fromName: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  bodyText: string;
  bodyHtml?: string;
  labelIds: string[];
  isUnread: boolean;
  isImportant: boolean;
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
}

/**
 * Helper to decode base64url encoded strings from Gmail API
 */
export function decodeBase64Url(data: string): string {
  try {
    const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
    const binStr = atob(base64);
    // Convert to UTF-8
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch (err) {
    console.error('Failed to decode base64url string:', err);
    return '';
  }
}

/**
 * Helper to encode UTF-8 string to base64url for RFC 2822
 */
export function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Extract clean text and HTML from recursive message parts
 */
function extractBody(part?: GmailMessagePart): { text: string; html: string } {
  if (!part) return { text: '', html: '' };

  let text = '';
  let html = '';

  if (part.mimeType === 'text/plain' && part.body?.data) {
    text += decodeBase64Url(part.body.data);
  } else if (part.mimeType === 'text/html' && part.body?.data) {
    html += decodeBase64Url(part.body.data);
  }

  if (part.parts && part.parts.length > 0) {
    for (const subPart of part.parts) {
      const extracted = extractBody(subPart);
      if (extracted.text) text += (text ? '\n' : '') + extracted.text;
      if (extracted.html) html += (html ? '\n' : '') + extracted.html;
    }
  }

  return { text, html };
}

/**
 * Parse raw Gmail Message resource into a user-friendly object
 */
export function parseGmailMessage(raw: GmailMessage): ParsedEmail {
  const headers = raw.payload?.headers || [];
  const getHeader = (name: string) => 
    headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

  const fromRaw = getHeader('From');
  let fromName = fromRaw;
  const match = fromRaw.match(/^(.*?)\s*<.*?>$/);
  if (match && match[1]) {
    fromName = match[1].replace(/^["']|["']$/g, '').trim();
  }

  const { text, html } = extractBody(raw.payload);

  const labelIds = raw.labelIds || [];
  const isUnread = labelIds.includes('UNREAD');
  const isImportant = labelIds.includes('IMPORTANT') || labelIds.includes('STARRED');

  return {
    id: raw.id,
    threadId: raw.threadId,
    from: fromRaw,
    fromName: fromName || fromRaw || 'Unknown Sender',
    to: getHeader('To'),
    subject: getHeader('Subject') || '(No Subject)',
    date: getHeader('Date') || (raw.internalDate ? new Date(parseInt(raw.internalDate, 10)).toLocaleString() : ''),
    snippet: raw.snippet || '',
    bodyText: text || raw.snippet || '',
    bodyHtml: html,
    labelIds,
    isUnread,
    isImportant,
  };
}

/**
 * Fetch the authenticated user's Gmail profile
 */
export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Gmail API error (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
 * List messages matching an optional search query
 */
export async function listGmailMessages(
  accessToken: string,
  options?: { query?: string; maxResults?: number; pageToken?: string }
): Promise<{ messages: { id: string; threadId: string }[]; nextPageToken?: string; resultSizeEstimate?: number }> {
  const params = new URLSearchParams();
  if (options?.query) params.append('q', options.query);
  if (options?.maxResults) params.append('maxResults', options.maxResults.toString());
  if (options?.pageToken) params.append('pageToken', options.pageToken);

  const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Gmail API error (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
 * Get full message by ID
 */
export async function getGmailMessage(
  accessToken: string,
  messageId: string
): Promise<ParsedEmail> {
  const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Gmail API error (${res.status}): ${errorText}`);
  }

  const raw = await res.json();
  return parseGmailMessage(raw);
}

/**
 * Batch fetch messages by IDs with concurrency limit
 */
export async function fetchMultipleGmailMessages(
  accessToken: string,
  messageIds: string[],
  limit = 8
): Promise<ParsedEmail[]> {
  const ids = messageIds.slice(0, limit);
  const results = await Promise.allSettled(
    ids.map(id => getGmailMessage(accessToken, id))
  );

  return results
    .filter((r): r is PromiseFulfilledResult<ParsedEmail> => r.status === 'fulfilled')
    .map(r => r.value);
}

/**
 * Send an email via Gmail API
 * Note: Must be preceded by explicit user confirmation dialog in the UI!
 */
export async function sendGmailEmail(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    bodyText: string;
    bodyHtml?: string;
    cc?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const utf8Subject = `=?utf-8?B?${btoa(unescape(encodeURIComponent(params.subject)))}?=`;

  const boundary = `boundary_${Date.now()}_prepvault`;
  let rfcMessage = '';

  if (params.bodyHtml) {
    rfcMessage = [
      `To: ${params.to}`,
      params.cc ? `Cc: ${params.cc}` : '',
      `Subject: ${utf8Subject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      params.bodyText,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      params.bodyHtml,
      '',
      `--${boundary}--`,
    ].filter(Boolean).join('\r\n');
  } else {
    rfcMessage = [
      `To: ${params.to}`,
      params.cc ? `Cc: ${params.cc}` : '',
      `Subject: ${utf8Subject}`,
      'Content-Type: text/plain; charset=UTF-8',
      'MIME-Version: 1.0',
      '',
      params.bodyText,
    ].filter(Boolean).join('\r\n');
  }

  const raw = encodeBase64Url(rfcMessage);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Failed to send email (${res.status}): ${errorText}`);
  }

  return res.json();
}

/**
 * Move message to Trash
 * Note: Must be preceded by explicit user confirmation dialog in the UI!
 */
export async function trashGmailMessage(
  accessToken: string,
  messageId: string
): Promise<void> {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/trash`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Failed to trash email (${res.status}): ${errorText}`);
  }
}
