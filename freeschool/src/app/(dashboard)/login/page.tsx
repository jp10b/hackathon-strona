import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginCollage } from "./LoginCollage";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Logowanie · freeschool" };

export default function LoginPage() {
  return (
    <div className="theme-dark grid min-h-dvh bg-[#141414] lg:grid-cols-2">
      <main className="grid place-items-center px-5 py-12">
        <Suspense>
          <LoginForm passwordEnabled={Boolean(process.env.ADMIN_PASSWORD)} />
        </Suspense>
      </main>
      <LoginCollage />
    </div>
  );
}
