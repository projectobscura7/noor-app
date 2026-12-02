import { getDb } from '@/lib/db';
import { getClientIp } from '@/lib/rate-limit';
import { randomBytes } from 'crypto';

export interface ClientInfo {
  ip: string;
  userAgent: string;
  deviceInfo: string;
  location?: string;
}

export function getClientInfo(req: Request | { headers: Record<string, string | string[] | undefined> }): ClientInfo {
  // One trust policy for every caller: only proxies appended by
  // TRUSTED_PROXY_COUNT are honored. Reading the left-most XFF blindly let a
  // client spoof the IP stored on its session/audit rows.
  const ip = getClientIp(req as Request | { headers: Record<string, unknown> });

  // Handle both Web Request API and Node.js IncomingMessage-style objects
  let userAgent: string;
  if (req && typeof req.headers?.get === 'function') {
    userAgent = req.headers.get('user-agent') || 'unknown';
  } else {
    const headers = (req?.headers as Record<string, string | string[] | undefined>) || {};
    userAgent = (typeof headers['user-agent'] === 'string' ? headers['user-agent']
      : Array.isArray(headers['user-agent']) ? headers['user-agent'][0]
      : 'unknown');
  }

  const deviceInfo = parseDeviceInfo(userAgent);

  return { ip, userAgent, deviceInfo, location: undefined };
}

function parseDeviceInfo(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  
  // Browser
  let browser = 'Unknown';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome') && !ua.includes('edg/')) browser = 'Chrome';
  else if (ua.includes('firefox')) browser = 'Firefox';
  else if (ua.includes('safari') && !ua.includes('chrome')) browser = 'Safari';
  else if (ua.includes('opera') || ua.includes('opr/')) browser = 'Opera';
  
  // OS
  let os = 'Unknown';
  if (ua.includes('windows nt 10.0')) os = 'Windows 10/11';
  else if (ua.includes('windows nt 6.3')) os = 'Windows 8.1';
  else if (ua.includes('windows nt 6.2')) os = 'Windows 8';
  else if (ua.includes('windows nt 6.1')) os = 'Windows 7';
  else if (ua.includes('mac os x')) os = 'macOS';
  else if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('linux')) os = 'Linux';
  
  // Device type
  let device = 'Desktop';
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) device = 'Mobile';
  else if (ua.includes('tablet') || ua.includes('ipad')) device = 'Tablet';
  
  return `${browser} on ${os} (${device})`;
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export async function createUserSession(
  userId: string,
  clientInfo: ClientInfo,
  rememberMe: boolean
): Promise<string> {
  const db = getDb();
  const token = generateSessionToken();

  // Session expires in 30 days if rememberMe, otherwise 7 days
  const expiresAt = new Date(Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000);

  const created = await db.userSession.create({
    data: {
      userId,
      token,
      ip: clientInfo.ip,
      userAgent: clientInfo.userAgent,
      deviceInfo: clientInfo.deviceInfo,
      location: clientInfo.location,
      expiresAt,
    },
  });

  // The session id travels inside the next-auth JWT (lib/auth.ts jwt callback)
  // so revocation can be enforced per device.
  return created.id;
}

export async function revokeUserSession(sessionId: string, userId: string): Promise<boolean> {
  const db = getDb();
  const session = await db.userSession.findUnique({ where: { id: sessionId } });
  
  if (!session || session.userId !== userId) return false;
  
  await db.userSession.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
  
  return true;
}

export async function revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<number> {
  const db = getDb();
  const result = await db.userSession.updateMany({
    where: {
      userId,
      revokedAt: null,
      id: exceptSessionId ? { not: exceptSessionId } : undefined,
    },
    data: { revokedAt: new Date() },
  });
  
  return result.count;
}

export async function validateSessionToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  const db = getDb();
  const session = await db.userSession.findUnique({
    where: { token },
    select: { id: true, userId: true, expiresAt: true, revokedAt: true },
  });
  
  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    return null;
  }
  
  // Update last active
  await db.userSession.update({
    where: { id: session.id },
    data: { lastActive: new Date() },
  });
  
  return { userId: session.userId, sessionId: session.id };
}

export async function cleanupExpiredSessions(): Promise<number> {
  const db = getDb();
  const result = await db.userSession.deleteMany({
    where: {
      expiresAt: { lt: new Date() },
    },
  });
  return result.count;
}