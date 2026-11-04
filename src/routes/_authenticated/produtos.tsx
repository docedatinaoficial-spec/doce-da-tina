import { createFileRoute } from '@tanstack/react-router';
import { pageHead, navigation } from '@/components/management/navigation';
import { ProductsPanel } from '@/components/management/products-panel';
export const Route = createFileRoute('/_authenticated/produtos')({ head: () => pageHead('Produtos e receitas', 'Os produtos e receitas da sua confeitaria artesanal.'), component: Page });
function Page() {
  const item = navigation.find(n => n.to === '/produtos');
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow">SEU NEGÓCIO</div><h1>{item?.label}</h1><p>{item?.description}</p></div></div>
    <ProductsPanel />
  </div>;
}
