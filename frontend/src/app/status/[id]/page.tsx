import type { Metadata } from "next";
import { StatusDetailClient } from "@/components/StatusDetailClient";

export const metadata: Metadata = {
  title: "Registration Status",
};

export default function StatusDetailPage() {
  return <StatusDetailClient />;
}
