// Keeps the last counsellor dashboard so a page can show it at once while a fresh copy loads.
import { apiFetch } from './api';

let last: { token: string | null; data: any } | null = null;

export const lastCounsellorDashboard = (): any =>
  last && last.token === localStorage.getItem('accessToken') ? last.data : null;

export const fetchCounsellorDashboard = async (): Promise<any> => {
  const data = await apiFetch('/counsellor/dashboard', { cache: 'no-store' });
  last = { token: localStorage.getItem('accessToken'), data };
  return data;
};
