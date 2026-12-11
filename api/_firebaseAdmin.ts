// Shared Firebase Admin setup for the Vercel functions. Files starting with "_" are not routes.
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const parsePrivateKey = (key: string | undefined): string | undefined => {
  if (!key) return undefined;
  
  let formatted = key.trim();

  // 1. Check if the user pasted the entire Service Account JSON by mistake
  if (formatted.startsWith('{') && formatted.endsWith('}')) {
    try {
      const obj = JSON.parse(formatted);
      if (obj.private_key) {
        return parsePrivateKey(obj.private_key);
      }
      if (obj.privateKey) {
        return parsePrivateKey(obj.privateKey);
      }
    } catch (e) {
      // Ignore JSON parse error and fall through
    }
  }

  // 2. Remove surrounding quotes (both double, single, and backticks) recursively
  let changed = true;
  while (changed) {
    changed = false;
    formatted = formatted.trim();
    if (
      (formatted.startsWith('"') && formatted.endsWith('"')) ||
      (formatted.startsWith("'") && formatted.endsWith("'")) ||
      (formatted.startsWith("`") && formatted.endsWith("`"))
    ) {
      formatted = formatted.slice(1, -1);
      changed = true;
    }
  }
  
  formatted = formatted.trim();

  // 3. Replace escaped newlines with actual newlines
  formatted = formatted.replace(/\\n/g, '\n');
  formatted = formatted.replace(/\\r/g, '\r');
  
  // 4. Ensure it has the correct PEM header and footer
  if (formatted && !formatted.includes('-----BEGIN PRIVATE KEY-----')) {
    formatted = '-----BEGIN PRIVATE KEY-----\n' + formatted;
  }
  if (formatted && !formatted.includes('-----END PRIVATE KEY-----')) {
    formatted = formatted + '\n-----END PRIVATE KEY-----';
  }

  return formatted;
};

if (!getApps().length) {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

    console.log('Firebase env check:', {
      hasProjectId: !!projectId,
      projectIdPrefix: projectId ? `${projectId.substring(0, 6)}...` : 'undefined',
      hasClientEmail: !!clientEmail,
      clientEmailPrefix: clientEmail ? `${clientEmail.substring(0, 6)}...` : 'undefined',
      hasPrivateKey: !!rawPrivateKey,
      rawPrivateKeyLength: rawPrivateKey ? rawPrivateKey.length : 0,
      // never log any part of the key itself
    });

    const privateKey = parsePrivateKey(rawPrivateKey);

    console.log('Parsed private key check:', {
      hasPrivateKey: !!privateKey,
      privateKeyLength: privateKey ? privateKey.length : 0,
      startsWithHeader: privateKey ? privateKey.startsWith('-----BEGIN PRIVATE KEY-----') : false,
      endsWithFooter: privateKey ? privateKey.endsWith('-----END PRIVATE KEY-----') : false,
    });

    initializeApp({
      credential: cert({
        projectId: projectId,
        clientEmail: clientEmail,
        privateKey: privateKey,
      }),
    });
    console.log('Firebase Admin SDK initialized successfully!');
  } catch (error: any) {
    console.error('Firebase admin initialization error:', error.stack || error.message || error);
  }
}

export const adminReady = () => getApps().length > 0;

/** Every device token a user has registered (current list plus the older single field). */
export const userTokens = (data: any): string[] =>
  Array.from(new Set([...(Array.isArray(data?.fcmTokens) ? data.fcmTokens : []), data?.fcmToken].filter(Boolean)));

const DEAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

/** Error codes from the last sendToUser call per user, for diagnostics in API responses. */
export const lastSendErrors = new Map<string, string[]>();

export const SITE_URL = process.env.SITE_URL || 'https://barn-manager-eight.vercel.app/';
/** Picture per notification type: public/notify/<name>.png (made from the app's own icons). */
export const NOTIFY_ICONS = new Set([
  ...['urgent', 'important', 'info'].flatMap(l =>
    ['feed', 'vaccine', 'birth', 'sick', 'weaning', 'isolation', 'breeding', 'newborn', 'sale', 'data', 'treatment'].map(k => `${l}-${k}`)),
  'chat', 'summary', 'app',
  ...['death', 'exclude', 'delete', 'move', 'sale', 'expense', 'birth', 'health', 'other'].map(k => `activity-${k}`),
]);
const iconUrl = (name?: string) => (name && NOTIFY_ICONS.has(name) ? new URL(`notify/${name}.png`, SITE_URL).href : undefined);

/**
 * Sends one notification to all of a user's devices. Tokens Google reports as dead are removed
 * from the user doc so they are not retried. Returns how many devices accepted it.
 */
export async function sendToUser(userId: string, userData: any, msg: { title: string; body: string; tag?: string; link?: string; icon?: string }) {
  const tokens = userTokens(userData);
  if (tokens.length === 0) return 0;
  const notification = { title: msg.title.slice(0, 120), body: msg.body.slice(0, 500) };
  const icon = iconUrl(msg.icon) || process.env.APP_ICON_URL;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    notification,
    webpush: {
      headers: { Urgency: 'high', TTL: '43200' },
      // repeated in data so the open app (onMessage) can show the same picture
      ...(icon || msg.tag ? { data: { ...(icon ? { icon } : {}), ...(msg.tag ? { tag: msg.tag } : {}) } } : {}),
      notification: {
        ...notification, dir: 'rtl' as const, lang: 'ar',
        ...(msg.tag ? { tag: msg.tag, renotify: true } : {}),
        ...(icon ? { icon } : {}),
      },
      ...(msg.link ? { fcmOptions: { link: msg.link } } : {}),
    },
    // Android shows the picture beside the text (and larger when the notification is expanded).
    android: { priority: 'high', ...(icon ? { notification: { imageUrl: icon } } : {}) },
  });
  const errors = res.responses.filter(r => !r.success).map(r => `${r.error?.code}: ${r.error?.message}`.slice(0, 300));
  lastSendErrors.set(userId, errors);
  if (errors.length) console.warn('push failures for', userId, errors);
  // A subscription made with another VAPID key fails with THIRD_PARTY_AUTH_ERROR forever: drop it too
  // (the device gets a fresh one next time notifications are enabled on it).
  const isDead = (e?: { code?: string; message?: string }) =>
    !!e && (DEAD_TOKEN.has(e.code || '') || /THIRD_PARTY_AUTH_ERROR|third party webpush/i.test(e.message || ''));
  const dead = tokens.filter((_, i) => !res.responses[i].success && isDead(res.responses[i].error));
  if (dead.length) {
    const update: Record<string, unknown> = { fcmTokens: FieldValue.arrayRemove(...dead) };
    if (dead.includes(userData?.fcmToken)) update.fcmToken = FieldValue.delete();
    await getFirestore().collection('users').doc(userId).update(update).catch(e => console.warn('token cleanup failed', e));
  }
  return res.successCount;
}
