"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({
  className,
  children,
  title,
}: {
  className?: string;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-night/80" />
      <Dialog.Content
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-[min(22rem,90vw)] flex-col gap-6 bg-violet p-6 shadow-2xl",
          className,
        )}
      >
        <div className="flex items-center justify-between">
          <Dialog.Title className="font-heading text-2xl text-white">{title}</Dialog.Title>
          <Dialog.Close
            aria-label="Close menu"
            className="inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10"
          >
            <X className="size-6" />
          </Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">Site navigation</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
