import type { Metadata } from "next";
import { AdminCustomerDetailClient } from "@/components/admin/AdminCustomerDetailClient";

export const metadata: Metadata = {
  title: "Admin Customer Details",
};

export default function AdminCustomerDetailPage() {
  return <AdminCustomerDetailClient />;
}
