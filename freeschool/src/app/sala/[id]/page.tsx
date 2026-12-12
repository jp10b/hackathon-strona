import { Suspense } from "react";
import { Dashboard } from "@/components/Dashboard";
import { DashboardSkeleton } from "@/components/States";

export default function RoomPage({ params }: PageProps<"/sala/[id]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Room params={params} />
    </Suspense>
  );
}

async function Room({ params }: { params: PageProps<"/sala/[id]">["params"] }) {
  const { id } = await params;
  return <Dashboard roomId={id} />;
}
