import { handleMail } from '../server/mail.js';

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Ungültige Anfrage' }, { status: 400 });
  }
  const result = await handleMail(body);
  return Response.json(result.body, { status: result.status, headers: { 'Cache-Control': 'no-store' } });
}
