import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  attemptId: z.uuid(),
  violationType: z.enum([
    "copy",
    "cut",
    "paste",
    "context_menu",
    "tab_hidden",
    "window_blur",
    "fullscreen_exit",
    "page_exit",
  ]),
});

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid violation report." }, { status: 400 });

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });

  const { error } = await supabase.rpc("flag_exam_violation", {
    p_attempt: parsed.data.attemptId,
    p_violation_type: parsed.data.violationType,
  });
  if (error) {
    if (error.message.includes("attempt not found")) {
      return NextResponse.json({ error: "Exam attempt not found." }, { status: 404 });
    }
    return NextResponse.json({ error: "The violation could not be recorded." }, { status: 500 });
  }

  return NextResponse.json({ submitted: true });
}
