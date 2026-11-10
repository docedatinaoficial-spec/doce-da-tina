import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { salesDescriptionInput, salesDescriptionData } from './sales-description';

export const generateSalesDescription = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => salesDescriptionInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    if (roleError || !admin) return { ok: false as const, message: 'Sua conta não tem permissão para gerar descrições.', status: 403 };
    const { data: product, error } = await context.supabase.from('products')
      .select('name,category,yield_quantity,yield_unit,selling_price,notes').eq('id', data.productId).single();
    if (error || !product) return { ok: false as const, message: 'Produto não encontrado. Atualize a lista e selecione um produto cadastrado.', status: 404 };
    const { data: recipe, error: recipeError } = await context.supabase.from('recipe_items')
      .select('ingredients(name)').eq('product_id', data.productId).eq('is_active', true);
    if (recipeError) return { ok: false as const, message: 'Não foi possível consultar a ficha técnica. Nenhuma descrição foi gerada.', status: 500 };
    const ingredients = (recipe ?? []).flatMap(item => item.ingredients?.name ? [item.ingredients.name] : []);
    const { getRequest } = await import('@tanstack/react-start/server');
    const { generateSalesText } = await import('./ai/sales-description.server');
    return generateSalesText(getRequest(), salesDescriptionData(product, ingredients, data));
  });