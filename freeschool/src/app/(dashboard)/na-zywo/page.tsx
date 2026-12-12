import type { Metadata } from "next";
import { LiveUno } from "@/components/LiveUno";

export const metadata: Metadata = { title: "Na żywo z UNO · freeschool" };

export default function Page() {
  return <LiveUno />;
}
