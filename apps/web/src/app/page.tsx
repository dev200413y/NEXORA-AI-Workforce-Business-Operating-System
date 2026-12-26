"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingPanel } from "@/components/state-panels";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/studio");
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FFF8F6] p-6">
      <LoadingPanel label="Opening NEXORA Studio..." />
    </div>
  );
}
