import Link from "next/link";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Create a workspace" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-xl font-semibold">Create a company workspace</h1>
      <p className="mt-1 text-sm text-slate-600">You become the admin. Add accountants from the Team page afterwards.</p>
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-teal-700 underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
