import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export default function Home() {
  return <Suspense fallback={null}><HomeRedirect /></Suspense>;
}

async function HomeRedirect() {
  const session = await getSession();
  return redirect(session?.role === "manager" ? "/analytics" : session ? "/profile" : "/login");
}
