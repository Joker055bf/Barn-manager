import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { adminReady } from './_firebaseAdmin.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

// Server side of the one-time migration of legacy accounts (plaintext `password` on the users doc,
// no Firebase Auth identity). It used to run in the browser, which required the Firestore rules to
// let signed-out visitors list `users` — exposing every account. Now only this endpoint (Admin SDK)
// reads those documents, and it only ever returns the sign-in email of the account it verified.
//
// POST { username, password } -> 200 { authEmail } | 401 invalid | 404 not a legacy account

const SYNTHETIC_DOMAIN = 'accounts.rai-barn.app';
const pad = (pw: string) => `rai:${pw}`;
const syntheticEmail = (userId: string) => `${userId}@${SYNTHETIC_DOMAIN}`.toLowerCase();
const looksLikeEmail = (s?: string) => !!s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

// Small per-instance throttle against password guessing (best effort on serverless).
const attempts = new Map<string, { count: number; until: number }>();
const throttled = (key: string) => {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.until < now) { attempts.set(key, { count: 1, until: now + 10 * 60_000 }); return false; }
  a.count++;
  return a.count > 10;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  if (!adminReady()) return res.status(500).json({ error: 'Firebase Admin SDK not initialized' });

  const username = String(req.body?.username ?? '').trim().slice(0, 100);
  const password = String(req.body?.password ?? '').slice(0, 200);
  if (!username || !password) return res.status(400).json({ error: 'Missing credentials' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (throttled(`u:${username.toLowerCase()}`) || (ip && throttled(`ip:${ip}`))) {
    return res.status(429).json({ error: 'Too many attempts' });
  }

  try {
    const db = getFirestore();
    let found: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    for (const candidate of Array.from(new Set([username, username.toLowerCase()]))) {
      const snap = await db.collection('users').where('username', '==', candidate).limit(1).get();
      if (!snap.empty) { found = snap.docs[0]; break; }
    }
    if (!found) return res.status(404).json({ error: 'Not found' });

    const data = found.data();
    const userId = found.id;
    // Already migrated (possibly part-way): the client signs in with this email and repairs the rest.
    if (data.authEmail && !('password' in data)) return res.status(200).json({ authEmail: data.authEmail });
    if (typeof data.password !== 'string' || data.password !== password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const auth = getAuth();
    const preferred = data.role === 'owner' && looksLikeEmail(data.email) ? String(data.email).trim().toLowerCase() : syntheticEmail(userId);
    let authEmail = preferred;
    let uid: string;
    const createOrReuse = async (email: string) => {
      try {
        return (await auth.createUser({ email, password: pad(password) })).uid;
      } catch (e: any) {
        if (e?.code !== 'auth/email-already-exists') throw e;
        const existing = await auth.getUserByEmail(email);
        // Only reuse an Auth account an earlier attempt made for this very user.
        if (email !== syntheticEmail(userId) && data.authUid !== existing.uid) throw e;
        await auth.updateUser(existing.uid, { password: pad(password) });
        return existing.uid;
      }
    };
    try {
      uid = await createOrReuse(preferred);
    } catch (e) {
      if (preferred === syntheticEmail(userId)) throw e;
      authEmail = syntheticEmail(userId); // the owner's real email is taken by someone else
      uid = await createOrReuse(authEmail);
    }

    await found.ref.update({ authUid: uid, authEmail, password: FieldValue.delete(), legacyClaim: FieldValue.delete() });
    await db.collection('auth_links').doc(uid).set({ userId });
    const name = String(data.username || '').trim().toLowerCase();
    if (name) {
      const mapRef = db.collection('usernames').doc(name);
      const map = await mapRef.get();
      if (!map.exists || map.data()!.userId === userId) await mapRef.set({ userId, authEmail });
    }
    return res.status(200).json({ authEmail });
  } catch (error: any) {
    console.error('legacyLogin failed:', error?.code || error?.message);
    return res.status(500).json({ error: 'Migration failed' });
  }
}
