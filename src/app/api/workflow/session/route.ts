import { NextResponse } from "next/server";
import {
  clearWorkflowSessionCookie,
  consumeWorkflowRateLimit,
  createWorkflowSession,
  deleteWorkflowSession,
  getClientAddress,
  getWorkflowSessionHash,
  isSameOriginRequest,
  isWorkflowCodeValid,
  workflowSessionCookie,
} from "@/lib/workflow-auth";

export async function GET(request: Request) {
  try {
    const sessionHash = await getWorkflowSessionHash(request);
    return NextResponse.json({ authenticated: sessionHash !== null });
  } catch {
    return NextResponse.json(
      { error: "Internal action authentication is unavailable. Check server configuration." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "This request must come from GrowwLens." }, { status: 403 });
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 2_000) {
      return NextResponse.json({ error: "The sign-in request is too large." }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "A valid sign-in request is required." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("code" in body) ||
    typeof body.code !== "string" ||
    body.code.length < 1 ||
    body.code.length > 200
  ) {
    return NextResponse.json({ error: "Enter the internal actions access code." }, { status: 400 });
  }

  try {
    const ip = getClientAddress(request);
    const allowed = await consumeWorkflowRateLimit(`login:${ip}`, 5, 15 * 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Try again in 15 minutes." },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    if (!isWorkflowCodeValid(body.code)) {
      return NextResponse.json({ error: "The access code is not correct." }, { status: 401 });
    }

    const token = await createWorkflowSession();
    const response = NextResponse.json({ authenticated: true });
    response.headers.set(
      "Set-Cookie",
      workflowSessionCookie(token, process.env.NODE_ENV === "production"),
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: "Internal action authentication is unavailable. Check server configuration." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "This request must come from GrowwLens." }, { status: 403 });
  }
  try {
    await deleteWorkflowSession(request);
    const response = NextResponse.json({ authenticated: false });
    response.headers.set(
      "Set-Cookie",
      clearWorkflowSessionCookie(process.env.NODE_ENV === "production"),
    );
    return response;
  } catch {
    return NextResponse.json(
      { error: "Could not end the internal actions session." },
      { status: 503 },
    );
  }
}
