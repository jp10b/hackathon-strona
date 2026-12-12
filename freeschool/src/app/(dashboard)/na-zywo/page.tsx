import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LiveUno } from "@/components/LiveUno";
import { DashboardSkeleton } from "@/components/States";

export const metadata: Metadata = { title: "Na żywo z UNO · freeschool" };

/** Panel jak /dashboard, z danymi prosto z UNO R4 (bez bazy) – renderowany na żądanie, zegar działa od razu. */
async function Live() {
  await connection();
  return <LiveUno />;
}

export default function Page() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Live />
    </Suspense>
  );
}
