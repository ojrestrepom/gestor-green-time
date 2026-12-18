import Image from "next/image";
import { BRANDING } from "@/constants/branding";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-surface px-6 py-12 text-center font-sans">
      <Image
        src={BRANDING.logo}
        alt={BRANDING.companyName}
        width={409}
        height={409}
        unoptimized
        className="h-auto w-40 max-w-full sm:w-48"
      />
      <h1 className="mt-8 text-3xl font-semibold tracking-tight text-primary-hover sm:text-4xl">
        {BRANDING.name}
      </h1>
      <p className="mt-2 text-lg text-secondary">{BRANDING.description}</p>
      <p className="mt-8 rounded-full bg-primary-soft px-4 py-2 text-sm font-medium text-primary-hover">
        Aplicativo en desarrollo
      </p>
    </main>
  );
}
