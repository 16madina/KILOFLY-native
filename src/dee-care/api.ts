import { Platform } from 'react-native';

import { deeCare } from './config';

export type SupportConfig = {
  app: { id: string; name: string };
  assistantName: string;
  voice: { available: boolean; maxCallSeconds: number };
  email: string | null;
  humanSupport: { openNow: boolean };
  ticketResponseDelay: { minHours: number; maxHours: number };
  ticketCategories: string[];
};

export type Ticket = {
  id: string;
  reference: string;
  app: { id: string; name: string | null };
  subject: string;
  category: string;
  status: 'open' | 'pending' | 'resolved' | 'closed';
  source: 'call' | 'message' | 'email';
  createdAt: string;
  updatedAt: string;
  description?: string | null;
};

export type TicketMessage = { id: string; author: 'user' | 'staff' | 'assistant' | 'system'; body: string; createdAt: string };

export type StartedCall = {
  callId: string;
  livekit: { url: string; token: string; room: string };
  maxSeconds: number;
  assistantName: string;
};

/** Erreur renvoyée par l'API, avec un message déjà rédigé pour l'utilisateur. */
export class DeeCareError extends Error {
  code: string;
  /** L'API conseille de proposer la réclamation écrite à la place. */
  fallbackToTicket: boolean;
  constructor(code: string, message: string, fallbackToTicket = false) {
    super(message);
    this.code = code;
    this.fallbackToTicket = fallbackToTicket;
  }
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const cfg = deeCare();
  const token = await cfg.getToken();
  if (!token) throw new DeeCareError('unauthorized', 'Connectez-vous pour contacter le support.');
  let res: Response;
  try {
    res = await fetch(`${cfg.apiUrl}${path}`, {
      method,
      headers: {
        'x-dee-app': cfg.appId,
        authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new DeeCareError('network', 'Pas de connexion internet. Réessayez dans un instant.');
  }
  const json = (await res.json().catch(() => null)) as { error?: { code: string; message: string }; fallback?: string } | null;
  if (!res.ok || !json) {
    throw new DeeCareError(
      json?.error?.code ?? 'internal_error',
      json?.error?.message ?? 'Une erreur est survenue. Veuillez réessayer.',
      json?.fallback === 'ticket',
    );
  }
  return json as T;
}

export const deeCareApi = {
  config: () => request<SupportConfig>('GET', '/v1/support/config'),
  startCall: () =>
    request<StartedCall>('POST', '/v1/calls', {
      consent: true,
      platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
      appVersion: deeCare().appVersion,
    }),
  endCall: (callId: string) => request<{ ok: true }>('POST', `/v1/calls/${callId}/end`),
  tickets: () => request<{ tickets: Ticket[] }>('GET', '/v1/tickets'),
  ticket: (id: string) => request<{ ticket: Ticket; messages: TicketMessage[] }>('GET', `/v1/tickets/${id}`),
  createTicket: (input: { subject: string; description: string; category?: string }) =>
    request<{ ticket: Ticket; responseDelay: { minHours: number; maxHours: number } }>('POST', '/v1/tickets', input),
  reply: (id: string, body: string) => request<{ message: TicketMessage }>('POST', `/v1/tickets/${id}/messages`, { body }),
};
