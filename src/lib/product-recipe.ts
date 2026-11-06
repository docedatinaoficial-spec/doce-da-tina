export const PRODUCT_CATEGORIES = [
  ['bolos', 'Bolos'], ['tortas', 'Tortas'], ['doces_tradicionais', 'Doces tradicionais'],
  ['sobremesas', 'Sobremesas'], ['salgados', 'Salgados'], ['outros', 'Outros'],
] as const;
export const YIELD_UNITS = [['unidade', 'unidade'], ['fatia', 'fatia'], ['cento', 'cento'], ['kg', 'kg'], ['porcao', 'porção']] as const;
export const RECIPE_UNITS = ['g', 'kg', 'ml', 'litro', 'unidade'] as const;
export const catLabel = (value: string) => PRODUCT_CATEGORIES.find(([v]) => v === value)?.[1] ?? value;
export const yieldUnitLabel = (value: string) => YIELD_UNITS.find(([v]) => v === value)?.[1] ?? value;
export const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
export const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
export function parseDecimal(value: string): number {
  const s = value.trim();
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(s)) return NaN;
  return Number(s.replace(/\./g, '').replace(',', '.'));
}
export const decimalText = (value: number | null) => value == null ? '' : String(value).replace('.', ',');
export type ProductForm = { name: string; category: string; yield_quantity: string; yield_unit: string; selling_price: string; prep_time_minutes: string; notes: string };
export function validateProduct(form: ProductForm, products: { id: string; name: string }[], id?: string): string | null {
  if (!form.name.trim() || form.name.trim().length > 150) return 'Informe um nome com até 150 caracteres.';
  if (products.some(p => p.id !== id && p.name.trim().toLocaleLowerCase('pt-BR') === form.name.trim().toLocaleLowerCase('pt-BR'))) return 'Já existe um produto com esse nome.';
  if (!PRODUCT_CATEGORIES.some(([v]) => v === form.category)) return 'Escolha uma categoria.';
  const quantity = parseDecimal(form.yield_quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return 'O rendimento deve ser maior que zero (ex.: 2,5).';
  if (!YIELD_UNITS.some(([v]) => v === form.yield_unit)) return 'Escolha a unidade de rendimento.';
  if (form.selling_price.trim() && (!Number.isFinite(parseDecimal(form.selling_price)) || parseDecimal(form.selling_price) < 0)) return 'O preço deve ser um número não negativo (ex.: 15,90).';
  if (form.prep_time_minutes.trim() && (!/^\d+$/.test(form.prep_time_minutes.trim()) || Number(form.prep_time_minutes) > 2147483647)) return 'O tempo deve ser um número inteiro não negativo de minutos.';
  if (form.notes.length > 2000) return 'As observações podem ter até 2000 caracteres.';
  return null;
}
export type UnitFactor = { dimension: string; factor: number };
export type RecipeLink = { id: string; ingredient_id: string; is_active: boolean };
export function validateRecipe(quantity: string, from: UnitFactor | undefined, to: UnitFactor | undefined, ingredientActive: boolean, links: RecipeLink[], ingredientId: string, editingId?: string): string | null {
  if (!ingredientId) return 'Escolha um ingrediente.';
  if (!editingId && !ingredientActive) return 'Selecione apenas ingredientes ativos.';
  if (links.some(i => i.ingredient_id === ingredientId && i.is_active && i.id !== editingId)) return 'Este ingrediente já está na ficha técnica.';
  const q = parseDecimal(quantity);
  if (!Number.isFinite(q) || q <= 0) return 'A quantidade deve ser maior que zero (ex.: 200 ou 0,5).';
  if (!from || !to || from.dimension !== to.dimension) return 'Escolha uma unidade compatível com o ingrediente.';
  return null;
}
export function proportionalCost(quantity: number, from: UnitFactor | undefined, to: UnitFactor | undefined, replacement: number | null | undefined): number | null {
  if (!from || !to || from.dimension !== to.dimension || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(from.factor) || from.factor <= 0 || !Number.isFinite(to.factor) || to.factor <= 0 || replacement == null || !Number.isFinite(replacement) || replacement < 0) return null;
  return quantity * from.factor / to.factor * replacement;
}
export function summarizeCosts(items: { is_active: boolean; cost: number | null }[], yieldQuantity: number) {
  const active = items.filter(i => i.is_active);
  const missing = active.filter(i => i.cost == null).length;
  const subtotal = active.reduce((sum, i) => sum + (i.cost ?? 0), 0);
  const total = active.length && !missing ? subtotal : null;
  return { missing, subtotal, total, perYield: total != null && Number.isFinite(yieldQuantity) && yieldQuantity > 0 ? total / yieldQuantity : null };
}
export function productError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  if (e?.code === '23505') return 'Nome ou ingrediente duplicado. Atualize a lista e confira os registros.';
  if (e?.code === '23514') return e.message?.includes('ativos') ? 'Selecione apenas ingredientes ativos.' : 'Confira quantidades, unidades e valores permitidos.';
  if (e?.code === '42501' || e?.code === 'PGRST301') return 'Sua conta não tem permissão para esta ação. Confira seu acesso.';
  return 'Não foi possível salvar. Confira sua conexão e tente novamente.';
}