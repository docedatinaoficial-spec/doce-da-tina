import { createFileRoute } from '@tanstack/react-router';
import { pageHead, navigation } from '@/components/management/navigation';
import { PurchasesPanel } from '@/components/management/purchases-panel';
export const Route = createFileRoute('/_authenticated/estoque')({ head: () => pageHead('Estoque e lotes', 'Compras, lotes e validades da sua confeitaria.'), component: Page });
function Page() {
  const item = navigation.find(n => n.to === '/estoque');
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow">SEU NEGÓCIO</div><h1>{item?.label}</h1><p>{item?.description}</p></div></div>
    <PurchasesPanel/>
  </div>;
}
