import type { Product } from './adapters';

export type Message = { type: 'TRY_ON'; product: Product; imageUrl?: string };

export interface TryOnAck {
  ok: boolean;
  error?: string;
}
