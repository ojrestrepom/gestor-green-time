import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { Alert } from "@/components/ui/Alert";
import { UserDirectory } from "@/components/users/UserDirectory";
import { requirePrivatePage } from "@/server/auth/private-page";

export const metadata = { title: "Usuarios" };

export default function UsersPage() {
  return (
    <Suspense fallback={<p role="status" className="m-auto p-6">Verificando sesión…</p>}>
      <Directory />
    </Suspense>
  );
}

async function Directory() {
  let access;
  try {
    access = await requirePrivatePage("/admin/users");
  } catch (error) {
    unstable_rethrow(error);
    return (
      <main className="m-auto grid max-w-md gap-4 p-6">
        <Alert variant="error" role="alert">No se pudo verificar la sesión.</Alert>
        <a href="/admin/users" className="font-medium text-primary underline">Volver a consultar</a>
      </main>
    );
  }
  return (
    <PrivateLayout navigation={access.navigation} name={`${access.user.firstName} ${access.user.lastName}`}>
      <UserDirectory />
    </PrivateLayout>
  );
}
