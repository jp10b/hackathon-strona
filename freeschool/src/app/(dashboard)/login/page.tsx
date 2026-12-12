import type { Metadata } from "next";
import { Suspense } from "react";
import { GlassScene } from "@/components/GlassScene";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Logowanie · freeschool" };

export default function LoginPage() {
  return (
    <GlassScene>
      <main className="relative grid min-h-screen place-items-center px-4">
        <Suspense>
          <LoginForm passwordEnabled={Boolean(process.env.ADMIN_PASSWORD)} />
        </Suspense>
      </main>
    </GlassScene>
  );
}
