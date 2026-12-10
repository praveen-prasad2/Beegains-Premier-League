"use client";

import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-page flex flex-col items-start gap-4 py-24" role="alert">
      <h1 className="font-heading text-5xl text-white">Rain stopped play</h1>
      <p className="text-lg text-mist">Something went wrong loading this page.</p>
      <Button size="lg" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
