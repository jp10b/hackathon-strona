import { connection } from "next/server";
import { Suspense } from "react";
import { SchoolView } from "@/components/school/SchoolView";
import { DashboardSkeleton } from "@/components/States";

export default function Page() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <School />
    </Suspense>
  );
}

/** Widok żyje danymi na żywo (czas, „X s temu”) – renderujemy go przy każdym żądaniu. */
async function School() {
  await connection();
  return <SchoolView />;
}
