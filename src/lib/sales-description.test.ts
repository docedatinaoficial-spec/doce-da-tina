import { describe, expect, it } from 'vitest';
import { salesDescriptionData, salesDescriptionInput } from './sales-description';

describe('descrição de venda', () => {
  const input = { productId: '11111111-1111-4111-8111-111111111111', audience: ' Famílias ', style: ' Acolhedor ' };
  it('exige um produto cadastrado identificado por UUID', () => {
    expect(salesDescriptionInput.safeParse({ ...input, productId: 'inventado' }).success).toBe(false);
  });
  it('exige público informado', () => {
    expect(salesDescriptionInput.safeParse({ ...input, audience: ' ' }).success).toBe(false);
  });
  it('exige estilo informado', () => {
    expect(salesDescriptionInput.safeParse({ ...input, style: ' ' }).success).toBe(false);
  });
  it('mantém os dados do produto e as preferências sem inventar preço', () => {
    const data = JSON.parse(salesDescriptionData({ name: 'Produto em memória', category: 'bolos', yield_quantity: 10, yield_unit: 'fatia', selling_price: null, notes: null }, ['Leite'], salesDescriptionInput.parse(input)));
    expect(data.produto.selling_price).toBeNull();
    expect(data.produto.yield_quantity).toBe(10);
    expect(data.ingredientes_da_ficha_ativa).toEqual(['Leite']);
    expect(data.publico).toBe('Famílias');
    expect(data.estilo).toBe('Acolhedor');
  });
});