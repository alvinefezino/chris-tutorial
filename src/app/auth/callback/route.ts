import { NextResponse } from "next/server";
import { getPostLoginDestination } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) return NextResponse.redirect(`${origin}/login?error=auth_callback`);

      const result = await getPostLoginDestination(supabase, user.id, searchParams.get("next"));
      if ("error" in result) return NextResponse.redirect(`${origin}/login?error=role_lookup`);
      return NextResponse.redirect(`${origin}${result.destination}`);
    }
  }
  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
