import { createFileRoute } from '@tanstack/react-router';
import { LockKeyhole, Wheat } from 'lucide-react';
import { pageHead, navigation } from '@/components/management/navigation';
import { SuppliersPanel } from '@/components/management/suppliers-panel';
import { EmptyState } from '@/components/management/empty-state';
export const Route = createFileRoute('/_authenticated/ingredientes')({ head: () => pageHead('Ingredientes e fornecedores', 'Organização dos ingredientes e fornecedores da Doce da Tina.'), component: Page });
function Page() {
  const item = navigation.find(n => n.to === '/ingredientes');
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow">SEU NEGÓCIO</div><h1>{item?.label}</h1><p>{item?.description}</p></div></div>
    <SuppliersPanel/>
    <section className="module-panel mt-6"><div className="module-toolbar"><h2>Ingredientes</h2></div>
      <div className="stage-notice m-4"><LockKeyhole size={17}/><span>O cadastro de ingredientes será conectado na próxima etapa.</span><span className="stage-tag">Em breve</span></div>
      <EmptyState icon={Wheat} title="Ingredientes ainda não conectados" description="Nenhum ingrediente foi cadastrado."/>
    </section>
  </div>;
}
