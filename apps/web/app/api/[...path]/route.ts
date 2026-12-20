import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedApiPath, isAllowedMethod, isSameOriginMutation } from '../../../src/lib/api-proxy.ts';

const SESSION_COOKIE = 'episode_session';
const TIMEOUT_MS = 10_000;

type RouteContext = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  if (!isAllowedMethod(request.method)) {
    return NextResponse.json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' } }, { status: 405 });
  }
  const { path } = await context.params;
  const apiPath = `/${path.join('/')}`;
  if (!isAllowedApiPath(apiPath)) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, { status: 404 });
  }
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || request.nextUrl.protocol.replace(/:$/, '');
  if (
    !isSameOriginMutation({
      method: request.method,
      origin: request.headers.get('origin'),
      host: request.headers.get('host'),
      protocol,
      fetchSite: request.headers.get('sec-fetch-site'),
    })
  ) {

    return NextResponse.json({ error: { code: 'FORBIDDEN_ORIGIN', message: 'Cross-site request refused.' } }, { status: 403 });
  }

  const baseUrl = process.env.EPISODE_API_URL;
  if (!baseUrl) {
    return NextResponse.json({ error: { code: 'NOT_CONFIGURED', message: 'API is not configured.' } }, { status: 503 });
  }

  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (!session) {
    return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in required.' } }, { status: 401 });
  }

  const headers: Record<string, string> = { accept: 'application/json', cookie: `${SESSION_COOKIE}=${session}` };
  const body = request.method === 'GET' ? undefined : await request.text();
  if (body !== undefined) headers['content-type'] = 'application/json';

  try {
    const upstream = await fetch(`${baseUrl}${apiPath}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'manual',
    });
    const response = new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    });
    const requestId = upstream.headers.get('x-request-id');
    if (requestId) response.headers.set('x-request-id', requestId);
    return response;
  } catch {
    return NextResponse.json({ error: { code: 'UPSTREAM_UNAVAILABLE', message: 'The service could not be reached.' } }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
