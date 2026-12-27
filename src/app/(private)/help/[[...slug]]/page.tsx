import Link from "next/link";
import { Suspense } from "react";
import { notFound, unstable_rethrow } from "next/navigation";
import { HelpCenter } from "@/components/help/Help";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { Alert } from "@/components/ui/Alert";
import { isTopic } from "@/content/help";
import { requirePrivatePage } from "@/server/auth/private-page";

export const metadata = { title: "Centro de ayuda" };
type Props = { params: Promise<{ slug?: string[] }> };

export default function HelpPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="m-auto p-6">Verificando sesión…</p>}>
    <Directory params={params} />
  </Suspense>;
}

async function Directory({ params }: Props) {
  let access;
  try {
    access = await requirePrivatePage("/help");
  } catch (error) {
    unstable_rethrow(error);
    return <main className="m-auto p-6"><Alert variant="error" role="alert">No se pudo verificar la sesión.</Alert>
      <Link href="/help" className="text-primary underline">Volver a consultar</Link></main>;
  }
  const { slug = [] } = await params;
  const [topic] = slug;
  if (slug.length > 1 || (topic !== undefined && !isTopic(topic))) notFound();
  return <PrivateLayout navigation={access.navigation} name={access.user.firstName + " " + access.user.lastName}>
    <HelpCenter topic={topic} />
  </PrivateLayout>;
}
