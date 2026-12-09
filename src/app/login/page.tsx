"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/bootstrap-admin")
      .then((r) => r.json())
      .then((d) => setNeedsBootstrap(Boolean(d.needsBootstrap)))
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (authErr) {
      setError(authErr.message);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/bootstrap-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, full_name: fullName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to initialize admin");
      setLoading(false);
      return;
    }
    const supabase = createClient();
    await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#016AB9] text-[#FFC872]">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            Celestials Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            The Celestials · Enterprise Inventory & Operations
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {needsBootstrap
                ? "Create First Admin Account"
                : "Sign in to your account"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {needsBootstrap && (
              <div className="mb-4 flex items-start gap-2 rounded-md border border-[#FFC872] bg-[#FEE2B3]/40 p-3 text-xs text-slate-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#016AB9]" />
                <span>
                  No Administrator exists yet. Create the initial Admin account
                  below to unlock system setup.
                </span>
              </div>
            )}

            <form
              onSubmit={needsBootstrap ? handleBootstrapAdmin : handleLogin}
              className="space-y-4"
            >
              {needsBootstrap && (
                <div className="space-y-1">
                  <Label htmlFor="fullName">Full Name *</Label>
                  <Input
                    id="fullName"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Mercer"
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@thecelestials.com"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="password">Password *</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>

              {error && (
                <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading
                  ? "Please wait..."
                  : needsBootstrap
                    ? "Create Admin & Sign In"
                    : "Sign In"}
              </Button>
            </form>

            {!needsBootstrap && (
              <div className="mt-4 text-center text-xs">
                <Link
                  href="/forgot-password"
                  className="text-[#016AB9] hover:underline"
                >
                  Forgot your password?
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
