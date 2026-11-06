import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { brl, num, RECIPE_UNITS, decimalText, parseDecimal, proportionalCost, summarizeCosts, validateRecipe, productError, yieldUnitLabel, type UnitFactor } from '@/lib/product-recipe';

type Recipe = Tables<'recipe_items'>;
type Editor = { id?: string; ingredient_id: string; quantity: string; unit: string; notes: string };
const emptyEditor: Editor = { ingredient_id: '', quantity: '', unit: '', notes: '' };

export function RecipePanel({ product }: { product: Tables<'products'> }) {
  const qc = useQueryClient();
  const key = ['product-recipe', product.id];
  const [editor, setEditor] = useState<Editor | null>(null);
  const [formError, setFormError] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  const [confirming, setConfirming] = useState<Recipe | null>(null);
  const ingredients = useQuery({ queryKey: ['recipe-ingredients'], queryFn: async () => {
    const { data, error } = await supabase.from('ingredients').select('id,name,stock_unit,is_active').order('name');
    if (error) throw error; return data;
  } });
  const factors = useQuery({ queryKey: ['recipe-unit-factors'], staleTime: Infinity, queryFn: async () => {
    const pairs = await Promise.all(RECIPE_UNITS.map(async unit => {
      const { data, error } = await supabase.rpc('unit_factor', { _unit: unit });
      if (error) throw error;
      const factor = data?.[0]; if (!factor) throw new Error('Unidade indisponível');
      return [unit, factor] as const;
    }));
    return Object.fromEntries(pairs) as Record<string, UnitFactor>;
  } });
  const recipe = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from('recipe_items').select('*').eq('product_id', product.id).order('created_at');
    if (error) throw error; return data;
  } });
  const costIds = Array.from(new Set((recipe.data ?? []).filter(r => r.is_active).map(r => r.ingredient_id))).sort();
  const costs = useQuery({ queryKey: ['recipe-costs', product.id, costIds], enabled: recipe.isSuccess, queryFn: async () => {
    const pairs = await Promise.all(costIds.map(async id => {
      const { data, error } = await supabase.rpc('get_ingredient_replacement_cost', { _ingredient_id: id });
      if (error) throw error; return [id, data == null ? null : Number(data)] as const;
    }));
    return Object.fromEntries(pairs) as Record<string, number | null>;
  } });
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ['recipe-costs', product.id] }); qc.invalidateQueries({ queryKey: ['products-recipe-counts', product.id] }); };
  const save = useMutation({ mutationFn: async (form: Editor) => {
    const existing = recipe.data?.find(r => r.ingredient_id === form.ingredient_id);
    const payload = { ingredient_id: form.ingredient_id, quantity: parseDecimal(form.quantity), unit: form.unit, notes: form.notes.trim() || null, is_active: true };
    const id = form.id ?? existing?.id;
    const result = id ? await supabase.from('recipe_items').update(payload).eq('id', id).eq('product_id', product.id).select('id').single()
      : await supabase.from('recipe_items').insert({ ...payload, product_id: product.id }).select('id').single();
    if (result.error) throw result.error;
  }, onSuccess: () => { toast.success('Ficha técnica atualizada.'); setEditor(null); refresh(); }, onError: e => setFormError(productError(e)) });
  const toggle = useMutation({ mutationFn: async (item: Recipe) => {
    const { error } = await supabase.from('recipe_items').update({ is_active: !item.is_active }).eq('id', item.id).eq('product_id', product.id).select('id').single();
    if (error) throw error;
    return !item.is_active;
  }, onSuccess: active => { toast.success(active ? 'Ingrediente reativado na ficha.' : 'Ingrediente removido da ficha. O vínculo foi preservado.'); setConfirming(null); refresh(); }, onError: e => toast.error(productError(e)) });
  const ingredient = ingredients.data?.find(i => i.id === editor?.ingredient_id);
  const submit = (e: FormEvent) => {
    e.preventDefault(); if (!editor) return;
    const error = validateRecipe(editor.quantity, factors.data?.[editor.unit], factors.data?.[ingredient?.stock_unit ?? ''], ingredient?.is_active ?? false, recipe.data ?? [], editor.ingredient_id, editor.id);
    if (error) return setFormError(error);
    if (editor.notes.length > 500) return setFormError('As observações podem ter até 500 caracteres.');
    setFormError(''); save.mutate(editor);
  };
  const ready = ingredients.isSuccess && recipe.isSuccess && factors.isSuccess;
  const getCost = (r: Recipe) => {
    const ing = ingredients.data?.find(i => i.id === r.ingredient_id);
    return proportionalCost(Number(r.quantity), factors.data?.[r.unit], factors.data?.[ing?.stock_unit ?? ''], costs.data?.[r.ingredient_id]);
  };
  const summary = summarizeCosts((recipe.data ?? []).map(r => ({ is_active: r.is_active, cost: getCost(r) })), Number(product.yield_quantity));
  const current = (recipe.data ?? []).filter(r => r.is_active);
  const removed = (recipe.data ?? []).filter(r => !r.is_active);
  const busy = save.isPending || toggle.isPending;
  const costReady = ready && costs.isSuccess;
  const preview = editor ? proportionalCost(parseDecimal(editor.quantity), factors.data?.[editor.unit], factors.data?.[ingredient?.stock_unit ?? ''], costs.data?.[editor.ingredient_id]) : null;
  return <div className="grid gap-4 min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">Ficha técnica</h3><Button size="sm" variant="outline" disabled={!ready || busy || !!editor} onClick={() => { setEditor(emptyEditor); setFormError(''); }}><Plus/>Adicionar ingrediente</Button></div>
    {!ready ? <div className="text-sm text-muted-foreground">{ingredients.isError || recipe.isError || factors.isError ? <div role="alert" className="grid gap-2 text-destructive">Não foi possível carregar a ficha técnica.<Button variant="outline" size="sm" onClick={() => { ingredients.refetch(); recipe.refetch(); factors.refetch(); }}><RotateCw/>Tentar novamente</Button></div> : 'Carregando ficha técnica…'}</div> : <>
      {current.length === 0 && <p className="text-sm text-muted-foreground">Ainda não há ingredientes na ficha técnica.</p>}
      {current.map(r => {
        const ing = ingredients.data.find(i => i.id === r.ingredient_id);
        const cost = getCost(r);
        return <div key={r.id} className="border-b border-border pb-3 grid gap-2">
          <div className="flex flex-wrap justify-between items-start gap-2"><div className="min-w-0"><strong className="break-words text-sm">{ing?.name ?? 'Ingrediente indisponível'}</strong>{!ing?.is_active && <Badge variant="secondary" className="ml-2">Ingrediente inativo</Badge>}
            <p className="text-sm text-muted-foreground">{num.format(Number(r.quantity))} {r.unit} · {costs.isPending ? 'Calculando…' : costs.isError ? 'Custo não carregado' : cost == null ? 'Indisponível — sem compra válida ou unidade incompatível' : brl(cost)}</p>
            {r.notes && <p className="text-xs text-muted-foreground break-words">{r.notes}</p>}</div>
            <div className="flex shrink-0 gap-1"><Button size="icon" variant="ghost" title={`Editar ${ing?.name}`} aria-label={`Editar ingrediente ${ing?.name}`} disabled={busy || !!editor} onClick={() => { setEditor({ id: r.id, ingredient_id: r.ingredient_id, quantity: decimalText(r.quantity), unit: r.unit, notes: r.notes ?? '' }); setFormError(''); }}><Pencil/></Button>
            <Button size="icon" variant="ghost" title={`Remover ${ing?.name} da ficha`} aria-label={`Remover ${ing?.name} da ficha`} disabled={busy || !!editor} onClick={() => setConfirming(r)}><Power/></Button></div></div>
          {confirming?.id === r.id && <div className="flex flex-wrap gap-2 items-center"><p className="text-sm">Remover este ingrediente dos custos atuais?</p><Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(null)}>Cancelar</Button><Button size="sm" disabled={busy} onClick={() => toggle.mutate(r)}>{toggle.isPending ? 'Removendo…' : 'Confirmar remoção'}</Button></div>}
        </div>;
      })}
      {removed.length > 0 && <><Button size="sm" variant="ghost" className="justify-start" onClick={() => setShowRemoved(v => !v)}>{showRemoved ? 'Ocultar' : 'Ver'} itens removidos ({removed.length})</Button>{showRemoved && removed.map(r => { const ing = ingredients.data.find(i => i.id === r.ingredient_id); return <div key={r.id} className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span className="break-words">{ing?.name} · {num.format(Number(r.quantity))} {r.unit} · Removido</span><Button size="sm" variant="outline" disabled={!ing?.is_active || busy || !!editor} onClick={() => toggle.mutate(r)}><Power/>Reativar</Button></div>; })}</>}
    </>}
    {editor && <form noValidate onSubmit={submit} className="grid gap-3 border-y border-border py-4"><fieldset disabled={busy} className="grid gap-3">
      <h4 className="font-medium text-sm">{editor.id ? 'Editar ingrediente da ficha' : 'Adicionar ingrediente'}</h4>
      <div className="grid gap-1.5"><Label htmlFor="r-ingredient">Ingrediente *</Label><select id="r-ingredient" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" disabled={!!editor.id} value={editor.ingredient_id} onChange={e => { const selected = ingredients.data?.find(i => i.id === e.target.value); setEditor(f => f ? { ...f, ingredient_id: e.target.value, unit: selected?.stock_unit ?? '' } : f); }}><option value="">Escolha…</option>{ingredients.data?.filter(i => editor.id ? i.id === editor.ingredient_id : i.is_active && !current.some(r => r.ingredient_id === i.id)).map(i => <option key={i.id} value={i.id}>{i.name}{!i.is_active ? ' (inativo)' : ''}</option>)}</select></div>
      {ingredient && !ingredient.is_active && <p className="text-sm text-destructive">Ingrediente inativo — vínculo antigo preservado.</p>}
      <div className="grid sm:grid-cols-2 gap-3"><div className="grid gap-1.5"><Label htmlFor="r-quantity">Quantidade *</Label><Input id="r-quantity" inputMode="decimal" value={editor.quantity} onChange={e => setEditor(f => f ? { ...f, quantity: e.target.value } : f)}/></div><div className="grid gap-1.5"><Label htmlFor="r-unit">Unidade *</Label><select id="r-unit" className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={editor.unit} onChange={e => setEditor(f => f ? { ...f, unit: e.target.value } : f)}><option value="">Escolha…</option>{RECIPE_UNITS.filter(u => factors.data?.[u]?.dimension === factors.data?.[ingredient?.stock_unit ?? '']?.dimension).map(u => <option key={u} value={u}>{u}</option>)}</select></div></div>
      <div className="grid gap-1.5"><Label htmlFor="r-notes">Observações do ingrediente</Label><Textarea id="r-notes" maxLength={500} value={editor.notes} onChange={e => setEditor(f => f ? { ...f, notes: e.target.value } : f)}/></div>
      {editor.id && <p className="text-sm text-muted-foreground">Custo proporcional: {preview == null ? 'Indisponível' : brl(preview)}</p>}
    </fieldset>{formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setEditor(null)}>Cancelar</Button><Button type="submit" disabled={!ready || busy}>{save.isPending ? 'Salvando…' : 'Salvar ingrediente'}</Button></div></form>}
    <div className="grid gap-2 border-t border-border pt-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium">Custo dos ingredientes</h3><Button variant="ghost" size="sm" disabled={costs.isFetching || !ready} onClick={() => { costs.refetch(); ingredients.refetch(); }}><RotateCw/>Atualizar custos</Button></div>
      {costs.isError && <p role="alert" className="text-sm text-destructive">Não foi possível consultar os custos. Tente atualizar.</p>}
      {costReady && summary.missing > 0 && <p className="text-sm text-destructive">Custo incompleto: {summary.missing} ingrediente(s) sem custo disponível.</p>}
      <div className="setting-row"><span>Total da ficha técnica</span><strong>{!costReady ? 'Indisponível' : summary.total == null ? 'Indisponível' : brl(summary.total)}</strong></div>
      {costReady && summary.missing > 0 && <div className="setting-row"><span>Subtotal conhecido (parcial)</span><strong>{brl(summary.subtotal)}</strong></div>}
      <div className="setting-row"><span>Custo por {yieldUnitLabel(product.yield_unit)} de rendimento</span><strong>{costReady && summary.perYield != null ? brl(summary.perYield) : 'Indisponível'}</strong></div>
      <div className="setting-row"><span>Preço de venda cadastrado</span><strong>{product.selling_price == null ? 'Não definido' : brl(Number(product.selling_price))}</strong></div>
    </div>
  </div>;
}