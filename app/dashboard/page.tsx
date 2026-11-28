import { redirect } from "next/navigation";
import Link from "next/link";
import { Dashboard } from "@/components/dashboard";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <main className="setup-shell">
        <div className="setup-card">
          <Link className="brand-lockup" href="/">
            <span className="brand-mark" aria-hidden="true">K</span>
            <span>Kasubi</span>
          </Link>
          <p className="eyebrow">KONFIGURASI DIPERLUKAN</p>
          <h1>Hubungkan Supabase untuk membuka dashboard</h1>
          <p className="muted-copy">
            Isi variabel Supabase di .env.local, jalankan migration, lalu siapkan akun melalui
            skrip seed.
          </p>
          <Link className="text-link" href="/login">Ke halaman masuk</Link>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  return <Dashboard userEmail={user.email ?? ""} />;
}
