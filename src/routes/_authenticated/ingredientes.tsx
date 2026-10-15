import { createFileRoute } from '@tanstack/react-router';
import { pageHead, navigation } from '@/components/management/navigation';
import { SuppliersPanel } from '@/components/management/suppliers-panel';
import { IngredientsPanel } from '@/components/management/ingredients-panel';
export const Route = createFileRoute('/_authenticated/ingredientes')({ head: () => pageHead('Ingredientes e fornecedores', 'Organização dos ingredientes e fornecedores da Doce da Tina.'), component: Page });
function Page() {
  const item = navigation.find(n => n.to === '/ingredientes');
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow">SEU NEGÓCIO</div><h1>{item?.label}</h1><p>{item?.description}</p></div></div>
    <SuppliersPanel/>
    <IngredientsPanel/>
  </div>;
}
