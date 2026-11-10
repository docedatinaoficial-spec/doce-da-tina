import { useState, type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Copy, LoaderCircle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { generateSalesDescription } from '@/lib/sales-description.functions';

export function SalesDescriptionDialog({ products, onClose }: { products: { id: string; name: string; is_active: boolean }[]; onClose: () => void }) {
  const generate = useServerFn(generateSalesDescription);
  const [productId, setProductId] = useState('');
  const [audience, setAudience] = useState('');
  const [style, setStyle] = useState('');
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!productId || !audience.trim() || !style.trim() || pending) return;
    setPending(true); setError(''); setText('');
    try {
      const result = await generate({ data: { productId, audience, style } });
      if (result.ok) setText(result.text); else setError(result.message);
    } catch { setError('Não foi possível gerar a descrição. Confira sua conexão e seu acesso.'); }
    finally { setPending(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success('Descrição copiada.'); }
    catch { toast.error('Não foi possível copiar. Selecione o texto para copiá-lo.'); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles size={20} className="text-primary"/>Descrição de venda</DialogTitle><DialogDescription>Doce da Tina · Lovable AI</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="grid gap-4">
        <fieldset disabled={pending} className="grid gap-4">
          <div className="grid gap-1.5"><Label htmlFor="sales-product">Produto *</Label><select id="sales-product" required className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={productId} onChange={e => { setProductId(e.target.value); setText(''); }}><option value="">Selecione um produto…</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}{p.is_active ? '' : ' (inativo)'}</option>)}</select></div>
          <div className="grid gap-1.5"><Label htmlFor="sales-audience">Público desejado *</Label><Input id="sales-audience" required maxLength={300} placeholder="Ex.: famílias em festas de aniversário" value={audience} onChange={e => { setAudience(e.target.value); setText(''); }}/></div>
          <div className="grid gap-1.5"><Label htmlFor="sales-style">Estilo desejado *</Label><Input id="sales-style" required maxLength={300} placeholder="Ex.: acolhedor e delicado, para WhatsApp" value={style} onChange={e => { setStyle(e.target.value); setText(''); }}/></div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Fechar</Button><Button type="submit" disabled={pending || !productId || !audience.trim() || !style.trim()}>{pending ? <LoaderCircle className="animate-spin"/> : <Sparkles/>}{pending ? 'Gerando descrição…' : text ? 'Gerar outra descrição' : 'Gerar descrição'}</Button></div>
        {pending && <p role="status" className="text-sm text-muted-foreground">Preparando sua descrição…</p>}
        {text && <div className="grid gap-2 border-t border-border pt-4"><div className="flex items-center justify-between gap-2"><Label htmlFor="sales-result">Descrição gerada</Label><Button type="button" variant="outline" size="sm" onClick={copy}><Copy/>Copiar</Button></div><Textarea id="sales-result" readOnly value={text} className="min-h-56 leading-relaxed"/><p className="text-xs text-muted-foreground">Revise antes de divulgar. O cadastro do produto não foi alterado.</p></div>}
      </form>
    </DialogContent>
  </Dialog>;
}