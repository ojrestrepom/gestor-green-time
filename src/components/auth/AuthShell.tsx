import Image from "next/image";
import type { ReactNode } from "react";
import { BRANDING } from "@/constants/branding";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid flex-1 grid-rows-[auto_1fr] bg-surface wrap-anywhere lg:grid-cols-2 lg:grid-rows-1">
      <header className="flex flex-col items-center justify-center bg-primary-hover px-5 py-6 text-center text-surface sm:py-10 lg:p-12">
        <div className="w-16 max-w-full rounded-full bg-surface p-1.5 sm:w-20 lg:w-44 lg:p-4">
          <Image
            src={BRANDING.logo}
            alt=""
            width={409}
            height={409}
            unoptimized
            className="h-auto w-full"
          />
        </div>
        <p className="mt-3 text-xl font-semibold tracking-tight sm:text-2xl lg:mt-8 lg:text-4xl">
          {BRANDING.name}
        </p>
        <p className="mt-1 text-sm text-primary-soft lg:mt-3 lg:text-lg">
          {BRANDING.description}
        </p>
        <div aria-hidden="true" className="my-7 hidden h-px w-12 bg-primary-soft/50 lg:block" />
        <p className="mt-2 font-medium lg:mt-0 lg:text-xl">{BRANDING.tagline}</p>
      </header>
      <div className="flex min-w-0 items-center justify-center px-5 py-8 sm:p-12">
        <div className="w-full max-w-[25rem]">{children}</div>
      </div>
    </main>
  );
}
