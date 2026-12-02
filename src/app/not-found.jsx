import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-slate-600">It may have been removed, or it belongs to another company.</p>
      <Link href="/dashboard" className="mt-6 inline-block text-sm font-medium text-teal-700 underline">
        Go to the dashboard
      </Link>
    </div>
  );
}
