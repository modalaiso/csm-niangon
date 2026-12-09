"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

interface BackButtonProps {
  fallbackHref: string;
  className: string;
  children?: ReactNode;
}

export function BackButton(props: Readonly<BackButtonProps>) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
        } else {
          router.push(props.fallbackHref);
        }
      }}
      className={props.className}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {props.children ?? "Retour"}
    </button>
  );
}
