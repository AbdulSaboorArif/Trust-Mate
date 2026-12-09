import express from 'express';
import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_ROOT = path.resolve(__dirname, 'uploads', 'videos');
const IMAGE_UPLOAD_ROOT = path.resolve(__dirname, 'uploads', 'images');
const AUTH_STORE_DIR = path.resolve(__dirname, 'uploads');
const AUTH_ACCOUNTS_PATH = path.resolve(AUTH_STORE_DIR, '.auth-accounts.json');
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
fs.mkdirSync(IMAGE_UPLOAD_ROOT, { recursive: true });

const RUNTIME_SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_OWNER_EMAIL = (process.env.ADMIN_EMAIL || process.env.VITE_ADMIN_EMAIL || '').trim();

interface StoredAuthAccount {
  uid: string;
  email: string;
  fullName: string;
  role: 'customer' | 'provider';
  salt: string;
  passwordHash: string;
  createdAt: string;
}

function readFirebaseApiKey(): string {
  const envKey = (process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  if (envKey) return envKey;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return '';
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return (parsed.apiKey || '').trim();
  } catch {
    return '';
  }
}

function readStoredAccounts(): StoredAuthAccount[] {
  try {
    if (!AUTH_ACCOUNTS_PATH.startsWith(AUTH_STORE_DIR + path.sep)) return [];
    if (!fs.existsSync(AUTH_ACCOUNTS_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(AUTH_ACCOUNTS_PATH, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as StoredAuthAccount[]) : [];
  } catch {
    return [];
  }
}

function writeStoredAccounts(accounts: StoredAuthAccount[]) {
  if (!AUTH_ACCOUNTS_PATH.startsWith(AUTH_STORE_DIR + path.sep)) {
    throw new Error('Invalid auth storage path.');
  }
  fs.writeFileSync(AUTH_ACCOUNTS_PATH, JSON.stringify(accounts, null, 2), 'utf-8');
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function signSessionToken(payload: { uid: string; email: string; role: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 60 * 24 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

async function verifyFirebaseAdminToken(authHeader: string | undefined): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  const apiKey = readFirebaseApiKey();
  if (!idToken || !apiKey) return false;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: { email?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    return Boolean(
      ADMIN_OWNER_EMAIL &&
        user?.email &&
        user.emailVerified &&
        user.email.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
    );
  } catch {
    return false;
  }
}

const ALLOWED_VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogg']);
const MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  ogg: 'video/ogg',
};

const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

async function startServer() {
  const app = express();
  const port = process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;

  app.post(
    '/api/uploads/video',
    express.raw({
      type: ['video/*', 'application/octet-stream'],
      limit: '50mb',
    }),
    (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'Empty video file payload.' });
        }
        const rawExt = String(req.headers['x-file-ext'] || 'mp4')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const ext = ALLOWED_VIDEO_EXTS.has(rawExt) ? rawExt : 'mp4';
        const safeName = `work-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
        const targetPath = path.resolve(UPLOAD_ROOT, safeName);
        if (!targetPath.startsWith(UPLOAD_ROOT + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload path.' });
        }
        fs.writeFileSync(targetPath, body);
        return res.json({
          videoUrl: `/api/uploads/video/${safeName}`,
          fileName: safeName,
          sizeBytes: body.length,
        });
      } catch (err) {
        console.error('Video upload error:', err);
        return res.status(500).json({ error: 'Failed to store uploaded video.' });
      }
    }
  );

  app.get('/api/uploads/video/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(mp4|webm|mov|m4v|ogg)$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid video filename.' });
    }
    const resolvedPath = path.resolve(UPLOAD_ROOT, filename);
    if (!resolvedPath.startsWith(UPLOAD_ROOT + path.sep)) {
      return res.status(403).json({ error: 'Forbidden path.' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Video not found.' });
    }
    const ext = filename.split('.').pop() || 'mp4';
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'video/mp4');
    return res.sendFile(resolvedPath);
  });

  app.post(
    '/api/uploads/image',
    express.raw({
      type: ['image/*', 'application/octet-stream'],
      limit: '10mb',
    }),
    (req, res) => {
      try {
        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          return res.status(400).json({ error: 'Empty image file payload.' });
        }
        const rawExt = String(req.headers['x-file-ext'] || 'jpg')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const ext = ALLOWED_IMAGE_EXTS.has(rawExt) ? rawExt : 'jpg';
        const safeName = `doc-${Date.now()}-${crypto.randomUUID()}.${ext}`;
        const targetPath = path.resolve(IMAGE_UPLOAD_ROOT, safeName);
        if (!targetPath.startsWith(IMAGE_UPLOAD_ROOT + path.sep)) {
          return res.status(400).json({ error: 'Invalid upload path.' });
        }
        fs.writeFileSync(targetPath, body);
        return res.json({
          imageUrl: `/api/uploads/image/${safeName}`,
          fileName: safeName,
          sizeBytes: body.length,
        });
      } catch (err) {
        console.error('Image upload error:', err);
        return res.status(500).json({ error: 'Failed to store uploaded image.' });
      }
    }
  );

  app.get('/api/uploads/image/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      return res.status(400).json({ error: 'Invalid image filename.' });
    }
    const resolvedPath = path.resolve(IMAGE_UPLOAD_ROOT, filename);
    if (!resolvedPath.startsWith(IMAGE_UPLOAD_ROOT + path.sep)) {
      return res.status(403).json({ error: 'Forbidden path.' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Image not found.' });
    }
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    res.setHeader('Content-Type', IMAGE_MIME_BY_EXT[ext] || 'image/jpeg');
    return res.sendFile(resolvedPath);
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'trustmate' });
  });

  app.get('/api/integrations/status', (_req, res) => {
    const whatsappConfigured = Boolean(
      process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );
    res.json({
      whatsappConfigured,
      paymentGateways: ['Cash', 'Easypaisa', 'JazzCash', 'Bank Transfer'],
      gatewayVerificationMode: 'manual_and_webhook_ready',
    });
  });

  app.post('/api/whatsapp/notify', async (req, res) => {
    const { recipientPhone, message, bookingId } = req.body ?? {};
    if (
      typeof recipientPhone !== 'string' ||
      recipientPhone.trim().length < 7 ||
      typeof message !== 'string' ||
      message.trim().length < 3
    ) {
      return res.status(400).json({ error: 'Valid recipientPhone and message are required.' });
    }

    const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (token && phoneNumberId) {
      try {
        const cleanPhone = recipientPhone.replace(/[^\d]/g, '');
        const response = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: cleanPhone,
              type: 'text',
              text: { body: message.slice(0, 1000) },
            }),
          }
        );

        if (!response.ok) {
          const errText = await response.text();
          return res.status(502).json({
            delivered: false,
            mode: 'whatsapp_cloud',
            error: `WhatsApp Cloud API returned ${response.status}`,
            detail: errText.slice(0, 200),
          });
        }

        const data = (await response.json()) as { messages?: { id?: string }[] };
        return res.json({
          delivered: true,
          mode: 'whatsapp_cloud',
          simulated: false,
          messageId: data.messages?.[0]?.id ?? null,
          bookingId: typeof bookingId === 'string' ? bookingId : null,
        });
      } catch (error) {
        console.error('WhatsApp Cloud dispatch error:', error);
        return res.status(500).json({
          delivered: false,
          mode: 'whatsapp_cloud',
          error: 'Failed to connect to WhatsApp Business Cloud API.',
        });
      }
    }

    return res.json({
      delivered: true,
      mode: 'whatsapp_simulated',
      simulated: true,
      recipientPhone: recipientPhone.trim(),
      preview: message.slice(0, 300),
      bookingId: typeof bookingId === 'string' ? bookingId : null,
      note: 'Simulated WhatsApp notification (WhatsApp Business Cloud API credentials are not configured).',
    });
  });

  app.post('/api/payments/submit-reference', (req, res) => {
    const { bookingId, method, referenceNumber, amountPkr } = req.body ?? {};
    const validMethods = ['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash'];
    if (
      typeof bookingId !== 'string' ||
      !bookingId.trim() ||
      !validMethods.includes(method) ||
      typeof amountPkr !== 'number' ||
      amountPkr < 0
    ) {
      return res.status(400).json({ error: 'Invalid payment submission payload.' });
    }

    if (method !== 'Cash' && (typeof referenceNumber !== 'string' || referenceNumber.trim().length < 4)) {
      return res.status(400).json({
        error: 'A valid transaction reference (minimum 4 characters) is required for digital or bank transfers.',
      });
    }

    return res.json({
      bookingId: bookingId.trim(),
      method,
      paymentStatus: 'Pending Verification',
      verified: false,
      gatewayArchitecture: 'pakistani_psp_webhook_ready',
      message:
        method === 'Cash'
          ? 'Cash on completion selected. Provider will confirm receipt upon job completion.'
          : `${method} reference submitted. Payment remains Pending Verification until confirmed by provider or admin.`,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { email, password, fullName, role, uid } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== 'string' ||
      password.length < 6 ||
      password.length > 128 ||
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      (role !== 'customer' && role !== 'provider')
    ) {
      return res.status(400).json({
        error: 'Valid email, password (min 6 characters), full name, and role are required.',
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const accounts = readStoredAccounts();
    const existing = accounts.find((a) => a.email === cleanEmail);
    const validCustomUid =
      typeof uid === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(uid.trim())
        ? uid.trim()
        : null;

    if (existing) {
      // Allow re-verifying/updating only if matching password or return clear duplicate error
      const checkHash = hashPasswordScrypt(password, existing.salt);
      const matches = crypto.timingSafeEqual(
        Buffer.from(checkHash, 'hex'),
        Buffer.from(existing.passwordHash, 'hex')
      );
      if (!matches) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please sign in with your password.',
        });
      }
      const nextUid = validCustomUid || existing.uid;
      existing.uid = nextUid;
      existing.fullName = fullName.trim().slice(0, 100);
      existing.role = role;
      writeStoredAccounts(accounts);
      return res.json({
        account: {
          uid: existing.uid,
          email: existing.email,
          fullName: existing.fullName,
          role: existing.role,
        },
        token: signSessionToken({ uid: existing.uid, email: existing.email, role: existing.role }),
      });
    }

    const newUid =
      validCustomUid ||
      `${role === 'provider' ? 'prov' : 'cust'}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPasswordScrypt(password, salt);

    const record: StoredAuthAccount = {
      uid: newUid,
      email: cleanEmail,
      fullName: fullName.trim().slice(0, 100),
      role,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    accounts.push(record);
    writeStoredAccounts(accounts);

    return res.status(201).json({
      account: {
        uid: record.uid,
        email: record.email,
        fullName: record.fullName,
        role: record.role,
      },
      token: signSessionToken({ uid: record.uid, email: record.email, role: record.role }),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const accounts = readStoredAccounts();
    const found = accounts.find((a) => a.email === cleanEmail);
    if (!found) {
      return res.status(404).json({ error: 'No registered credential account found for this email.' });
    }

    const computedHash = hashPasswordScrypt(password, found.salt);
    const valid = crypto.timingSafeEqual(
      Buffer.from(computedHash, 'hex'),
      Buffer.from(found.passwordHash, 'hex')
    );
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect password for this email address.' });
    }

    return res.json({
      account: {
        uid: found.uid,
        email: found.email,
        fullName: found.fullName,
        role: found.role,
      },
      token: signSessionToken({ uid: found.uid, email: found.email, role: found.role }),
    });
  });

  app.post('/api/auth/reset-test-accounts', async (req, res) => {
    const authorized = await verifyFirebaseAdminToken(req.headers.authorization);
    if (!authorized) {
      return res.status(403).json({ error: 'Verified Super Admin token required.' });
    }
    writeStoredAccounts([]);
    return res.json({ ok: true, cleared: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`TrustMate server running on http://0.0.0.0:${port}`);
  });
}

startServer();
