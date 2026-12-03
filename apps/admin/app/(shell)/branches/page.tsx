import { redirect } from 'next/navigation';

/** Sucursales ahora vive en Ajustes (junto con el código de la caja). */
export default function BranchesPage() {
  redirect('/settings');
}
