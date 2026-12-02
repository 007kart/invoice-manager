import Link from "next/link";
import { isDemoMode } from "@/lib/demo";
import { DemoLogin } from "./demo-login";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }) {
  const { next } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-1 text-sm text-slate-600">Use the email and password for your company workspace.</p>
      <LoginForm next={typeof next === "string" ? next : undefined} />
      {isDemoMode() ? <DemoLogin /> : null}
      <p className="mt-6 text-center text-sm text-slate-600">
        New here?{" "}
        <Link href="/register" className="font-medium text-teal-700 underline">
          Create a company workspace
        </Link>
      </p>
    </>
  );
}
