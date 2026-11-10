import { z } from 'zod';

export const salesDescriptionInput = z.object({
  productId: z.string().uuid('Selecione um produto cadastrado.'),
  audience: z.string().trim().min(1, 'Informe o público desejado.').max(300),
  style: z.string().trim().min(1, 'Informe o estilo desejado.').max(300),
});

export type SalesDescriptionInput = z.infer<typeof salesDescriptionInput>;

export type SalesProduct = {
  name: string; category: string; yield_quantity: number; yield_unit: string;
  selling_price: number | null; notes: string | null;
};

export function salesDescriptionData(product: SalesProduct, ingredients: string[], input: Pick<SalesDescriptionInput, 'audience' | 'style'>) {
  return JSON.stringify({ produto: product, ingredientes_da_ficha_ativa: ingredients, publico: input.audience, estilo: input.style });
}