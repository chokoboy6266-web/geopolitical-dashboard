// @ts-nocheck
// Vercel Cron sends this header automatically when CRON_SECRET is set on the project.
export function isAuthorized(req: any): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.authorization === `Bearer ${secret}`;
}
