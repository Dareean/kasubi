"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const configured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSubmitting(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErrorMessage("Email atau kata sandi tidak sesuai.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setErrorMessage("Layanan login belum dapat dihubungi. Periksa konfigurasi Supabase.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-panel" aria-labelledby="login-title">
        <Link className="brand-lockup" href="/" aria-label="Kasubi, halaman utama">
          <span className="brand-mark" aria-hidden="true">K</span>
          <span>Kasubi</span>
        </Link>
        <p className="eyebrow">SMART COOP</p>
        <h1 id="login-title">Masuk ke dashboard</h1>
        <p className="muted-copy">Pantau kondisi kandang dari satu tempat.</p>

        {!configured && (
          <p className="inline-notice" role="status">
            Supabase belum dikonfigurasi. Isi variabel di .env.local untuk mengaktifkan login.
          </p>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="password">Kata sandi</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          <button className="primary-button" type="submit" disabled={!configured || submitting}>
            {submitting ? "Memeriksa..." : "Masuk"}
          </button>
        </form>
        <p className="login-footnote">Akun dibuat oleh admin. Pendaftaran mandiri tidak tersedia.</p>
      </section>
    </main>
  );
}
