'use client';

import { api, saveSession } from './api';

export type Business = {
  id: string;
  name: string;
  businessType: string | null;
  simpleMode: boolean;
  createdAt: string;
  branchCount: number;
  activationCodes: string;
  ownerName: string | null;
  ownerEmail: string | null;
  salesCount: number;
  lastSaleAt: string | null;
  /** Empresa en la que estás ahora. */
  isCurrent: boolean;
  /** Tu propia empresa. */
  isHome: boolean;
};

export function listBusinesses(): Promise<Business[]> {
  return api('/platform/businesses');
}

/** Cambia a otra empresa (con permisos completos) o vuelve a la tuya. Recarga el panel ya dentro. */
export async function enterBusiness(id: string, to = '/dashboard') {
  const data = await api(`/platform/businesses/${id}/enter`, { method: 'POST' });
  saveSession(data);
  window.location.assign(to);
}
